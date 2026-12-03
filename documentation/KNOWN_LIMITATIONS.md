# Known limitations and exclusions

1. `xpmoai-enterprise` is nested in the V1.3 Git working tree at the owner's direction. It is not a sibling folder. V1.3 source files were not changed, but the outer Git status will show the new subtree.
2. The app copy reflects a dirty source worktree. It excludes runtime dependencies, old Git metadata, local configuration, logs, uploads, workbook/data files, caches, several operational scripts, and the `enterprise-library`, `pipeline`, and P6 reference-data folders pending classification.
3. The supplied workbooks are present in excel/reference and integrity-verified. ExcelJS cannot parse their prefixed workbook XML; the OOXML package was inspected directly. Excel recalculation and business validation remain unverified.
4. The candidate database and Bridge settings are blank. No isolated test database or test identity exists here.
5. Ports 3200/3201 are not verified free. No startup or smoke test occurred.
6. No full secret/dependency scanner ran. The limited pattern scan is not a clearance for public or private remote upload.
7. No exhaustive API authorization, role, EPS/project, Admin, Bridge or Power BI security tests were executed.
8. Static formula and package inventories are complete from the supplied workbook bytes. Excel recalculation and live-data reconciliation were not performed. The package inventory found no Power Query/query-table parts, external links, connections, macros, tables, or named ranges; chart and validation counts are documented.
9. No PBIX/PBIT model or report was created or verified.
10. No new GitHub repository was created; owner and privacy/access confirmation are unresolved.
11. No deployment or production access occurred.
