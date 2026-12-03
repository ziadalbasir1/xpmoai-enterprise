# Dashboard compact layout and scroll behavior

**Date:** 2026-12-04
**Status:** Implemented and reviewed in the isolated local V2.0 copy at 100% Edge zoom
**Approval:** Requested directly by the product owner on 2026-12-04

## Scope

Updated only the copied dashboard UI and workspace shell in the local enterprise copy.

- Both dashboard routes now display **Portfolio & Project Executive Dashboard**, while the Portfolio View and Project View controls continue to show which scope is active.
- Removed the in-app page-size selector and CSS `zoom` scaling after review showed that they made the layout worse.
- Kept compact dashboard spacing, reduced padding and chart/panel heights, and enabled horizontal scrolling in the workspace when content exceeds the available width. Normal vertical page scrolling remains available.
- Kept dashboard metrics, calculations, routes, data sources, authentication, and authorization unchanged.

## Impact and risk

- **Business reason:** The prior heading described only the active scope even though both portfolio and project views are part of the same dashboard feature. The product owner also reported needing 50% browser zoom to see the dashboard.
- **UX impact:** The title is now shared and the dashboard is denser. At 100% Edge zoom, all dashboard columns fit the reviewed window width; the lower panel and footer remain available through vertical scrolling.
- **Data/security impact:** None intended. No data handling, calculations, routes, permissions, API, database, P6, or Bridge behavior was changed.
- **Regression risk:** Low to moderate, limited to responsive layout and text fit. Runtime and visual review remain outstanding.
- **Review status:** Opened the local project dashboard at 100% Edge zoom, confirmed the in-app scaling control is absent, and scrolled to confirm the lower panels and footer are reachable. `git diff --check` passed. No build or automated test was run.
- **Deployment:** None. The live `xpmoai.com` site was not changed.

## Review needed

Review in Chrome as well at 100% browser zoom. If a narrower viewport causes horizontal overflow, use the workspace scrollbar to reach the remaining content.
