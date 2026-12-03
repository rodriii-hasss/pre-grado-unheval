-- ============================================================================
-- PREGRADO UNHEVAL | Facultad de Psicología
-- Entregable 6: Script de creación de la base de datos SQLite
-- Fecha de documentación: 03/12/2026
-- Origen: repositorio rodriii-hasss/pre-grado-unheval, rama main.
-- Migraciones: 0000_demo_records, 0001_pilot, 0002_jury_alerts.
-- Referencia adicional: backend/local-server.mjs y meta/_journal.json.
-- Uso: ejecutar UNA VEZ sobre una base de datos VACÍA.
-- No ejecutar sobre pregrado.sqlite si ya contiene tablas o registros.
-- No elimina ni modifica datos existentes. No incluye usuarios, expedientes,
-- contraseñas, comprobantes ni datos de demostración.
-- Los únicos INSERT de instalación registran las migraciones técnicas.
-- Conservar los archivos de migración originales del proyecto.
-- ============================================================================

PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE TRANSACTION;

-- 1. Persistencia de colecciones (0000_demo_records)
CREATE TABLE demo_collections (
  owner_id TEXT NOT NULL,
  collection TEXT NOT NULL,
  revision TEXT NOT NULL,
  PRIMARY KEY (owner_id, collection)
);

CREATE TABLE demo_chunks (
  owner_id TEXT NOT NULL,
  collection TEXT NOT NULL,
  revision TEXT NOT NULL,
  position INTEGER NOT NULL,
  payload TEXT NOT NULL,
  PRIMARY KEY (owner_id, collection, revision, position)
);

-- 2. Usuarios y expedientes del piloto (0001_pilot)
CREATE TABLE pilot_users (
  email TEXT PRIMARY KEY,
  role TEXT NOT NULL,
  enabled INTEGER NOT NULL
);

CREATE TABLE pilot_cases (
  id TEXT PRIMARY KEY,
  student TEXT NOT NULL,
  title TEXT NOT NULL,
  adviser TEXT REFERENCES pilot_users(email),
  jury TEXT REFERENCES pilot_users(email),
  state TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  actor TEXT NOT NULL,
  note TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE pilot_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  case_id TEXT NOT NULL REFERENCES pilot_cases(id),
  actor TEXT NOT NULL,
  state TEXT NOT NULL,
  note TEXT NOT NULL,
  at TEXT NOT NULL
);

CREATE TABLE pilot_documents (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES pilot_cases(id),
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  bytes TEXT NOT NULL,
  at TEXT NOT NULL
);

-- Historial automático al crear o modificar un expediente.
CREATE TRIGGER pilot_case_created AFTER INSERT ON pilot_cases BEGIN
  INSERT INTO pilot_events (case_id,actor,state,note,at)
  VALUES (NEW.id,NEW.actor,NEW.state,NEW.note,NEW.updated_at);
END;

CREATE TRIGGER pilot_case_changed AFTER UPDATE ON pilot_cases BEGIN
  INSERT INTO pilot_events (case_id,actor,state,note,at)
  VALUES (NEW.id,NEW.actor,NEW.state,NEW.note,NEW.updated_at);
END;

-- 3. Alertas de jurado (0002_jury_alerts)
CREATE TABLE pilot_jury_alerts (
  case_id TEXT NOT NULL REFERENCES pilot_cases(id),
  recipient TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (case_id, recipient)
);

-- Genera una alerta para el jurado habilitado al cambiar a Para jurado
-- o al cambiar de jurado mientras el expediente está en ese estado.
-- La clave primaria evita alertas duplicadas por expediente y destinatario.
CREATE TRIGGER pilot_notify_jury AFTER UPDATE ON pilot_cases
WHEN NEW.state = 'Para jurado' AND (OLD.state <> NEW.state OR OLD.jury IS NOT NEW.jury)
BEGIN
  INSERT OR IGNORE INTO pilot_jury_alerts (case_id,recipient,created_at)
  SELECT NEW.id,email,NEW.updated_at FROM pilot_users
  WHERE email = NEW.jury AND role = 'jurado' AND enabled = 1;
END;

-- 4. Registro técnico de migraciones del servidor local Node.js.
-- No es una tabla funcional de expedientes; evita reaplicar las migraciones.
CREATE TABLE local_migrations (tag TEXT PRIMARY KEY);
INSERT INTO local_migrations (tag) VALUES
  ('0000_demo_records'),
  ('0001_pilot'),
  ('0002_jury_alerts');

COMMIT;

-- Consultas opcionales de comprobación (ejecutar por separado):
-- PRAGMA integrity_check;       -- Resultado esperado: ok
-- PRAGMA foreign_key_check;     -- Resultado esperado: ninguna fila
-- SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';
-- SELECT name FROM sqlite_master WHERE type='trigger';
-- SELECT tag FROM local_migrations ORDER BY tag;
