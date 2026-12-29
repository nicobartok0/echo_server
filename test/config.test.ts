import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { cargarConfiguracion, leerArchivoDeConfiguracion } from '../src/config'

describe('configuración del server', () => {
  it('usa los valores por defecto si no hay nada', () => {
    const dir = mkdtempSync(join(tmpdir(), 'echo-config-'))
    try {
      const configuracion = cargarConfiguracion(dir)
      expect(configuracion.puerto).toBe(8720)
      expect(configuracion.reservorio).toContain('reservorio')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('el archivo de configuración tiene prioridad', () => {
    const dir = mkdtempSync(join(tmpdir(), 'echo-config-'))
    try {
      writeFileSync(
        join(dir, 'config.json'),
        JSON.stringify({ puerto: 9000, reservorio: '/tmp/reservorio' }),
        'utf-8',
      )
      const configuracion = cargarConfiguracion(dir)
      expect(configuracion.puerto).toBe(9000)
      expect(configuracion.reservorio).toBe('/tmp/reservorio')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('no se rompe si el archivo está mal escrito', () => {
    const dir = mkdtempSync(join(tmpdir(), 'echo-config-'))
    try {
      writeFileSync(join(dir, 'config.json'), 'nada que ver', 'utf-8')
      expect(leerArchivoDeConfiguracion(dir)).toEqual({})
      expect(cargarConfiguracion(dir).puerto).toBe(8720)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
