# Product Requirements — Personal CMS V1.0

## 1. Vision
A lightweight personal publishing and knowledge platform combining:
1. Blog: comfortable block-based writing and publishing.
2. Knowledge: private notes, wikilinks, backlinks, collections and search.
3. Agent integration through scoped draft writing and public Markdown reading.
4. Analytics: privacy-minimized first-party site metrics.

## 2. Product constraints
- One owner account in V1; no public registration or multi-tenancy.
- Single persistent Node.js process.
- SQLite and local filesystem storage.
- Works without an AI provider.
- All content exportable; Markdown is an interchange format.
- Typecho content and public URLs must be preserved.

## 3. Core modules and priorities
| Module | V1 scope | Priority |
|---|---|---|
| Auth | First-run owner setup, login/logout, sessions | P0 |
| Content | Posts, pages, notes, drafts, publish, schedule, revisions | P0 |
| Editor | BlockNote, autosave, preview, Markdown import/export | P0 |
| Media | Upload, clipboard paste, drag/drop, variants, references | P0 |
| Migration | Typecho SQLite and uploads import, dry run, report | P0 |
| Themes | Default theme, theme manifest/config schema | P1 |
| Knowledge | Private notes, wikilinks, backlinks, FTS5, collections | P1 |
| Agent writing | Scoped MCP tools for private drafts and owner review | P1 |
| GEO | Public discovery via llms.txt and per-document Markdown | P1 |
| Analytics | PV/UV, trends, top posts, sources, retention | P1 |
| SEO | Metadata, canonical, sitemap, RSS, redirects | P0/P1 |

## 4. Content types and visibility
Types: `post`, `page`, `note`.
Statuses: `draft`, `published`, `scheduled`, `archived`.
Visibility: `public`, `unlisted`, `private`.

Private notes are admin-only and must return 404 from public endpoints. Unlisted content is omitted from sitemap, feeds and search. Public content requires published status and publication time reached.

## 5. Editor
BlockNote is the primary editor. Support headings, paragraphs, lists, quote, links, images, code, tables and divider in P0. Images must support drag/drop and clipboard paste with upload progress. Autosave must show saving/saved/error/offline state and prevent silent overwrite. Preview must use the same renderer as public pages. Markdown import/export is required; do not maintain two independent editable sources of truth.

## 6. Media
Local storage under `DATA_DIR`; store relative opaque keys in SQLite. Validate actual file type, size and image dimensions. Generate thumbnails/WebP using Sharp. Track references so deletion cannot silently break posts. External object storage is deferred but a provider interface may be defined.

## 7. Knowledge
Support private notes, `[[wikilinks]]`, outgoing links, backlinks, unresolved links, bounded graph visualization and collections. Use SQLite FTS5 first. Public search must never query private records.

## 8. Agent access and optional AI
M6 writers use dedicated credentials to work on private drafts until owner takeover. M7 readers can discover published public posts and pages through `/llms.txt` and fetch Markdown without a token. Public exports derive from the same saved blocks as HTML. Exclude unlisted content, private notes and nonpublic assets from these endpoints even for logged-in visitors.

Built-in AI moves to M9 after V1.0. Support opt-in summaries, title and tag suggestions, selected-text rewriting, translation and FTS-based Q&A with citations. Require preview and acceptance before insertion. Do not silently send private notes to providers.

## 9. Analytics
First-party page-view tracking. Report PV/UV, trends, top posts, referrer domains and coarse device categories. Do not store raw IP. Exclude private notes. Analytics failure must not block page rendering. Add retention controls and an off switch.

## 10. URL compatibility — hard requirement
- Existing Typecho article URLs must continue to resolve exactly.
- Preserve Typecho numeric `cid` as immutable `publicId` for imported articles whenever possible.
- Intended route is `/archives/{publicId}/`; verify actual Typecho permalink config and trailing slash before coding.
- Slug is editable metadata, never the canonical route key.
- Changing title or slug must not change public URL.
- Never recycle a deleted public ID.
- Posts use the ID-based canonical URL in sitemap, RSS and metadata. Standalone pages use their custom slug when set. Both retain stable ID-based Markdown URLs.
- Test representative old URLs with no redirect when the route is preserved.

## 11. Acceptance criteria
- Owner can create/edit/publish a post with pasted/uploaded images.
- Autosave and preview work; revisions can be restored.
- Private notes are inaccessible publicly.
- Typecho posts, taxonomy and media import with a report.
- Existing article URLs remain unchanged.
- Backlinks and FTS search work.
- Public Markdown exports respect publication time, visibility and withdrawal.
- Analytics dashboard works without third-party tracking.
- Backup restores DB and media to a clean install.
