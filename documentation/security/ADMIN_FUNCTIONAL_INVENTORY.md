# Admin, authentication and permissions inventory

| Area | Static evidence | Status |
|---|---|---|
| Login/auth | `src/lib/authOptions.ts`, NextAuth route, credential provider, bcrypt compare, DB active/pending/expiry checks, JWT session | Present; runtime behavior and cookie protections unverified |
| Admin pages | `/admin`, `/dashboard/admin/whitelist`, `/workspace/admin/pages` | Present in source; not opened or tested |
| Admin APIs | auth, EPS access, feedback, page visibility, set password, whitelist | Present; authorization and audit behavior not tested |
| Page registry | `src/lib/page-access/registry.ts`, 19 definitions with role defaults | Present; route consistency and DB overrides require review |
| Server page guard | `requireWorkspaceUser`, `requireWorkspacePage`, DB authorization outside local demo mode | Present; local and production-mode boundaries need tests |
| EPS/project scope | EPS access API and live P6 endpoints | Present in source; descendant scoping and IDOR controls not verified |
| Session lifecycle | JWT max age 8h and login/logout stamps in DB | Present; revocation, expiry enforcement after sign-in and stale-session invalidation unverified |
| Owner/admin policy | request-time exact-email admin promotion in `sessionUser.ts` | Critical policy conflict; see security audit |
| Audit trail | login stamps and some admin surfaces | Partial evidence only; comprehensive privileged/financial audit not established |

Potential role labels in the page registry: `admin`, `reviewer`, `viewer`. Proposed authorization must separately scope company, EPS, project, contract, data class and action. Do not treat current UI roles as the approved V2 permission model.
