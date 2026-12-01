CREATE TABLE pilot_jury_alerts (
  case_id TEXT NOT NULL REFERENCES pilot_cases(id),
  recipient TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (case_id, recipient)
);
--> statement-breakpoint
CREATE TRIGGER pilot_notify_jury AFTER UPDATE ON pilot_cases
WHEN NEW.state = 'Para jurado' AND (OLD.state <> NEW.state OR OLD.jury IS NOT NEW.jury)
BEGIN
  INSERT OR IGNORE INTO pilot_jury_alerts (case_id,recipient,created_at)
  SELECT NEW.id,email,NEW.updated_at FROM pilot_users
  WHERE email = NEW.jury AND role = 'jurado' AND enabled = 1;
END;
