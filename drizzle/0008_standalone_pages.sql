ALTER TABLE `posts` ADD `page_nav` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `posts` ADD `page_order` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `posts` ADD `page_template` text DEFAULT 'default' NOT NULL;--> statement-breakpoint
CREATE INDEX `pages_slug` ON `posts` (`type`,`slug`);