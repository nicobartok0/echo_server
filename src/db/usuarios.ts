import type { Base } from './base'
import { hashearContrasena } from './contrasena'

export type Rol = 'Alumno' | 'Profesor'

export interface Usuario {
  id: number
  nombre: string
  apellido: string
  mail: string
  hash_contrasena: string
  rol: Rol
  creado_en: string
}

export interface DatosAlta {
  nombre: string
  apellido: string
  mail: string
  contrasena: string
}

/**
 * Da de alta un usuario. Si el mail ya estaba registrado, actualiza sus datos
 * (re-registro) y conserva su rol.
 * El primer usuario registrado de la base queda como Profesor.
 */
export function registrarUsuario(base: Base, datos: DatosAlta): Usuario {
  const existente = buscarPorMail(base, datos.mail)
  const hash = hashearContrasena(datos.contrasena)

  if (existente) {
    base
      .prepare('UPDATE usuarios SET nombre = ?, apellido = ?, hash_contrasena = ? WHERE id = ?')
      .run(datos.nombre, datos.apellido, hash, existente.id)
    return { ...existente, nombre: datos.nombre, apellido: datos.apellido, hash_contrasena: hash }
  }

  const rol: Rol = contarUsuarios(base) === 0 ? 'Profesor' : 'Alumno'
  const creadoEn = new Date().toISOString()
  const resultado = base
    .prepare(
      `INSERT INTO usuarios (nombre, apellido, mail, hash_contrasena, rol, creado_en)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(datos.nombre, datos.apellido, datos.mail, hash, rol, creadoEn)

  return {
    id: Number(resultado.lastInsertRowid),
    nombre: datos.nombre,
    apellido: datos.apellido,
    mail: datos.mail,
    hash_contrasena: hash,
    rol,
    creado_en: creadoEn,
  }
}

export function buscarPorMail(base: Base, mail: string): Usuario | undefined {
  const fila = base.prepare('SELECT * FROM usuarios WHERE mail = ?').get(mail) as
    Record<string, unknown> | undefined
  return fila ? aUsuario(fila) : undefined
}

/** Lista los usuarios registrados, del mas nuevo al mas viejo. */
export function listarUsuarios(base: Base): Usuario[] {
  const filas = base.prepare('SELECT * FROM usuarios ORDER BY id').all() as Record<
    string,
    unknown
  >[]
  return filas.map(aUsuario)
}

export function contarUsuarios(base: Base): number {
  const fila = base.prepare('SELECT COUNT(*) AS total FROM usuarios').get() as {
    total: number
  }
  return Number(fila.total)
}

function aUsuario(fila: Record<string, unknown>): Usuario {
  return {
    id: Number(fila.id),
    nombre: String(fila.nombre),
    apellido: String(fila.apellido),
    mail: String(fila.mail),
    hash_contrasena: String(fila.hash_contrasena),
    rol: fila.rol === 'Profesor' ? 'Profesor' : 'Alumno',
    creado_en: String(fila.creado_en),
  }
}
