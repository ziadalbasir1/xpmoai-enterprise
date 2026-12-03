# Review guide for Ziad

## What is ready to review

1. Open `documentation/PROJECT_SCOPE.md` and `documentation/ENVIRONMENT_ISOLATION_REPORT.md` to confirm the folder location and copy boundary.
2. Read `documentation/security/EXISTING_SECURITY_AUDIT.md` first for issues that prevent a safe startup.
3. Review the proposed data model and workbook audit in `documentation/data/` and `documentation/EXCEL_WORKBOOK_AUDIT.md`.
4. Check `documentation/DECISION_REGISTER.md` for assumptions and `documentation/DEVELOPMENT_ROADMAP.md` for the proposed next phase.

The copied app in `app/` is a code snapshot for audit, not ready for you to open or run. No coding is required from you to review the written reports.

## Before any later local run

Do not use the old `start-xpmoai.ps1` or `.bat` scripts for this copy: they target ports used by the existing app/Bridge and can stop existing listeners. Do not copy `.env.local` from V1.3. A safe run needs confirmed free V2 ports, a dedicated local test DB, isolated test-only credentials, and approved security fixes in the copied app. The owner approval gate comes before Phase 4.

## Current state

No V2.0 startup, test, GitHub commit/push, merge or deployment has taken place.
