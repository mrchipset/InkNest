# Database Design — SQLite + Drizzle

## 1. Conventions
UUID TEXT primary keys except integer event sequence IDs. Store UTC Unix milliseconds. Enable `PRAGMA foreign_keys=ON` on every connection. Commit numbered SQL migrations. Use validated JSON TEXT. Store media relative keys. Use online backup API/consistent snapshot.

## 2. Core tables
- `users(id, username, email, password_hash, display_name, created_at, updated_at)`
- `sessions(id, user_id FK, token_hash UNIQUE, expires_at, created_at, last_seen_at)`
- `posts(id, public_id UNIQUE, type, title, slug, excerpt, content_json, content_markdown, content_schema_version, status, visibility, cover_media_id FK, author_id FK, canonical_url, seo_title, seo_description, allow_comments, is_pinned, published_at, scheduled_at, created_at, updated_at, deleted_at)`
- `post_revisions(id, post_id FK, title, content_json, content_schema_version, revision_note, created_at)`
- `categories(id, name, slug UNIQUE, description, parent_id FK, sort_order, created_at, updated_at)`
- `tags(id, name, slug UNIQUE, description, created_at)`
- `post_categories(post_id FK, category_id FK, composite PK)`
- `post_tags(post_id FK, tag_id FK, composite PK)`
- `media(id, original_name, storage_key UNIQUE, mime_type, size_bytes, width, height, alt_text, caption, checksum_sha256, created_at, updated_at, deleted_at)`
- `media_variants(id, media_id FK, variant_name, storage_key UNIQUE, mime_type, size_bytes, width, height, UNIQUE(media_id, variant_name))`
- `media_references(id, media_id FK, post_id FK, block_id, reference_type)`
- `collections(id, title, slug UNIQUE, description, is_public, created_at, updated_at)`
- `note_folders(id, parent_id FK, name)` with sibling name uniqueness and `note_locations(post_id PK, folder_id FK)` for private notes. Unassigned notes appear at the root.
- `collection_posts(collection_id FK, post_id FK, sort_order, composite PK)`
- `knowledge_links(source_id FK, target_key, label, composite PK)` and `knowledge_names(name, post_id FK, composite PK)`. The `resolved_links` view returns a target only for a unique match.
- `settings(key PK, value_json, updated_at)`
- `ai_providers(id, name, provider_type, base_url, model, api_key_ciphertext, enabled, config_json, created_at, updated_at)`
- `ai_tasks(id, task_type, provider_id FK, model, status, input_hash, result_json, error_code, created_at, completed_at)`
- Migration 0010 adds `analytics_events(id, day, created_at, kind, audience, page, post_id, visitor, source, device, client)`. The day uses the configured site timezone. Only reader events have a daily visitor digest. Deleting a post permanently cascades to its events.
- `analytics_settings(id, enabled, retention_days, cleaned_day)` stores the single site policy and last cleanup date. Events are indexed by day and audience, post and day, and visitor, path and timestamp.
- `redirects(id, source_path UNIQUE, target_path, status_code, created_at)`
- `migration_jobs(id, source_type, source_fingerprint, status, report_json, started_at, completed_at, created_at)`
- `legacy_mappings(id, source_type, source_table, source_id, target_type, target_id, legacy_url, created_at, UNIQUE(source_type, source_table, source_id))`
- `system_logs(id INTEGER PK, level, module, message, context_json, created_at)`
- `knowledge_fts` and `public_fts` use SQLite FTS5 trigram tokenization for title, excerpt and body, with `public_id` as rowid. Short queries use a literal substring scan of the appropriate index.

## 3. Public ID strategy
`public_id` is the canonical route identity, distinct from internal UUID `id` and editable `slug`.
- For imported Typecho articles, preserve numeric `cid` as `public_id` if unique and valid.
- For new content, allocate monotonically increasing IDs from a dedicated sequence/identity table; do not reuse IDs.
- Use INTEGER if all IDs fit SQLite signed 64-bit range; otherwise canonical decimal TEXT. Confirm source IDs before choosing.
- Route format must match actual Typecho config; expected default target is `/archives/{publicId}/`.
- Add UNIQUE index on `public_id`; application checks collisions across all publicly routed content types.
- Slug edits never affect route.
- Keep exact source URL in `legacy_mappings.legacy_url`.

## 4. Indexes and constraints
Index posts by `(status,type)`, `(visibility,status)`, `published_at DESC` and `updated_at DESC`. Index taxonomy join reverse columns, revisions by `(post_id, created_at DESC)`, and knowledge links by source and target. Reject category parent cycles. Foreign key checks are part of diagnostics.

## 5. FTS rules
Maintain FTS in the same transaction as content writes. Public search indexes public published content only. Admin knowledge search can include private notes but must use authenticated service path. Never share a public query that can return private snippets.

## 6. Drizzle organization
`src/core/database/schema/{users,sessions,content,taxonomy,media,knowledge,ai,analytics,system}.ts`. Keep FTS5 and custom triggers in SQL migration files where needed.

## 7. Integrity and backup
Run `PRAGMA integrity_check` and `PRAGMA foreign_key_check`. Backup through SQLite online backup API or supported wrapper; include uploads, theme/plugin files and manifest. Restore into temporary directory, verify checksum and DB integrity, then swap.

Migration 0006 resets legacy note publication states and disables the legacy public collection flag. SQLite triggers reject publishing notes and changing their type. Migration 0007 adds note folders. Run `pnpm db:migrate` before starting the updated application.
Migration 0008 adds `posts.page_nav`, `page_order`, `page_template` and an index on type and slug. Page order zero means unranked, following explicitly sorted pages. The numeric URL remains available when a page has a custom canonical path.
Migration 0009 stores writer identities and token digests in `agents`, current Markdown and editable version in `agent_drafts`, agent-scoped image checksums in `agent_images`, and bounded operation metadata in `agent_events`. Daily counters reset on the first charge of a new UTC day. Explicit takeover clears the writer's Markdown copy. BlockNote content and revisions remain under the normal content service.
