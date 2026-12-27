import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Mensaje } from '../src/contrato/tipos'
import {
  carpetaDelAlumno,
  crearResolvedor,
  normalizarParaCarpeta,
  Reservorio,
} from '../src/server/reservorio'

const ALUMNO = { nombre: 'Ana', apellido: 'Gomez' }
const AUSPICIO = {
  id: 1,
  nombre: 'Examen de Funciones de Python 23/04',
  key: 'EXAMEN-4F2A',
  estado: 'activo' as const,
  creado_en: '2026-04-23T14:00:00.000Z',
  cerrado_en: null,
  endpoints_permitidos: [],
}

function mensaje(tipo: Mensaje['tipo'], payload: unknown): Mensaje {
  return {
    tipo,
    sesion_id: 'ses_1',
    mail: 'ana@alumnos.um.edu.ar',
    timestamp: '2026-04-23T14:05:00.000Z',
    payload,
  } as Mensaje
}

describe('reservorio', () => {
  let dir: string
  let reservorio: Reservorio

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'echo-reservorio-'))
    reservorio = new Reservorio(crearResolvedor(dir))
  })

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  it('normaliza los nombres para usarlos de carpeta', () => {
    expect(normalizarParaCarpeta('Examen de Funciones 23/04')).toBe('Examen_de_Funciones_23_04')
    expect(normalizarParaCarpeta('')).toBe('sin_nombre')
  })

  it('usa APELLIDO_NOMBRE para la carpeta del alumno', () => {
    expect(carpetaDelAlumno('Ana', 'Gomez')).toBe('GOMEZ_ANA')
  })

  it('crea la carpeta del alumno y escribe el keylog', () => {
    reservorio.registrar(mensaje('keystrokes', { teclas: 'print(1)\n' }), ALUMNO, AUSPICIO)

    const carpeta = join(dir, 'Examen_de_Funciones_de_Python_23_04', 'GOMEZ_ANA')
    expect(existsSync(join(carpeta, 'keylog.txt'))).toBe(true)
    expect(readFileSync(join(carpeta, 'keylog.txt'), 'utf-8')).toBe('print(1)\n')
  })

  it('escribe los snapshots del portapapeles separados por lineas', () => {
    reservorio.registrar(mensaje('clipboard', { contenido: 'Hola' }), ALUMNO, AUSPICIO)
    reservorio.registrar(mensaje('clipboard', { contenido: 'Chau' }), ALUMNO, AUSPICIO)

    const carpeta = join(dir, 'Examen_de_Funciones_de_Python_23_04', 'GOMEZ_ANA')
    const contenido = readFileSync(join(carpeta, 'clipboard_snapshots.txt'), 'utf-8')
    expect(contenido).toContain('Hola')
    expect(contenido).toContain('Chau')
    expect(contenido).toContain('---')
  })

  it('escribe los eventos, comandos e hitos en el log de eventos', () => {
    reservorio.registrar(
      mensaje('evento', {
        evento: 'intento_alt_tab',
        severidad: 'sospechoso',
        detalle: 'El alumno intento cambiar de ventana.',
      }),
      ALUMNO,
      AUSPICIO,
    )
    reservorio.registrar(
      mensaje('comando', { comando: 'git clone x', resultado: 'ok', codigo: 0 }),
      ALUMNO,
      AUSPICIO,
    )
    reservorio.registrar(
      mensaje('hito', { hito: 'repositorio_clonado', nombre: 'examen' }),
      ALUMNO,
      AUSPICIO,
    )

    const carpeta = join(dir, 'Examen_de_Funciones_de_Python_23_04', 'GOMEZ_ANA')
    const log = readFileSync(join(carpeta, 'eventos.log'), 'utf-8')
    expect(log).toContain('intento_alt_tab')
    expect(log).toContain('git clone x')
    expect(log).toContain('repositorio_clonado')
  })

  it('escribe el sesion.json con el estado de la entrega', () => {
    reservorio.escribirSesion(ALUMNO, AUSPICIO, {
      sesion_id: 'ses_1',
      mail: 'ana@alumnos.um.edu.ar',
      nombre: 'Ana',
      apellido: 'Gomez',
      rol: 'Alumno',
      estado: 'firmada',
      iniciada_en: '2026-04-23T14:00:00.000Z',
      cerrada_en: '2026-04-23T14:40:00.000Z',
      hitos: ['repositorio_clonado', 'repositorio_pusheado'],
      firma: { validado: true, repositorio: 'examen', motivo: null },
    })

    const carpeta = join(dir, 'Examen_de_Funciones_de_Python_23_04', 'GOMEZ_ANA')
    const sesion = JSON.parse(readFileSync(join(carpeta, 'sesion.json'), 'utf-8')) as {
      estado: string
      firma: { validado: boolean }
    }
    expect(sesion.estado).toBe('firmada')
    expect(sesion.firma.validado).toBe(true)
  })
})
