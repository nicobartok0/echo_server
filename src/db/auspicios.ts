import { randomInt } from 'node:crypto'
import type { Base } from './base'

/**
 * Regla de acceso a un destino, habilitada para un auspicio.
 * Ver docs/ruleset.md y la spec 007 (chamber).
 */
export interface ReglaAcceso {
  host: string
  prefijo_camino?: string
  prefijo_secreto?: string
  descripcion?: string
}

export interface Auspicio {
  id: number
  nombre: string
  key: string
  estado: 'activo' | 'cerrado'
  creado_en: string
  cerrado_en: string | null
  endpoints_permitidos: ReglaAcceso[]
}

// Alfabeto sin letras ni digitos que se confunden al dictarlos:
// no I, O, 0, 1 (tambien se evita la L, que parece el 1).
const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

/**
 * Genera una key de sesion para dictarla por el pizarron.
 * Formato: DOS-GRUPO de cuatro caracteres.
 */
export function generarKey(): string {
  const grupo = (): string => {
    let salida = ''
    for (let i = 0; i < 4; i += 1) {
      salida += ALFABETO[randomInt(ALFABETO.length)]
    }
    return salida
  }
  return `${grupo()}-${grupo()}`
}

export function crearAuspicio(
  base: Base,
  datos: { nombre: string; endpoints_permitidos?: ReglaAcceso[] },
): Auspicio {
  const nombre = datos.nombre.trim()
  if (!nombre) throw new Error('El auspicio necesita un nombre.')

  const activo = auspicioActivo(base)
  if (activo) {
    throw new Error(`Ya hay un auspicio activo: "${activo.nombre}". Cerralo antes de abrir otro.`)
  }

  const reglas = datos.endpoints_permitidos ?? []
  validarReglas(reglas)

  const creadoEn = new Date().toISOString()
  const key = generarKey()
  const resultado = base
    .prepare(
      `INSERT INTO auspicios (nombre, key, estado, creado_en, endpoints_permitidos)
       VALUES (?, ?, 'activo', ?, ?)`,
    )
    .run(nombre, key, creadoEn, JSON.stringify(reglas))

  return {
    id: Number(resultado.lastInsertRowid),
    nombre,
    key,
    estado: 'activo',
    creado_en: creadoEn,
    cerrado_en: null,
    endpoints_permitidos: reglas,
  }
}

/** Devuelve el auspicio activo, si hay. */
export function auspicioActivo(base: Base): Auspicio | undefined {
  const fila = base
    .prepare("SELECT * FROM auspicios WHERE estado = 'activo' ORDER BY id DESC LIMIT 1")
    .get() as Record<string, unknown> | undefined
  return fila ? aAuspicio(fila) : undefined
}

export function buscarAuspicioPorKey(base: Base, key: string): Auspicio | undefined {
  const fila = base.prepare('SELECT * FROM auspicios WHERE key = ?').get(key) as
    Record<string, unknown> | undefined
  return fila ? aAuspicio(fila) : undefined
}

export function cerrarAuspicio(base: Base, id: number): void {
  base
    .prepare("UPDATE auspicios SET estado = 'cerrado', cerrado_en = ? WHERE id = ?")
    .run(new Date().toISOString(), id)
}

export function listarAuspicios(base: Base): Auspicio[] {
  const filas = base.prepare('SELECT * FROM auspicios ORDER BY id DESC').all() as Record<
    string,
    unknown
  >[]
  return filas.map(aAuspicio)
}

/** Reemplaza las reglas de acceso de un auspicio (reglaset updated). */
export function actualizarReglas(base: Base, id: number, reglas: ReglaAcceso[]): Auspicio {
  validarReglas(reglas)
  base
    .prepare('UPDATE auspicios SET endpoints_permitidos = ? WHERE id = ?')
    .run(JSON.stringify(reglas), id)
  const fila = base.prepare('SELECT * FROM auspicios WHERE id = ?').get(id) as Record<
    string,
    unknown
  >
  return aAuspicio(fila)
}

function validarReglas(reglas: ReglaAcceso[]): void {
  for (const regla of reglas) {
    if (!regla.host || !regla.host.includes('.')) {
      throw new Error(`Regla invalida: "${regla.host ?? ''}" no es un dominio.`)
    }
    if (regla.prefijo_camino && !regla.prefijo_camino.startsWith('/')) {
      throw new Error(`Regla invalida: el prefijo de camino debe empezar con "/".`)
    }
  }
}

function aAuspicio(fila: Record<string, unknown>): Auspicio {
  let reglas: ReglaAcceso[] = []
  try {
    reglas = JSON.parse(String(fila['endpoints_permitidos'] ?? '[]')) as ReglaAcceso[]
  } catch {
    reglas = []
  }
  return {
    id: Number(fila['id']),
    nombre: String(fila['nombre']),
    key: String(fila['key']),
    estado: fila['estado'] === 'cerrado' ? 'cerrado' : 'activo',
    creado_en: String(fila['creado_en']),
    cerrado_en: fila['cerrado_en'] ? String(fila['cerrado_en']) : null,
    endpoints_permitidos: reglas,
  }
}
