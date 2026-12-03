# Excel workbook and source-file audit

## Library workbooks reviewed

The approved `XPMOAI_30_Project_Demo_and_Registers.xlsx` (Library version 3) was read as extracted workbook text. It describes a 10-tab synthetic portfolio: 30 demo projects, 90 invoices, 60 risks, 60 mitigation actions, 45 decision requests, 45 synthetic approval events, 15 decision actions and monthly EVM illustrations. Its own instructions state project identifiers are not verified, EVM monthly data are illustrative, synthetic records must not enter production, and the data date is 2026-11-19. This is suitable only for isolated demo/shape review, not a P6 source or calculation benchmark.

The approved `Supply_Chain_Integrated_Pilot_V2.xlsx` was read as extracted workbook text. It has 21 tabs covering a dashboard, controls, projects, organizations, materials, manufacturer/supplier order flow, contractor POs, demand, capacity, cash forecast, decisions/RACI, data dictionary, stock ledger, delivery batches, shared allocation, and a V2 dashboard/guide. Its notes describe 10 demo projects, 300 material records, 50 sales orders, 100 contractor PO lines, 50 upstream orders, day-number dates from 2027-01-01, fixed formula ranges, and illustrative cash excluding tax/FX/financing. The original dashboard shows an 83-line shortage scenario; the separate shared-stock V2 scenario shows 76. The workbook notes that V2 is a separate scenario and the original dashboard remains unchanged.

## Local copies, integrity and workbook package audit

Both approved workbooks are now present in the V2 reference folder and also in the xpmoai-app2 root. The root and reference copy of each workbook have matching SHA-256 hashes. Verification details, file sizes and local modification timestamps are recorded in documentation/excel/WORKBOOK_COPY_VERIFICATION.csv. The V2 reference folder is the audit input location.

- XPMOAI_30_Project_Demo_and_Registers.xlsx: 45,770 bytes; 10 sheets; 0 formula cells; no charts, tables, defined names, external links, query tables, connections, pivots or macros found. It is a static synthetic demo workbook.
- Supply_Chain_Integrated_Pilot_V2.xlsx: 104,181 bytes; 21 sheets; 4,522 formula cells; 2 charts; 2 data-validation rules; 3 conditional-formatting blocks; no tables, defined names, external links, query tables, connections, pivots or macros found.
- All 4,522 formula cells had cached results and none had a cached Excel error value. This was a package-level check; the workbook was not recalculated in Excel, and formula business logic was not reconciled to actual project or ERP data.
- The supply-chain workbook uses fixed row ranges across its synthetic examples. Extending its data beyond those ranges may not extend all formulas or chart references automatically. Its cash forecast still excludes tax, FX and financing as stated in the workbook notes.
- Formula-cell details are in documentation/excel/WORKBOOK_FORMULA_INVENTORY.csv; sheet structure and feature counts are in documentation/excel/WORKBOOK_SHEET_INVENTORY.csv.

The OOXML ZIP packages and worksheet XML were parsed directly. ExcelJS could not read these files because their workbook XML uses a prefixed namespace form unsupported by the installed ExcelJS reader; this is a reader compatibility limitation, not evidence that the workbooks are corrupt. A Microsoft Excel open/recalculate check was not performed. The package inventory did not show external data connections or Power Query parts. The chart parts use an OOXML drawings/charts path and were counted from the package contents.
## Local repository workbooks

- `Resources Export from EPPM.xlsx`: 7 sheets of assignment/resource codes, UDFs, curves, units and role codes; no formulas or external links were reported by the reader. It is metadata, not a complete P6 activity/project export.
- `XPMO_Typical_WBS_ActivityCodes_v1 (1).xlsx`: 7 sheets with WBS/activity-code reference and templates; no formulas/external links reported by the reader.
- `ZA1040-Copy_Confirmed_Code_Injection_Manifest_v1.xlsx`: 5 sheets; 53,200 discipline rows and 35,070 phase rows. Project-level data; not copied.
- `ZA1040-Copy_Master_Activity_Code_Audit_v3.xlsx`: 8 sheets; 66,401 activity rows and 8,670 WBS records across 34 projects. Project-level data; not copied.
- `TB-EW-BL_P2-10 Resources'.xlsx` and `UAE-DH-76-001-AI Resources1.xlsx` could not be read by the local ExcelJS reader; no repair or refresh was attempted.
- `_docs/XPMO_AI_Error_Wiki.xlsx`: 1 error-wiki sheet; not copied.

The local workbook files were excluded from `app/` because they contain or may contain project data. The EPPM scheme, output/report folders, pipeline inputs, and enterprise-library data were not copied pending classification.

## Missing source inputs

No actual P6 project/activity/baseline export, ERP actual cost/invoice/cash export, Central Reporting workbook, invoicing workbook, cash-flow workbook, or Power BI PBIX/PBIT was found in the inspected local workbook list. No database was queried. Required source files and owners are listed in `data/SOURCE_FILE_SPECIFICATION.md`.

## Observed source headers (structure only)

The local EPPM resource-code workbook exposes fields including `ASSIGNMENTCODETYPE_NAME/ASSIGNMENTCODE_VALUE`, `ASSIGNMENTCODE_DESC`, `ASSIGNMENTCODETYPE_LENGTH`, `ASSIGNMENTCODETYPE_IS_SECURE`, `ASSIGNMENTCODE_ASSIGNMENTCODETYPE_NAME`, `ASSIGNMENTCODE_PARENT_CODE_VALUE`, `RSRCCODETYPE_NAME/RSRCCODE_VALUE`, `RSRCCODE_DESC`, `RSRCCODETYPE_LENGTH`, `RSRCCODETYPE_IS_SECURE`, `RSRCCODE_RSRCCODETYPE_NAME`, `RSRCCODE_PARENT_CODE_VALUE`, `UDF_TYPE_LABEL`, `LOGICAL_DATA_TYPE`, `unit_abbrev`, and `unit_name`. The code/curve/reference workbook includes fields for WBS/activity keywords, P6 code definitions, classification output and evidence. These are observed workbook headers, not approved canonical mappings or actual project transaction data.

The synthetic 30-project workbook's visible tabs include `START HERE`, `Projects`, `Invoices`, `Risks`, `Mitigations`, `Decisions`, `Approvals`, `Decision Actions`, `Monthly EVM`, and `Demo Summary`. The supply-chain pilot tabs include `Dashboard`, `Read me`, `Controls`, `Projects`, `Organizations`, `Materials`, `Manufacturer`, `Supplier orders`, `Contractor PO`, `Demand`, `Capacity`, `Cash forecast`, `Decisions`, `RACI`, `Data dictionary`, `V2 Controls`, `Stock ledger`, `Delivery batches`, `Shared allocation`, `V2 Dashboard`, and `V2 Guide`. No field map was approved from these synthetic demo schemas.
