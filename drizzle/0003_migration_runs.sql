CREATE TABLE `imported_files` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`checksum` text NOT NULL,
	`bytes` blob NOT NULL
);
--> statement-breakpoint
CREATE TABLE `migration_changes` (
	`run_id` text NOT NULL,
	`position` integer NOT NULL,
	`kind` text NOT NULL,
	`target_id` text NOT NULL,
	`before` text,
	`previous_mapping` text,
	`owned` integer NOT NULL,
	PRIMARY KEY(`run_id`, `position`),
	FOREIGN KEY (`run_id`) REFERENCES `migration_runs`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `migration_mappings` (
	`source_id` text NOT NULL,
	`kind` text NOT NULL,
	`source_key` text NOT NULL,
	`target_id` text NOT NULL,
	`source_hash` text NOT NULL,
	`target_hash` text NOT NULL,
	`legacy_path` text,
	`run_id` text NOT NULL,
	PRIMARY KEY(`source_id`, `kind`, `source_key`),
	FOREIGN KEY (`run_id`) REFERENCES `migration_runs`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `mapping_target` ON `migration_mappings` (`kind`,`target_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `legacy_path` ON `migration_mappings` (`legacy_path`);--> statement-breakpoint
CREATE TABLE `migration_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`source_id` text NOT NULL,
	`started_at` integer NOT NULL,
	`finished_at` integer,
	`status` text NOT NULL,
	`summary` text NOT NULL
);
