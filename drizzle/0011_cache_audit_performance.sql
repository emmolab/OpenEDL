ALTER TABLE `sources` ADD `cache_etag` text;--> statement-breakpoint
ALTER TABLE `sources` ADD `cache_last_modified` text;--> statement-breakpoint
ALTER TABLE `sources` ADD `cache_digest` text;--> statement-breakpoint
ALTER TABLE `sources` ADD `cache_revision` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `block_audit_list_id_idx` ON `block_audit_events` (`list_id`,`id`);