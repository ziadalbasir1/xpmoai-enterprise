# XEDS V1.0 — preliminary file-based architecture

## Proposed flow

Approved P6 XLSX/CSV/XER exports + ERP XLSX/CSV exports + approved commercial/management inputs → local controlled source folders → Power Query staging → approved field/entity mappings → validation and reconciliation → normalized subject tables → approved Excel/Power BI outputs.

No direct ERP API/database connector, no new direct P6 connection for Excel, and no Bridge activation. Existing Bridge code is retained only as unactivated source reference. App persistence or a new database is deferred until a proven requirement and approval.

## Grain and history

Use shared domain tables across projects. Dimensions represent governed entities; facts represent transactions, periodic measurements, or snapshots. Keep transaction grain distinct from invoice/payment/receipt header and allocation grain. Preserve source records and amounts; add `SourceSystem`, `SourceFile`, `SourceRecordID`, `ExtractedAt`, `ReportingDate`, and `DataDate` as applicable. Separate transaction, posting, approval, extraction and effective dates.

Null is not zero. Keep ISO currency, source amount, FX rate/source/date, and reporting amount as separate fields. Preserve leading zeros in IDs. Period flows are not cumulative balances. Historical snapshots are immutable and versioned; do not sum snapshots over time.

## Initial subject areas

Governance/source register; company/project/EPS/WBS/cost-code/date/currency dimensions; P6 activity/relationship/resource assignment/baseline/progress facts; contract/BOQ/IPC/invoice/claim/retention facts; ERP cost/receipt/payment/allocation/bank facts; procurement order/delivery/subcontract/payable facts; risk/decision/tender/scenario/closeout facts; and approved allocation bridges.

The logical list is a candidate model, not a mandate to make every entity a worksheet. Start with the minimum source set and use connection-only queries/Data Model when scale requires it.

## Approval and traceability

Each import has a source profile, file hash, period, source instance, company, selected report date, row count and status. Validation errors block affected datasets; warnings remain visible. Never silently repair records. Approval is explicit and auditable. Raw, mapped, calculated and approved layers remain distinguishable.

See `XPMOAI_Master_Data_Dictionary_V1.xlsx`, `SOURCE_OF_TRUTH_MATRIX.xlsx`, `SOURCE_FILE_SPECIFICATION.md` and `DATA_MAPPING_STANDARD.md`.
