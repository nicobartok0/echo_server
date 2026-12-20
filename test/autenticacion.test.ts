import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { abrirBase, type Base } from '../src/db/base'
import { registrarUsuario } from '../src/db/usuarios'
import { autenticar } from '../src/server/autenticacion'

const KEY = 'EXAMEN-4F2A'

describe('autenticacion', () => {
  let dir: string
  let base: Base

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'echo-auth-'))
    base = abrirBase(join(dir, 'echo.db'))
    registrarUsuario(base, {
      nombre: 'Ana',
      apellido: 'Gomez',
      mail: 'ana@alumnos.um.edu.ar',
      contrasena: 'clave',
    })
    base
      .prepare('INSERT INTO auspicios (nombre, key, estado, creado_en) VALUES (?, ?, ?, ?)')
      .run('Examen de Funciones', KEY, 'activo', new Date().toISOString())
  })

  afterEach(() => {
    base.close()
    rmSync(dir, { recursive: true, force: true })
  })

  it('autentica con key, mail y contrasena correctos', () => {
    const resultado = autenticar(base, {
      key: KEY,
      mail: 'ana@alumnos.um.edu.ar',
      contrasena: 'clave',
    })
    expect(resultado.ok).toBe(true)
  })

  it('rechaza una key que no existe', () => {
    const resultado = autenticar(base, {
      key: 'NO-EXISTE',
      mail: 'ana@alumnos.um.edu.ar',
      contrasena: 'clave',
    })
    expect(resultado).toEqual({ ok: false, codigo: 'key_invalida' })
  })

  it('rechaza un auspicio que no esta activo', () => {
    base.prepare("UPDATE auspicios SET estado = 'cerrado' WHERE key = ?").run(KEY)
    const resultado = autenticar(base, {
      key: KEY,
      mail: 'ana@alumnos.um.edu.ar',
      contrasena: 'clave',
    })
    expect(resultado).toEqual({ ok: false, codigo: 'auspicio_inactivo' })
  })

  it('rechaza credenciales invalidas', () => {
    const resultado = autenticar(base, {
      key: KEY,
      mail: 'ana@alumnos.um.edu.ar',
      contrasena: 'mala',
    })
    expect(resultado).toEqual({ ok: false, codigo: 'credenciales_invalidas' })
  })

  it('rechaza un mail que no esta registrado', () => {
    const resultado = autenticar(base, {
      key: KEY,
      mail: 'fantasma@alumnos.um.edu.ar',
      contrasena: 'clave',
    })
    expect(resultado).toEqual({ ok: false, codigo: 'credenciales_invalidas' })
  })
})
