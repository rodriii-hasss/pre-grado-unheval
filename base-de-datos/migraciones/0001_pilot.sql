CREATE TABLE pilot_users (
  email TEXT PRIMARY KEY, role TEXT NOT NULL, enabled INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE pilot_cases (
  id TEXT PRIMARY KEY, student TEXT NOT NULL, title TEXT NOT NULL,
  adviser TEXT REFERENCES pilot_users(email), jury TEXT REFERENCES pilot_users(email),
  state TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0,
  actor TEXT NOT NULL, note TEXT NOT NULL, updated_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE pilot_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, case_id TEXT NOT NULL REFERENCES pilot_cases(id),
  actor TEXT NOT NULL, state TEXT NOT NULL, note TEXT NOT NULL, at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE pilot_documents (
  id TEXT PRIMARY KEY, case_id TEXT NOT NULL REFERENCES pilot_cases(id),
  kind TEXT NOT NULL, name TEXT NOT NULL, bytes TEXT NOT NULL, at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TRIGGER pilot_case_created AFTER INSERT ON pilot_cases BEGIN
  INSERT INTO pilot_events (case_id,actor,state,note,at) VALUES (NEW.id,NEW.actor,NEW.state,NEW.note,NEW.updated_at);
END;
--> statement-breakpoint
CREATE TRIGGER pilot_case_changed AFTER UPDATE ON pilot_cases BEGIN
  INSERT INTO pilot_events (case_id,actor,state,note,at) VALUES (NEW.id,NEW.actor,NEW.state,NEW.note,NEW.updated_at);
END;
