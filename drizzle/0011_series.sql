CREATE TABLE `series_chapters` (
	`post_id` text PRIMARY KEY NOT NULL,
	`series_id` integer NOT NULL,
	`position` integer NOT NULL,
	FOREIGN KEY (`post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`series_id`) REFERENCES `series`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `series_position` ON `series_chapters` (`series_id`,`position`);--> statement-breakpoint
CREATE TABLE `series` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`published` integer NOT NULL,
	`featured` integer NOT NULL,
	`rank` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL
);
