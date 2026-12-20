import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { abrirBase, type Base } from '../src/db/base'
import { hashearContrasena, verificarContrasena } from '../src/db/contrasena'
import { buscarPorMail, contarUsuarios, registrarUsuario } from '../src/db/usuarios'

describe('base de datos', () => {
  let dir: string
  let base: Base

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'echo-server-'))
    base = abrirBase(join(dir, 'echo.db'))
  })

  afterEach(() => {
    base.close()
    rmSync(dir, { recursive: true, force: true })
  })

  it('crea las tablas del modelo de datos', () => {
    const tablas = base.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as {
      name: string
    }[]
    const nombres = tablas.map((t) => t.name)
    expect(nombres).toContain('usuarios')
    expect(nombres).toContain('auspicios')
    expect(nombres).toContain('sesiones')
  })

  it('da de alta al primer usuario como Profesor y al resto como Alumno', () => {
    const primero = registrarUsuario(base, {
      nombre: 'Nico',
      apellido: 'Bartolo',
      mail: 'profesor@um.edu.ar',
      contrasena: 'clave',
    })
    const segundo = registrarUsuario(base, {
      nombre: 'Ana',
      apellido: 'Gomez',
      mail: 'ana@alumnos.um.edu.ar',
      contrasena: 'clave',
    })

    expect(primero.rol).toBe('Profesor')
    expect(segundo.rol).toBe('Alumno')
    expect(contarUsuarios(base)).toBe(2)
  })

  it('actualiza los datos si el mail ya estaba registrado', () => {
    registrarUsuario(base, {
      nombre: 'Ana',
      apellido: 'Gomez',
      mail: 'ana@alumnos.um.edu.ar',
      contrasena: 'clave',
    })
    const otra = registrarUsuario(base, {
      nombre: 'Ana Maria',
      apellido: 'Gomez',
      mail: 'ana@alumnos.um.edu.ar',
      contrasena: 'clave2',
    })

    expect(contarUsuarios(base)).toBe(1)
    expect(otra.nombre).toBe('Ana Maria')
    expect(otra.rol).toBe('Profesor')
  })

  it('no guarda la contrasena en claro', () => {
    const usuario = registrarUsuario(base, {
      nombre: 'Ana',
      apellido: 'Gomez',
      mail: 'ana@alumnos.um.edu.ar',
      contrasena: 'clave-secreta',
    })
    expect(usuario.hash_contrasena).not.toContain('clave-secreta')
    expect(buscarPorMail(base, 'ana@alumnos.um.edu.ar')?.hash_contrasena).toBe(
      usuario.hash_contrasena,
    )
  })
})

describe('contrasenas', () => {
  it('hashea y verifica correctamente', () => {
    const hash = hashearContrasena('clave-secreta')
    expect(verificarContrasena(hash, 'clave-secreta')).toBe(true)
    expect(verificarContrasena(hash, 'otra')).toBe(false)
  })

  it('genera salts distintos para la misma contrasena', () => {
    expect(hashearContrasena('clave')).not.toBe(hashearContrasena('clave'))
  })

  it('rechaza hashes con formato desconocido', () => {
    expect(verificarContrasena('basura', 'clave')).toBe(false)
  })
})
