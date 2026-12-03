#!/usr/bin/env python3
"""Read-only, synthetic-only XPMOAI workbook intake prototype."""
import argparse, csv, hashlib, json, re, sys, zipfile
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

MAIN="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
DOC_REL="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
PKG_REL="http://schemas.openxmlformats.org/package/2006/relationships"
NS={"m":MAIN}
PROJECT="XPMOAI_30_Project_Demo_and_Registers.xlsx"
SUPPLY="Supply_Chain_Integrated_Pilot_V2.xlsx"

class IntakeError(Exception): pass

def sha256(path):
    h=hashlib.sha256()
    with path.open("rb") as f:
        for b in iter(lambda:f.read(1024*1024),b""): h.update(b)
    return h.hexdigest().upper()

def part(z,name):
    try: return z.read(name)
    except KeyError as e: raise IntakeError("Missing workbook part: "+name) from e

def colno(ref):
    m=re.match(r"[A-Z]+",ref.upper())
    if not m: raise IntakeError("Invalid cell address: "+ref)
    n=0
    for c in m.group(): n=n*26+ord(c)-64
    return n

def decode(cell,strings):
    v=cell.find("m:v",NS); f=cell.find("m:f",NS); typ=cell.get("t","")
    formula=None if f is None else (f.text or json.dumps(f.attrib,sort_keys=True))
    if typ=="inlineStr": value="".join(x.text or "" for x in cell.findall(".//m:t",NS))
    elif v is None: value=None
    elif typ=="s":
        try: value=strings[int(v.text)]
        except (ValueError,IndexError) as e: raise IntakeError("Bad shared-string index at "+cell.get("r","?")) from e
    elif typ=="b": value=(v.text=="1")
    else: value=v.text or ""
    return value,formula,typ

def read_book(path):
    try:
        with zipfile.ZipFile(path) as z:
            bad=z.testzip()
            if bad: raise IntakeError("ZIP integrity error: "+bad)
            wb=ET.fromstring(part(z,"xl/workbook.xml"))
            relroot=ET.fromstring(part(z,"xl/_rels/workbook.xml.rels"))
            rels={x.get("Id",""):x.get("Target","") for x in relroot.findall("{"+PKG_REL+"}Relationship")}
            strings=[]
            if "xl/sharedStrings.xml" in z.namelist():
                ss=ET.fromstring(part(z,"xl/sharedStrings.xml"))
                strings=["".join(t.text or "" for t in i.findall(".//m:t",NS)) for i in ss.findall("m:si",NS)]
            sheets={}; raw=[]; fc=miss=errs=0
            for sh in wb.findall("m:sheets/m:sheet",NS):
                name=sh.get("name",""); target=rels.get(sh.get("{"+DOC_REL+"}id",""))
                if not target: raise IntakeError("Missing relationship for sheet "+name)
                target=target.lstrip("/")
                if not target.startswith("xl/"): target="xl/"+target
                root=ET.fromstring(part(z,target)); sd=root.find("m:sheetData",NS); rows=[]
                for rn in ([] if sd is None else sd.findall("m:row",NS)):
                    cells={}
                    for c in rn.findall("m:c",NS):
                        ref=c.get("r",""); value,formula,typ=decode(c,strings)
                        cells[colno(ref)]={"ref":ref,"value":value,"formula":formula,"type":typ}
                        if formula is not None:
                            fc+=1
                            if value in (None,""): miss+=1
                            if isinstance(value,str) and value.startswith("#"): errs+=1
                    if cells:
                        rows.append({"row":int(rn.get("r","0")),"cells":cells})
                        raw.append({"workbook":path.name,"sheet":name,"source_row":rn.get("r",""),
                            "cells":[{"cell":x["ref"],"value":x["value"],"formula":x["formula"],
                            "type":x["type"],"value_origin":"formula_cached" if x["formula"] is not None else "source_value"}
                            for _,x in sorted(cells.items())]})
                headers={i:str(c["value"]).strip() for i,c in rows[0]["cells"].items() if c["value"] not in (None,"")} if rows else {}
                records=[]
                for row in rows[1:]:
                    values={}; formula_fields=[]
                    for i,c in row["cells"].items():
                        key=headers.get(i,"Column"+str(i)); values[key]=c["value"]
                        if c["formula"] is not None: formula_fields.append(key)
                    if any(v not in (None,"") for v in values.values()):
                        records.append({"source_row":row["row"],"values":values,"formula_fields":formula_fields})
                sheets[name]={"records":records,"validations":len(root.findall(".//m:dataValidation",NS)),
                              "conditional_formats":len(root.findall(".//m:conditionalFormatting",NS))}
            names=z.namelist()
            features={"sheets":len(wb.findall("m:sheets/m:sheet",NS)),"formulas":fc,"formula_cache_missing":miss,
                "formula_errors":errs,"charts":sum(bool(re.match(r"xl/(?:drawings/)?charts/chart[^/]*\.xml$",x)) for x in names),
                "tables":sum(x.startswith("xl/tables/table") and x.endswith(".xml") for x in names),
                "external_links":sum(x.startswith("xl/externalLinks/") for x in names),
                "query_tables":sum(x.startswith("xl/queryTables/") for x in names),
                "connections":sum(x.endswith("connections.xml") for x in names),
                "macros":sum(x.endswith("vbaProject.bin") for x in names),
                "defined_names":len(wb.findall(".//m:definedName",NS))}
            return {"path":path,"hash":sha256(path),"bytes":path.stat().st_size,"sheets":sheets,
                    "features":features,"raw":raw}
    except (zipfile.BadZipFile,ET.ParseError,OSError) as e:
        raise IntakeError("Could not read "+path.name+": "+str(e)) from e

def rec(book,sheet): return book["sheets"].get(sheet,{}).get("records",[])

def logrow(log,severity,code,workbook="",sheet="",message="",status="",row="",field="",value=""):
    log.append({"Severity":severity,"Code":code,"Workbook":workbook,"Sheet":sheet,"SourceRow":row,
        "Field":field,"ObservedValue":"" if value is None else str(value),"Status":status,"Message":message})

def write_csv(path,rows,headers):
    tmp=path.with_suffix(path.suffix+".tmp")
    with tmp.open("w",newline="",encoding="utf-8-sig") as f:
        w=csv.DictWriter(f,fieldnames=headers,extrasaction="ignore");w.writeheader();w.writerows(rows)
    tmp.replace(path)

def mappings():
    out=[]
    def add(w,s,f,c,status,note):
        out.append({"Workbook":w,"Sheet":s,"SourceField":f,"CandidateCanonicalField":c,
            "MappingStatus":status,"Transform":"Preserve source value unchanged","OwnerApproval":"Pending","Note":note})
    for item in [
        ("Demo Project ID","SourceProjectID","Proposed","Source-scoped demo ID; not a global ID."),
        ("Actual P6 Project ID","P6ProjectID","Unavailable","Blank in this demo workbook."),
        ("Actual EPS ID","EPSID","Unavailable","Blank in this demo workbook."),
        ("Project Name","ProjectName","Proposed","Descriptive only; never used for joins."),
        ("Currency","SourceCurrency","Proposed","No FX conversion."),
        ("BAC","SourceBAC","Proposed","Synthetic value; not reconciled to P6."),
        ("PV","SourcePV","Proposed","Synthetic illustrative value."),
        ("EV","SourceEV","Proposed","Synthetic illustrative value."),
        ("AC","SourceAC","Proposed","Synthetic illustrative value."),
        ("Data Date","SourceDataDate","Proposed","Preserve as supplied."),
    ]: add(PROJECT,"Projects",*item)
    for item in [
        ("Project ID","SourceProjectID","Proposed","Separate supply-chain ID namespace."),
        ("Project name","ProjectName","Proposed","Descriptive only; never used for joins."),
        ("Customer ID","CustomerID","Proposed","Customer master mapping is pending."),
    ]: add(SUPPLY,"Projects",item[0],item[1],item[2],item[3])
    for item in [
        ("Invoice ID","SourceInvoiceID","Proposed","Source-only key candidate."),
        ("Project ID","SourceProjectID","Proposed","Foreign key candidate within the demo workbook."),
        ("Invoice Amount","SourceInvoiceAmount","Proposed","No financial reconciliation."),
    ]: add(PROJECT,"Invoices",*item)
    for item in [
        ("Risk ID","SourceRiskID","Proposed","Source-only key candidate."),
        ("Project ID","SourceProjectID","Proposed","Foreign key candidate within the demo workbook."),
        ("Probability 1-5","SourceProbability","Proposed","Scale requires owner review."),
        ("Impact 1-5","SourceImpact","Proposed","Scale requires owner review."),
        ("Score","SourceRiskScore","Proposed","Static synthetic value; calculation not approved."),
    ]: add(PROJECT,"Risks",*item)
    return out

def make_snapshot(books):
    out=[]
    for book,kind in [(books[PROJECT],"PortfolioDemo"),(books[SUPPLY],"SupplyChainDemo")]:
        for x in rec(book,"Projects"):
            v=x["values"]; sid=v.get("Demo Project ID") or v.get("Project ID")
            if sid in (None,""): continue
            out.append({"SnapshotID":kind+":"+str(sid),"SourceKind":kind,"SourceFile":book["path"].name,
                "SourceSHA256":book["hash"],"SourceSheet":"Projects","SourceRow":x["source_row"],
                "SourceProjectID":sid,"CandidateCanonicalProjectID":"",
                "ProjectName":v.get("Project Name") or v.get("Project name") or "",
                "CustomerID":v.get("Customer ID") or "","P6ProjectID":v.get("Actual P6 Project ID") or "",
                "EPSID":v.get("Actual EPS ID") or "","Currency":v.get("Currency") or "",
                "BAC":v.get("BAC") or "","PV":v.get("PV") or "","EV":v.get("EV") or "",
                "AC":v.get("AC") or "","DataDate":v.get("Data Date") or "",
                "MappingStatus":"Proposed","CrossSourceLinkStatus":"UNMAPPED_KEEP_SEPARATE",
                "DataOrigin":v.get("Data Origin") or "Synthetic","Readiness":"REFERENCE_ONLY_NOT_APPROVED"})
    return out

def run(root):
    root=root.resolve(); config=json.loads((root/"data-engine/prototype_config.json").read_text(encoding="utf-8"))
    output=root/config["output_dir"]; output.mkdir(parents=True,exist_ok=True)
    stamp=datetime.now(timezone.utc).replace(microsecond=0).isoformat()
    books={}; log=[]; raw=[]
    for s in config["sources"]:
        path=(root/s["path"]).resolve()
        if not path.is_relative_to(root): raise IntakeError("Input path escapes the V2 project folder.")
        if not path.is_file(): raise IntakeError("Missing reference workbook: "+s["path"])
        b=read_book(path); books[s["file"]]=b; raw.extend(b["raw"]); f=b["features"]
        logrow(log,"INFO","SOURCE_INTEGRITY",s["file"],message="ZIP/OOXML package read-only integrity check passed.",status="PASS",value=b["hash"])
        logrow(log,"WARNING","SYNTHETIC_ONLY",s["file"],message="Synthetic demonstration input; not an approved live source.",status="REVIEW_REQUIRED")
        if f["formulas"]: logrow(log,"WARNING","FORMULA_CACHE_NOT_RECALCULATED",s["file"],message="Formula results are cached values; Excel recalculation was unavailable.",status="REVIEW_REQUIRED",value=f["formulas"])
        if f["formula_cache_missing"]: logrow(log,"ERROR","FORMULA_CACHE_MISSING",s["file"],message="Formula cells lack cached values.",status="BLOCKED",value=f["formula_cache_missing"])
        if f["formula_errors"]: logrow(log,"ERROR","FORMULA_CACHE_ERROR",s["file"],message="Cached formula error values were found.",status="BLOCKED",value=f["formula_errors"])
        id_field="Demo Project ID" if s["file"]==PROJECT else "Project ID"
        ids=[str(x["values"].get(id_field) or "").strip() for x in rec(b,"Projects")]
        nonblank=[x for x in ids if x]; dup={x for x in nonblank if nonblank.count(x)>1}; blanks=sum(not x for x in ids)
        status="BLOCKED" if blanks or dup else "PASS"
        logrow(log,"ERROR" if status=="BLOCKED" else "INFO","PROJECT_ID_CHECK",s["file"],"Projects",
            "Project IDs must be present and unique within this workbook.",status,field=id_field,
            value=f"rows={len(ids)}; blank={blanks}; duplicates={len(dup)}")
        refs=["Invoices","Risks","Mitigations","Decisions","Approvals","Decision Actions","Monthly EVM"] if s["file"]==PROJECT else ["Contractor PO","Demand"]
        project_set=set(nonblank)
        for sheet in refs:
            for row in rec(b,sheet):
                ref=row["values"].get("Project ID")
                if ref not in (None,"") and str(ref).strip() not in project_set:
                    logrow(log,"ERROR","UNMATCHED_PROJECT_REFERENCE",s["file"],sheet,
                        "Reference does not match Projects in the same workbook.","BLOCKED",row["source_row"],"Project ID",ref)
    if PROJECT not in books or SUPPLY not in books: raise IntakeError("Both reference workbooks are required.")
    for s in config["sources"]:
        ref=root/s["path"]; rootcopy=root.parent/s["root_copy"]
        if rootcopy.is_file():
            match=sha256(ref)==sha256(rootcopy)
            logrow(log,"INFO" if match else "ERROR","ROOT_REFERENCE_COPY_MATCH",s["file"],
                message="Root and V2 reference copies match." if match else "Root and V2 reference copies differ.",
                status="PASS" if match else "BLOCKED",value=sha256(ref))
    missing=[]
    for folder in ("p6","erp","commercial"):
        p=root/"source-files"/folder
        if not p.exists() or not any(x.is_file() for x in p.rglob("*")): missing.append(folder.upper())
    if missing: logrow(log,"WARNING","LIVE_EXPORTS_NOT_PROVIDED",message="No real P6/ERP/commercial files supplied.",status="REVIEW_REQUIRED",value=", ".join(missing))
    snap=make_snapshot(books)
    pids={str(x["SourceProjectID"]) for x in snap if x["SourceKind"]=="PortfolioDemo"}
    sids={str(x["SourceProjectID"]) for x in snap if x["SourceKind"]=="SupplyChainDemo"}
    logrow(log,"WARNING","CROSS_SOURCE_IDS_UNMAPPED",sheet="Projects",
        message="ID namespaces remain separate; no name-based join is allowed.",status="REVIEW_REQUIRED",
        value=f"portfolio={len(pids)}; supply_chain={len(sids)}; literal_overlap={len(pids&sids)}")
    sr=[]
    for s in config["sources"]:
        b=books[s["file"]]; f=b["features"]
        sr.append({"SourceFileID":s["source_id"],"Filename":s["file"],"ReferencePath":s["path"],
            "SourceClass":"SyntheticDemo","SHA256":b["hash"],"Bytes":b["bytes"],"SheetCount":f["sheets"],
            "DataRowsAcrossSheets":sum(len(x["records"]) for x in b["sheets"].values()),
            "FormulaCells":f["formulas"],"FormulaCacheStatus":"No formulas" if not f["formulas"] else "Cached; not recalculated",
            "Charts":f["charts"],"ExternalLinks":f["external_links"],"Connections":f["connections"],
            "ApprovalStatus":"Not approved for live or production use","RunAtUTC":stamp})
    write_csv(output/"source_register.csv",sr,list(sr[0]))
    maps=mappings(); write_csv(output/"field_mapping.csv",maps,list(maps[0]))
    write_csv(output/"normalized_project_snapshot.csv",snap,list(snap[0]))
    write_csv(output/"validation_log.csv",log,["Severity","Code","Workbook","Sheet","SourceRow","Field","ObservedValue","Status","Message"])
    temp=output/"raw_workbook_rows.jsonl.tmp"; final=output/"raw_workbook_rows.jsonl"
    with temp.open("w",encoding="utf-8") as f:
        for x in raw: f.write(json.dumps(x,ensure_ascii=False,separators=(",",":"))+"\n")
    temp.replace(final)
    warnings=sum(x["Severity"]=="WARNING" for x in log); errors=sum(x["Severity"]=="ERROR" for x in log)
    lines=["# Synthetic-only prototype readiness","",f"Generated at {stamp}.","","**Status: local review only. Not approved for live reporting or production.**",
        f"Normalized source-scoped project rows: {len(snap)}.",f"Validation entries: {len(log)}; warnings: {warnings}; errors: {errors}.","","## Inputs",""]
    for x in sr: lines.append(f"- {x['Filename']}: {x['SheetCount']} sheets, {x['FormulaCells']} formula cells, SHA-256 {x['SHA256']}.")
    lines+=["","## Review conditions","",
        "- No actual P6, ERP, or approved commercial exports were supplied.",
        "- All source mappings remain proposed or unavailable; none is owner-approved.",
        "- Supply-chain formulas use cached values; Excel recalculation was unavailable.",
        "- Project IDs use separate source namespaces and are not joined.",
        "- No XPMOAI, Bridge, P6, ERP, Power BI, database or network connection is used.",
        "- Input workbooks are read only and were not modified.","","## Outputs","","source_register.csv",
        "raw_workbook_rows.jsonl","normalized_project_snapshot.csv","field_mapping.csv","validation_log.csv","readiness_report.md",""]
    (output/"readiness_report.md").write_text("\n".join(lines),encoding="utf-8")
    print(json.dumps({"status":"generated_for_local_review","output":str(output),"source_files":len(sr),
        "project_rows":len(snap),"validation_entries":len(log),"warnings":warnings,"errors":errors,
        "formulas":{x["Filename"]:x["FormulaCells"] for x in sr},"approval":"reference-only"},indent=2))
    return 0

def main():
    p=argparse.ArgumentParser(description="Run the local synthetic-only XPMOAI prototype.")
    p.add_argument("--project-root",required=True,type=Path)
    try: return run(p.parse_args().project_root)
    except (IntakeError,KeyError,OSError,zipfile.BadZipFile,ET.ParseError,json.JSONDecodeError) as e:
        print("Prototype stopped: "+str(e),file=sys.stderr); return 2

if __name__=="__main__": raise SystemExit(main())
