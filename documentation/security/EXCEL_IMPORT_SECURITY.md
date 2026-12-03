# Excel and file-import security requirements

No import-security test was executed. Treat all XLSX/CSV/XER files as untrusted and retain originals read-only.

- Allowlist formats and enforce file size, row/column, archive expansion and content limits.
- Reject path traversal, unexpected filenames, duplicate/substituted files, malformed content, external relationships, macros/active content and unauthorized company/project scope.
- Never execute macros/scripts or refresh untrusted external links/Power Query during intake.
- Validate required columns, types, periods, data dates, IDs, currencies, formulas and allocations. Formula errors and invalid IDs block dataset approval.
- Escape spreadsheet/CSV formula-leading values on export; do not treat workbook protection or hidden sheets as confidentiality.
- Log file hash, source, uploader, import approval, record counts, errors, reviewer and resulting dataset version.
- Restrict downloads separately from page access; exported workbooks do not inherit XPMOAI permissions.
- Validate file path, content type and authorization server-side for every file endpoint.
