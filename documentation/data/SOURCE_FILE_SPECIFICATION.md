# Source file specification — preliminary

## Source profiles

| Source | Expected format | Required profile fields | Initial owner proposal | Status |
|---|---|---|---|---|
| Primavera P6 | XLSX/CSV exports; XER only with approved parser | Source instance, EPS/project identifiers, data date, export date, sheet/table, header row, baseline and calendar context | Project Controls | Actual exports unavailable for this audit |
| ERP | XLSX/CSV exports | System instance, company, project/contract mapping, accounting period, posting date, source currency, export date, transaction grain | Finance | No ERP export inspected |
| Commercial | XLSX/CSV | Contract, BOQ/IPC/claim/variation IDs, approval state, currency, reporting date | Commercial | Source files unavailable |
| Management | XLSX/CSV/manual approved register | Scenario/version, owner, approval, effective date, assumptions | Management | Source files unavailable |

## Folder rules

Use `source-files/p6`, `source-files/erp`, `source-files/commercial`, `source-files/management`, and `source-files/archive`. Keep originals read-only. No macros, external links or refresh actions during intake. File names and folder paths are configurable, not hard-coded to a user's machine.

For each file record `SourceFileID`, original filename, source instance, source type, company/project scope, period, data date, extraction timestamp, file hash, format, row count, source version, import status, validation status, reviewer and approval. Distinguish mandatory, optional, not applicable, missing, invalid, duplicate, superseded and approved.

## Snapshot and transaction rules

Classify each source as full snapshot, incremental transaction, or manual input before loading. A full snapshot replaces only its matching source instance/scope/period after approval; it does not append and double-count prior rows. Transactions are uniquely keyed and deduplicated. Preserve superseded inputs and history.

## Required checks

Confirm required columns/types, unique IDs, company/project/entity mapping, reporting period, data date, currency/FX, approved contract/budget, invoice and payable balance logic, P6 baseline and activity relationships, allocation totals, and source integrity. Critical errors prevent approval of affected outputs.

## Current gaps

No real P6 project/activity export or ERP financial export was provided locally. A local EPPM resource-code workbook exists but is not a complete project export. The synthetic workbooks reviewed through Library are not valid source exports and must never be loaded as real data.
