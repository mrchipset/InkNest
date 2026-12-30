# REST API Contract

Base: `/api/v1`. JSON by default. Admin uses secure session cookies. Breaking changes require API version update.

## Response format
Success: `{ "data": {}, "meta": {} }`
Error: `{ "error": { "code": "VALIDATION_ERROR", "message": "...", "details": [], "requestId": "..." } }`

List endpoints: page/pageSize/sort/q; default pageSize 20, max 100. Use 401/403/404/409/413/422/429 appropriately. Never return stack traces or secrets.

## Auth
- POST `/auth/login`
- POST `/auth/logout`
- GET `/auth/me`
- POST `/auth/password`
- GET `/auth/sessions`
- DELETE `/auth/sessions/:id`

No public registration. CSRF/origin checks on mutations.

## Content
- GET/POST `/posts`
- GET/PATCH/DELETE `/posts/:id`
- POST `/posts/:id/publish`
- POST `/posts/:id/unpublish`
- POST `/posts/:id/schedule`
- POST `/posts/:id/restore`
- GET `/posts/:id/revisions`
- POST `/posts/:id/revisions/:revisionId/restore`
- GET `/posts/:id/preview`

Payload includes type, title, slug, excerpt, versioned Block JSON, status, visibility, categoryIds, tagIds, SEO and allowComments. Use optimistic concurrency; stale writes return 409.

## Public routes/API
- GET `/public/posts`
- GET `/public/posts/:publicId`
- GET `/public/pages/:slug` (or ID route if configured)
- GET `/public/categories`
- GET `/public/tags`
- GET `/public/search`
- GET `/public/feed.xml` redirects to `/rss.xml`
- GET `/public/sitemap.xml` redirects to `/sitemap.xml`

Every public query enforces published status, publication time and visibility. Private content returns 404. Unlisted content excluded from feeds, sitemap and search.

## Public distribution

These paths start at the site root. Anonymous GET requests return UTF-8 documents directly. No MCP connection, JavaScript or session is required.

| Path | Response |
| --- | --- |
| `/llms.txt` | Site description, public pages and links to the latest 20 public posts. Follow the next link to `/llms.txt?page=2` and beyond. |
| `/archives/{publicId}.md` | Markdown for one public post or page with a canonical HTML link, dates and absolute image URLs. |
| `/rss.xml` | RSS 2.0 with the latest 20 public post summaries. Legacy feed paths redirect here. |
| `/sitemap.xml` | Canonical public HTML URLs including custom page slugs. |
| `/robots.txt` | Crawler rules and the sitemap URL. |

The export routes use `Cache-Control: no-store`. Private, unlisted, withdrawn and future documents return 404 for Markdown, even with an owner session. The HTML route still supports direct unlisted access. A withdrawal cannot retract copies already fetched by external clients.

## URL contract — required
Canonical article URL is ID-based and must match the existing Typecho permalink exactly. Expected format is `/archives/{publicId}/`, but inspect the original Typecho config and sample URLs before implementation. Imported numeric `cid` becomes immutable `publicId` where possible. New posts receive a stable non-recycled ID. Slug is metadata only. API returns `id`, `publicId`, `slug` and `canonicalUrl` separately. Title/slug edits cannot change canonical URL.

## Taxonomy and collections
CRUD `/categories`, `/tags`, `/collections`; PUT `/collections/:id/posts` replaces ordered membership. Reject category cycles.

## Media
GET `/media`; POST `/media/upload`; GET/PATCH/DELETE `/media/:id`; GET `/media/:id/references`; GET `/media/:id/file`. Owner-only upload, actual file type validation, size/pixel limits, never accept filesystem paths.

## Knowledge
All knowledge routes require the owner session. GET `/knowledge/links/:postId`, `/knowledge/backlinks/:postId` or `/knowledge/connections/:postId` retrieves saved references by UUID. GET `/knowledge/unresolved` returns up to 100 missing or ambiguous references. GET `/knowledge/graph?rootId=...&depth=...` accepts depths 1–3 with a 32-node, 80-edge cap. GET `/knowledge/search?q=...&type=note&page=1` supports optional filters and 20 results per page. POST `/knowledge/reindex` rebuilds both indexes and links. PUT `/collections/:id/posts` accepts `{"postIds":["…"]}` in display order. Collections are private. Setting `isPublic: true` or attempting to publish or schedule a note returns 422. The public collections endpoints are retired.

GET `/knowledge/tree` lists active private notes and folders. POST to the same path with `action` set to `create` (name, parentId), `rename` (id, name), `move` (folder id, parentId), `place` (note id, parentId) or `remove` (empty folder id). Use null for the root parentId. POST `/knowledge/import` takes title, path (array of folder names) and contentJson. Each request imports one private note atomically, up to 1 MiB of JSON. Duplicate names in a folder return 422.

## AI
Provider CRUD under `/ai/providers`; POST `/ai/summary`, `/ai/title-suggestions`, `/ai/tag-suggestions`, `/ai/rewrite`, `/ai/translate`, `/ai/ask`; GET `/ai/tasks/:id`; POST `/ai/tasks/:id/cancel`. Owner-only, rate-limited, explicit content selection. AI output requires explicit accept action. Q&A returns source IDs/excerpts.

## Analytics
All paths use the `/api/v1` prefix. Writes require a matching Origin and `X-CMS-Request: 1`.

- POST `/analytics/collect` accepts an anonymous visible HTML view. Supply a daily random UUID in `visitor`, numeric public ID or a supported index path in `target`, and optionally a source origin in `referrer`. The response does not reveal whether the event was counted. The server checks current visibility and ignores admin sessions, known bots and privacy opt-outs. Document requests are recorded independently on the server.
- Owner-only GET `/analytics/overview`, `/analytics/trends`, `/analytics/top-posts`, `/analytics/agents`, `/analytics/clients`, `/analytics/devices` and `/analytics/sources` accept `days=7` (default), 30, 90 or 365. Trends include today and zero-fill missing days. The sum of daily UV counts measures visitor-days. Agent and crawler counts overlap resource counts.
- Owner-only PATCH `/analytics/settings` accepts a boolean `enabled` and integer `retentionDays` between 1 and 365. Defaults are enabled and 90 days. POST `/analytics/retention/run` removes expired events under the current policy and returns `removed`. Reading a report or recording a visit also triggers lazy daily cleanup.

## Migration and backup

Use `pnpm backup:export <bundle>`, `pnpm backup:verify <bundle>` and `pnpm backup:restore <bundle> <new-data-dir>` for offline recovery. Restoring through the CLI leaves the running site unchanged.

M8.1 adds owner-only GET `/backup` (maintenance status, previous restore and local bundle list) and POST `/backup` with the usual same-origin and session checks. POST accepts one of these JSON bodies:

- `{"action":"create"}` creates and checks a local bundle.
- `{"action":"verify","id":"manual-example"}` verifies a directory in `DATA_DIR/backups`.
- `{"action":"maintenance","enabled":true}` pauses site traffic. Set `enabled` to false to reopen.
- `{"action":"restore","id":"manual-example","password":"<current password>"}` requires maintenance mode and a matching owner. It creates a safety backup, validates a new instance, preserves current owner credentials, invalidates sessions and revokes agent tokens. Success reopens the site. Reauthenticate before the next call.

See [recovery instructions](DEPLOYMENT.zh.md#后台维护与恢复). Failed checks leave maintenance enabled. HTTP 503 indicates maintenance or competing operations.

Planned HTTP routes include POST `/migration/typecho/inspect`, `/migration/typecho/preview`, `/migration/typecho/run` and GET `/migration/jobs/:id`. Import reads the source without modifying it.

## System

- GET `/system/health` is a public availability probe. The other operations below require an owner session.
- GET `/settings` returns `options`, the deployment timezone and upload ceiling. PATCH `/settings` accepts the complete options object, e.g. `{"timezone":"Asia/Shanghai","uploadBytes":null,"keep":0}`. Null inherits the deployment value. Set `keep` to zero to disable pruning or 2–100 to retain the newest registered manual backups after the next successful dashboard backup. Protected restore sources and safety copies are excluded.
- GET `/system/diagnostics` runs database integrity and foreign key checks and reports disk space, storage sizes in bytes, scheduler queue, errors and runtime versions. No raw log entries are included.
- GET `/system/logs` returns up to 200 recent structured events, newest first. Request bodies, URLs, headers and exception messages are excluded.
- During maintenance owners can use these GET routes. Settings changes and scheduled publication pause until maintenance ends.

Planned theme routes include GET `/themes`, POST `/themes/:id/activate` and GET/PATCH `/themes/:id/settings`.

All input is Zod-validated. Admin routes authenticate and authorize. Apply CSRF, origin checks and rate limits.
## Standalone pages

The authenticated posts API accepts `type: "page"` on creation. Pages support `pageNav` (boolean) and `pageTemplate` (registered theme key). The normalized slug chooses a single root path. Keep it empty for numeric URLs. Reserved and duplicate page paths return 422.

PUT `/pages/order` requires an owner session and JSON arrays `previous` and `order`, each containing the full list of active page UUIDs exactly once. A stale previous order returns 409. Sorting leaves content revisions unchanged.
## Agent API

The eight [writer endpoints](MCP.md) use a separate Bearer token. Do not supply a session cookie. Use HTTPS outside local development. Requests with an Origin must match APP_URL. Lists of drafts and public search hits contain 20 items per page. Only the writer's active private drafts are accessible.

Create with JSON `title` and `markdown` (up to 100000 characters), optionally `slug`, `excerpt`, `categories` and `tags`. PATCH requires a positive `version` and one or more changed fields. Both accept up to 1 MiB of JSON. Unknown fields are rejected. For direct HTTP clients, POST multipart field `file` to `/agent/images` first, then reference the returned relative `url` in Markdown. External images and raw HTML are rejected. 401 indicates invalid credentials, 403 transport or permission restrictions, 404 an inaccessible resource, 409 a version conflict, 413 excessive size, 422 invalid content and 429 a UTC daily quota.

Owner session endpoints use the normal Origin and X-CMS-Request checks. GET `/agents` lists writers and audit events. POST `/agents` accepts action `create` with name and optional canUpload, draftLimit, uploadMiB, days, or `configure` with id and the full policy. Actions `rotate`, `enable` and `revoke` take id and respectively optional days, required enabled, or no additional fields. Create and rotate return the new token once. POST `/agents/claim/{postId}` with version to take over a draft.
