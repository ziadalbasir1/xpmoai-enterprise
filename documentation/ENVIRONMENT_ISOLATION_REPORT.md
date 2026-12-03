# Environment isolation report

## Layout

The V2.0 folder is located at `C:\Projects\xpmoai-app2\xpmoai-enterprise` by the owner's 2026-12-01 direction. It is a separate project subtree, but physically nested inside the V1.3 Git working tree. The outer repository shows the subtree as one untracked folder; no V2.0 files have been staged or committed.

## Copy completed

- App snapshot: `app/` contains 242 files: 240 source files with matching SHA-256 hashes and 2 V2-generated/sanitized configuration files. Full records are in `documentation/source_copy_manifest.csv`; zero hash mismatches.
- Source commit: `6ba4829eb979963171014786c672804eb1c0b90f` on `codex/hostinger-release`.
- Source working-tree changes present at copy time were included in the snapshot; 60 pre-existing Git status entries remain unchanged. Only the new V2 folder was added by this task.
- Copy is physical, not a symlink. No reparse points were found in copied source trees. The enterprise-library was inspected and copied (24 files, 6.4 KB); its catalog currently contains zero objects/versions.
- `.env.example` is sanitized with blank secrets and DB credentials. It is not active. No `.env.local` or old `.git` was copied.
- Master instruction copy is `documentation/XPMOAI_MASTER_DEVELOPMENT_INSTRUCTIONS.md`; SHA-256 `BD752C3EBBD6E49240A0431D373B8402DC2E00A9F662C49FAD85C6BD24E4B22C` matches the source.

## Excluded from the app snapshot

Old `.git`, `.env*` source files, node_modules, `.next` and build caches, `tmp`, `outputs`, `reports`, uploads, local logs, all workbooks/CSV/XER/PBIX files, Bridge tunnel config and fix scripts, P6 repair/admin/password/migration scripts, pipeline inputs, P6 scheme/reference data and unaudited project files were not copied. The full exclusion status is in `KNOWN_LIMITATIONS.md`.

The owner supplied the two latest approved demo workbooks in both the xpmoai-app2 root and excel/reference. The root/reference copies are byte-for-byte identical within each workbook pair; hashes are recorded in documentation/excel/WORKBOOK_COPY_VERIFICATION.csv. OOXML package, sheet and formula inventories were completed from the reference-folder files. The initial Library transfer error is historical; the workbooks are now available locally. Excel recalculation and business-data reconciliation remain unverified. See EXCEL_WORKBOOK_AUDIT.md and documentation/excel/.
## Runtime and ports

The original startup scripts use app port 3101 and Bridge port 3100; one script stops existing listeners on those ports. Those scripts were not copied or run. Candidate V2 ports 3201 (web) and 3200 (Bridge) are listed in the inactive template only. Port-listener inspection was denied; availability is unverified. No application, Bridge, database, P6 system or ERP system was started or contacted.

## Secrets, GitHub and deployment

A limited scan covered 210 JS/TS/JSON-family files; it flagged credential-related code patterns and explicit TLS-verification disabling, documented in the security audit. This was not a complete scanner. No production credentials, client workbook, local DB file, or source Git history was included. The copied workflow runs CI checks/build only; no deployment workflow was copied or found in it.

GitHub identity was verified as `ziadalbasir1`, with admin access to the existing private `ziadalbasir1/xpmoai-app2`. A new `xpmoai-enterprise` repository was not found and the available GitHub integration has no repository-creation action. No remote, commit or push was created.

No original P6 database, workbook, Bridge config, credential, stable source file or production service was written to. No deployment occurred.
