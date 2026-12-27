import { homedir } from 'node:os'
import { join } from 'node:path'

/**
 * Configuracion del Echo Server.
 *
 * Ver docs/architecture/008_persistencia_y_reservorio.md.
 */
export interface Configuracion {
  /** Puerto del servidor HTTP/WebSocket. */
  puerto: number
  /** Carpeta base del reservorio. */
  reservorio: string
  /** Cada cuanto se revisan las sesiones que quedaron sin alumno. */
  intervaloExpiracion: number
}

/** El path por defecto del reservorio, segun el sistema operativo. */
export function reservorioPorDefecto(): string {
  if (process.platform === 'win32') {
    const base = process.env['LOCALAPPDATA'] ?? join(homedir(), 'AppData', 'Local')
    return join(base, 'Echo', 'reservorio')
  }
  const base = process.env['XDG_DATA_HOME'] ?? join(homedir(), '.local', 'share')
  return join(base, 'echo', 'reservorio')
}

export function cargarConfiguracion(): Configuracion {
  return {
    puerto: Number(process.env['ECHO_SERVER_PUERTO'] ?? 8720),
    reservorio: process.env['ECHO_RESERVORIO'] ?? reservorioPorDefecto(),
    intervaloExpiracion: Number(process.env['ECHO_INTERVALO_EXPIRACION'] ?? 30_000),
  }
}
