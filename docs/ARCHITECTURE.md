# Architecture — Personal CMS

## 1. Decisions
Next.js App Router + React + TypeScript; persistent Node.js LTS process; Drizzle ORM; SQLite; BlockNote; Tailwind/shadcn; SQLite FTS5; local media; Sharp; Zod; Vitest and Playwright. Modular monolith, not microservices.

SQLite and local uploads require a persistent writable disk and one app instance. Do not use ephemeral serverless storage or independent replicas.

## 2. Runtime surfaces
- Public site: published content, category/tag pages, RSS and sitemap.
- Admin: editor, media, taxonomy, knowledge, AI, analytics and settings.
- Same-origin REST API.
- In-process scheduler for scheduled publication, cleanup and maintenance.

## 3. Suggested structure
```text
src/
  app/(public)/
  app/admin/
  app/api/v1/
  modules/{auth,content,editor,taxonomy,media,themes,plugins,knowledge,ai,analytics,search,seo,migration,backup,scheduler}/
  core/{database,events,hooks,storage,config,logger}/
  components/
  lib/
drizzle/
themes/default/
plugins/
data/                 # runtime only, not committed
docs/
tests/
```

## 4. Boundaries
Routes call application services. Services call repositories or exported interfaces. Repositories own SQL. UI never queries DB directly. Each module owns its validation, types and tests. Do not write directly to another module's tables.

## 5. Content and rendering
One `posts` model supports post/page/note. Status and visibility are separate. Canonical content is versioned BlockNote JSON; Markdown is interchange format. A shared renderer powers preview and public pages. Unknown blocks must be preserved and rendered safely. Never execute arbitrary HTML/scripts from content.

## 6. Media
Validate authentication, size, actual MIME and decoded format. Generate opaque storage key. Write original and variants atomically. Store relative key in DB. Resolve paths under DATA_DIR and reject traversal. Check references before deletion.

## 7. Knowledge
SQLite triggers refresh the wiki references, normalized target names and separate FTS5 indexes in the same transaction as a post change. Every connection that writes posts must call `registerKnowledge` to install `ink_document` and `ink_key`. Backlinks use the live resolution view, and renaming a note rewrites uniquely resolved private note references in the same transaction with revision history. Articles and pages are left untouched. The owner graph is limited to depth 3, 32 nodes and 80 edges. Public search only uses `public_fts`. Collections and the global note graph are owner-only. Notes cannot enter the publication queue.

## 8. AI
Provider adapter with text generation and optional embeddings. AI optional. Explicit user action required for private-content transmission. Output must be previewed and accepted. V1 Q&A uses FTS with source citations; no vector DB.

## 9. Themes/plugins
M4.5 imports one theme from `src/themes/default/` at build time. Appearance settings are stored in `DATA_DIR/site.json`. See the [theme guide](THEMES.md) for the current implementation and customization steps.

Themes are presentation packages with manifests and schema-driven settings. No DB/secrets access. V1 plugins are trusted local extensions only; do not dynamically execute arbitrary uploaded code. Hooks: `content.beforeCreate`, `content.afterCreate`, `content.beforeUpdate`, `content.afterPublish`, `media.afterUpload`.

## 10. Analytics
First-party minimal event collection: path, content ID, timestamp, coarse device, referrer domain and short-lived pseudonymous visitor token. No raw IP; no private note tracking. Analytics must not block rendering.

## 11. URL contract
Canonical article path must preserve Typecho's existing ID-based URL. Use `/archives/{publicId}/` only after verifying the exact Typecho permalink pattern. Imported `cid` becomes immutable public ID where possible. Article slugs are metadata only. Standalone pages may use a root slug as their canonical URL while retaining numeric access. IDs are never reused. Preserve verbatim legacy URL mappings. Test slash behavior, encoding, collision and old-link resolution.

## 12. Security
Argon2id or maintained password hashing; HttpOnly/Secure/SameSite cookies; CSRF/origin checks; Zod validation; rate limits; parameterized SQL; foreign keys; WAL where appropriate; secrets out of source/client; atomic writes and verified backups.
