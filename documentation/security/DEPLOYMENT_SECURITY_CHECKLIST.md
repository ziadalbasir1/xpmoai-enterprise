# Deployment security checklist — future gate, not executed

No deployment is authorized in this phase. Before any future release, require owner approval and evidence for:

- Functional, calculation, security, visual and user acceptance in an isolated copy.
- TLS verification enabled; HTTPS, secure headers, restricted CORS and safe error/logging behavior.
- Auth, Admin, MFA for privileged accounts, route/API authorization, EPS/project/company/financial isolation and session revocation.
- No secrets, client files, production DB credentials, debug exposure, unsafe workflow or deployment automation in the release.
- Dependency scan and prioritized remediation.
- Import/export security, Power BI RLS/OLS, licensing, storage permissions and data retention.
- Verified production backup/restore, migration rehearsal, rollback plan and costs.
- Separate decision on hosting and explicit approval. No automatic replacement of V1.3.
