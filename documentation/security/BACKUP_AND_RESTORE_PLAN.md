# Backup and restore plan — proposal

No database is configured in V2.0 and no backup or restore was run. Before any future database or approved data store is introduced:

1. Use an isolated local development/test database and dedicated least-privilege identity.
2. Define backup scope, encryption, access, retention and off-host storage approved by the owner.
3. Take a verified pre-change backup and record database/schema version and integrity result.
4. Rehearse restore to a separate test instance; verify row counts, keys, checksums and application reads.
5. Preserve a rollback plan and require approval before schema changes.
6. Never use a production database or P6 DB to pass a local smoke test.
