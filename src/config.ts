import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

/**
 * Configuración del Echo Server.
 *
 * Se lee, en este orden:
 *   1. el archivo de configuración (`config.json` en la carpeta de datos de
 *      la app);
 *   2. las variables de entorno;
 *   3. los valores por defecto.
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

export interface ArchivoDeConfiguracion {
  puerto?: number
  reservorio?: string
  intervaloExpiracion?: number
}

export function rutaDeLaConfiguracion(directorioUsuario: string): string {
  return join(directorioUsuario, 'config.json')
}

export function leerArchivoDeConfiguracion(directorioUsuario: string): ArchivoDeConfiguracion {
  const ruta = rutaDeLaConfiguracion(directorioUsuario)
  if (!existsSync(ruta)) return {}
  try {
    return JSON.parse(readFileSync(ruta, 'utf-8')) as ArchivoDeConfiguracion
  } catch (error) {
    console.error(`[server] no se pudo leer ${ruta}:`, error)
    return {}
  }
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

export function cargarConfiguracion(directorioUsuario: string): Configuracion {
  const archivo = leerArchivoDeConfiguracion(directorioUsuario)

  const numero = (
    delArchivo: number | undefined,
    delEntorno: string | undefined,
    porDefecto: number,
  ): number => {
    if (delArchivo !== undefined && Number.isFinite(delArchivo)) return delArchivo
    const desdeEntorno = Number(delEntorno)
    if (delEntorno !== undefined && Number.isFinite(desdeEntorno)) return desdeEntorno
    return porDefecto
  }

  return {
    puerto: numero(archivo.puerto, process.env['ECHO_SERVIDOR_PUERTO'], 8720),
    reservorio: archivo.reservorio ?? process.env['ECHO_SERVIORIO'] ?? reservorioPorDefecto(),
    intervaloExpiracion: numero(
      archivo.intervaloExpiracion,
      process.env['ECHO_INTERVALO_EXPIRACION'],
      30_000,
    ),
  }
}
