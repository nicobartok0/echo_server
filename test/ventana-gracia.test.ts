import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { abrirBase, type Base } from '../src/db/base'
import { cerrarAuspicio, crearAuspicio } from '../src/db/auspicios'
import { registrarUsuario, type Usuario } from '../src/db/usuarios'
import { GestorDeSesiones, VENTANA_DE_GRACIA_MINUTOS } from '../src/server/sesiones'

describe('ventana de gracia', () => {
  let dir: string
  let base: Base
  let ahora: Date
  let usuario: Usuario
  let auspicioId: number

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'echo-gracia-'))
    base = abrirBase(join(dir, 'echo.db'))
    ahora = new Date('2026-04-23T14:00:00.000Z')
    usuario = registrarUsuario(base, {
      nombre: 'Ana',
      apellido: 'Gomez',
      mail: 'ana@alumnos.um.edu.ar',
      contrasena: 'clave',
    })
    auspicioId = crearAuspicio(base, { nombre: 'Examen' }).id
  })

  afterEach(() => {
    base.close()
    rmSync(dir, { recursive: true, force: true })
  })

  function gestor(): GestorDeSesiones {
    return new GestorDeSesiones(base, () => ahora)
  }

  it('permite volver a entrar dentro de la ventana', () => {
    const g = gestor()
    const sesion = g.abrir(usuario, auspicioId)
    g.cerrar(sesion)

    ahora = new Date(ahora.getTime() + (VENTANA_DE_GRACIA_MINUTOS - 1) * 60_000)

    const resultado = g.reanudar(sesion.id, usuario, auspicioId)
    expect(resultado.ok).toBe(true)
    if (resultado.ok) {
      expect(resultado.reanudada).toBe(true)
      expect(resultado.sesion.id).toBe(sesion.id)
      expect(resultado.sesion.estado).toBe('abierta')
    }
  })

  it('rechaza volver a entrar pasado el plazo', () => {
    const g = gestor()
    const sesion = g.abrir(usuario, auspicioId)
    g.cerrar(sesion)

    ahora = new Date(ahora.getTime() + (VENTANA_DE_GRACIA_MINUTOS + 1) * 60_000)

    const resultado = g.reanudar(sesion.id, usuario, auspicioId)
    expect(resultado.ok).toBe(false)
    if (!resultado.ok) {
      expect(resultado.motivo).toBe('sesion_expirada')
    }
    expect(g.obtener(sesion.id)?.estado).toBe('expirada')
  })

  it('la ventana es rodante: cada cierre reinicia el plazo', () => {
    const g = gestor()
    const sesion = g.abrir(usuario, auspicioId)

    ahora = new Date(ahora.getTime() + (VENTANA_DE_GRACIA_MINUTOS - 1) * 60_000)
    g.cerrar(sesion)

    // El alumno vuelve a entrar y sale otra vez.
    ahora = new Date(ahora.getTime() + (VENTANA_DE_GRACIA_MINUTOS - 1) * 60_000)
    const segundo = g.reanudar(sesion.id, usuario, auspicioId)
    expect(segundo.ok).toBe(true)
    if (segundo.ok) g.cerrar(segundo.sesion)

    // Ahora tiene otra vez la ventana entera.
    ahora = new Date(ahora.getTime() + (VENTANA_DE_GRACIA_MINUTOS - 1) * 60_000)
    const tercero = g.reanudar(sesion.id, usuario, auspicioId)
    expect(tercero.ok).toBe(true)
  })

  it('no deja retomar la sesion de otro alumno', () => {
    const g = gestor()
    const sesion = g.abrir(usuario, auspicioId)
    g.cerrar(sesion)

    const otro = registrarUsuario(base, {
      nombre: 'Beto',
      apellido: 'Gomez',
      mail: 'beto@alumnos.um.edu.ar',
      contrasena: 'clave',
    })

    const resultado = g.reanudar(sesion.id, otro, auspicioId)
    expect(resultado.ok).toBe(false)
    if (!resultado.ok) {
      expect(resultado.motivo).toBe('sesion_de_otra_sesion')
    }
  })

  it('no deja retomar una sesion de otro auspicio', () => {
    const g = gestor()
    const sesion = g.abrir(usuario, auspicioId)
    g.cerrar(sesion)

    cerrarAuspicio(base, auspicioId)
    const otro = crearAuspicio(base, { nombre: 'Otro examen' }).id
    const resultado = g.reanudar(sesion.id, usuario, otro)
    expect(resultado.ok).toBe(false)
  })

  it('no deja retomar una sesion firmada', () => {
    const g = gestor()
    const sesion = g.abrir(usuario, auspicioId)
    g.aplicar(sesion, {
      tipo: 'firma',
      sesion_id: sesion.id,
      mail: sesion.mail,
      timestamp: ahora.toISOString(),
      payload: { validado: true, repositorio: 'examen', motivo: null },
    })

    const resultado = g.reanudar(sesion.id, usuario, auspicioId)
    expect(resultado.ok).toBe(false)
    if (!resultado.ok) {
      expect(resultado.motivo).toBe('sesion_no_reanudable')
    }
  })

  it('expira las sesiones que se quedaron sin alumno', () => {
    const g = gestor()
    const sesion = g.abrir(usuario, auspicioId)
    g.cerrar(sesion)

    ahora = new Date(ahora.getTime() + (VENTANA_DE_GRACIA_MINUTOS + 5) * 60_000)
    const vencidas = g.expirarVencidas()

    expect(vencidas.map((s) => s.id)).toContain(sesion.id)
    expect(g.obtener(sesion.id)?.estado).toBe('expirada')
  })
})
