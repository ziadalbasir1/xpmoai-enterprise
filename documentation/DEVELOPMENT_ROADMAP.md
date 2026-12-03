# Development roadmap and gates

## Current gate: owner review of local exported-file intake

| Phase | Status | Evidence / remaining work |
|---|---|---|
| 0 — read-only baseline | Partial | Git, stack, page/API inventory and critical static security observations documented. Full API, visual and calculation audit remains open. |
| 1 — isolated copy | Partial | App snapshot and sanitized template created, hashes verified. Latest reference workbook copies are present and hash-verified. Isolated DB and port availability are unverified; no app smoke test. |
| 2 — source/workbook/Admin/security audit | Partial | Local workbook package, sheet and formula inventory completed; no Excel recalculation or business reconciliation. Security findings documented; comprehensive endpoint/Admin review remains open. |
| 3 — proposed data/security design | Substantially prepared; open blockers | Preliminary architecture, 489-field dictionary, mappings, source-of-truth and security matrices are prepared. Full API authorization audit, Excel recalculation/business validation, complete secret scan and GitHub repository creation remain open. |
| 4 — synthetic file-intake prototype | CSV intake complete; snapshot and review checks added; Power Query setup package prepared | A separate CSV intake reads five synthetic P6/ERP/commercial export-shaped files directly and emits normalized source files, a 30-project snapshot, 240 project-level checks, source register, mappings, validation log and readiness report. The report flags 60 review checks: 30 pending mapping approvals and 30 P6 snapshot/progress cutoff mismatches. An Excel starter workbook and seven Power Query M queries describe folder-based refresh. The queries still need one-time setup in Excel and are not embedded or connected in the starter workbook. No live sources, database writes, application changes or external calls. See `data-engine/exported-file-output/readiness_report.md` and `excel/power-query/`. |

The direct-file demo is synthetic and does not satisfy the full proposed Phase 4 scope or acceptance criteria. Real sanitized exports and owner-approved mappings are not available; no production or live data use is authorized.

## Owner-authorized additive XPMOAI page work — 2026-12-01

The owner has now directed local work to keep the existing XPMOAI application and add the financial/commercial pages. The copied application's WorkspaceShell and server page-guard patterns are being reused. Local route/page prototypes were added for Contract Controls, Retention & Advances, Claims & Variations, Cash Flow & Receivables, Procurement & Payables, Bank & Guarantees, Closeout & DLP, and Budgets & Tenders. The existing Invoicing Register, Project/Portfolio dashboards, risks, decisions, central reporting and supply-chain pages remain in place.

This does not mean the new measures are populated or reconciled. The available invoice demo lacks tax/gross-net, due dates, IPC deductions, retention, advance recovery and receipt allocations; the current package has no claims, cash/bank, contract, supplier-payable, guarantee, closeout or tender register. Added pages expose required measures and input fields as unavailable until the approved source records exist. The full target report list is documented in `reporting/FINANCIAL_COMMERCIAL_DASHBOARDS.md`.

The copied Next.js runtime remains stopped: there is no isolated test database/test identity, and critical copied-source security findings remain. No build, browser review, API test, Power BI Desktop report, PBIX, embed, publication, merge or deployment was performed in this page-authoring step.
## Remaining Phase 4 scope

Continue toward a local, file-based Excel/Power Query staging and validation engine for a small source set: sanitized P6 schedule/progress export, ERP actual-cost and invoice exports, approved contract/commercial inputs, and the already approved synthetic demo registers. The source register, mapping tables, validation log, 30-project synthetic snapshot and readiness report now exist. Remaining work includes loading the native queries in Excel, validating query refresh, obtaining real sanitized exports, resolving the P6 summary/progress discrepancy, confirming approved mappings, and reconciling a controlled sample to source totals. No database writes or live connectors. Keep XPMOAI pages unchanged in this phase.

### Proposed acceptance criteria

- Source folders and filenames are configurable and documented for a non-coder.
- Raw source rows are preserved; no silent corrections or refresh of external links.
- Project identity, currency, period/data date and duplicate checks block invalid approval.
- Every mapping is marked verified, proposed, manual, calculated, unavailable or clarification required.
- A single approved sample dataset reconciles to source totals and is repeatable from a clean copy.
- No external network/API calls, credentials, production files, P6/ERP database access, or Power BI publishing.
- User accepts validation results and operating instructions before Phase 5.

**Dependencies:** sanitized sample P6/ERP exports, approval of field mappings, and validation of the M queries in Excel. Excel desktop is present on this laptop. The current starter package is only a setup aid; native query connection behavior has not been verified in Excel. No new purchase is proposed.

## Later phases

Phase 5 calculations and independent reconciliation; Phase 6 local Power BI model/reports; Phase 7 approved additions to the copied XPMOAI app; Phase 8 functional/security/visual acceptance; Phase 9 a separate deployment decision. Each needs separate scope approval. Deployment remains unauthorized.


