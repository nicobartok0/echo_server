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

export interface CambiosDeUsuario {
  nombre?: string
  apellido?: string
  mail?: string
  rol?: Rol
  /** Si viene, se cambia la contraseña. */
  contrasena?: string
}

/**
 * Edita un usuario.
 *
 * El mail tiene que seguir siendo único. Si no se manda contraseña, se deja
 * la que tenía.
 */
export function editarUsuario(base: Base, id: number, cambios: CambiosDeUsuario): Usuario {
  const usuario = obtenerUsuarioPorId(base, id)
  if (!usuario) {
    throw new Error('El usuario no existe.')
  }

  const nombre = cambios.nombre?.trim() || usuario.nombre
  const apellido = cambios.apellido?.trim() || usuario.apellido
  const mail = cambios.mail?.trim() || usuario.mail
  const rol = cambios.rol ?? usuario.rol

  if (mail !== usuario.mail) {
    const otro = buscarPorMail(base, mail)
    if (otro && otro.id !== id) {
      throw new Error(`Ya hay un usuario registrado con el correo ${mail}.`)
    }
  }

  const hash = cambios.contrasena ? hashearContrasena(cambios.contrasena) : usuario.hash_contrasena

  base
    .prepare(
      `UPDATE usuarios
          SET nombre = ?, apellido = ?, mail = ?, hash_contrasena = ?, rol = ?
        WHERE id = ?`,
    )
    .run(nombre, apellido, mail, hash, rol, id)

  return { ...usuario, nombre, apellido, mail, hash_contrasena: hash, rol }
}

/**
 * Da de baja un usuario.
 *
 * Las sesiones que ya hizo no se borran (son evidencia): quedan sin usuario
 * asociado. La sesión en curso sigue viva; lo que deja de funcionar es el
 * login de ese mail.
 */
export function eliminarUsuario(base: Base, id: number): void {
  const usuario = obtenerUsuarioPorId(base, id)
  if (!usuario) {
    throw new Error('El usuario no existe.')
  }
  base.prepare('UPDATE sesiones SET usuario_id = NULL WHERE usuario_id = ?').run(id)
  base.prepare('DELETE FROM usuarios WHERE id = ?').run(id)
}

export function obtenerUsuarioPorId(base: Base, id: number): Usuario | undefined {
  const fila = base.prepare('SELECT * FROM usuarios WHERE id = ?').get(id) as
    Record<string, unknown> | undefined
  return fila ? aUsuario(fila) : undefined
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
