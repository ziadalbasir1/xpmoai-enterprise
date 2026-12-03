# Proposed security architecture

This document is a design baseline, not a claim that the current implementation meets it.

- Preserve a single authoritative existing auth/admin architecture; no replacement auth or production accounts.
- Deny by default. Authenticate and authorize every page, API, server action, import/export, file and admin operation on the server.
- Resolve company/EPS/project/contract scope from approved server-side records; never trust frontend filters or user-supplied IDs. `all` means all authorized records only.
- Separate schedule/progress from cost, contract, profit, cash, payroll, supplier payments, claims, tender pricing and admin access.
- Explicit owner/admin assignment; never assign privileged access from email domain or hard-coded email identity. Use MFA before future production.
- Use isolated local test identities, secrets and databases. Fail closed when configuration is incomplete. Do not copy production accounts or credentials.
- Keep Bridge tokens server-side. TLS verification must remain enabled. Restrict CORS, methods, headers and network egress.
- Treat uploads and exports as untrusted. Validate format, file size, path, identifiers, period, company, duplicates, formula injection and import authority. Do not execute macros or refresh external links.
- Record privileged changes, access denials, approvals, imports/exports, permission changes and financial/commercial edits with redaction and tamper protection.
- Power BI requires its own workspace/model/RLS/OLS/export controls; XPMOAI permissions do not transfer.

Critical findings and remediation priority are in `EXISTING_SECURITY_AUDIT.md` and `SECURITY_RISK_REGISTER.xlsx`.
