CREATE TABLE `media` (
	`id` text PRIMARY KEY NOT NULL,
	`storage_key` text NOT NULL,
	`original_name` text NOT NULL,
	`mime_type` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`width` integer NOT NULL,
	`height` integer NOT NULL,
	`checksum_sha256` text NOT NULL,
	`alt_text` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `media_storage_key_unique` ON `media` (`storage_key`);--> statement-breakpoint
CREATE TABLE `media_references` (
	`id` text PRIMARY KEY NOT NULL,
	`media_id` text NOT NULL,
	`post_id` text NOT NULL,
	`revision_id` text,
	`block_id` text NOT NULL,
	FOREIGN KEY (`media_id`) REFERENCES `media`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`revision_id`) REFERENCES `post_revisions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `media_usage` ON `media_references` (`media_id`,`post_id`);--> statement-breakpoint
CREATE INDEX `post_media` ON `media_references` (`post_id`,`revision_id`);--> statement-breakpoint
CREATE TABLE `post_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`post_id` text NOT NULL,
	`version` integer NOT NULL,
	`title` text NOT NULL,
	`excerpt` text NOT NULL,
	`content_json` text NOT NULL,
	`content_schema_version` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `revision_version` ON `post_revisions` (`post_id`,`version`);--> statement-breakpoint
CREATE INDEX `revision_date` ON `post_revisions` (`post_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `media_variants` (
	`id` text PRIMARY KEY NOT NULL,
	`media_id` text NOT NULL,
	`name` text NOT NULL,
	`storage_key` text NOT NULL,
	`width` integer NOT NULL,
	`height` integer NOT NULL,
	`size_bytes` integer NOT NULL,
	`mime_type` text NOT NULL,
	FOREIGN KEY (`media_id`) REFERENCES `media`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `media_variants_storage_key_unique` ON `media_variants` (`storage_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `variant_name` ON `media_variants` (`media_id`,`name`);