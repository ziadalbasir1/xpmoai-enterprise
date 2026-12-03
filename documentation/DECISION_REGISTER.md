# Decision register

| ID | Decision | Basis | Status |
|---|---|---|---|
| D-001 | Place V2.0 at `C:\Projects\xpmoai-app2\xpmoai-enterprise` | Owner's latest direction on 2026-12-01 | Applied; explicitly overrides the earlier sibling-folder location rule. |
| D-002 | Treat V1.3 files and all 60 pre-existing worktree entries as protected | Master instruction and preservation requirement | Applied; no existing source file was edited. |
| D-003 | Copy current working-tree application code as the starting snapshot | Required to preserve current approved platform features; current tree is dirty | Applied with source commit and per-file hashes documented. Owner should verify the included local changes. |
| D-004 | Exclude operational credentials, live P6 config, uploads, P6/ERP and project workbooks, and DB-mutating scripts | Security and data-perimeter rules | Applied. |
| D-005 | Do not run V2.0 until test DB, credentials, ports and TLS/auth findings are resolved | Fail-closed isolation requirement | Applied. |
| D-006 | Do not create/push a GitHub repository or deploy | Privacy/access not verified; no deploy authorization | Applied. |
| D-007 | Leave TLS bypass, debug route and email-based admin promotion unchanged pending approval | Stable-platform no-fix boundary | Applied; reported as critical/high risks. |
| D-008 | Add local financial/commercial workspace pages to the copied XPMOAI shell while preserving existing pages and visual identity | Owner instruction on 2026-12-01: “XPMOAI as it is now plus the extra pages” | Authorized for local code only; no stable V1.3 edit, runtime start, database connection, Power BI publication, merge or deployment. New page routes use the copied page-access guard. |
| D-009 | Do not populate unsupported retention, claims, cash, contract, bank, payable, closeout or tender measures from the current invoice demo | Current workbook/export inventory; missing source fields documented in `FINANCIAL_COMMERCIAL_DASHBOARDS.md` | Applied; new pages identify required records and show unavailable values rather than fabricate them. |
| D-010 | Provide reviewer/admin-only append-only manual registers for commercial and finance domains, with synthetic-project scope, reporting/data dates and evidence references | Owner's “good proceed” direction and need to manage data locally while source mappings are prepared | Implemented in copied code; JSON store is separate from P6 and invoice demo; no Excel/Power BI synchronization or approval workflow is claimed. |

