# Enterprise Library

This directory is the authoritative store for reusable XPMO AI business
knowledge. Modules load approved objects through `src/lib/enterpriseLibrary.ts`;
they must not copy permanent knowledge into application code.

Each object version is an immutable JSON file in one numbered domain. Register
it in `manifests/catalog.json` and validate it against
`manifests/object.schema.json`. Versions use semantic versioning, catalog
entries carry SHA-256 checksums, and dependencies are pinned as
`object-id@version`.

The management framework provides:

- catalog and metadata models in `src/lib/enterpriseLibraryModel.ts`;
- searchable derived indexes in `src/lib/enterpriseLibraryIndex.ts`;
- cycle-safe dependency analysis in `src/lib/enterpriseLibraryGraph.ts`;
- enforced approval transitions in `src/lib/enterpriseLibraryWorkflow.ts`;
- file, checksum, metadata, version, and dependency validation in
  `src/lib/enterpriseLibrary.ts`;
- an independent read-only validation command:
  `npm run validate:enterprise-library`.

Draft and rejected objects may be stored for governance, but runtime consumers
load approved objects only unless they explicitly request another status.

The numbered domains are stable API-level identifiers. Do not rename or reuse a
domain without an owner-approved compatibility plan.

This framework does not migrate or modify existing WBS, activity-code, BOQ,
productivity, or embedded application knowledge. See
`docs/ENTERPRISE_LIBRARY_MIGRATION.md` for the gated migration process.
