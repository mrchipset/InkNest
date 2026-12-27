UPDATE collections SET is_public=0 WHERE is_public<>0;
--> statement-breakpoint
UPDATE posts SET visibility='private',status=CASE WHEN deleted_at IS NULL THEN 'draft' ELSE 'archived' END,scheduled_at=NULL,published_at=NULL,version=version+1
WHERE type='note' AND (status IN ('published','scheduled') OR visibility<>'private' OR scheduled_at IS NOT NULL OR published_at IS NOT NULL);
--> statement-breakpoint
CREATE TRIGGER private_notes_insert BEFORE INSERT ON posts
WHEN (NEW.type='note' AND (NEW.status NOT IN ('draft','archived') OR NEW.visibility<>'private' OR NEW.published_at IS NOT NULL OR NEW.scheduled_at IS NOT NULL))
BEGIN SELECT RAISE(ABORT,'Private notes cannot be published'); END;
--> statement-breakpoint
CREATE TRIGGER private_notes_update BEFORE UPDATE ON posts
WHEN (OLD.type='note' AND NEW.type<>'note') OR (NEW.type='note' AND (NEW.status NOT IN ('draft','archived') OR NEW.visibility<>'private' OR NEW.published_at IS NOT NULL OR NEW.scheduled_at IS NOT NULL))
BEGIN SELECT RAISE(ABORT,'Private notes cannot be published'); END;
