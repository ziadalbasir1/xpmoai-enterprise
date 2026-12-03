# Existing security audit — static findings

**Scope:** focused read-only source inspection. No requests were sent to the app, database or Bridge. These findings describe code behavior, not a live exploit test. Stable V1.3 was not modified.

## Critical findings

1. **Email-based automatic admin promotion.** `app/src/lib/sessionUser.ts` contains a schema bootstrap update that sets an exact email account to `admin` and active when a required column is missing. This is automatic privilege assignment and conflicts with the explicit-owner/admin rule. It also performs DB writes during request-time schema initialization. The V2 runtime remains stopped.
2. **Admin authentication has a hard-coded fallback secret.** `app/src/app/api/admin/auth/route.ts` uses a literal fallback when `ADMIN_SECRET` is unset, and the failed-login response reveals whether fallback mode is active. The literal is not reproduced here. The V2 template includes `ADMIN_SECRET=` blank, but the copied route is not fail-closed and must not be run. Remove the fallback in the copied app after explicit approval and rotate any secret that may have been deployed.
3. **Baseline approval API lacks a visible authorization guard.** `app/src/app/api/portfolio/approve/route.ts` performs approval/rejection database updates and moves files. No auth guard appears in the handler, and no global middleware/proxy file was found in the app snapshot. Require server-side authentication, role authorization and record-scope checks before any runtime use.

## High findings

4. **TLS certificate verification is disabled in application request code.** `app/src/lib/liveAccess.ts` assigns `NODE_TLS_REJECT_UNAUTHORIZED='0'` in three paths; `app/src/app/api/live/route.ts` also sets it. This conflicts with the master rule and can permit interception of HTTPS Bridge traffic. Remove the bypass in the copied app after approval and test with valid/invalid local certificates. Do not modify V1.3 in this phase.
5. **Unauthenticated session diagnostics.** `app/src/app/api/debug/session/route.ts` exports GET without an auth guard in the handler. It returns decoded identity/role, account status and environment diagnostics and may return decoding/DB error detail. Restrict/remove in a reviewed copy before runtime testing; whether a deployed system exposes it was not checked.
6. **Request-time schema migration and data updates.** `app/src/lib/sessionUser.ts` issues `ALTER TABLE` and `UPDATE` statements when expected columns are absent. A session read path can therefore write schema/data. Current DB roles, backups, migration history and environment separation are unverified.

## API inventory and remaining gaps

The 52-route static inventory is in `API_ROUTE_INVENTORY.csv`. Five routes have no recognized auth-helper marker: admin auth, debug session, live health, portfolio approval and registration. Admin auth and registration are public entry points but require safe gates; health is a minimal public check; debug and approval are findings above. The other 47 routes contain a recognized helper reference, but that is not proof of correct enforcement. No route-level authorization tests were executed.

Login source uses NextAuth credentials and bcrypt and includes active/pending/expiry checks; session max age is eight hours. MFA, rate limiting, cookie flags, password reset, stale-session invalidation and privilege escalation were not verified end-to-end. Page registry roles and server guard code exist, but frontend visibility does not prove direct-route/API protection. Registry/page mismatches require route verification. Bridge CORS, endpoint auth, data disclosure and logging require full review. Upload/download, spreadsheet injection, path traversal, export permissions, Power BI access, audit-log integrity and dependency advisories remain unverified.

## Required remediation sequence for the copied app

1. Keep the copied runtime stopped and credentials blank.
2. Obtain approval for copied-app security changes.
3. Remove admin fallback and email-based privilege assignment; require explicit reviewed admin provisioning.
4. Protect/remove the approval and debug endpoints; verify every API's auth and scope behavior.
5. Remove TLS bypasses and require valid certificate verification.
6. Move schema/data changes into reviewed migrations; use least-privilege test DB credentials.
7. Run isolated security regression tests and record evidence before Phase 4 acceptance.

These are release-blocking copied-source risks, not evidence of a production incident. No stable fix was made.
