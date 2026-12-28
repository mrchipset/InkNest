import type { ContentBlock } from "../../modules/editor/blocks";
import {
  check,
  primaryKey,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import {
  sqliteTable,
  text,
  integer,
  uniqueIndex,
  index,
  blob,
} from "drizzle-orm/sqlite-core";
export const users = sqliteTable(
  "users",
  {
    id: text().primaryKey(),
    username: text().notNull(),
    email: text(),
    passwordHash: text("password_hash").notNull(),
    displayName: text("display_name").notNull(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  () => [uniqueIndex("single_owner").on(sql`(1)`)],
);
export const sessions = sqliteTable(
  "sessions",
  {
    id: text().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: integer("expires_at").notNull(),
    createdAt: integer("created_at").notNull(),
    lastSeenAt: integer("last_seen_at").notNull(),
  },
  (t) => [index("session_expiry").on(t.expiresAt)],
);

export const publicIds = sqliteTable("public_ids", {
  id: integer().primaryKey({ autoIncrement: true }),
});
export const series = sqliteTable("series", {
  id: integer().primaryKey({ autoIncrement: true }),
  title: text().notNull(),
  description: text().notNull(),
  published: integer({ mode: "boolean" }).notNull(),
  featured: integer({ mode: "boolean" }).notNull(),
  rank: integer().notNull(),
  version: integer().notNull().default(1),
});
export const chapters = sqliteTable(
  "series_chapters",
  {
    postId: text("post_id")
      .primaryKey()
      .references(() => posts.id, { onDelete: "cascade" }),
    seriesId: integer("series_id")
      .notNull()
      .references(() => series.id, { onDelete: "cascade" }),
    position: integer().notNull(),
  },
  (t) => [uniqueIndex("series_position").on(t.seriesId, t.position)],
);
export const migrationRuns = sqliteTable("migration_runs", {
  id: text().primaryKey(),
  sourceId: text("source_id").notNull(),
  startedAt: integer("started_at").notNull(),
  finishedAt: integer("finished_at"),
  status: text({
    enum: ["running", "completed", "failed", "rolled_back"],
  }).notNull(),
  summary: text({ mode: "json" }).notNull(),
});
export const migrationMappings = sqliteTable(
  "migration_mappings",
  {
    sourceId: text("source_id").notNull(),
    kind: text().notNull(),
    sourceKey: text("source_key").notNull(),
    targetId: text("target_id").notNull(),
    sourceHash: text("source_hash").notNull(),
    targetHash: text("target_hash").notNull(),
    legacyPath: text("legacy_path"),
    runId: text("run_id")
      .notNull()
      .references(() => migrationRuns.id),
  },
  (t) => [
    primaryKey({ columns: [t.sourceId, t.kind, t.sourceKey] }),
    index("mapping_target").on(t.kind, t.targetId),
    uniqueIndex("legacy_path").on(t.legacyPath),
  ],
);
export const importedFiles = sqliteTable("imported_files", {
  id: text().primaryKey(),
  name: text().notNull(),
  checksum: text().notNull(),
  bytes: blob({ mode: "buffer" }).notNull(),
});
export const migrationChanges = sqliteTable(
  "migration_changes",
  {
    runId: text("run_id")
      .notNull()
      .references(() => migrationRuns.id),
    position: integer().notNull(),
    kind: text().notNull(),
    targetId: text("target_id").notNull(),
    before: text({ mode: "json" }),
    previousMapping: text("previous_mapping", { mode: "json" }),
    owned: integer({ mode: "boolean" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.runId, t.position] })],
);
export const posts = sqliteTable(
  "posts",
  {
    id: text().primaryKey(),
    publicId: integer("public_id")
      .notNull()
      .unique()
      .references(() => publicIds.id),
    authorId: text("author_id")
      .notNull()
      .references(() => users.id),
    type: text({ enum: ["post", "page", "note"] }).notNull(),
    title: text().notNull(),
    slug: text().notNull(),
    excerpt: text().notNull(),
    contentJson: text("content_json", { mode: "json" })
      .$type<ContentBlock[]>()
      .notNull(),
    contentSchemaVersion: integer("content_schema_version")
      .notNull()
      .default(1),
    status: text({ enum: ["draft", "published", "scheduled", "archived"] })
      .notNull()
      .default("draft"),
    visibility: text({ enum: ["public", "private", "unlisted"] })
      .notNull()
      .default("private"),
    pageNav: integer("page_nav", { mode: "boolean" }).notNull().default(false),
    pageOrder: integer("page_order").notNull().default(0),
    pageTemplate: text("page_template").notNull().default("default"),
    seoTitle: text("seo_title").notNull().default(""),
    seoDescription: text("seo_description").notNull().default(""),
    allowComments: integer("allow_comments", { mode: "boolean" })
      .notNull()
      .default(false),
    version: integer().notNull().default(1),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
    publishedAt: integer("published_at"),
    scheduledAt: integer("scheduled_at"),
    deletedAt: integer("deleted_at"),
  },
  (t) => [
    index("pages_slug").on(t.type, t.slug),
    index("posts_state").on(t.status, t.type),
    index("posts_visibility").on(t.visibility, t.status),
    index("posts_updated").on(t.updatedAt),
    index("posts_published").on(t.publishedAt),
    check(
      "note_private",
      sql`${t.type} != 'note' OR ${t.visibility} = 'private'`,
    ),
  ],
);
const term = () => ({
  id: text().primaryKey(),
  name: text().notNull(),
  slug: text().unique().notNull(),
});
export const categories = sqliteTable("categories", {
  ...term(),
  parentId: text("parent_id").references((): AnySQLiteColumn => categories.id),
});
export const tags = sqliteTable("tags", term());
const postId = () =>
  text("post_id")
    .notNull()
    .references(() => posts.id, { onDelete: "cascade" });
export const postCategories = sqliteTable(
  "post_categories",
  {
    postId: postId(),
    categoryId: text("category_id")
      .notNull()
      .references(() => categories.id),
  },
  (t) => [
    primaryKey({ columns: [t.postId, t.categoryId] }),
    index("by_category").on(t.categoryId, t.postId),
  ],
);
export const postTags = sqliteTable(
  "post_tags",
  {
    postId: postId(),
    tagId: text("tag_id")
      .notNull()
      .references(() => tags.id),
  },
  (t) => [
    primaryKey({ columns: [t.postId, t.tagId] }),
    index("by_tag").on(t.tagId, t.postId),
  ],
);

export const revisions = sqliteTable(
  "post_revisions",
  {
    id: text().primaryKey(),
    postId: postId(),
    version: integer().notNull(),
    title: text().notNull(),
    excerpt: text().notNull(),
    contentJson: text("content_json", { mode: "json" })
      .$type<ContentBlock[]>()
      .notNull(),
    contentSchemaVersion: integer("content_schema_version").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    uniqueIndex("revision_version").on(t.postId, t.version),
    index("revision_date").on(t.postId, t.createdAt),
  ],
);
export const media = sqliteTable("media", {
  id: text().primaryKey(),
  storageKey: text("storage_key").notNull().unique(),
  originalName: text("original_name").notNull(),
  mimeType: text("mime_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  width: integer().notNull(),
  height: integer().notNull(),
  checksum: text("checksum_sha256").notNull(),
  altText: text("alt_text").notNull().default(""),
  createdAt: integer("created_at").notNull(),
});
const mediaId = () =>
  text("media_id")
    .notNull()
    .references(() => media.id);
export const variants = sqliteTable(
  "media_variants",
  {
    id: text().primaryKey(),
    mediaId: mediaId(),
    name: text().notNull(),
    storageKey: text("storage_key").notNull().unique(),
    width: integer().notNull(),
    height: integer().notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    mimeType: text("mime_type").notNull(),
  },
  (t) => [uniqueIndex("variant_name").on(t.mediaId, t.name)],
);
export const refs = sqliteTable(
  "media_references",
  {
    id: text().primaryKey(),
    mediaId: mediaId(),
    postId: postId(),
    revisionId: text("revision_id").references(() => revisions.id, {
      onDelete: "cascade",
    }),
    blockId: text("block_id").notNull(),
  },
  (t) => [
    index("media_usage").on(t.mediaId, t.postId),
    index("post_media").on(t.postId, t.revisionId),
  ],
);
export const collections = sqliteTable("collections", {
  id: text().primaryKey(),
  title: text().notNull(),
  slug: text().notNull().unique(),
  description: text().notNull().default(""),
  isPublic: integer("is_public", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});
export const collectionPosts = sqliteTable(
  "collection_posts",
  {
    collectionId: text("collection_id")
      .notNull()
      .references(() => collections.id, { onDelete: "cascade" }),
    postId: text("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    sortOrder: integer("sort_order").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.collectionId, t.postId] }),
    index("collections_by_post").on(t.postId),
  ],
);
export const noteFolders = sqliteTable(
  "note_folders",
  {
    id: text().primaryKey(),
    name: text().notNull(),
    parentId: text("parent_id").references(
      (): AnySQLiteColumn => noteFolders.id,
      { onDelete: "restrict" },
    ),
  },
  (t) => [
    uniqueIndex("note_folder_path").on(sql`coalesce(${t.parentId},'')`, t.name),
  ],
);
export const noteLocations = sqliteTable(
  "note_locations",
  {
    postId: text("post_id")
      .primaryKey()
      .references(() => posts.id, { onDelete: "cascade" }),
    folderId: text("folder_id")
      .notNull()
      .references(() => noteFolders.id, { onDelete: "cascade" }),
  },
  (t) => [index("notes_in_folder").on(t.folderId)],
);
export const agents = sqliteTable("agents", {
  id: text().primaryKey(),
  ownerId: text("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text().notNull(),
  tokenHash: text("token_hash").unique(),
  enabled: integer({ mode: "boolean" }).notNull().default(true),
  canUpload: integer("can_upload", { mode: "boolean" }).notNull(),
  draftLimit: integer("draft_limit").notNull(),
  uploadMiB: integer("upload_mib").notNull(),
  expiresAt: integer("expires_at").notNull(),
  createdAt: integer("created_at").notNull(),
  lastUsedAt: integer("last_used_at"),
  usageDay: text("usage_day").notNull().default(""),
  draftsUsed: integer("drafts_used").notNull().default(0),
  bytesUsed: integer("bytes_used").notNull().default(0),
});
const agentId = () =>
  text("agent_id")
    .notNull()
    .references(() => agents.id, { onDelete: "cascade" });
export const agentDrafts = sqliteTable(
  "agent_drafts",
  {
    postId: text("post_id")
      .primaryKey()
      .references(() => posts.id, { onDelete: "cascade" }),
    agentId: agentId(),
    version: integer().notNull(),
    markdown: text().notNull(),
    claimedAt: integer("claimed_at"),
  },
  (t) => [index("agent_owned_drafts").on(t.agentId, t.claimedAt)],
);
export const agentImages = sqliteTable(
  "agent_images",
  {
    mediaId: text("media_id")
      .primaryKey()
      .references(() => media.id, { onDelete: "cascade" }),
    agentId: agentId(),
    checksum: text().notNull(),
  },
  (t) => [uniqueIndex("agent_image_checksum").on(t.agentId, t.checksum)],
);
export const agentEvents = sqliteTable(
  "agent_events",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    agentId: agentId(),
    action: text().notNull(),
    resource: text(),
    status: integer().notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("agent_events_by_agent").on(t.agentId, t.id)],
);
export const analyticsSettings = sqliteTable("analytics_settings", {
  id: integer().primaryKey(),
  enabled: integer({ mode: "boolean" }).notNull().default(true),
  retentionDays: integer("retention_days").notNull().default(90),
  cleanedDay: text("cleaned_day").notNull().default(""),
});
export const analyticsEvents = sqliteTable(
  "analytics_events",
  {
    id: integer().primaryKey(),
    day: text().notNull(),
    createdAt: integer("created_at").notNull(),
    kind: text({ enum: ["html", "markdown", "index"] }).notNull(),
    audience: text({
      enum: ["reader", "agent", "crawler", "unknown"],
    }).notNull(),
    page: text().notNull(),
    postId: text("post_id").references(() => posts.id, { onDelete: "cascade" }),
    visitor: text(),
    source: text(),
    device: text(),
    client: text(),
  },
  (t) => [
    index("analytics_day").on(t.day, t.kind, t.audience),
    index("analytics_post").on(t.postId, t.day),
    index("analytics_recent").on(t.visitor, t.page, t.createdAt),
  ],
);
