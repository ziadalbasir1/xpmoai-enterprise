# XPMOAI Enterprise Work Summary and Next Steps

**Prepared:** 1 December 2026  
**Local work area:** `C:\Projects\xpmoai-app2\xpmoai-enterprise`  
**Status:** Local code and a standalone review preview are prepared. The copied authenticated application has not been started.

## 1. Agreed objective and boundaries

The objective is to extend XPMOAI with the commercial and finance pages needed to manage project data and support detailed management reporting, including invoices, IPCs, retention, claims, cash flow, payables, treasury, closeout, contracts, budgets and tenders.

The work is additive in the independent local enterprise folder. The stable XPMOAI application, production website, Primavera P6 database, Bridge configuration, existing ports and live data were not changed. No GitHub commit, push, merge, Power BI publication or production deployment was made. Values absent from the supplied demo sources are not invented.

## 2. Work completed so far

### Enterprise data and preview foundation

- The enterprise work area contains the copied application, documentation, data-engine and exported-file demo, Excel and Power BI design folders, sample data and scripts.
- The standalone Data Control Center preview can be opened without starting the copied Next.js application. It is a local browser preview and does not connect to P6, ERP, a database or Power BI.
- Its source-intake workflow stages local CSV files, validates headers, joins only through explicit project-ID mappings, and displays project snapshots and review items. The mapping and sample records remain synthetic and unapproved.

### Commercial and finance page code

The copied application now has additional guarded pages for:

- Contract Controls
- IPC & Certification
- Retention & Advances
- Claims & Variations
- Cash Flow & Receivables
- Procurement & Payables
- Bank & Guarantees
- Closeout & DLP
- Budgets & Tenders

The existing Invoicing Register remains a separate page. The added pages use the XPMOAI dark-green and gold styling and are placed under the Commercial & Finance menu group. IPC is included in the page registry and navigation.

### Manual register entry layer

- A shared field schema defines the business fields for each register.
- A new authenticated API route serves and saves finance register records. Access is limited to reviewer/admin roles and project IDs from the synthetic demo portfolio.
- Each new entry records the project, record ID, reporting date, data date, evidence reference, creator, creation time and `MANUAL` source label.
- Records are append-only in this review version. A correction uses a new version ID, keeping the earlier entry visible.
- The register store is a separate local JSON file under the copied app's `tmp` directory. It is separate from the existing invoice store and P6.
- Pages show entered records and simple summaries. Amounts are not added across multiple currencies. These summaries are not approved financial calculations.

### Standalone review preview

The static preview now includes a **Commercial & Finance** section with tabs for Invoicing & AR and all nine additional pages. It includes project filters, dynamic record forms, searchable tables, entered-value summary cards and CSV export. The invoice preview can display due-date ageing buckets when due dates and outstanding balances are entered; that is an illustrative local calculation, not a validated financial rule.

The preview stores entries in the current browser where storage is available, with an in-session fallback. It has no sign-in or backend. Use synthetic or non-sensitive sample values only. Preview entries do not transfer into the copied app, Excel, P6 or Power BI. Each finance tab now also shows an entered-record chart; invoice, contract, IPC, retention, claims, cash flow, payables, treasury, closeout and budget values are charted by record and kept separate by currency. These are visualizations of entered values, not reconciled business measures.

### Documentation updated

- `documentation/reporting/FINANCIAL_COMMERCIAL_DASHBOARDS.md` records the report scope, required source data, calculation limits and Power BI report map.
- `documentation/DECISION_REGISTER.md` records the local page authorization and the rule against filling missing data with guesses.
- `README.md` describes the enterprise work area and the steps to open the preview.

## 3. How to review the nine workspace insight pages

1. Double-click `Open_Local_Review.cmd` in this folder. Keep the PowerShell window open.
2. The app runs at `http://127.0.0.1:3201` and opens a temporary local reviewer session in your browser. It uses synthetic finance examples and does not connect to P6, ERP, Bridge, or a database.
3. Review these routes directly: `/workspace/contracts`, `/workspace/ipc`, `/workspace/retention`, `/workspace/claims`, `/workspace/cashflow`, `/workspace/payables`, `/workspace/treasury`, `/workspace/closeout`, and `/workspace/budgets`.
4. Use the project filter and the page navigation to compare domains. Synthetic records are marked `DEMO`; entries you add are marked `MANUAL` and saved only in the local review store.
5. Press Ctrl+C in the PowerShell window to stop the app.

The exact page routes are the review target. They contain domain-specific insight cards, status distributions, charts and attention signals, followed by the source register.

## 4. How to review the standalone data-control preview

1. Open File Explorer and go to `C:\Projects\xpmoai-app2\xpmoai-enterprise`.
2. Double-click `Open_Enterprise_Preview.cmd`.
3. Select **Commercial & Finance** in the left menu.
4. Select each page tab. Use **Add record** to inspect the form, choose a synthetic demo project, and enter sample values if you want to see a populated table.
5. Use the project filter, search box and **Export this register to CSV** to review those interactions.

Do not enter confidential or production data. The preview is a visual and interaction review aid, not the authenticated XPMOAI application or a system of record.

## 5. Current blockers and limitations

The copied app now has a separate local review mode on port 3201, bound to loopback with a temporary reviewer session and synthetic finance data. It clears inherited P6, ERP, Bridge and database environment variables before startup. The previously reported critical/high risks still exist in other copied-app endpoints; use this launcher only for the requested local finance review and do not deploy the copied app.

`npm run typecheck` was run. It reports missing `pipeline` modules referenced by the copied `/api/export/corrected-xer` route; the module sources were excluded from this copy. The typecheck output showed no errors in the new insight component, finance page component, demo store or local-review route. Browser verification from the execution sandbox was blocked from reaching its own loopback server, so use `Open_Local_Review.cmd` on the laptop to open the actual routes.

Other unfinished work:

- The static preview's manual records do not sync with the app's JSON register store.
- There is no approved review/approval workflow, evidence-file upload, edit/delete workflow, or Excel import for these new registers.
- The current invoice demo lacks due dates, full tax/net/gross detail, receipt allocations and a reconciled bank ledger. Invoicing and AR ageing must be reconciled to an approved source before business use.
- Retention, claims, bank, payables, closeout and budget source exports have not been provided or mapped. Their dashboards will remain empty until data is entered or an approved source is connected.
- The Power BI reports are specified, but no semantic model, approved measures, PBIX, live connection or embed was created.

## 6. Recommended next steps

### Step 1 — Review the static preview

Review all ten tabs and confirm that the page names, fields, filters and table details cover the information you expect. Pay particular attention to invoices/AR ageing, IPC deductions, retention release, claim notices/EOT, cash forecasts, supplier payments, guarantees, closeout and tender scenarios.

### Step 2 — Confirm missing or changed fields

List any fields or dashboard measures to add or change. Confirm which source should own each measure: P6 export, ERP export, contract/IPC/claim register, bank/treasury file, or management input. Keep currency and reporting/data dates explicit.

### Step 3 — Prepare the safe app environment

Before starting the copied app, resolve the listed security findings in the copied enterprise version, establish an isolated test identity and database/storage, verify independent ports and TLS settings, and confirm server-side access controls for financial pages and APIs. Do not change stable XPMOAI or connect to production. Any security remediation must stay in the copied enterprise folder and be reviewed before startup.

### Step 4 — Connect approved exported data

For each source, document file names, columns, keys, reporting periods, currencies and approval status. Validate project and contract mappings, duplicates, missing values and dates. Keep P6 actual cost separate from ERP actual cost; keep invoice submitted, certified, paid and collected values distinct.

### Step 5 — Approve calculations and reconciliations

Define and reconcile invoice ageing, IPC net payable, retention held/released, advance recovery, claim exposure, cash forecasts, payable exposure, facility availability and tender scenarios against approved records. Keep missing data unavailable rather than treating it as zero.

### Step 6 — Test and review the authenticated pages

After the isolated environment and test data are approved, build and run the copied app locally. Check page authorization, project filters, entry validation, audit fields, calculations, responsive layout and regression against existing XPMOAI pages. Record actual test results; do not mark unrun checks as passed.

### Step 7 — Connect Power BI only after reconciliation

Create the approved semantic model and measures from validated exported data, reconcile its results to the source and workbook, then review local Power BI reports. No publication, embedding or production deployment is included in the current work.

## 7. Key file locations

- Static review launcher: `C:\Projects\xpmoai-app2\xpmoai-enterprise\Open_Enterprise_Preview.cmd`
- Static preview page: `C:\Projects\xpmoai-app2\xpmoai-enterprise\app\public\enterprise-preview\index.html`
- Preview template used when rebuilding preview data: `C:\Projects\xpmoai-app2\xpmoai-enterprise\app\public\enterprise-preview\index.template.html`
- Copied-app commercial/finance page: `C:\Projects\xpmoai-app2\xpmoai-enterprise\app\src\components\workspace\EnterpriseDomainWorkspace.tsx`
- Register schema: `C:\Projects\xpmoai-app2\xpmoai-enterprise\app\src\lib\financeRegisterSchema.ts`
- Register API: `C:\Projects\xpmoai-app2\xpmoai-enterprise\app\src\app\api\workspace\finance-registers\route.ts`
- Dashboard specification: `C:\Projects\xpmoai-app2\xpmoai-enterprise\documentation\reporting\FINANCIAL_COMMERCIAL_DASHBOARDS.md`

