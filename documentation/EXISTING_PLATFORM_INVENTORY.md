# Existing platform inventory — static inspection

**Evidence type:** source and configuration inspection only. No application was started and no feature is claimed as runtime-verified.

## Baseline

- Root: `C:\Projects\xpmoai-app2`
- Git branch: `codex/hostinger-release`
- Source commit: `6ba4829eb979963171014786c672804eb1c0b90f`
- Pre-existing Git status entries before this V2 folder: 60 (32 modified, 28 untracked). Those source files were not edited. The new nested project folder is the only new top-level worktree item from this task.
- Stack from package/config inspection: Next.js 16, React 19, NextAuth 4, MySQL client, ExcelJS, Recharts, Vitest.

## Routes and modules found

The copied snapshot contains 18 workspace page files and 52 API route files. Workspace page routes present in the copy:

`/workspace`, `/workspace/admin/pages`, `/workspace/central-reporting`, `/workspace/data-organizer`, `/workspace/decisions`, `/workspace/decisions/new`, `/workspace/development`, `/workspace/executive`, `/workspace/invoicing`, `/workspace/portfolio`, `/workspace/products`, `/workspace/project-dashboard`, `/workspace/risk`, `/workspace/risks`, `/workspace/schedule-assurance`, `/workspace/schedule-builder`, `/workspace/supply-chain`, `/workspace/unavailable`.

Code areas include login/registration, admin and page visibility, workspace page access, portfolio/live P6 dashboards, Bridge proxy endpoints, reporting, decision/risk/invoicing, supply chain, uploads/exports, and schedule assurance. Their presence does not prove that each route works or is correctly protected.

The page registry contains 19 entries. Static comparison shows registry entries such as `/workspace/directory`, `/workspace/project`, `/workspace/performance`, `/workspace/weekly`, and `/workspace/advisor` without matching page files under `src/app/workspace` in this snapshot. They may be aliases or served elsewhere; route behavior was not tested. Static API triage is recorded in `security/API_ROUTE_INVENTORY.csv`; 5 routes have no recognized auth-helper marker, including the two high-risk endpoints described in the security audit.

## Visual and calculation baselines

The app includes shared layout, theme, dashboard, chart and reporting components. No browser screenshots, visual comparison, or calculation reconciliation was performed. Approved branding and workflow continuity remain acceptance items for later phases.

## Existing tests

The repository has Vitest tests, including tests for workspace page registry, supply chain, reporting, and Bridge routes. Tests were not run against the stable source or copied app because an isolated database and verified independent ports are not available. Test files are evidence of intended checks, not proof that tests pass.

## Not inspected or not verified

All 52 API authorization paths, every Admin workflow, role and EPS scope, all calculations, responsive/light/dark UI, workbook refresh behavior, and Bridge runtime behavior require a deeper isolated review. See the security audit and test report.

