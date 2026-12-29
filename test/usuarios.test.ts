import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { abrirBase, type Base } from '../src/db/base'
import {
  buscarPorMail,
  editarUsuario,
  eliminarUsuario,
  listarUsuarios,
  registrarUsuario,
} from '../src/db/usuarios'

describe('edición y baja de usuarios', () => {
  let dir: string
  let base: Base

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'echo-usuarios-'))
    base = abrirBase(join(dir, 'echo.db'))
  })

  afterEach(() => {
    base.close()
    rmSync(dir, { recursive: true, force: true })
  })

  function crearAlumno(): number {
    const usuario = registrarUsuario(base, {
      nombre: 'Ana',
      apellido: 'Gomez',
      mail: 'ana@alumnos.um.edu.ar',
      contrasena: 'clave',
    })
    return usuario.id
  }

  it('el primer usuario queda como Profesor y los demas como Alumno', () => {
    registrarUsuario(base, {
      nombre: 'Docente',
      apellido: 'Titular',
      mail: 'profesor@um.edu.ar',
      contrasena: 'clave',
    })
    crearAlumno()
    const usuarios = listarUsuarios(base)
    expect(usuarios.map((u) => u.rol)).toEqual(['Profesor', 'Alumno'])
  })

  it('edita los datos de un usuario', () => {
    const id = crearAlumno()
    const editado = editarUsuario(base, id, {
      nombre: 'Ana María',
      apellido: 'Gómez',
      mail: 'anamaria@alumnos.um.edu.ar',
    })

    expect(editado.nombre).toBe('Ana María')
    expect(editado.mail).toBe('anamaria@alumnos.um.edu.ar')
    expect(buscarPorMail(base, 'anamaria@alumnos.um.edu.ar')?.id).toBe(id)
    expect(buscarPorMail(base, 'ana@alumnos.um.edu.ar')).toBeUndefined()
  })

  it('no deja dejar dos usuarios con el mismo mail', () => {
    crearAlumno()
    registrarUsuario(base, {
      nombre: 'Beto',
      apellido: 'Ruiz',
      mail: 'beto@alumnos.um.edu.ar',
      contrasena: 'clave',
    })
    const beto = buscarPorMail(base, 'beto@alumnos.um.edu.ar')
    expect(() => editarUsuario(base, beto!.id, { mail: 'ana@alumnos.um.edu.ar' })).toThrow(
      /Ya hay un usuario/,
    )
  })

  it('cambia la contraseña cuando se manda una nueva', () => {
    const id = crearAlumno()
    const anterior = buscarPorMail(base, 'ana@alumnos.um.edu.ar')?.hash_contrasena
    const conNueva = editarUsuario(base, id, { contrasena: 'clave-nueva' })
    expect(conNueva.hash_contrasena).not.toBe(anterior)
    expect(conNueva.hash_contrasena).not.toBe('')
  })

  it('deja la contraseña como estaba si no se manda una nueva', () => {
    const id = crearAlumno()
    const anterior = buscarPorMail(base, 'ana@alumnos.um.edu.ar')?.hash_contrasena
    editarUsuario(base, id, { nombre: 'Ana María' })
    expect(buscarPorMail(base, 'ana@alumnos.um.edu.ar')?.hash_contrasena).toBe(anterior)
  })

  it('cambia el rol', () => {
    const id = crearAlumno()
    expect(editarUsuario(base, id, { rol: 'Profesor' }).rol).toBe('Profesor')
    expect(buscarPorMail(base, 'ana@alumnos.um.edu.ar')?.rol).toBe('Profesor')
  })

  it('da de baja un usuario y conserva sus sesiones', () => {
    const id = crearAlumno()
    base
      .prepare(
        `INSERT INTO sesiones (id, usuario_id, mail, estado, iniciada_en, hitos)
         VALUES ('ses_1', ?, 'ana@alumnos.um.edu.ar', 'cerrada', '2026-04-23T14:00:00Z', '[]')`,
      )
      .run(id)

    eliminarUsuario(base, id)

    expect(listarUsuarios(base)).toHaveLength(0)
    // La sesion sigue, pero sin usuario asociado: es evidencia.
    const sesion = base.prepare('SELECT * FROM sesiones WHERE id = ?').get('ses_1') as {
      usuario_id: number | null
      mail: string
    }
    expect(sesion.usuario_id).toBeNull()
    expect(sesion.mail).toBe('ana@alumnos.um.edu.ar')
  })

  it('avisa si el usuario no existe', () => {
    expect(() => editarUsuario(base, 999, { nombre: 'X' })).toThrow(/no existe/)
    expect(() => eliminarUsuario(base, 999)).toThrow(/no existe/)
  })
})
