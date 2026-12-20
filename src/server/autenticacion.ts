import type { Base } from '../db/base'
import { verificarContrasena } from '../db/contrasena'
import { buscarPorMail, type Usuario } from '../db/usuarios'

export interface Credenciales {
  key: string
  mail: string
  contrasena: string
}

export type ResultadoAutenticacion =
  | { ok: true; usuario: Usuario }
  | { ok: false; codigo: 'key_invalida' | 'credenciales_invalidas' | 'auspicio_inactivo' }

/**
 * Autentica al alumno contra el auspicio activo y la base de usuarios.
 * El server es la autoridad: aca se decide si la sesion puede abrirse.
 */
export function autenticar(base: Base, credenciales: Credenciales): ResultadoAutenticacion {
  const auspicio = base
    .prepare('SELECT id, estado FROM auspicios WHERE key = ?')
    .get(credenciales.key) as { id: number; estado: string } | undefined

  if (!auspicio) {
    return { ok: false, codigo: 'key_invalida' }
  }
  if (auspicio.estado !== 'activo') {
    return { ok: false, codigo: 'auspicio_inactivo' }
  }

  const usuario = buscarPorMail(base, credenciales.mail)
  if (!usuario || !verificarContrasena(usuario.hash_contrasena, credenciales.contrasena)) {
    return { ok: false, codigo: 'credenciales_invalidas' }
  }

  return { ok: true, usuario }
}
