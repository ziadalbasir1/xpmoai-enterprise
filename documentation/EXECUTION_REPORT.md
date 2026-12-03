# XPMOAI Enterprise V2.0 — Phase 0–3 execution report

**Report date:** 2026-12-01  
**Execution boundary:** Section 18 of `XPMOAI_MASTER_DEVELOPMENT_INSTRUCTIONS.md`  
**Disposition:** STOP at owner review. Phase 4 has not started. No deployment occurred.

## 1. Location and authorization boundary

V2.0 is located at `C:\Projects\xpmoai-app2\xpmoai-enterprise`, inside the existing `xpmoai-app2` folder, following the owner's latest direction. This is an explicit location exception to the master instruction's original sibling-folder/read-only wording. Existing V1.3 files and pre-existing uncommitted work were preserved. New files created by this task are confined to the `xpmoai-enterprise` subtree.

V2.0 is an internal development area with the same XPMOAI identity. It is not a second website or deployment target. The existing website, Hostinger, production databases, P6 DB, Bridge configuration and ports were not changed or contacted.

## 2. Source baseline and copy

| Item | Result |
|---|---|
| Source root | `C:\Projects\xpmoai-app2` |
| Source branch/commit | `codex/hostinger-release` / `6ba4829eb979963171014786c672804eb1c0b90f` |
| Source worktree at start | 60 pre-existing status entries (32 modified, 28 untracked) |
| App snapshot | `app/`, 242 files: 240 source files SHA-256 matched; 2 V2-generated/sanitized config files; 0 mismatches |
| Copy inventory | `documentation/source_copy_manifest.csv` |
| Source protection | All 60 pre-existing entries remain unchanged. Outer Git now also reports the new nested V2 folder as untracked. No files outside that subtree were edited by this task. |
| Git metadata | Source `.git` and old history excluded from `app/`; no V2 `.git` or remote created |
| Enterprise Library | 24 small schema/catalog files copied because runtime source references it; catalog has 0 objects/versions. Read-only validator passed with `0 objects, 0 versions`. |

### Copy exclusions

No `.env.local`, production credentials, old `.git`, node_modules, `.next`, logs, uploads, workbooks, CSV/XER/PBIX data, P6 scheme files, pipeline inputs, `tmp`, output/report data, Bridge tunnel configuration, P6 repair/password/admin/migration scripts, or unaudited project data were copied. `app/.env.example` is a new sanitized template with blank secrets and database credentials, including `ADMIN_SECRET=`. It is not an active configuration.

## 3. Existing platform inventory

Static source inspection found Next.js 16, React 19, NextAuth 4, MySQL, ExcelJS, Recharts and Vitest. The copied source has 18 workspace page files and 52 API route files. Present code areas include authentication/registration, Admin/page access, portfolio/live P6, Bridge proxy, reporting, decisions, risks, invoicing, supply chain, uploads/exports and schedule assurance. Presence in source is not runtime verification.

The page registry contains 19 entries. Several registry routes do not have matching page files under `src/app/workspace` in this snapshot; these may be aliases or other routes, but remain unverified. No screenshots, visual comparison, functional test, or calculation reconciliation was performed.

The original startup scripts target web port 3101 and Bridge port 3100; one startup script terminates processes already using those ports. Those scripts were not copied or run. Candidate V2 ports 3201 (web) and 3200 (Bridge) appear only in the inactive template; the environment denied reliable listener inspection, so availability is unknown. No local startup/smoke test was run.

## 4. Security findings

The full focused static findings are in `documentation/security/EXISTING_SECURITY_AUDIT.md`; the API inventory is `documentation/security/API_ROUTE_INVENTORY.csv`.

**Critical copied-source findings:**

1. `app/src/lib/sessionUser.ts` can promote an exact email account to active admin during schema initialization.
2. `app/src/app/api/admin/auth/route.ts` uses a hard-coded fallback when `ADMIN_SECRET` is missing and reveals fallback mode in an error response. The literal is withheld.
3. `app/src/app/api/portfolio/approve/route.ts` changes approval state and moves files, with no visible handler guard and no global middleware/proxy file in the snapshot.

**High copied-source findings:**

- `app/src/lib/liveAccess.ts` and `app/src/app/api/live/route.ts` disable TLS certificate verification.
- `app/src/app/api/debug/session/route.ts` has an unauthenticated GET that returns session/account/environment diagnostics.
- `app/src/lib/sessionUser.ts` performs schema/data writes during session resolution if columns are missing.

The 52-route inventory has five routes without a recognized auth-helper marker. These include the three endpoints above, plus minimal health and public registration/auth entry points. The other 47 contain recognized helper references, but no route-level authorization tests were run. MFA, session revocation, cookies, role/EPS/project/financial isolation, all Bridge endpoints, import/export protections, Power BI security and dependency vulnerabilities remain incompletely verified.

No stable code was fixed. The copied app remains stopped; the critical copied-source findings need owner-approved remediation before runtime use.

## 5. Workbook/source audit

The two approved synthetic workbooks are present under C:\Projects\xpmoai-app2\xpmoai-enterprise\excel\reference. Matching copies are also present in the xpmoai-app2 root. Each root/reference pair has an identical SHA-256 hash. The owner identified the supplied files as the latest working copies; no distinct older local variants were found. Sizes, timestamps and hashes are recorded in documentation/excel/WORKBOOK_COPY_VERIFICATION.csv.

- XPMOAI_30_Project_Demo_and_Registers.xlsx: 45,770 bytes, 10 tabs, 0 formula cells, and no charts, tables, defined names, external links, query tables, connections, pivots or macros. Its 30-project portfolio, invoices, risks, mitigations, decisions, approvals and monthly EVM values are synthetic/static demo data.
- Supply_Chain_Integrated_Pilot_V2.xlsx: 104,181 bytes, 21 tabs, 4,522 formula cells, 2 charts, 2 data-validation rules and 3 conditional-formatting blocks. No tables, defined names, external links, query tables, connections, pivots or macros were found. The formulas have cached results, with no cached Excel error values. The workbook uses fixed row ranges; the cash forecast excludes tax, FX and financing.
- Formula-cell inventory: documentation/excel/WORKBOOK_FORMULA_INVENTORY.csv. Sheet and feature inventory: documentation/excel/WORKBOOK_SHEET_INVENTORY.csv. Copy integrity record: documentation/excel/WORKBOOK_COPY_VERIFICATION.csv.
- OOXML ZIP/XML inspection succeeded. ExcelJS could not load these workbook files because the workbook XML uses a prefixed namespace form unsupported by the installed ExcelJS reader. This is a reader compatibility limitation, not proof of corruption. Microsoft Excel open/recalculate was not performed. Formula outputs were not recalculated or reconciled to actual project/ERP data; business logic and extension behavior need validation before use.
- Local workbooks include EPPM resource/code metadata and project activity-code audit workbooks. Sensitive project-level workbooks were not copied into V2. Two resource workbooks were not parsed. No actual P6 project/activity/baseline export, ERP actual-cost/invoice/cash export, Central Reporting workbook, invoicing workbook, cash-flow workbook or PBIX/PBIT was found in the inspected local workbook list. No database was queried.
## 6. Phase 3 design deliverables

Created preliminary architecture, source-file specification, mapping standard, calculation inventory, Power BI architecture/report spec, source-of-truth matrix, data-quality rules, relationships, classification, access matrices, page registry, risk register and security test matrix. Key workbook counts:

- `XPMOAI_Master_Data_Dictionary_V1.xlsx`: 489 candidate fields; all source mappings are proposed/unverified pending actual exports.
- `SOURCE_OF_TRUTH_MATRIX.xlsx`: 14 domains, all proposed.
- `DATA_QUALITY_RULES.xlsx`: 16 proposed rules.
- `DATA_RELATIONSHIPS.xlsx`: 19 proposed relationships.
- `ACCESS_CONTROL_MATRIX.xlsx` and `ROLE_PERMISSION_MATRIX.xlsx`: 90 proposed role/module combinations.
- `PAGE_PERMISSION_REGISTRY.xlsx`: 19 static registry entries; no runtime permission verified.
- `SECURITY_RISK_REGISTER.xlsx`: 12 risks, including three critical findings.
- `SECURITY_TEST_MATRIX.xlsx`: 18 cases, all Not Executed.

Candidate calculations cover EVM, project commercial performance, cash/liquidity, procurement commitments and treasury. None was reconciled to live data or approved as a production measure.

## 7. GitHub, test and deployment status

GitHub identity `ziadalbasir1` and admin access to the existing private `ziadalbasir1/xpmoai-app2` were verified. No `xpmoai-enterprise` repository was found. The available GitHub integration exposes no repository-creation action, so no new repo, remote, commit or push was created. A complete secret/dependency scan is also still required before any remote upload.

Checks performed:

- Master instruction copy SHA-256 matched: `BD752C3EBBD6E49240A0431D373B8402DC2E00A9F662C49FAD85C6BD24E4B22C`.
- 240 copied source files matched their recorded SHA-256; no hash mismatch.
- No environment credentials, workbook files or Git metadata in `app/`.
- Read-only Enterprise Library validator passed: 0 objects, 0 versions.
- 11 generated XLSX design workbooks reopened with ExcelJS; sheet/row/column counts verified.
- A limited credential-pattern scan covered 210 JS/TS/JSON-family files; it is not a full secret scanner.

Not executed: Next build, application tests, live routes, UI checks, calculations, security requests, DB/Bridge/P6/ERP access, or port/startup tests. No deployment occurred.

## 8. Blockers and open decisions

- Workbook package inventory is complete from the supplied local copies. Microsoft Excel recalculation and business-logic reconciliation remain unverified; actual P6 and ERP source exports are still unavailable.
- Isolated database/test identities and free V2 ports are not established. Do not run the copied app.
- Critical copied-source security remediation needs explicit owner approval before app runtime use.
- Full API/EPS/project/financial authorization review, complete secret/dependency scan, visual baseline, workbook formulas/connections and Power BI licensing/security remain open.
- A private GitHub repository could not be created with the available integration. No GitHub action was taken.
- Source working-tree changes were included in the V2 snapshot. Review `source_copy_manifest.csv` and confirm that this is the desired baseline before later commits.

## 9. Proposed next phase for owner decision

After reviewing this report, a local-only synthetic-data prototype may be considered if separately approved. Before implementation, review the formula inventory and perform an Excel open/recalculate check; agree source mappings, data-quality controls and reconciliation expectations. No actual P6/ERP exports were found, so the prototype must remain synthetic until sanitized source files are supplied and approved. Separately authorize copied-app security remediation before any app startup. Do not deploy or merge.
## 10. Simple review instructions

1. Open `C:\Projects\xpmoai-app2\xpmoai-enterprise\README.md`.
2. Review `documentation/PROJECT_SCOPE.md`, this report, `documentation/DECISION_REGISTER.md`, and `documentation/DEVELOPMENT_ROADMAP.md`.
3. Review `documentation/security/EXISTING_SECURITY_AUDIT.md` before considering any local startup.
4. Review the `documentation/data/` and `documentation/security/` spreadsheets. No coding is required for this review.
5. Do not run the copied app or the old V1.3 startup scripts. The V2 app is not ready to start.

**Stop boundary:** owner review is required here. Phase 4 implementation, app security fixes, GitHub commit/push, merge and deployment have not been performed.

## Follow-up after owner direction and workbook arrival (2026-12-01)

The initial Library-to-workspace materialization retry failed at the local transfer proxy. The owner then placed both workbook files in the xpmoai-app2 root and in the V2 excel/reference folder. For each workbook, the two local copies have identical SHA-256 hashes. The binaries were audited from the V2 reference folder without modifying the source workbooks.

The XPMOAI demo workbook contains 10 static sheets and no formulas. The supply-chain workbook contains 21 sheets and 4,522 formulas; all formula cells have cached results, and no cached Excel error values were found. Two chart parts were identified. Full counts and formula cells are in the documentation/excel inventory files. ExcelJS could not parse the namespace-prefixed workbook XML, so the audit used direct OOXML ZIP/XML inspection. No Excel recalculation or live-data reconciliation was performed.

No data-engine implementation, app startup, database, Bridge, P6, ERP or GitHub write action occurred. No deployment occurred. The Section 18 owner review boundary remains in force.

## 10. Limited synthetic prototype execution (2026-12-01)

Following owner direction to proceed, a local-only workbook intake prototype was implemented and run within the V2 folder. It uses Python standard-library OOXML parsing; inputs remain read-only. It generated six review artifacts in `data-engine/output/`: `source_register.csv`, `field_mapping.csv`, `raw_workbook_rows.jsonl`, `normalized_project_snapshot.csv`, `validation_log.csv`, and `readiness_report.md`.

- Both workbook reference copies match their parent-folder counterparts by SHA-256.
- 40 source-scoped project rows were extracted (30 portfolio demo and 10 supply-chain demo); IDs remain in separate namespaces and were not joined by name.
- The run recorded 11 validation entries: 5 warnings, 0 errors. Source project IDs were present and unique within each workbook.
- The 4,522 supply-chain formula cells retain cached results; Excel desktop was unavailable, so no formula recalculation or financial/business reconciliation was performed.
- No live P6, ERP, or commercial source files were supplied. Mappings are proposals only. The output is marked reference-only and not approved for live reporting or production.
- No app was started. No DB, Bridge, P6, ERP, Power BI, network, GitHub write, commit, merge or deployment action occurred.

The broader Phase 4 scope and acceptance criteria remain incomplete. Stop at this owner review gate. Review the readiness report, validation log and mappings before authorizing any broader work.

## 11. Regenerating the limited prototype

A non-coder can double-click `Run_Synthetic_Prototype.cmd` from the V2 folder. Alternatively, open PowerShell in the V2 folder and run `python .\scripts\run_synthetic_prototype.py --project-root .`. This reads the reference workbooks and replaces generated files only in `data-engine/output/`. See `data-engine/README.md`.

## 12. Follow-up after owner authorization — direct exported-file demo

The owner authorized proceeding to the next local demonstration step. To show the intended file flow, a separate synthetic export set and direct CSV intake were added within the V2 folder. Existing reference workbooks and the earlier workbook-based prototype outputs were preserved.

- Synthetic input exports are in `sample-data/exported-files/`: 30 P6 project snapshot rows; 300 P6 monthly progress rows; 30 ERP actual-cost rows; 90 ERP accounts-receivable invoice rows; 30 commercial contract examples; and 90 explicit source-project mapping rows.
- The CSV columns follow candidate canonical field names in the preliminary data dictionary. They are not verified Primavera P6 or ERP vendor export headers. P6 Project Object IDs and EPS IDs remain blank because no verified source values were provided.
- ERP cost amounts are illustrative values derived from the synthetic project demo, and commercial contract amounts are illustrative values derived from synthetic BAC. Neither is actual project or contract data. All mappings are proposed and owner approval is pending.
- `scripts/run_exported_file_intake.py` reads the CSV export files directly; it does not read the Excel reference workbooks. It adds canonical project IDs only through explicit demo mapping rows, never by project name.
- The run completed with 5 source files read, 8 warnings, and 0 errors. It created `source_register.csv`, `field_mapping.csv`, `validation_log.csv`, normalized CSV outputs by source, and `readiness_report.md` under `data-engine/exported-file-output/`. All five files are marked synthetic and not approved for live or production use.
- The date check found no monthly progress period ending after its data date. No Excel/Power Query workbook, Power BI model, application integration, live P6/ERP export ingestion, database write, network call, app startup, GitHub action, or deployment was performed.

To regenerate the examples and run direct-file intake, double-click `Run_Exported_File_Demo.cmd`. This replaces only the generated example CSVs under `sample-data/exported-files/` and review outputs under `data-engine/exported-file-output/`.

## 13. Follow-up — Power Query refresh starter

An Excel starter workbook and seven Power Query M query files were added under `outputs/20261201-power-query-intake/` and `excel/power-query/queries/`. The workbook has a `tblSettings` table with an editable export-folder path, a query catalog, copy-ready M code and source-status notes. The M queries target the current synthetic CSV filenames and parse their known demo date and amount fields.

The workbook was exported and reopened with the spreadsheet runtime. Its five worksheets passed the saved workbook style, formula and worksheet-order checks. The M queries were not executed in Excel and are not embedded as workbook connections. The `START HERE` tab guides the user through the one-time Excel setup. Native headers and approved mappings from real P6/ERP sources are still required before using live exports. No application code, P6/ERP database, external service or production deployment was changed.

## 14. Follow-up — project snapshot and validation

The direct CSV intake now creates `project_snapshot.csv` and `project_validation.csv` from the five synthetic export files and the explicit mapping file. The 30 snapshot rows match by canonical project ID through source-system IDs. Each row carries source file, row and mapping-row provenance. P6, ERP cost, invoice and commercial amounts remain in separate fields and currencies. P6 progress is represented by its latest period and record count; cumulative period amounts are not summed.

The latest local run read 5 export files plus 1 mapping file: 30 P6 project records, 300 P6 progress records, 30 ERP cost records, 90 invoices, 30 commercial contracts and 90 mappings. It produced 30 snapshot rows and 240 project checks, with 60 checks marked `REVIEW_REQUIRED` and 0 check errors. The review flags are 30 pending mapping approvals and 30 P6 project-snapshot versus latest-progress cutoff/value alignment checks. Source-level intake reported 8 warnings and 0 errors. No live source was used; no amounts were converted or added across currencies.

These results expose a synthetic-data alignment issue: all sample project snapshot data dates are later than the latest monthly progress period, so the two P6 views cannot be treated as a same-cutoff reconciliation. Resolve the period/value definitions and review actual sanitized exports before accepting a reconciliation. This is a review finding, not a production-data conclusion.
