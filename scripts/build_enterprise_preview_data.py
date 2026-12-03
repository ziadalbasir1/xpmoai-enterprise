from __future__ import annotations

import csv
import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
OUTPUT_ROOT = ROOT / "data-engine" / "exported-file-output"
PUBLIC_ROOT = ROOT / "app" / "public" / "enterprise-preview"


def read_csv(path: Path) -> list[dict[str, str]]:
    with path.open("r", encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def number(value: str) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return 0.0


def main() -> None:
    projects = read_csv(OUTPUT_ROOT / "project_snapshot.csv")
    checks = read_csv(OUTPUT_ROOT / "project_validation.csv")
    sources = read_csv(OUTPUT_ROOT / "source_register.csv")
    log = read_csv(OUTPUT_ROOT / "validation_log.csv")
    exceptions = read_csv(OUTPUT_ROOT / "project_validation.csv")

    mapped = []
    for row in projects:
        mapped.append({
            "id": row["CanonicalProjectID"],
            "name": row["ProjectName"],
            "p6SourceId": row["P6SourceProjectID"],
            "erpSourceId": row["ERPSourceProjectID"],
            "commercialSourceId": row["CommercialSourceProjectID"],
            "p6Mapping": row["P6MappingStatus"],
            "p6Approval": row["P6OwnerApproval"],
            "erpMapping": row["ERPMappingStatus"],
            "erpApproval": row["ERPOwnerApproval"],
            "commercialMapping": row["CommercialMappingStatus"],
            "commercialApproval": row["CommercialOwnerApproval"],
            "dataDate": row["P6DataDate"],
            "progressDate": row["LatestProgressPeriodEndDate"],
            "alignment": row["P6SnapshotProgressAlignment"],
            "currency": row["P6Currency"],
            "bac": number(row["P6BAC"]),
            "pv": number(row["P6PV"]),
            "ev": number(row["P6EV"]),
            "p6Actual": number(row["P6ActualCost"]),
            "erpCurrency": row["ERPCostCurrency"],
            "erpActual": number(row["ERPActualCostTotal"]),
            "invoiceCurrency": row["InvoiceCurrency"],
            "invoiceTotal": number(row["InvoiceNetTotal"]),
            "invoiceCertified": number(row["InvoiceCertifiedTotal"]),
            "invoicePaid": number(row["InvoicePaidTotal"]),
            "invoiceOutstanding": number(row["InvoiceOutstandingTotal"]),
            "contractCurrency": row["CommercialCurrency"],
            "contractValue": number(row["RevisedContractValueTotal"]),
            "sources": row["SourceGroupsPresent"],
        })

    review_mapping = sum(
        1 for row in checks
        if row["RuleCode"] == "PROJECT_MAPPING_APPROVAL" and row["Status"] == "REVIEW_REQUIRED"
    )
    review_cutoff = sum(
        1 for row in checks
        if row["RuleCode"] == "P6_SNAPSHOT_PROGRESS_ALIGNMENT" and row["Status"] == "REVIEW_REQUIRED"
    )
    source_warnings = sum(1 for row in log if row.get("Severity", "").upper() == "WARNING")
    source_errors = sum(1 for row in log if row.get("Severity", "").upper() == "ERROR")
    check_errors = sum(1 for row in checks if row["Severity"] == "ERROR" and row["Status"] != "PASS")

    payload = {
        "generatedAt": "2026-12-01",
        "classification": "Synthetic local preview — not live or approved for production",
        "summary": {
            "projects": len(mapped),
            "sources": len(sources),
            "sourceRows": sum(int(row.get("RowCount") or 0) for row in sources),
            "mappingReview": review_mapping,
            "cutoffReview": review_cutoff,
            "reviewTotal": review_mapping + review_cutoff,
            "sourceWarnings": source_warnings,
            "sourceErrors": source_errors,
            "checkErrors": check_errors,
        },
        "sources": [
            {
                "domain": row["Domain"],
                "file": row["Filename"],
                "rows": int(row.get("RowCount") or 0),
                "approval": row["ApprovalStatus"],
                "sha256": row["SHA256"],
            }
            for row in sources
        ],
        "exceptions": [
            {
                "projectId": row["CanonicalProjectID"],
                "rule": row["RuleCode"],
                "severity": row["Severity"],
                "status": row["Status"],
                "evidence": row["Evidence"],
                "message": row["Message"],
            }
            for row in exceptions
            if row["Status"] != "PASS"
        ],
        "projects": mapped,
    }

    PUBLIC_ROOT.mkdir(parents=True, exist_ok=True)
    serialized = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    data_output = PUBLIC_ROOT / "data.json"
    data_output.write_text(serialized, encoding="utf-8")

    template = (PUBLIC_ROOT / "index.template.html").read_text(encoding="utf-8")
    placeholder = "<!-- PREVIEW_DATA -->"
    if template.count(placeholder) != 1:
        raise ValueError("Preview template must contain exactly one PREVIEW_DATA placeholder.")
    embedded = f'<script id="preview-data" type="application/json">{serialized}</script>'
    final_html = template.replace(placeholder, embedded)
    output = PUBLIC_ROOT / "index.html"
    output.write_text(final_html, encoding="utf-8")
    print(f"Self-contained preview page written: {output}")


if __name__ == "__main__":
    main()
