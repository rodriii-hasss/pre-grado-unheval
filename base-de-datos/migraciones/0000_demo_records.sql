CREATE TABLE demo_collections (
  owner_id TEXT NOT NULL,
  collection TEXT NOT NULL,
  revision TEXT NOT NULL,
  PRIMARY KEY (owner_id, collection)
);
--> statement-breakpoint
CREATE TABLE demo_chunks (
  owner_id TEXT NOT NULL,
  collection TEXT NOT NULL,
  revision TEXT NOT NULL,
  position INTEGER NOT NULL,
  payload TEXT NOT NULL,
  PRIMARY KEY (owner_id, collection, revision, position)
);
