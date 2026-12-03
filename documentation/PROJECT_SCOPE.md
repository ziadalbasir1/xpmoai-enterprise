# Project scope and execution boundary

## Product and location

XPMOAI Enterprise V2.0 is an internal development designation for the existing XPMOAI product. It keeps the XPMOAI identity and must not replace or disrupt the operational V1.3 application.

**V2.0 root:** `C:\Projects\xpmoai-app2\xpmoai-enterprise`  
**V1.3 reference:** `C:\Projects\xpmoai-app2`  
**Web/hosting:** local work only; no deployment is authorized.

The owner changed the requested V2.0 location from a sibling folder to this nested folder on 2026-12-01. This is an explicit location exception to the master instruction's separate-root/read-only wording. Existing V1.3 files and pre-existing changes remain untouched; new work is limited to the `xpmoai-enterprise` subtree.

## Goals within Phase 0–3

1. Establish and document a sanitized local snapshot and isolation boundary.
2. Audit existing application modules, workbooks, source fields, calculations, and security controls.
3. Prepare preliminary data dictionary, source mappings, logical model, source-of-truth matrix, calculation inventory, and Excel architecture.
4. Prepare existing access/security inventory, proposed matrices, risks, remediation priorities, and test cases.
5. Present a Phase 4 minimum-scope proposal and stop for owner approval.

## Not authorized in this execution

No complete Excel engine, production accounts, direct P6 or ERP connection, database writes, full Power BI implementation, new dashboards, auth replacement, commit/push, merge, or deployment. No stable V1.3 fixes are applied.

## Provenance

Source commit: `6ba4829eb979963171014786c672804eb1c0b90f` on branch `codex/hostinger-release`. The source working tree had 60 pre-existing status entries; the copied app snapshot includes current source files, including changes present in the working tree. A detailed copy manifest is in this folder. No original changes were reset or overwritten.
