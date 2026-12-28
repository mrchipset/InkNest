# Development Guide

## Prerequisites
Pin a supported Node.js LTS and pnpm version. Use Git and a persistent writable `DATA_DIR`.

## Bootstrap
Create a Next.js App Router app with TypeScript strict mode. Add Drizzle ORM, Node-compatible SQLite driver, BlockNote, Sharp, Zod, Drizzle Kit, Vitest and Playwright. Pin versions in lockfile. Database modules must be server-only.

## Environment example
```dotenv
NODE_ENV=development
APP_URL=http://localhost:3000
APP_SECRET=generate-a-random-secret
DATA_DIR=./data
DATABASE_URL=file:./data/database/cms.sqlite
ANALYTICS_ENABLED=true
ANALYTICS_RETENTION_DAYS=365
MAX_UPLOAD_BYTES=20971520
SITE_TIMEZONE=UTC
AI_DEFAULT_PROVIDER=
AI_DEFAULT_MODEL=
AI_API_KEY=
```
Validate environment at startup. Set initial owner password through one-time setup, not committed env.

## Scripts
`dev`, `build`, `start`, `lint`, `typecheck`, `test`, `test:e2e`, `db:generate`, `db:migrate`, `db:check`, `backup:create`, `backup:export`, `backup:verify`, `backup:restore`.

## Conventions
- Strict TypeScript.
- Prefer server components; client components only for interaction.
- Thin route handlers; services contain business logic.
- Repositories own SQL.
- Zod at every external boundary.
- No DB calls from UI.
- UTC persistence; configured timezone for display.
- Structured logs and request IDs.
- Every feature includes tests and docs.

## Editor
Wrap BlockNote; define supported blocks and schema version. Implement uploadFile through media API. Autosave with debounce and optimistic concurrency. Show saving/saved/error/offline. Recover unsaved work locally. On conflict, prompt user; never silently overwrite. Shared renderer for preview/public. Test JSON roundtrip and Markdown import/export.

## Media
Store under DATA_DIR. Opaque keys. Validate actual file format, size and pixel dimensions. Sharp resource limits. Write temp then atomic rename. Persist metadata only after file write. Reconcile orphan files. Check references before delete.

## AI
Provider adapter; timeouts, cancellation, rate limits and usage tracking. Minimize prompt logs. Explicitly disclose private-content transmission. Preview output before insertion. Mock provider in tests.

## Analytics
Same-origin endpoint. Never block page rendering. No raw IP. Document PV/UV definition. Filter bots and private pages. Retention cleanup and global switch.

## Tests
Unit: slug normalization, visibility policy, markdown conversion, wikilinks, path validation, anonymization, provider mapping.
Integration: content transactions, taxonomy, FTS, revisions, media, import idempotency, backup/restore.
E2E: owner setup/login; create post; paste image; preview/publish; verify old ID URL; private note 404; backlink; mocked AI suggestion; analytics; restore to clean instance.

## Deployment
One persistent Node.js process behind HTTPS reverse proxy. Persistent DATA_DIR. Secure cookies. Off-machine backups. Restart policy, log rotation, health and disk monitoring. No ephemeral serverless filesystem or multiple app replicas with separate volumes.

## Backup/restore
Backup includes consistent SQLite snapshot, uploads, themes/plugins and manifest with app/schema versions and checksums. Restore: maintenance mode; pre-restore backup; extract temporary; verify checksums and SQLite integrity; verify schema; swap; restart; smoke test; exit maintenance mode.

## Definition of done
Requirements met; validation/auth present; loading/error states; tests, lint, typecheck and build pass; accessibility basics checked; docs updated; backup/migration impact reviewed.
