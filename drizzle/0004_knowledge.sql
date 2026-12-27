CREATE VIRTUAL TABLE knowledge_fts USING fts5(title, excerpt, body, tokenize='trigram');
--> statement-breakpoint
CREATE VIRTUAL TABLE public_fts USING fts5(title, excerpt, body, tokenize='trigram');
--> statement-breakpoint
CREATE TABLE knowledge_links (
 source_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
 target_key TEXT NOT NULL,
 label TEXT NOT NULL,
 PRIMARY KEY(source_id,target_key)
);
--> statement-breakpoint
CREATE INDEX links_target ON knowledge_links(target_key);
--> statement-breakpoint
CREATE TABLE knowledge_names (
 post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
 name TEXT NOT NULL,
 PRIMARY KEY(name,post_id)
);
--> statement-breakpoint
CREATE INDEX names_post ON knowledge_names(post_id);
--> statement-breakpoint
-- Ambiguous names remain unresolved. Stable numeric references use #public_id.
CREATE VIEW resolved_links AS
SELECT l.source_id, l.target_key, l.label,
 (SELECT CASE WHEN count(*)=1 THEN min(n.post_id) END
  FROM knowledge_names n WHERE n.name=l.target_key) AS target_id
FROM knowledge_links l;
--> statement-breakpoint
-- A write-only view lets inserts, updates and rebuilds share one indexing path.
CREATE VIEW knowledge_input AS SELECT id, public_id, title, slug, excerpt,
 status, visibility, type, deleted_at, published_at,
 ink_document(content_json,content_schema_version) AS doc FROM posts;
--> statement-breakpoint
CREATE TRIGGER index_document INSTEAD OF INSERT ON knowledge_input
WHEN NEW.deleted_at IS NULL BEGIN
 INSERT INTO knowledge_fts(rowid,title,excerpt,body)
 VALUES(NEW.public_id,NEW.title,NEW.excerpt,json_extract(NEW.doc,'$.text'));
 INSERT INTO public_fts(rowid,title,excerpt,body)
 SELECT NEW.public_id,NEW.title,NEW.excerpt,json_extract(NEW.doc,'$.text')
 WHERE NEW.type='post' AND NEW.visibility='public' AND NEW.status='published'
 AND NEW.published_at <= CAST(unixepoch('subsec')*1000 AS INTEGER);
 INSERT INTO knowledge_names(name,post_id) VALUES('#'||NEW.public_id,NEW.id);
 INSERT INTO knowledge_names(name,post_id)
 SELECT ink_key(NEW.title),NEW.id WHERE ink_key(NEW.title) NOT GLOB '#[0-9]*'
 UNION SELECT ink_key(NEW.slug),NEW.id WHERE NEW.slug<>'';
 INSERT INTO knowledge_links(source_id,target_key,label)
 SELECT NEW.id,json_extract(value,'$.key'),json_extract(value,'$.label')
 FROM json_each(NEW.doc,'$.links');
END;
--> statement-breakpoint
CREATE TRIGGER index_new_post AFTER INSERT ON posts BEGIN
 INSERT INTO knowledge_input SELECT * FROM knowledge_input WHERE id=NEW.id;
END;
--> statement-breakpoint
CREATE TRIGGER refresh_post_index AFTER UPDATE OF title,slug,excerpt,content_json,content_schema_version,status,visibility,published_at,deleted_at,type ON posts BEGIN
 DELETE FROM knowledge_fts WHERE rowid=OLD.public_id;
 DELETE FROM public_fts WHERE rowid=OLD.public_id;
 DELETE FROM knowledge_links WHERE source_id=OLD.id;
 DELETE FROM knowledge_names WHERE post_id=OLD.id;
 INSERT INTO knowledge_input SELECT * FROM knowledge_input WHERE id=NEW.id;
END;
--> statement-breakpoint
CREATE TRIGGER forget_post AFTER DELETE ON posts BEGIN
 DELETE FROM knowledge_fts WHERE rowid=OLD.public_id;
 DELETE FROM public_fts WHERE rowid=OLD.public_id;
END;
--> statement-breakpoint
INSERT INTO knowledge_input SELECT * FROM knowledge_input;
