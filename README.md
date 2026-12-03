# XPMOAI Enterprise V2.0 — local development area

This is the independent V2.0 work area at `C:\Projects\xpmoai-enterprise`. V1.3 remains the operational product. V2.0 must not connect to production or be deployed.

## Current status

- Master instruction: copied to `documentation/XPMOAI_MASTER_DEVELOPMENT_INSTRUCTIONS.md` and SHA-256 matched to the source.
- App snapshot provenance: copied from `C:\Projects\xpmoai-app2` at source commit `6ba4829eb979963171014786c672804eb1c0b90f`; the original working tree had 60 pre-existing status entries. The snapshot includes the approved V2.0 files and excludes source Git metadata, `.next` build cache, `node_modules`, `.env.local`, and generated cache files. The original folder remains untouched.
- GitHub: the separate private repository is `https://github.com/ziadalbasir1/xpmoai-enterprise`. Its private visibility and owner access were confirmed. The local `main` branch has sanitized baseline commit `04e4070`; the first push is still pending because this workspace could not reach GitHub. From this folder, run `git push -u origin main` in PowerShell when GitHub network access is available.
- Runtime: not started. No isolated database or available-port evidence has been established.
- Deployment: none.
- Reference workbooks: latest supplied copies are in `excel/reference`; root and reference copies match by SHA-256. Their package/formula inventory is documented under `documentation/excel/`.
- Synthetic prototype: completed locally from the two approved reference workbooks. It generated a source register, proposed field mappings, preserved raw workbook rows, a source-scoped 40-project snapshot, validation log, and readiness report under `data-engine/output/`.
- Direct-export demo: synthetic P6, ERP, and commercial CSV examples are under `sample-data/exported-files/`. The separate intake reads those CSVs and creates normalized outputs, a project snapshot, project-level checks and a readiness report under `data-engine/exported-file-output/`.
- Power Query starter: `outputs/20261201-power-query-intake/PowerQuery_Export_Intake_Starter.xlsx` contains the folder setting, one-time Excel setup guide, query catalog and M code. The seven `.pq` query files are under `excel/power-query/queries/`. Queries are not embedded or connected yet; the existing CSV intake runner works without this setup.
- Local app preview: `app/public/enterprise-preview/index.html` is a self-contained local Data Control Center. It opens directly in a browser without a local server and does not start the copied Next.js app, call its APIs, or connect to P6/ERP/DB/Power BI. Double-click `Open_Enterprise_Preview.cmd` to open it. The preview stages six CSV feeds, checks required headers, joins source rows only through the explicit project-ID mapping file, flags pending mappings and cutoff discrepancies, and refreshes the project table and report preview from the processed local dataset. Workspace backup/restore and demo-only review markings are stored in browser storage. Processing does not change source files or write to a database. Review markings are not approvals in a system of record.
- Power BI page: it renders local preview visuals from either the bundled synthetic snapshot or a processed CSV review set and documents the embed prerequisites. It is not connected to Power BI. No approved live export set, report/workspace identifiers, tenant sign-in configuration or embed service has been supplied. Do not place credentials or tokens in the static preview.
- XPMOAI extension pages: the copied application's existing WorkspaceShell now has additional guarded routes for Contract Controls, IPC & Certification, Retention & Advances, Claims & Variations, Cash Flow & Receivables, Procurement & Payables, Bank & Guarantees, Closeout & DLP, and Budgets & Tenders. Reviewer/admin users can enter append-only local manual records against synthetic project IDs, with reporting/data dates and evidence references. These records are kept in a separate local JSON store and are not synchronized to the existing invoice workbook, P6, or Power BI. The pages show entered records and simple same-currency summaries; formal calculation, review/approval, Excel synchronization and Power BI ingestion remain future work. The page set and field requirements are listed in `documentation/reporting/FINANCIAL_COMMERCIAL_DASHBOARDS.md`.
- Commercial & Finance review preview: open `Open_Enterprise_Preview.cmd`, choose **Commercial & Finance**, then select any of the nine page tabs. The browser-only review page demonstrates the form, project filter, entered-record charts, local register table, simple summaries and CSV export without starting the copied Next.js application. Do not enter confidential or production information. This is a UI review aid, not the authenticated application and not a system of record.

### Try the local app with the bundled CSV demo

1. Double-click `Open_Enterprise_Preview.cmd`.
2. In the app, choose **Source Intake** and click **Load exported-file folder**.
3. Select `xpmoai-enterprise\sample-data\exported-files` in the folder picker.
4. Click **Process staged CSV set**. The app updates the local project table and both portfolio and project report previews.
5. Review **Validation & Mapping** for items that remain pending. The sample mappings are synthetic and pending; they are not real approvals.

For any future real exports, use only files approved for this local review. Confirm their headers and mappings; do not put confidential exports in the repository's sample-data folder.
- Prototype status: reference-only; not approved for live reporting or production. The 4,522 supply-chain formula results are cached values; Excel recalculation and business reconciliation remain outstanding. No live P6/ERP exports were supplied, and the two project ID namespaces remain separate.
- Approval gate: review the execution report and prototype outputs before any broader Phase 4 scope, app startup, security remediation, GitHub write, merge, or deployment.

See `documentation/` for the execution reports and proposed data/security design. The app folder is not a release-ready V2.0 system. To review only the nine commercial/finance insight routes, use `Open_Local_Review.cmd`; it binds to 127.0.0.1, uses a temporary reviewer session and synthetic records, and clears inherited P6/ERP/Bridge/database settings. Do not deploy the copied app.

After startup, the review session opens `/workspace/contracts`. The other routes are `/workspace/ipc`, `/workspace/retention`, `/workspace/claims`, `/workspace/cashflow`, `/workspace/payables`, `/workspace/treasury`, `/workspace/closeout`, and `/workspace/budgets`. Keep the launcher window open during review; press Ctrl+C to stop the server.

To regenerate the workbook-based synthetic prototype, double-click `Run_Synthetic_Prototype.cmd`. To rebuild the CSV export examples and read them directly, double-click `Run_Exported_File_Demo.cmd`. The latter replaces only its generated CSV examples and files in `data-engine/exported-file-output/`. See `data-engine/README.md`.
