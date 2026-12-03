# Secrets and configuration audit

- Source `.env.local` exists and is Git-ignored. Its values were not displayed and it was not copied.
- The sanitized `app/.env.example` includes variable names only with blank secrets, `ADMIN_SECRET`, DB credentials, Bridge token and P6 credentials. Candidate localhost URLs use `127.0.0.1`; no service is configured.
- Variables identified from the source template: `NEXTAUTH_SECRET`, `ADMIN_SECRET`, `NEXTAUTH_URL`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `BRIDGE_URL`, `BRIDGE_TOKEN`, `P6_DB_SERVER`, `P6_DB_DATABASE`, `P6_DB_SCHEMA`, `P6_DB_USER`, `P6_DB_PASSWORD`, `P6_DB_ENCRYPT`, `P6_DB_TRUST_CERTIFICATE`, `AI_PROVIDER`, `APP_ENV`, `APP_URL`.
- A limited pattern scan covered 210 copied JS/TS/JSON-family files. It found credential-related expressions in auth/database/Bridge source and explicit TLS verification disabling. Manual review confirmed these are mostly environment-variable references; the verified TLS bypass and admin/debug issues are in `EXISTING_SECURITY_AUDIT.md`.
- The scan is not equivalent to Gitleaks/TruffleHog, does not scan all binaries or all file types, and is not clearance for remote upload.
- No old Git history, `.env.local`, private key, workbook, upload or local DB file was included in `app/`. The `app/.git` directory is absent.
- No remote repository or secret upload occurred. Run a complete secrets/dependency scan on the staged snapshot before any GitHub operation.

