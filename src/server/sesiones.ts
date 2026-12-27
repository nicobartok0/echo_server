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

/** Minutos que el alumno tiene para volver a la sesion despues de cerrarla. */
export const VENTANA_DE_GRACIA_MINUTOS = 20

export type MotivoRechazo =
  'sesion_inexistente' | 'sesion_de_otra_sesion' | 'sesion_expirada' | 'sesion_no_reanudable'

/**
 * Mantiene las sesiones vivas del auspicio activo.
 *
 * El server es la autoridad sobre el estado de cada sesion: decide si una
 * reconexion es la misma sesion (dentro de la ventana de gracia) o una
 * sesion nueva.
 */
export class GestorDeSesiones {
  private readonly sesiones = new Map<string, SesionViva>()

  constructor(
    private readonly base: Base,
    private readonly ahora: () => Date = () => new Date(),
  ) {}

  /** Abre una sesion nueva. */
  abrir(usuario: Usuario, auspicioId: number): SesionViva {
    const sesion: SesionViva = {
      id: randomUUID(),
      mail: usuario.mail,
      nombre: usuario.nombre,
      apellido: usuario.apellido,
      rol: usuario.rol,
      auspicio_id: auspicioId,
      estado: 'abierta',
      iniciada_en: this.ahora().toISOString(),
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

  /**
   * Reanuda una sesion existente.
   *
   * Da error si la sesion no existe, es de otro alumno, es de otro auspicio o
   * ya paso la ventana de gracia.
   */
  reanudar(
    sesionId: string,
    usuario: Usuario,
    auspicioId: number,
  ): { ok: true; sesion: SesionViva; reanudada: boolean } | { ok: false; motivo: MotivoRechazo } {
    const sesion = this.sesiones.get(sesionId) ?? this.cargarDeLaBase(sesionId)
    if (!sesion) return { ok: false, motivo: 'sesion_inexistente' }
    if (sesion.mail !== usuario.mail) return { ok: false, motivo: 'sesion_de_otra_sesion' }
    if (sesion.auspicio_id !== auspicioId) return { ok: false, motivo: 'sesion_de_otra_sesion' }

    const reanudada = sesion.estado !== 'abierta' || sesion.cerrada_en !== null
    if (reanudada && !this.dentroDeLaVentana(sesion)) {
      this.marcarExpirada(sesion)
      return { ok: false, motivo: 'sesion_expirada' }
    }
    if (sesion.estado === 'firmada' || sesion.estado === 'cerrada') {
      return { ok: false, motivo: 'sesion_no_reanudable' }
    }

    sesion.estado = 'abierta'
    sesion.cerrada_en = null
    this.sesiones.set(sesion.id, sesion)
    this.persistir(sesion)
    return { ok: true, sesion, reanudada }
  }

  /** True si la sesion se puede reanudar todavia (ventana rodante). */
  dentroDeLaVentana(sesion: SesionViva): boolean {
    if (!sesion.cerrada_en) return true
    const limite = new Date(sesion.cerrada_en).getTime() + VENTANA_DE_GRACIA_MINUTOS * 60_000
    return this.ahora().getTime() <= limite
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

  /** Cierra la sesion. Si no se firmó, queda interrumpida. */
  cerrar(sesion: SesionViva, estado: EstadoSesion = 'cerrada'): void {
    if (estado === 'cerrada' && sesion.estado === 'abierta') {
      sesion.estado = sesion.firma?.validado ? 'firmada' : 'interrumpida'
    } else {
      sesion.estado = estado
    }
    sesion.cerrada_en = this.ahora().toISOString()
    this.persistir(sesion)
  }

  /** Marca como expiradas las sesiones que se quedaron sin_alumno. */
  expirarVencidas(): SesionViva[] {
    const vencidas: SesionViva[] = []
    for (const sesion of this.sesiones.values()) {
      if (sesion.estado === 'interrumpida' && !this.dentroDeLaVentana(sesion)) {
        this.marcarExpirada(sesion)
        vencidas.push(sesion)
      }
    }
    return vencidas
  }

  private marcarExpirada(sesion: SesionViva): void {
    sesion.estado = 'expirada'
    this.persistir(sesion)
  }

  /** Recupera una sesion de la base (por ejemplo, tras reiniciar el server). */
  private cargarDeLaBase(sesionId: string): SesionViva | undefined {
    const fila = this.base.prepare('SELECT * FROM sesiones WHERE id = ?').get(sesionId) as
      Record<string, unknown> | undefined
    if (!fila) return undefined
    let hitos: string[] = []
    try {
      hitos = JSON.parse(String(fila['hitos'] ?? '[]')) as string[]
    } catch {
      hitos = []
    }
    const sesion: SesionViva = {
      id: String(fila['id']),
      mail: String(fila['mail']),
      nombre: '',
      apellido: '',
      rol: 'Alumno',
      auspicio_id: Number(fila['auspicio_id'] ?? 0),
      estado: (fila['estado'] as EstadoSesion) ?? 'cerrada',
      iniciada_en: String(fila['iniciada_en']),
      cerrada_en: fila['cerrada_en'] ? String(fila['cerrada_en']) : null,
      hitos,
      ultimo_hito: hitos[hitos.length - 1] ?? null,
      avisos: [],
      firma: null,
    }
    this.sesiones.set(sesion.id, sesion)
    return sesion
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
