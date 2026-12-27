import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { abrirBase, type Base } from '../src/db/base'
import {
  actualizarReglas,
  auspicioActivo,
  buscarAuspicioPorKey,
  cerrarAuspicio,
  crearAuspicio,
  generarKey,
  listarAuspicios,
} from '../src/db/auspicios'

describe('auspicios', () => {
  let dir: string
  let base: Base

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'echo-auspicio-'))
    base = abrirBase(join(dir, 'echo.db'))
  })

  afterEach(() => {
    base.close()
    rmSync(dir, { recursive: true, force: true })
  })

  it('crea el auspicio con una key y queda activo', () => {
    const auspicio = crearAuspicio(base, { nombre: 'Examen de Funciones' })

    expect(auspicio.key).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/)
    expect(auspicio.estado).toBe('activo')
    expect(auspicioActivo(base)?.id).toBe(auspicio.id)
    expect(buscarAuspicioPorKey(base, auspicio.key)?.nombre).toBe('Examen de Funciones')
  })

  it('no deja abrir un segundo auspicio activo', () => {
    crearAuspicio(base, { nombre: 'Examen de Funciones' })
    expect(() => crearAuspicio(base, { nombre: 'Otro' })).toThrow(/auspicio activo/)
  })

  it('permite abrir otro auspicio despues de cerrar el primero', () => {
    const primero = crearAuspicio(base, { nombre: 'Examen de Funciones' })
    cerrarAuspicio(base, primero.id)

    const segundo = crearAuspicio(base, { nombre: 'Examen de APIs' })
    expect(segundo.estado).toBe('activo')
    expect(auspicioActivo(base)?.id).toBe(segundo.id)
    expect(listarAuspicios(base)).toHaveLength(2)
  })

  it('guarda las reglas de acceso a endpoints', () => {
    const auspicio = crearAuspicio(base, {
      nombre: 'Examen de APIs',
      endpoints_permitidos: [
        { host: 'api.um.edu.ar', prefijo_camino: '/v2', prefijo_secreto: 'um-' },
      ],
    })

    const guardado = buscarAuspicioPorKey(base, auspicio.key)
    expect(guardado?.endpoints_permitidos).toEqual([
      { host: 'api.um.edu.ar', prefijo_camino: '/v2', prefijo_secreto: 'um-' },
    ])
  })

  it('rechaza reglas invalidas', () => {
    expect(() =>
      crearAuspicio(base, { nombre: 'X', endpoints_permitidos: [{ host: 'no-es-un-dominio' }] }),
    ).toThrow(/no es un dominio/)

    expect(() =>
      crearAuspicio(base, {
        nombre: 'X',
        endpoints_permitidos: [{ host: 'api.um.edu.ar', prefijo_camino: 'v2' }],
      }),
    ).toThrow(/prefijo de camino/)
  })

  it('puede cambiar las reglas con el examen en curso', () => {
    const auspicio = crearAuspicio(base, { nombre: 'Examen de APIs' })
    const actualizado = actualizarReglas(base, auspicio.id, [{ host: 'api.um.edu.ar' }])
    expect(actualizado.endpoints_permitidos).toEqual([{ host: 'api.um.edu.ar' }])
  })

  it('genera keys que se pueden dictar', () => {
    const key = generarKey()
    // Sin I, O, 0 ni 1: se confunden al dictarlos.
    expect(key).not.toMatch(/[IO01]/)
    expect(key.replace('-', '')).toHaveLength(8)
  })
})
