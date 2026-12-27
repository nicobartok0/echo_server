import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Auspicio } from '../db/auspicios'
import type { Mensaje } from '../contrato/tipos'

/**
 * El reservorio: donde queda la evidencia de cada sesion.
 *
 * Ver docs/specs/003_reservorio.md y el ADR-008.
 *
 *     <reservorio>/<auspicio>/<APELLIDO_NOMBRE>/
 *       sesion.json
 *       eventos.log
 *       keylog.txt
 *       clipboard_snapshots.txt
 */

export const NOMBRE_DEL_SEPARADOR = '\n----------------------------------------\n'

export interface ResolvedorReservorio {
  /** Carpeta base del reservorio. */
  base: string
  /** Carpeta de un auspicio. */
  deAuspicio(auspicio: string): string
  /** Carpeta de un alumno dentro de un auspicio. */
  deAlumno(auspicio: string, alumno: string): string
}

/** Normaliza un nombre para poder usarlo como carpeta. */
export function normalizarParaCarpeta(nombre: string): string {
  return (
    nombre
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^\w\s.-]/g, ' ')
      .trim()
      .replace(/\s+/g, '_')
      .slice(0, 80) || 'sin_nombre'
  )
}

/** La carpeta del alumno: APELLIDO_NOMBRE. */
export function carpetaDelAlumno(nombre: string, apellido: string): string {
  return normalizarParaCarpeta(`${apellido}_${nombre}`).toUpperCase()
}

export function crearResolvedor(base: string): ResolvedorReservorio {
  const deAuspicio = (auspicio: string): string => join(base, normalizarParaCarpeta(auspicio))
  return {
    base,
    deAuspicio,
    deAlumno: (auspicio: string, alumno: string): string => join(deAuspicio(auspicio), alumno),
  }
}

export interface InformacionDeSesion {
  sesion_id: string
  mail: string
  nombre: string
  apellido: string
  rol: string
  estado: string
  iniciada_en: string
  cerrada_en: string | null
  hitos: string[]
  firma: { validado: boolean; repositorio: string; motivo: string | null } | null
  upheld?: boolean
}

/**
 * Escribe (o actualiza) los archivos del reservorio de una sesion.
 */
export class Reservorio {
  constructor(private readonly resolutor: ResolvedorReservorio) {}

  /** Escribe un mensaje del chamber en el archivo que le corresponde. */
  registrar(
    mensaje: Mensaje,
    alumno: { nombre: string; apellido: string },
    auspicio: Auspicio,
  ): void {
    const carpeta = this.carpetaDe(alumno, auspicio)
    mkdirSync(carpeta, { recursive: true })

    switch (mensaje.tipo) {
      case 'keystrokes':
        // El keylog es el flujo crudo de teclas: no se le agrega nada.
        this.anexar(carpeta, 'keylog.txt', mensaje.payload.teclas)
        break
      case 'clipboard':
        this.anexar(
          carpeta,
          'clipboard_snapshots.txt',
          `${mensaje.payload.contenido}${NOMBRE_DEL_SEPARADOR}`,
        )
        break
      case 'evento':
      case 'comando':
      case 'archivo':
      case 'hito':
        this.anexar(carpeta, 'eventos.log', `${this.lineaDeEvento(mensaje)}\n`)
        break
      default:
        break
    }
  }

  /** Escribe el sesion.json con el estado final de la sesion. */
  escribirSesion(
    alumno: { nombre: string; apellido: string },
    auspicio: Auspicio,
    informacion: InformacionDeSesion,
  ): void {
    const carpeta = this.carpetaDe(alumno, auspicio)
    mkdirSync(carpeta, { recursive: true })
    writeFileSync(join(carpeta, 'sesion.json'), JSON.stringify(informacion, null, 2), 'utf-8')
  }

  private carpetaDe(alumno: { nombre: string; apellido: string }, auspicio: Auspicio): string {
    return this.resolutor.deAlumno(
      auspicio.nombre,
      carpetaDelAlumno(alumno.nombre, alumno.apellido),
    )
  }

  private anexar(carpeta: string, archivo: string, contenido: string): void {
    appendFileSync(join(carpeta, archivo), contenido, 'utf-8')
  }

  private lineaDeEvento(mensaje: Mensaje): string {
    const partes = [mensaje.timestamp, mensaje.tipo]
    if (mensaje.tipo === 'evento') {
      partes.push(mensaje.payload.severidad, mensaje.payload.evento, mensaje.payload.detalle)
    } else if (mensaje.tipo === 'comando') {
      partes.push(mensaje.payload.resultado, mensaje.payload.comando)
    } else if (mensaje.tipo === 'archivo') {
      partes.push(mensaje.payload.tipo, mensaje.payload.ruta)
    } else if (mensaje.tipo === 'hito') {
      partes.push(mensaje.payload.hito, mensaje.payload.nombre)
    }
    return partes.join(' | ')
  }
}
