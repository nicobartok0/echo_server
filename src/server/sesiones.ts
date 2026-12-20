import { randomUUID } from 'node:crypto'
import type { Base } from '../db/base'
import type { Rol, Usuario } from '../db/usuarios'
import type { EstadoSesion, Mensaje, Severidad } from '../contrato/tipos'

export interface Aviso {
  evento: string
  severidad: Severidad
  detalle: string
  timestamp: string
}

export interface SesionViva {
  id: string
  mail: string
  nombre: string
  apellido: string
  rol: Rol
  auspicio_id: number
  estado: EstadoSesion
  iniciada_en: string
  cerrada_en: string | null
  hitos: string[]
  ultimo_hito: string | null
  avisos: Aviso[]
  firma: { validado: boolean; repositorio: string; motivo: string | null } | null
}

/**
 * Mantiene las sesiones vivas del auspicio activo.
 * El server es la autoridad sobre el estado de cada sesion.
 */
export class GestorDeSesiones {
  private readonly sesiones = new Map<string, SesionViva>()

  constructor(private readonly base: Base) {}

  abrir(usuario: Usuario, auspicioId: number): SesionViva {
    const sesion: SesionViva = {
      id: randomUUID(),
      mail: usuario.mail,
      nombre: usuario.nombre,
      apellido: usuario.apellido,
      rol: usuario.rol,
      auspicio_id: auspicioId,
      estado: 'abierta',
      iniciada_en: new Date().toISOString(),
      cerrada_en: null,
      hitos: [],
      ultimo_hito: null,
      avisos: [],
      firma: null,
    }
    this.sesiones.set(sesion.id, sesion)

    this.base
      .prepare(
        `INSERT INTO sesiones (id, auspicio_id, usuario_id, mail, estado, iniciada_en, hitos)
         VALUES (?, ?, ?, ?, 'abierta', ?, '[]')`,
      )
      .run(sesion.id, auspicioId, usuario.id, sesion.mail, sesion.iniciada_en)

    return sesion
  }

  obtener(sesionId: string): SesionViva | undefined {
    return this.sesiones.get(sesionId)
  }

  listar(): SesionViva[] {
    return [...this.sesiones.values()]
  }

  /** Aplica un mensaje del chamber a la sesion y persiste el cambio. */
  aplicar(sesion: SesionViva, mensaje: Mensaje): void {
    switch (mensaje.tipo) {
      case 'hito': {
        sesion.hitos.push(mensaje.payload.hito)
        sesion.ultimo_hito = mensaje.payload.hito
        break
      }
      case 'evento': {
        sesion.avisos.push({
          evento: mensaje.payload.evento,
          severidad: mensaje.payload.severidad,
          detalle: mensaje.payload.detalle,
          timestamp: mensaje.timestamp,
        })
        break
      }
      case 'estado': {
        sesion.estado = mensaje.payload.estado
        break
      }
      case 'firma': {
        sesion.firma = {
          validado: mensaje.payload.validado,
          repositorio: mensaje.payload.repositorio,
          motivo: mensaje.payload.motivo ?? null,
        }
        sesion.estado = mensaje.payload.validado ? 'firmada' : 'cerrada'
        break
      }
      default:
        return
    }
    this.persistir(sesion)
  }

  cerrar(sesion: SesionViva, estado: EstadoSesion = 'cerrada'): void {
    sesion.estado = estado
    sesion.cerrada_en = new Date().toISOString()
    this.persistir(sesion)
  }

  private persistir(sesion: SesionViva): void {
    this.base
      .prepare(
        `UPDATE sesiones
            SET estado = ?, cerrada_en = ?, hitos = ?, firma = ?
          WHERE id = ?`,
      )
      .run(
        sesion.estado,
        sesion.cerrada_en,
        JSON.stringify(sesion.hitos),
        sesion.firma ? JSON.stringify(sesion.firma) : null,
        sesion.id,
      )
  }
}
