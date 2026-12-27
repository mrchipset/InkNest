# Codex implementation instructions

You are implementing the Personal CMS described in `docs/`. Treat those documents as the product and engineering baseline.

## Before coding
1. Read every document in `docs/`.
2. Summarize architecture decisions, unresolved assumptions and risks.
3. Inspect the repository. Do not overwrite existing files without understanding them.
4. Create `IMPLEMENTATION_NOTES.md` with decisions and any necessary deviations.
5. Do not start the Typecho import until a copy of the database and uploads is available.

## Non-negotiable requirements
- Single-owner personal CMS for V1; no public registration or multi-tenancy.
- Next.js App Router, React, TypeScript, Drizzle ORM, SQLite, BlockNote.
- Modular monolith; no microservices, Redis, Elasticsearch or external vector database in V1.
- Blog must work with AI disabled.
- Private notes must never leak into public routes, feeds, sitemap, search, analytics or metadata.
- AI output is a suggestion and must be explicitly accepted before modifying content.
- SQLite and media storage require persistent local storage.
- Typecho source DB must be treated read-only.
- **Preserve Typecho public article URLs exactly.** Keep imported numeric `cid` as the immutable public ID when possible. Target route is `/archives/{publicId}/`, but verify the actual Typecho permalink settings and trailing-slash behavior from the supplied source before implementation. Never make slug the canonical route key.
- Back up before migrations and test restore.

## Development discipline
- Implement in milestones from `docs/TASKS.md`.
- Start with M0 and M1 only.
- Use numbered Drizzle/SQL migrations; never destructive schema sync in production.
- Validate all external input with Zod.
- Keep database access server-only and behind repositories/services.
- Add unit/integration/E2E tests with each milestone.
- Do not invent details about the Typecho schema; inspect a sanitized copy and document findings.
- If a requirement is ambiguous and affects data loss, URL compatibility, privacy or security, ask the user before choosing.

## First deliverable
Implement repository foundation, environment validation, database connection/migration framework, owner first-run setup and authentication. Do not implement AI, analytics or import until the foundation passes tests.
