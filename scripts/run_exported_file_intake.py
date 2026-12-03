#!/usr/bin/env python3
"""Read configured CSV export files directly and produce traceable review outputs."""
import argparse
import csv
import hashlib
import json
import sys
from collections import defaultdict
from datetime import date, datetime, timezone
from decimal import Decimal, InvalidOperation
from pathlib import Path


class IntakeError(Exception):
    pass


def sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest().upper()


def read_csv(path):
    with path.open("r", newline="", encoding="utf-8-sig") as stream:
        reader = csv.DictReader(stream)
        if not reader.fieldnames:
            raise IntakeError(f"CSV has no header row: {path.name}")
        return [name.strip() for name in reader.fieldnames], list(reader)


def write_csv(path, rows, columns):
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(path.suffix + ".tmp")
    with temp.open("w", newline="", encoding="utf-8-sig") as stream:
        writer = csv.DictWriter(stream, fieldnames=columns, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(rows)
    temp.replace(path)


def add_log(log, severity, code, source_file="", row="", field="", value="", status="", message=""):
    log.append({"Severity":severity,"Code":code,"SourceFile":source_file,"SourceRow":row,
                "Field":field,"ObservedValue":value,"Status":status,"Message":message})


def decimal_value(value):
    text = (value or "").strip()
    if not text:
        return None
    try:
        return Decimal(text)
    except InvalidOperation:
        return None


def total_amount(rows, field, currency_field="CurrencyCode"):
    currencies = sorted({(row.get(currency_field) or "").strip() for row in rows if (row.get(currency_field) or "").strip()})
    values = [decimal_value(row.get(field)) for row in rows]
    if not rows or len(currencies) != 1 or any(value is None for value in values):
        return "", currencies, sum(value is None for value in values)
    total = sum(values, Decimal("0"))
    return format(total, "f"), currencies, 0


def unique_value(rows, field):
    values = sorted({(row.get(field) or "").strip() for row in rows if (row.get(field) or "").strip()})
    if len(values) == 1:
        return values[0]
    if len(values) > 1:
        return "Multiple"
    return ""


def build_project_views(output, normalized, mappings):
    """Create a traceable, currency-safe project snapshot and project-level checks."""
    grouped = {name: defaultdict(list) for name in ("p6", "progress", "cost", "invoices", "contracts")}
    for record in normalized.get("P6_PROJECTS_DEMO", []):
        grouped["p6"][record.get("CanonicalProjectID", "")].append(record)
    for record in normalized.get("P6_PROGRESS_DEMO", []):
        grouped["progress"][record.get("CanonicalProjectID", "")].append(record)
    for record in normalized.get("ERP_COST_DEMO", []):
        grouped["cost"][record.get("CanonicalProjectID", "")].append(record)
    for record in normalized.get("ERP_AR_INVOICES_DEMO", []):
        grouped["invoices"][record.get("CanonicalProjectID", "")].append(record)
    for record in normalized.get("COMMERCIAL_CONTRACTS_DEMO", []):
        grouped["contracts"][record.get("CanonicalProjectID", "")].append(record)

    mapping_by_project = defaultdict(list)
    for mapping in mappings.values():
        mapping_by_project[mapping.get("CanonicalProjectID", "").strip()].append(mapping)
    project_ids = sorted({key for key in mapping_by_project if key})
    snapshot = []
    checks = []

    def check(project_id, rule, result, evidence, message, severity="WARNING"):
        if severity == "WARNING" and result == "PASS":
            severity = "INFO"
        checks.append({"CanonicalProjectID": project_id, "RuleCode": rule, "Severity": severity,
                       "Status": result, "Evidence": evidence, "Message": message})

    for project_id in project_ids:
        p6 = grouped["p6"].get(project_id, [])
        progress = grouped["progress"].get(project_id, [])
        cost = grouped["cost"].get(project_id, [])
        invoices = grouped["invoices"].get(project_id, [])
        contracts = grouped["contracts"].get(project_id, [])
        project_maps = mapping_by_project[project_id]
        p6_map = [row for row in project_maps if row.get("SourceSystem", "").startswith("P6_")]
        erp_map = [row for row in project_maps if row.get("SourceSystem", "").startswith("ERP_")]
        commercial_map = [row for row in project_maps if row.get("SourceSystem", "").startswith("COMMERCIAL_")]
        p6_record = p6[0] if len(p6) == 1 else {}

        dated_progress = []
        for record in progress:
            try:
                dated_progress.append((date.fromisoformat(record.get("PeriodEndDate", "")), record))
            except ValueError:
                continue
        latest_date = max((item[0] for item in dated_progress), default=None)
        latest_rows = [row for period_end, row in dated_progress if period_end == latest_date] if latest_date else []
        latest = latest_rows[0] if len(latest_rows) == 1 else {}
        p6_data_date = p6_record.get("DataDate", "")
        p6_alignment_status = "REVIEW_REQUIRED"
        p6_values_match = False
        if len(p6) == 1 and len(latest_rows) == 1 and latest_date and p6_data_date == latest_date.isoformat():
            compared_fields = (("PV", "PlannedValue"), ("EV", "EarnedValue"), ("ActualCostP6", "ActualCostP6"))
            p6_values_match = all(
                decimal_value(p6_record.get(project_field)) is not None and
                decimal_value(latest.get(progress_field)) is not None and
                decimal_value(p6_record.get(project_field)) == decimal_value(latest.get(progress_field))
                for project_field, progress_field in compared_fields
            )
            p6_alignment_status = "PASS" if p6_values_match else "REVIEW_REQUIRED"
        elif len(p6) == 1 and latest_date and p6_data_date and latest_date.isoformat() != p6_data_date:
            p6_alignment_status = "REVIEW_REQUIRED: different cutoffs"

        cost_total, cost_currencies, cost_missing = total_amount(cost, "ActualCostAmount")
        invoice_net, invoice_currencies, invoice_net_missing = total_amount(invoices, "InvoiceNetAmount")
        invoice_certified, _, invoice_certified_missing = total_amount(invoices, "CertifiedAmount")
        invoice_paid, _, invoice_paid_missing = total_amount(invoices, "PaidAmount")
        invoice_outstanding, _, invoice_outstanding_missing = total_amount(invoices, "OutstandingAmount")
        contract_original, contract_currencies, contract_original_missing = total_amount(contracts, "OriginalContractValue")
        contract_variations, _, contract_variations_missing = total_amount(contracts, "ApprovedVariationValue")
        contract_revised, _, contract_revised_missing = total_amount(contracts, "RevisedContractValue")

        p6_currencies = sorted({(row.get("ProjectCurrency") or row.get("CurrencyCode") or "").strip()
                                for row in p6 + progress if (row.get("ProjectCurrency") or row.get("CurrencyCode") or "").strip()})
        p6_currency = p6_currencies[0] if len(p6_currencies) == 1 else ("Multiple" if p6_currencies else "")
        erp_cost_currency = cost_currencies[0] if len(cost_currencies) == 1 else ("Multiple" if cost_currencies else "")
        invoice_currency = invoice_currencies[0] if len(invoice_currencies) == 1 else ("Multiple" if invoice_currencies else "")
        commercial_currency = contract_currencies[0] if len(contract_currencies) == 1 else ("Multiple" if contract_currencies else "")
        populated_currencies = [value for value in (p6_currency, erp_cost_currency, invoice_currency, commercial_currency) if value]
        currency_ok = len(populated_currencies) == 4 and len(set(populated_currencies)) == 1

        p6_project_id = unique_value(p6 or p6_map, "SourceProjectID")
        erp_project_id = unique_value(cost + invoices or erp_map, "SourceProjectID")
        commercial_project_id = unique_value(contracts or commercial_map, "SourceProjectID")
        snapshot.append({
            "CanonicalProjectID": project_id,
            "ProjectName": p6_record.get("ProjectName", ""),
            "P6SourceProjectID": p6_project_id,
            "ERPSourceProjectID": erp_project_id,
            "CommercialSourceProjectID": commercial_project_id,
            "P6MappingStatus": unique_value(p6_map, "MappingStatus"),
            "P6OwnerApproval": unique_value(p6_map, "OwnerApproval"),
            "ERPMappingStatus": unique_value(erp_map, "MappingStatus"),
            "ERPOwnerApproval": unique_value(erp_map, "OwnerApproval"),
            "CommercialMappingStatus": unique_value(commercial_map, "MappingStatus"),
            "CommercialOwnerApproval": unique_value(commercial_map, "OwnerApproval"),
            "P6ProjectRecordCount": len(p6),
            "P6DataDate": p6_record.get("DataDate", ""),
            "P6SnapshotProgressAlignment": p6_alignment_status,
            "P6Currency": p6_currency,
            "P6BAC": p6_record.get("BAC", ""),
            "P6PV": p6_record.get("PV", ""),
            "P6EV": p6_record.get("EV", ""),
            "P6ActualCost": p6_record.get("ActualCostP6", ""),
            "P6ProgressRecordCount": len(progress),
            "LatestProgressPeriodEndDate": latest.get("PeriodEndDate", latest_date.isoformat() if latest_date else ""),
            "LatestPeriodPV": latest.get("PlannedValue", ""),
            "LatestPeriodEV": latest.get("EarnedValue", ""),
            "LatestPeriodActualCostP6": latest.get("ActualCostP6", ""),
            "ERPCostTransactionCount": len(cost),
            "ERPCostCurrency": erp_cost_currency,
            "ERPActualCostTotal": cost_total,
            "LatestERPPostingDate": max((row.get("PostingDate", "") for row in cost), default=""),
            "InvoiceCount": len(invoices),
            "InvoiceCurrency": invoice_currency,
            "InvoiceNetTotal": invoice_net,
            "InvoiceCertifiedTotal": invoice_certified,
            "InvoicePaidTotal": invoice_paid,
            "InvoiceOutstandingTotal": invoice_outstanding,
            "ContractCount": len(contracts),
            "CommercialCurrency": commercial_currency,
            "OriginalContractValueTotal": contract_original,
            "ApprovedVariationValueTotal": contract_variations,
            "RevisedContractValueTotal": contract_revised,
            "SourceGroupsPresent": sum(bool(group) for group in (p6, progress, cost, invoices, contracts)),
            "SourceFileProvenance": "; ".join(sorted({row.get("SourceFile", "") for group in (p6, progress, cost, invoices, contracts) for row in group if row.get("SourceFile", "")})),
            "SourceRowProvenance": "; ".join(sorted({f"{row.get('SourceFile', '')}:{row.get('SourceRow', '')}" for group in (p6, progress, cost, invoices, contracts) for row in group if row.get("SourceFile", "")})),
            "MappingSourceRows": "; ".join(f"{row.get('SourceSystem', '')}:{row.get('MappingSourceRow', '')}" for row in p6_map + erp_map + commercial_map),
        })

        missing_groups = [name for name, rows in (("P6 project", p6), ("P6 progress", progress),
                         ("ERP costs", cost), ("ERP invoices", invoices), ("commercial contracts", contracts)) if not rows]
        check(project_id, "SOURCE_GROUP_COVERAGE", "PASS" if not missing_groups else "REVIEW_REQUIRED",
              "5 of 5 source groups" if not missing_groups else ", ".join(missing_groups),
              "All configured synthetic source groups have records." if not missing_groups else "One or more expected source groups are missing.")

        approvals = [row.get("OwnerApproval", "").strip().lower() for row in (p6_map + erp_map + commercial_map)]
        mappings_ready = len(p6_map) == 1 and len(erp_map) == 1 and len(commercial_map) == 1 and all(value == "approved" for value in approvals)
        check(project_id, "PROJECT_MAPPING_APPROVAL", "PASS" if mappings_ready else "REVIEW_REQUIRED",
              f"P6={unique_value(p6_map, 'OwnerApproval')}; ERP={unique_value(erp_map, 'OwnerApproval')}; Commercial={unique_value(commercial_map, 'OwnerApproval')}",
              "All three source-system mappings are owner approved." if mappings_ready else "Mappings are proposed or missing. Confirm source IDs and approve mappings before live use.")

        check(project_id, "CURRENCY_MATCH", "PASS" if currency_ok else "REVIEW_REQUIRED",
              f"P6={p6_currency}; ERP cost={erp_cost_currency}; invoices={invoice_currency}; commercial={commercial_currency}",
              "All source groups use the same currency." if currency_ok else "Currency is missing, mixed, or differs across source groups. No cross-currency totals are calculated.")

        progress_cutoff_ok = bool(latest_date and p6_record.get("DataDate"))
        if progress_cutoff_ok:
            try:
                progress_cutoff_ok = latest_date <= date.fromisoformat(p6_record["DataDate"])
            except ValueError:
                progress_cutoff_ok = False
        check(project_id, "PROGRESS_PERIOD_CUTOFF", "PASS" if progress_cutoff_ok else "REVIEW_REQUIRED",
              f"Latest period end={latest_date.isoformat() if latest_date else 'missing'}; P6 data date={p6_record.get('DataDate', 'missing')}",
              "Latest progress period ends on or before the P6 data date." if progress_cutoff_ok else "Confirm progress dates and data date before using this project snapshot.",
              "ERROR" if latest_date and p6_record.get("DataDate") and not progress_cutoff_ok else "WARNING")

        p6_alignment_evidence = (f"P6 data date={p6_data_date}; latest period end={latest_date.isoformat() if latest_date else 'missing'}; "
                                 f"P6 PV/EV/AC={p6_record.get('PV', '')}/{p6_record.get('EV', '')}/{p6_record.get('ActualCostP6', '')}; "
                                 f"latest period PV/EV/AC={latest.get('PlannedValue', '')}/{latest.get('EarnedValue', '')}/{latest.get('ActualCostP6', '')}")
        check(project_id, "P6_SNAPSHOT_PROGRESS_ALIGNMENT", "PASS" if p6_alignment_status == "PASS" else "REVIEW_REQUIRED",
              p6_alignment_evidence,
              "P6 project and monthly progress values match at the same cutoff." if p6_alignment_status == "PASS" else "Project and progress snapshots do not establish a like-for-like match. Confirm reporting dates and value definitions; no adjustment was applied.")

        single_master = len(p6) == 1
        check(project_id, "P6_PROJECT_ROW_COUNT", "PASS" if single_master else "REVIEW_REQUIRED",
              str(len(p6)), "One P6 project snapshot row is available." if single_master else "Expected one P6 project snapshot row for each canonical project.")

        p6_fields_complete = single_master and all(decimal_value(p6_record.get(field)) is not None for field in ("BAC", "PV", "EV", "ActualCostP6"))
        check(project_id, "P6_PROJECT_AMOUNT_COMPLETENESS", "PASS" if p6_fields_complete else "REVIEW_REQUIRED",
              "BAC, PV, EV, ActualCostP6" if p6_fields_complete else "One or more required P6 amounts are missing or invalid",
              "P6 snapshot amounts are populated and numeric." if p6_fields_complete else "Confirm P6 snapshot amounts before using this project snapshot.")

        amount_gaps = cost_missing + invoice_net_missing + invoice_certified_missing + invoice_paid_missing + invoice_outstanding_missing + contract_original_missing + contract_variations_missing + contract_revised_missing
        check(project_id, "SOURCE_AMOUNT_COMPLETENESS", "PASS" if amount_gaps == 0 else "REVIEW_REQUIRED",
              f"Missing or invalid amount fields across grouped rows={amount_gaps}",
              "Grouped amount fields are populated and numeric." if amount_gaps == 0 else "One or more grouped amount values are blank or non-numeric. Affected totals are left blank.")

    snapshot_columns = list(snapshot[0]) if snapshot else ["CanonicalProjectID", "ProjectName"]
    review_columns = ["CanonicalProjectID", "RuleCode", "Severity", "Status", "Evidence", "Message"]
    write_csv(output / "project_snapshot.csv", snapshot, snapshot_columns)
    write_csv(output / "project_validation.csv", checks, review_columns)
    return len(snapshot), checks


def run(project_root):
    root = project_root.resolve()
    config_path = root / "data-engine" / "export_intake_config.json"
    config = json.loads(config_path.read_text(encoding="utf-8"))
    input_root = (root / config["input_root"]).resolve()
    output = (root / config["output_dir"]).resolve()
    mapping_path = (root / config["mapping_file"]).resolve()
    if any(not path.is_relative_to(root) for path in (input_root, output, mapping_path)):
        raise IntakeError("Configured input, mapping, or output path escapes the enterprise folder.")
    output.mkdir(parents=True, exist_ok=True)

    mapping_headers, mapping_rows = read_csv(mapping_path)
    required_mapping = {"SourceSystem","SourceProjectID","CanonicalProjectID","MappingStatus","OwnerApproval"}
    if required_mapping - set(mapping_headers):
        raise IntakeError("Project mapping CSV is missing required headers: " + ", ".join(sorted(required_mapping-set(mapping_headers))))
    mappings = {}
    mapping_keys = set()
    proposed_mapping_count = 0
    log = []
    for line, row in enumerate(mapping_rows, 2):
        key = ((row.get("SourceSystem") or "").strip(), (row.get("SourceProjectID") or "").strip())
        canonical = (row.get("CanonicalProjectID") or "").strip()
        if not all(key) or not canonical:
            add_log(log,"ERROR","INVALID_PROJECT_MAPPING",mapping_path.name,line,status="BLOCKED",
                    message="Source system, source project ID, and canonical project ID are required.")
            continue
        if key in mapping_keys:
            add_log(log,"ERROR","DUPLICATE_PROJECT_MAPPING",mapping_path.name,line,"SourceProjectID",key[1],"BLOCKED",
                    "A source system/project ID pair has more than one mapping row.")
            continue
        mapping_keys.add(key)
        mapping_with_provenance = dict(row)
        mapping_with_provenance["MappingSourceRow"] = line
        mappings[key] = mapping_with_provenance
        if (row.get("MappingStatus","").strip().lower() != "approved" or
                row.get("OwnerApproval","").strip().lower() != "approved"):
            proposed_mapping_count += 1
    if proposed_mapping_count:
        add_log(log,"WARNING","PROPOSED_DEMO_MAPPINGS",mapping_path.name,value=proposed_mapping_count,
                status="REVIEW_REQUIRED",message="Mappings are applied only to demonstrate the synthetic example; they are not approved for live data.")

    source_register=[]
    field_mappings=[]
    normalized={}
    for source in config["sources"]:
        path=(input_root/source["file"]).resolve()
        if not path.is_relative_to(input_root):
            raise IntakeError("Configured source file escapes the sample export folder: "+source["file"])
        source_name=source["file"].replace("\\","/")
        if not path.is_file():
            add_log(log,"WARNING","SOURCE_FILE_MISSING",source_name,status="REVIEW_REQUIRED",
                    message="Configured source is not present; its output was not generated.")
            continue
        headers,rows=read_csv(path)
        missing=sorted(set(source["required_columns"])-set(headers))
        add_log(log,"INFO","SOURCE_FILE_READ",source_name,value=len(rows),status="PASS",
                message="CSV export was read directly; the input file was left unchanged.")
        if missing:
            add_log(log,"ERROR","REQUIRED_COLUMNS_MISSING",source_name,value="; ".join(missing),status="BLOCKED",
                    message="Required source columns are missing.")
        if config.get("synthetic_demo_only"):
            add_log(log,"WARNING","SYNTHETIC_ONLY",source_name,status="REVIEW_REQUIRED",
                    message="This is a generated demonstration file, not a live P6/ERP export.")

        record_field=source["record_id_field"]
        project_field=source["project_id_field"]
        seen=set()
        output_rows=[]
        for line,row in enumerate(rows,2):
            record_id=(row.get(record_field) or "").strip()
            if not record_id:
                add_log(log,"ERROR","MISSING_RECORD_ID",source_name,line,record_field,status="BLOCKED",
                        message="Record identifier is blank.")
            elif record_id in seen:
                add_log(log,"ERROR","DUPLICATE_RECORD_ID",source_name,line,record_field,record_id,"BLOCKED",
                        "Record identifier repeats within this file.")
            seen.add(record_id)
            source_id=(row.get(project_field) or "").strip()
            source_system=(row.get("SourceSystem") or "").strip()
            mapping=mappings.get((source_system,source_id))
            if not mapping:
                add_log(log,"ERROR","UNMAPPED_PROJECT_ID",source_name,line,project_field,source_id,"BLOCKED",
                        "No explicit source-system/project-ID mapping exists. Names are never used for matching.")
                canonical=""
                map_status="Unmapped"
                owner_approval="Pending"
            else:
                canonical=mapping.get("CanonicalProjectID","").strip()
                map_status=mapping.get("MappingStatus","").strip()
                owner_approval=mapping.get("OwnerApproval","").strip()
            enriched=dict(row)
            enriched.update({"CanonicalProjectID":canonical,"MappingStatus":map_status,
                             "OwnerApproval":owner_approval,"SourceFileSHA256":sha256(path),
                             "SourceFile":source_name,"SourceRow":line})
            output_rows.append(enriched)
            for field,canonical_field in source["canonical_fields"].items():
                field_mappings.append({"SourceFile":source_name,"SourceField":field,
                    "CandidateCanonicalField":canonical_field,"MappingStatus":"Proposed","OwnerApproval":"Pending",
                    "Transform":"Preserve source value unchanged",
                    "Note":"Synthetic header; confirm semantics against an actual export before live use."})

        normalized[source["source_id"]]=output_rows
        source_register.append({"SourceFileID":source["source_id"],"Domain":source["domain"],"Filename":source_name,
            "SHA256":sha256(path),"Bytes":path.stat().st_size,"RowCount":len(rows),"ColumnCount":len(headers),
            "Columns":" | ".join(headers),"SourceClass":"SyntheticDemo",
            "ApprovalStatus":"Not approved for live or production use"})

    progress=normalized.get("P6_PROGRESS_DEMO",[])
    bad_periods=[]
    for row in progress:
        try:
            if date.fromisoformat(row.get("PeriodEndDate","")) > date.fromisoformat(row.get("DataDate","")):
                bad_periods.append(row)
        except ValueError:
            bad_periods.append(row)
    if bad_periods:
        add_log(log,"ERROR","PROGRESS_AFTER_DATA_DATE","p6/p6_monthly_progress_export.csv",value=len(bad_periods),
                status="BLOCKED",message="Invalid dates or progress period ends later than its data date.")
    else:
        add_log(log,"INFO","PROGRESS_DATA_DATE_CHECK","p6/p6_monthly_progress_export.csv",value=len(progress),
                status="PASS",message="No period ends after its data date.")
    commercial_folder=root/"source-files"/"commercial"
    if not commercial_folder.exists() or not any(item.is_file() for item in commercial_folder.rglob("*")):
        add_log(log,"WARNING","COMMERCIAL_SOURCE_NOT_PROVIDED",status="REVIEW_REQUIRED",
                message="No real commercial export is present in source-files/commercial; the sample contract file is synthetic only.")
    add_log(log,"WARNING","LIVE_EXPORTS_NOT_PROVIDED",status="REVIEW_REQUIRED",
            message="All inputs are synthetic. Sanitized actual P6/ERP/commercial exports are still required.")

    output_names={"P6_PROJECTS_DEMO":"p6_projects_demo.csv","P6_PROGRESS_DEMO":"p6_progress_demo.csv",
                  "ERP_COST_DEMO":"erp_cost_demo.csv","ERP_AR_INVOICES_DEMO":"erp_ar_invoices_demo.csv",
                  "COMMERCIAL_CONTRACTS_DEMO":"commercial_contracts_demo.csv"}
    for source_id,rows in normalized.items():
        columns=list(rows[0]) if rows else ["CanonicalProjectID","MappingStatus","OwnerApproval","SourceFileSHA256","SourceFile","SourceRow"]
        write_csv(output/output_names.get(source_id,source_id.lower()+".csv"),rows,columns)
    distinct={}
    for item in field_mappings:
        distinct[(item["SourceFile"],item["SourceField"])]=item
    write_csv(output/"field_mapping.csv",list(distinct.values()),
        ["SourceFile","SourceField","CandidateCanonicalField","MappingStatus","OwnerApproval","Transform","Note"])
    write_csv(output/"validation_log.csv",log,
        ["Severity","Code","SourceFile","SourceRow","Field","ObservedValue","Status","Message"])

    source_register.append({"SourceFileID":"PROJECT_ID_MAPPING","Domain":"Reference","Filename":mapping_path.name,
        "SHA256":sha256(mapping_path),"Bytes":mapping_path.stat().st_size,"RowCount":len(mapping_rows),
        "ColumnCount":len(mapping_headers),"Columns":" | ".join(mapping_headers),"SourceClass":"ReferenceMapping",
        "ApprovalStatus":"Pending owner approval"})
    snapshot_count, project_checks = build_project_views(output, normalized, mappings)
    write_csv(output/"source_register.csv",source_register,
        ["SourceFileID","Domain","Filename","SHA256","Bytes","RowCount","ColumnCount","Columns","SourceClass","ApprovalStatus"])

    warnings=sum(item["Severity"]=="WARNING" for item in log)
    errors=sum(item["Severity"]=="ERROR" for item in log)
    project_review_checks=sum(item["Status"]=="REVIEW_REQUIRED" for item in project_checks)
    project_error_checks=sum(item["Severity"]=="ERROR" for item in project_checks)
    lines=["# Direct exported-file intake readiness","",f"Generated at {datetime.now(timezone.utc).replace(microsecond=0).isoformat()}.","",
        "**Status: synthetic local demonstration only. Not approved for live reporting or production.**","",
        f"Source export files read directly: {len([item for item in source_register if item['SourceClass']=='SyntheticDemo'])}.",
        f"Source validation entries: {len(log)}; warnings: {warnings}; errors: {errors}.",
        f"Project snapshot rows: {snapshot_count}; project validation checks: {len(project_checks)}; checks requiring review: {project_review_checks}; check errors: {project_error_checks}.","","## Imported row counts",""]
    for item in source_register:
        lines.append(f"- `{item['Filename']}`: {item['RowCount']} rows, {item['ColumnCount']} columns, SHA-256 `{item['SHA256']}`.")
    lines += ["","## Project snapshot rules","",
        "- `project_snapshot.csv` keeps P6, ERP cost, invoice and commercial values in separate fields and currencies. It does not convert currency or combine financial values across source groups.",
        "- P6 monthly progress is shown as record count and latest period values. Cumulative period values are not summed.",
        "- `project_validation.csv` reports source coverage, mapping approval, currency alignment, progress cutoff, P6 project row count and amount completeness by canonical project ID.",
        "- Project names are displayed from the P6 project snapshot only; records are matched through explicit source-system/project-ID mappings.",
        "","## Limits","",
        "- The inputs are generated synthetic CSV examples, not actual P6 or ERP exports.",
        "- Source-to-canonical mappings are proposed; owner approval is pending.",
        "- Explicit project-ID mappings are demonstrated; project names are never used to join records.",
        "- P6 Project Object IDs and EPS IDs remain blank because verified values were not supplied.",
        "- ERP actual-cost rows are illustrative and not sourced from an ERP.",
        "- Commercial contract values are illustrative synthetic values, not sourced from actual contracts.",
        "- No live P6/ERP connection, database, Power BI, app, or network access is used.",
        "- Source CSVs remain unchanged; normalized outputs are separate review copies.","","## Outputs","",
        "source_register.csv","field_mapping.csv","validation_log.csv","project_snapshot.csv","project_validation.csv","p6_projects_demo.csv",
        "p6_progress_demo.csv","erp_cost_demo.csv","erp_ar_invoices_demo.csv","commercial_contracts_demo.csv","readiness_report.md",""]
    (output/"readiness_report.md").write_text("\n".join(lines),encoding="utf-8")
    print(json.dumps({"status":"generated_for_owner_review","output":str(output),"sources_read":len([item for item in source_register if item["SourceClass"]=="SyntheticDemo"]),
        "warnings":warnings,"errors":errors,"rows":{item["SourceFileID"]:item["RowCount"] for item in source_register},
        "project_snapshot_rows":snapshot_count,"project_review_checks":project_review_checks,
        "approval":"synthetic-only; mappings pending"},indent=2))
    return 0


def main():
    parser=argparse.ArgumentParser(description="Read configured synthetic CSV exports directly.")
    parser.add_argument("--project-root",required=True,type=Path)
    args=parser.parse_args()
    try:
        return run(args.project_root)
    except (OSError,KeyError,json.JSONDecodeError,csv.Error,IntakeError) as error:
        print(f"Intake stopped: {error}",file=sys.stderr)
        return 2


if __name__=="__main__":
    raise SystemExit(main())
