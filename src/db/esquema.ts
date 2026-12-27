/**
 * Esquema de la base local del Echo Server.
 *
 * Ver docs/architecture/008_persistencia_y_reservorio.md.
 *
 * Las migraciones se aplican por version: la tabla `esquema` guarda la ultima
 * version aplicada. Cada sql se corre una sola vez.
 */

export interface Migracion {
  version: number
  sql: string
}

export const MIGRACIONES: Migracion[] = [
  {
    version: 1,
    sql: `CREATE TABLE IF NOT EXISTS usuarios (
      id               INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre           TEXT    NOT NULL,
      apellido         TEXT    NOT NULL,
      mail             TEXT    NOT NULL UNIQUE,
      hash_contrasena  TEXT    NOT NULL,
      rol              TEXT    NOT NULL CHECK (rol IN ('Alumno', 'Profesor')),
      creado_en        TEXT    NOT NULL
    );`,
  },
  {
    version: 2,
    sql: `CREATE TABLE IF NOT EXISTS auspicios (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre      TEXT    NOT NULL,
      key         TEXT    NOT NULL UNIQUE,
      estado      TEXT    NOT NULL CHECK (estado IN ('activo', 'cerrado')),
      creado_en   TEXT    NOT NULL,
      cerrado_en  TEXT
    );`,
  },
  {
    version: 3,
    sql: `CREATE TABLE IF NOT EXISTS sesiones (
      id            TEXT    PRIMARY KEY,
      auspicio_id   INTEGER REFERENCES auspicios(id),
      usuario_id    INTEGER REFERENCES usuarios(id),
      mail          TEXT    NOT NULL,
      estado        TEXT    NOT NULL CHECK (estado IN ('abierta', 'interrumpida', 'expirada', 'firmada', 'cerrada')),
      iniciada_en   TEXT    NOT NULL,
      cerrada_en    TEXT,
      hitos         TEXT    NOT NULL DEFAULT '[]',
      firma         TEXT
    );`,
  },
  {
    version: 4,
    sql: `CREATE INDEX IF NOT EXISTS idx_sesiones_mail ON sesiones (mail);
          CREATE INDEX IF NOT EXISTS idx_sesiones_auspicio ON sesiones (auspicio_id);`,
  },
  {
    version: 5,
    // Reglas de acceso a endpoints adicionales (SPEC 007 / docs/ruleset.md).
    sql: `ALTER TABLE auspicios ADD COLUMN endpoints_permitidos TEXT NOT NULL DEFAULT '[]';`,
  },
]
