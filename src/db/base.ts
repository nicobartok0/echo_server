import { DatabaseSync } from 'node:sqlite'
import { MIGRACIONES } from './esquema'

export type Base = DatabaseSync

/**
 * Abre (o crea) la base local y aplica las migraciones.
 * Se usa node:sqlite, que viene con Node y Electron: sin dependencias nativas.
 */
export function abrirBase(ruta: string): Base {
  const base = new DatabaseSync(ruta)
  base.exec('PRAGMA journal_mode = WAL')
  base.exec('PRAGMA foreign_keys = ON')
  for (const migracion of MIGRACIONES) {
    base.exec(migracion)
  }
  return base
}
