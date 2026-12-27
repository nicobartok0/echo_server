import { DatabaseSync } from 'node:sqlite'
import { MIGRACIONES } from './esquema'

export type Base = DatabaseSync

/**
 * Abre (o crea) la base local y aplica las migraciones pendientes.
 * Se usa node:sqlite, que viene con Node y Electron: sin dependencias nativas.
 */
export function abrirBase(ruta: string): Base {
  const base = new DatabaseSync(ruta)
  base.exec('PRAGMA journal_mode = WAL')
  base.exec('PRAGMA foreign_keys = ON')
  aplicarMigraciones(base)
  return base
}

/** Aplica las migraciones que faltan, segun la version guardada. */
export function aplicarMigraciones(base: Base): number {
  base.exec('CREATE TABLE IF NOT EXISTS esquema (version INTEGER NOT NULL)')
  const fila = base.prepare('SELECT COALESCE(MAX(version), 0) AS version FROM esquema').get() as {
    version: number
  }
  let aplicada = Number(fila.version)
  for (const migracion of MIGRACIONES) {
    if (migracion.version <= aplicada) continue
    base.exec(migracion.sql)
    base.prepare('INSERT INTO esquema (version) VALUES (?)').run(migracion.version)
    aplicada = migracion.version
  }
  return aplicada
}
