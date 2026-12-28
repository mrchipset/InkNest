CREATE TABLE `analytics_events` (
	`id` integer PRIMARY KEY NOT NULL,
	`day` text NOT NULL,
	`created_at` integer NOT NULL,
	`kind` text NOT NULL,
	`audience` text NOT NULL,
	`page` text NOT NULL,
	`post_id` text,
	`visitor` text,
	`source` text,
	`device` text,
	`client` text,
	FOREIGN KEY (`post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `analytics_day` ON `analytics_events` (`day`,`kind`,`audience`);--> statement-breakpoint
CREATE INDEX `analytics_post` ON `analytics_events` (`post_id`,`day`);--> statement-breakpoint
CREATE INDEX `analytics_recent` ON `analytics_events` (`visitor`,`page`,`created_at`);--> statement-breakpoint
CREATE TABLE `analytics_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`retention_days` integer DEFAULT 90 NOT NULL,
	`cleaned_day` text DEFAULT '' NOT NULL
);
