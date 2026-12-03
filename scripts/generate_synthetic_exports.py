#!/usr/bin/env python3
"""Create explicitly synthetic P6/ERP-shaped CSV examples from the demo workbook."""
import argparse
import csv
import json
import sys
from calendar import monthrange
from datetime import date
from pathlib import Path

from run_synthetic_prototype import read_book

DATA_DATE = "2026-11-19"


def write_csv(path, columns, rows):
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8-sig") as stream:
        writer = csv.DictWriter(stream, fieldnames=columns, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(rows)


def records(book, sheet):
    return book["sheets"].get(sheet, {}).get("records", [])


def build(root):
    root = root.resolve()
    workbook = root / "excel" / "reference" / "XPMOAI_30_Project_Demo_and_Registers.xlsx"
    if not workbook.is_file():
        raise FileNotFoundError(f"Required synthetic workbook is missing: {workbook}")
    book = read_book(workbook)
    project_values = {}
    p6_projects = []
    mapping = []
    contracts = []
    for index, record in enumerate(records(book, "Projects"), 1):
        values = record["values"]
        demo_id = str(values.get("Demo Project ID") or "").strip()
        if not demo_id:
            continue
        project_values[demo_id] = values
        erp_id = "ERP-" + demo_id
        p6_projects.append({
            "SourceSystem": "P6_SYNTHETIC_DEMO", "SourceFile": "p6_project_export.csv",
            "SourceRecordID": f"P6PROJECT-{index:03d}", "SourceProjectID": demo_id,
            "ProjectName": values.get("Project Name", ""),
            "P6ProjectObjectID": values.get("Actual P6 Project ID", ""),
            "EPSID": values.get("Actual EPS ID", ""), "ProjectStatus": "DEMO ONLY",
            "ProjectCurrency": values.get("Currency", ""), "DataDate": values.get("Data Date", DATA_DATE),
            "ReportingDate": values.get("Data Date", DATA_DATE), "BAC": values.get("BAC", ""),
            "PV": values.get("PV", ""), "EV": values.get("EV", ""), "ActualCostP6": values.get("AC", ""),
            "DataOrigin": "Synthetic demo workbook; not a P6 export"})
        mapping.extend([
            {"SourceSystem":"P6_SYNTHETIC_DEMO","SourceProjectID":demo_id,"CanonicalProjectID":demo_id,
             "MappingStatus":"Proposed","OwnerApproval":"Pending","MappingBasis":"Synthetic demo ID only",
             "DataOrigin":"Synthetic; not approved for live use"},
            {"SourceSystem":"ERP_SYNTHETIC_DEMO","SourceProjectID":erp_id,"CanonicalProjectID":demo_id,
             "MappingStatus":"Proposed","OwnerApproval":"Pending","MappingBasis":"Explicit synthetic mapping row; no name matching",
             "DataOrigin":"Synthetic; not approved for live use"}])
        bac = int(float(values.get("BAC") or 0))
        original_contract = round(bac * 1.15, 2)
        approved_variations = round(bac * 0.05, 2)
        contracts.append({
            "SourceSystem":"COMMERCIAL_SYNTHETIC_DEMO","SourceRecordID":f"COMREC-{index:03d}",
            "ContractID":f"CON-DEMO-{index:03d}","SourceProjectID":"COM-"+demo_id,
            "ContractNumber":f"DEMO-CON-{index:03d}","ClientID":f"CLIENT-DEMO-{((index-1)%5)+1:02d}",
            "ContractType":"Synthetic demonstration contract","OriginalContractValue":f"{original_contract:.2f}",
            "ApprovedVariationValue":f"{approved_variations:.2f}",
            "RevisedContractValue":f"{original_contract+approved_variations:.2f}",
            "AdvancePaymentPercent":"","AdvancePaymentValue":"","RetentionPercent":"","RetentionLimit":"",
            "PaymentTermsDays":"","PerformanceBondPercent":"","DefectsLiabilityMonths":"",
            "ContractStartDate":"2026-01-01","ContractFinishDate":"2027-12-31","ApprovedEOTDays":"",
            "RevisedContractFinishDate":"2027-12-31","ContractStatus":"DEMO ONLY",
            "CurrencyCode":values.get("Currency", "SAR"),"ReportingDate":DATA_DATE,
            "DataOrigin":"Illustrative synthetic values derived from demo BAC; not sourced from a contract"})
        mapping.append({"SourceSystem":"COMMERCIAL_SYNTHETIC_DEMO","SourceProjectID":"COM-"+demo_id,
            "CanonicalProjectID":demo_id,"MappingStatus":"Proposed","OwnerApproval":"Pending",
            "MappingBasis":"Explicit synthetic mapping row; no name matching",
            "DataOrigin":"Synthetic; not approved for live use"})

    progress = []
    for record in records(book, "Monthly EVM"):
        values = record["values"]
        project_id = str(values.get("Project ID") or "").strip()
        period = str(values.get("Month") or "").strip()
        if project_id not in project_values or len(period) != 7:
            continue
        year, month = map(int, period.split("-"))
        period_end = date(year, month, monthrange(year, month)[1])
        if period_end.isoformat() > DATA_DATE:
            continue
        project = project_values[project_id]
        progress.append({
            "SourceSystem":"P6_SYNTHETIC_DEMO","SourceFile":"p6_monthly_progress_export.csv",
            "SourceRecordID":f"P6PROGRESS-{project_id}-{period}","SourceProjectID":project_id,
            "PeriodStartDate":f"{period}-01","PeriodEndDate":period_end.isoformat(),"DataDate":DATA_DATE,
            "ReportingDate":period_end.isoformat(),"PlannedValue":values.get("PV Cumulative", ""),
            "EarnedValue":values.get("EV Cumulative", ""),"ActualCostP6":values.get("AC Cumulative", ""),
            "BudgetAtCompletion":project.get("BAC", ""),"CurrencyCode":project.get("Currency", ""),
            "DataOrigin":"Synthetic cumulative demo value"})

    costs = []
    for index, (project_id, project) in enumerate(project_values.items(), 1):
        p6_ac = int(float(project.get("AC") or 0))
        # Deterministic small variance is synthetic and exists only to exercise separate-source intake.
        adjustment_pct = ((index % 5) - 2) / 100
        costs.append({
            "SourceSystem":"ERP_SYNTHETIC_DEMO","TransactionID":f"ERPCOST-{index:03d}",
            "SourceProjectID":"ERP-"+project_id,"TransactionDate":"2026-11-15","PostingDate":"2026-11-16",
            "AccountingPeriod":"2026-11","DocumentNumber":f"DEMO-JV-{index:03d}",
            "TransactionType":"Actual cost","CostCategory":"Synthetic project cost example",
            "ActualCostAmount":f"{p6_ac*(1+adjustment_pct):.2f}","AccruedCostAmount":"","TaxAmount":"",
            "CurrencyCode":project.get("Currency", "SAR"),"ExchangeRate":"","BaseCurrencyAmount":"",
            "DataOrigin":"Illustrative synthetic ERP value; not sourced from ERP"})

    invoices = []
    for record in records(book, "Invoices"):
        values = record["values"]
        project_id = str(values.get("Project ID") or "").strip()
        if project_id not in project_values:
            continue
        project = project_values[project_id]
        invoices.append({
            "SourceSystem":"ERP_SYNTHETIC_DEMO","InvoiceID":values.get("Invoice ID", ""),
            "SourceProjectID":"ERP-"+project_id,"ContractID":"","IPCNumber":"",
            "InvoiceNumber":values.get("Invoice ID", ""),"InvoiceDate":values.get("Invoice Date", ""),"DueDate":"",
            "InvoiceNetAmount":values.get("Invoice Amount", ""),"CertifiedAmount":values.get("Certified Amount", ""),
            "PaidAmount":values.get("Paid Amount", ""),"OutstandingAmount":values.get("Outstanding", ""),
            "InvoiceStatus":values.get("Status", ""),"CurrencyCode":project.get("Currency", "SAR"),
            "DataOrigin":"Synthetic demo invoice register; tax/net basis not verified"})

    base = root / "sample-data" / "exported-files"
    write_csv(base/"p6"/"p6_project_export.csv",
        ["SourceSystem","SourceFile","SourceRecordID","SourceProjectID","ProjectName","P6ProjectObjectID","EPSID","ProjectStatus","ProjectCurrency","DataDate","ReportingDate","BAC","PV","EV","ActualCostP6","DataOrigin"],p6_projects)
    write_csv(base/"p6"/"p6_monthly_progress_export.csv",
        ["SourceSystem","SourceFile","SourceRecordID","SourceProjectID","PeriodStartDate","PeriodEndDate","DataDate","ReportingDate","PlannedValue","EarnedValue","ActualCostP6","BudgetAtCompletion","CurrencyCode","DataOrigin"],progress)
    write_csv(base/"erp"/"erp_actual_cost_export.csv",
        ["SourceSystem","TransactionID","SourceProjectID","TransactionDate","PostingDate","AccountingPeriod","DocumentNumber","TransactionType","CostCategory","ActualCostAmount","AccruedCostAmount","TaxAmount","CurrencyCode","ExchangeRate","BaseCurrencyAmount","DataOrigin"],costs)
    write_csv(base/"erp"/"erp_ar_invoice_export.csv",
        ["SourceSystem","InvoiceID","SourceProjectID","ContractID","IPCNumber","InvoiceNumber","InvoiceDate","DueDate","InvoiceNetAmount","CertifiedAmount","PaidAmount","OutstandingAmount","InvoiceStatus","CurrencyCode","DataOrigin"],invoices)
    write_csv(base/"commercial"/"commercial_contract_export.csv",
        ["SourceSystem","SourceRecordID","ContractID","SourceProjectID","ContractNumber","ClientID","ContractType",
         "OriginalContractValue","ApprovedVariationValue","RevisedContractValue","AdvancePaymentPercent","AdvancePaymentValue",
         "RetentionPercent","RetentionLimit","PaymentTermsDays","PerformanceBondPercent","DefectsLiabilityMonths",
         "ContractStartDate","ContractFinishDate","ApprovedEOTDays","RevisedContractFinishDate","ContractStatus",
         "CurrencyCode","ReportingDate","DataOrigin"],contracts)
    write_csv(base/"project_id_mapping.csv",
        ["SourceSystem","SourceProjectID","CanonicalProjectID","MappingStatus","OwnerApproval","MappingBasis","DataOrigin"],mapping)
    return {"p6_projects":len(p6_projects),"p6_progress_periods":len(progress),"erp_cost_transactions":len(costs),
            "erp_ar_invoices":len(invoices),"commercial_contracts":len(contracts),"synthetic_id_mappings":len(mapping)}


def main():
    parser=argparse.ArgumentParser(description="Generate synthetic CSV exports from the demo workbook.")
    parser.add_argument("--project-root",required=True,type=Path)
    try:
        result=build(parser.parse_args().project_root)
        print(json.dumps({"status":"synthetic_exports_created","folder":"sample-data/exported-files",**result},indent=2))
        return 0
    except (OSError,ValueError,KeyError) as error:
        print(f"Generation stopped: {error}",file=sys.stderr)
        return 2


if __name__=="__main__":
    raise SystemExit(main())
