# Development Backlog

Implement in dependency order. Do not build all features in one pass.

## M0 — Foundation
- [x] Pin Node/pnpm/toolchain.
- [x] Initialize Next.js App Router, TypeScript strict mode.
- [x] Add lint, typecheck, tests and CI.
- [x] Add env validation, logger, request IDs.
- [x] Create module structure and health endpoint.
Acceptance: clean clone installs, passes checks and starts.

## M1 — Database and owner auth
- [x] Drizzle SQLite connection; foreign keys and WAL.
- [x] Numbered migration ledger.
- [x] Users and sessions.
- [x] First-run owner setup.
- [x] Password hashing, secure cookies.
- [x] Login/logout/current-user APIs.
- [x] CSRF/origin protection and login rate limit.
Acceptance: no public registration; owner login/session revocation works.

## M2 — Content vertical slice
- [x] Posts repository/service.
- [x] Status and visibility policy.
- [x] Categories/tags and relations.
- [x] Admin content list/editor shell.
- [x] Public post route and default theme.
- [x] ID-based canonical route; preserve Typecho `cid`.
- [x] Preview, slug metadata, canonical tags.
- [x] Tests proving title/slug changes do not change URL.
Acceptance: create draft, preview and publish; private returns 404; route uses stable public ID.

## M3 — Block editor and media
- [x] BlockNote wrapper/schema.
- [x] Media upload API and validation.
- [x] Drag/drop and clipboard paste.
- [x] Sharp variants and media library.
- [x] Media references and safe deletion.
- [x] Autosave and optimistic concurrency.
- [x] Local draft recovery.
- [x] Responsive preview.
- [x] Markdown import/export.
- [x] Revision snapshots.
Acceptance: write, paste image, autosave, preview and publish without broken media.

## M3.5 — Writing and administration
- [x] Highlight code and offer language selection and copy.
- [x] Support collapsible callouts.
- [x] Navigate headings from a live outline.
- [x] Edit Markdown source with explicit apply and cancel.
- [x] Add a fullscreen focus mode.
- [x] Count words and estimate reading time.
- [x] Resize images and open a larger preview.
- [x] Edit table rows, columns and cell alignment.
- [x] Render KaTeX display math.
- [x] Render Mermaid flowcharts.
- [x] Remember the admin theme.
- [x] Share sidebar navigation across admin screens.
- [x] Combine title search with filters and sorting.
- [x] Move selected items to trash or restore them as drafts.
- [x] Switch between media grid and compact list.
- [x] Show keyboard shortcuts in the editor.

## M4 — Typecho migration
- [x] Inspect Typecho SQLite prefix and permalink config.
- [x] Read-only source adapter.
- [x] Map contents, categories, tags and relations.
- [x] Report excluded comments. Comment storage is outside this release.
- [x] Record author IDs and display names without importing credentials.
- [x] Copy supported attachments and rewrite references.
- [x] Preserve numeric cid as public ID where possible.
- [x] Preserve legacy URLs where available and report collisions in dry runs.
- [x] Idempotent import and redirects only for changed paths.
- [x] Verify mappings and rehearse rollback on a separate database.
Acceptance: source untouched; sampled old URLs resolve exactly; counts and unresolved items reported.

## M4.5 — Public reading experience
- [x] Isolate the default theme and its settings schema.
- [x] Redesign the homepage with excerpts and pagination.
- [x] Improve typography and estimate reading time.
- [x] Link nested headings and track reading progress.
- [x] Browse archives by month, category and tag.
- [x] Search published public posts by title, excerpt and block text.
- [x] Navigate to older and newer public posts.
- [x] Recommend posts with shared tags and categories.
- [x] Remember light, dark and system color preferences.
- [x] Support narrow screens and collapsible outlines.
- [x] Configure the site identity, logo and navigation in the admin.
Acceptance: public listings exclude private, unlisted and unpublished entries. Numeric permalinks and legacy redirects remain stable.

## M4.6 — Packaging and release automation
- [x] Reuse CI checks on branches, pull requests and release tags.
- [x] Retain failed Playwright reports and screenshots for five days.
- [x] Build a non-root Linux image with the management and migration CLIs.
- [x] Test Compose startup and volume persistence across container recreation.
- [x] Validate local Docker builds and publish source-based GitHub releases.
- [x] Document deployment, upgrades, backups and recovery in both languages.
- [x] Add the MIT license, a contribution guide and issue forms.
- [x] Add badges and screenshots built from demo content.
Acceptance: a clean host can build and start the project from the source archive.

## M5 — Knowledge
- [x] Private note type.
- [x] Wikilink parser/resolver.
- [x] Outgoing links/backlinks.
- [x] Unresolved links.
- [x] FTS5 and separated public/private search.
- [x] Knowledge search.
- [x] Bounded graph and collections.
Acceptance: private data never leaks; backlinks update after edits.

## M5.5 — Private knowledge management

- [x] Require sign-in for notes and collections and reject publication and scheduling.
- [x] Complete wiki references and preview saved links.
- [x] Update private references on rename with revision history.
- [x] Explore the global note graph and inspect isolated notes and broken references.
- [x] Move notes and folders by drag and drop or buttons.
- [x] Import Markdown files or Obsidian directories and export Markdown as ZIP.

## M5.6 — Standalone pages

- [x] Dedicated management and isolated page drafts.
- [x] Root paths with stable numeric URLs and legacy redirects.
- [x] Page layout and theme template registration with preview.
- [x] Publication-aware navigation and persistent page ordering.

## M6 — Agent writing

- [x] M6.0 Writer identity, token lifecycle, scoped quotas.
- [x] M6.1 Isolated bearer API for private drafts and public lookups.
- [x] M6.2 Markdown conversion and private image uploads.
- [x] M6.3 Local stdio MCP server with eight tools.
- [x] M6.4 Admin controls and operation history.
- [x] M6.5 Review queue, ownership transfer and version conflicts.
- [x] M6.6 Bilingual setup examples and integration tests.

## M7.0 — SEO, GEO and public distribution

- [x] Share a public-only query across exports. Include published posts and standalone pages whose publication time has arrived. Exclude unlisted content even when its HTML URL is directly accessible.
- [x] Render `/archives/{publicId}.md` as UTF-8 `text/markdown` from saved blocks on the server. Include title, canonical HTML URL, publication and modification dates. Preserve headings, lists, tables, code fences, callouts, alt text and absolute links to public assets.
- [x] Generate `/llms.txt` with a site description and grouped Markdown links to public pages and recent posts. Link to a paginated archive for older posts. Keep summaries short and point to individual documents for full text.
- [x] Advertise Markdown with an alternate link on canonical HTML pages, including pages with custom slugs. Keep public reading independent of the M6 writer token and any AI provider.
- [x] Audit existing SEO metadata and canonical URLs. Add Open Graph, JSON-LD, sitemap, RSS, redirects and robots rules.
- [x] Test direct requests and index entries for drafts, future posts, deleted, private and unlisted content, notes and restricted media. Verify edits and withdrawals invalidate cached exports. Check legacy routes and custom page slugs for conflicts.

Acceptance requires an anonymous client to discover and read a public article from `/llms.txt` without JavaScript. After withdrawal, its Markdown URL returns 404 and its index entry disappears.

## M7.1 — Analytics
- [x] Privacy-minimized events and daily PV/UV definition.
- [x] Bot classification, browser view deduplication and privacy opt-outs.
- [x] Owner dashboard with trends, top content, sources, devices and agent rankings.
- [x] Configurable collection, automatic retention cleanup and manual cleanup.
- [x] Track requests for Markdown and discovery files separately from reader page views. Do not infer a human or bot identity from the requested format alone.
Acceptance: analytics failure does not affect rendering; private content excluded.

## M7.2 — Reading experience

- [x] M7.2.1 Local typography, spacing and width preferences.
- [x] M7.2.2 Resume public posts, copy heading links, retain numbered anchors and navigate on mobile.
- [x] M7.2.3 Code navigation, highlighted lines, grouped examples, table copying and fullscreen views.
- [x] M7.2.4 Image pan, zoom and gallery controls, plus fullscreen Mermaid diagrams.
- [x] M7.2.5 Focus mode with keyboard exit.
- [x] M7.2.6 Share canonical links, copy or download public Markdown, and print.
- [x] M7.2.7 Show update dates and reading times, excluding immediate neighbors from related posts.

## M7.3 — Series and tutorials

- [x] Manage series, chapter membership, order, visibility and home recommendations.
- [x] Show featured series on the homepage and publish a directory and individual series pages.
- [x] Navigate between chapters, resume locally and track completed chapters.
- [x] Expose ordered Markdown indexes, llms.txt links, structured data and sitemap entries for public series.

## M8 — Backup and release

- [x] M8.0 Portable backups. Export a consistent SQLite snapshot, media, site settings, runtime themes/plugins and a versioned checksum manifest. Verify the bundle and restore into a new directory. Test corrupt and incomplete backups.
- [x] M8.1 Controlled recovery. Block writes during maintenance, take and verify a pre-restore backup, rehearse switching directories, restarting and rolling back. Keep the old data until smoke tests pass.
- [x] M8.2.1 Configure timezone and upload limits within deployment ceilings.
- [x] M8.2.2 Schedule, reschedule and cancel posts and pages. Publish without reader traffic and catch up after maintenance.
- [x] M8.2.3 Rotate structured logs and restrict log access to the owner.
- [x] M8.2.4 Check SQLite, disk space, queue and storage usage.
- [x] M8.2.5 Export a redacted diagnostics report.
- [x] M8.2.6 Count backup usage and support opt-in verified retention for managed backups.
- [x] M8.3.1 Audit mobile layouts and keyboard accessibility. Test the skip link, small viewports and short desktop menus in Playwright.
- [x] M8.3.2 Rehearse Typecho import, repeat import, verified restore and corrupt backup rejection in isolation. Check private drafts and media access.
- [x] M8.3.3 Check clean Docker deployment and recovery without the original volume. Document deployment, migration and recovery checks.
- [ ] M8.4 V1.0. Verify all gates, record compatibility and rollback steps, prepare release notes, then obtain owner approval before publishing.

Acceptance: a clean machine restores content and media correctly, private content stays private, and failed restores leave the previous site usable.

## M9 — Optional built-in AI after V1.0

- [ ] AIProvider interface/config.
- [ ] Secret handling, timeout, cancellation, rate limit.
- [ ] Summary/title/tag suggestions.
- [ ] Rewrite/translation.
- [ ] Assistant sidebar and accept flow.
- [ ] FTS-based Q&A with citations.
- [ ] Mock provider tests.

AI remains optional. Require explicit acceptance before applying suggestions.

## Out of scope V1
Multi-tenancy, public registration, real-time collaboration, public plugin marketplace, arbitrary third-party plugin execution, Kubernetes, distributed services, external vector DB and native mobile apps.

## Release gates
Alpha: M0–M3. Migration beta: M4 tested on copy of real Typecho DB. Feature beta: M5–M7. V1: M8, restore rehearsal and no known private-content exposure.

## Work item template
Goal; scope/non-goals; modules/tables; API/UI changes; security/privacy; migration/backup impact; acceptance; tests; documentation.
