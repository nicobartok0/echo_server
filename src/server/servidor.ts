import { createServer, type Server } from 'node:http'
import { WebSocketServer, type WebSocket } from 'ws'
import type { Base } from '../db/base'
import { auspicioActivo, buscarAuspicioPorKey, type Auspicio } from '../db/auspicios'
import { buscarPorMail, type Usuario } from '../db/usuarios'
import { validarMensaje } from '../contrato/validar'
import type { Mensaje } from '../contrato/tipos'
import { verificarContrasena } from '../db/contrasena'
import { GestorDeSesiones, type SesionViva } from './sesiones'
import { crearResolvedor, Reservorio } from './reservorio'

export interface ServidorOpciones {
  puerto: number
  base: Base
  /** Carpeta base del reservorio. */
  reservorio: string
  /** Cada quantos segundos se manda el ping del heartbeat. */
  intervaloHeartbeat?: number
  /** Cada quantos milisegundos se expiran las sesiones sin alumno. */
  intervaloExpiracion?: number
}

export interface Servidor {
  http: Server
  sesiones: GestorDeSesiones
  puerto(): number
  cerrar(): Promise<void>
}

/** Segundos entre un ping y el siguiente. */
const INTERVALO_HEARTBEAT = 30

function ahora(): string {
  return new Date().toISOString()
}

function sobre(
  tipo: Mensaje['tipo'],
  sesionId: string | null,
  mail: string,
  payload: unknown,
): Mensaje {
  return {
    tipo,
    sesion_id: sesionId,
    mail,
    timestamp: ahora(),
    payload,
  } as Mensaje
}

type CodigoError =
  | 'credenciales_invalidas'
  | 'key_invalida'
  | 'auspicio_inactivo'
  | 'sesion_expirada'
  | 'mensaje_invalido'
  | 'error_interno'

interface Conexion {
  socket: WebSocket
  sesion: SesionViva | null
  viva: boolean
}

/**
 * Servidor HTTP + WebSocket del Echo Server.
 * Un solo puerto: el portal de registro, el panel y las conexiones de los chambers.
 */
export function crearServidor(opciones: ServidorOpciones): Servidor {
  const { base } = opciones
  const sesiones = new GestorDeSesiones(base)
  const conexiones = new Set<Conexion>()
  const reservorio = new Reservorio(crearResolvedor(opciones.reservorio))

  const http = createServer((req, res) => {
    if (req.url === '/api/salud') {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(
        JSON.stringify({
          ok: true,
          ahora: ahora(),
          sesiones: sesiones.listar().length,
        }),
      )
      return
    }
    res.writeHead(404, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ ok: false, error: 'ruta no encontrada' }))
  })

  const wss = new WebSocketServer({ server: http })

  // --- heartbeat: detecta conexiones muertas en menos de un minuto ---
  const intervalo = setInterval(
    () => {
      for (const conexion of conexiones) {
        if (!conexion.viva) {
          // No respondio al ping anterior: la conexion esta muerta.
          conexion.socket.terminate()
          continue
        }
        conexion.viva = false
        try {
          conexion.socket.ping()
        } catch {
          conexion.socket.terminate()
        }
      }
    },
    (opciones.intervaloHeartbeat ?? INTERVALO_HEARTBEAT) * 1000,
  )

  // Las sesiones que el alumno no retoma dentro de la ventana de gracia
  // quedan expiradas.
  const expiracion = setInterval(() => {
    for (const sesion of sesiones.expirarVencidas()) {
      console.log(`[server] la sesion ${sesion.id} expiro (ventana de gracia vencida).`)
    }
  }, opciones.intervaloExpiracion ?? 30_000)

  wss.on('connection', (socket: WebSocket) => {
    const conexion: Conexion = { socket, sesion: null, viva: true }
    conexiones.add(conexion)

    socket.on('pong', () => {
      conexion.viva = true
    })

    socket.on('message', (datos) => {
      let crudo: unknown
      try {
        crudo = JSON.parse(datos.toString())
      } catch {
        enviarError(socket, null, '', 'mensaje_invalido', 'El mensaje no es JSON valido.')
        return
      }

      const validado = validarMensaje(crudo)
      if (!validado.ok) {
        enviarError(socket, null, '', 'mensaje_invalido', 'El mensaje no cumple el contrato.')
        return
      }

      const mensaje = validado.mensaje

      if (mensaje.tipo === 'autenticar') {
        autenticar(conexion, mensaje)
        return
      }

      if (!conexion.sesion) {
        enviarError(
          socket,
          null,
          mensaje.mail,
          'mensaje_invalido',
          'La sesion no esta autenticada.',
        )
        return
      }

      sesiones.aplicar(conexion.sesion, mensaje)

      // La evidencia de la sesion queda en el reservorio.
      const auspicio = buscarAuspicioPorId(base, conexion.sesion.auspicio_id)
      if (auspicio) {
        reservorio.registrar(mensaje, conexion.sesion, auspicio)
        if (mensaje.tipo === 'firma') {
          reservorio.escribirSesion(conexion.sesion, auspicio, {
            sesion_id: conexion.sesion.id,
            mail: conexion.sesion.mail,
            nombre: conexion.sesion.nombre,
            apellido: conexion.sesion.apellido,
            rol: conexion.sesion.rol,
            estado: conexion.sesion.estado,
            iniciada_en: conexion.sesion.iniciada_en,
            cerrada_en: conexion.sesion.cerrada_en,
            hitos: conexion.sesion.hitos,
            firma: conexion.sesion.firma,
          })
        }
      }
    })

    socket.on('close', () => {
      conexiones.delete(conexion)
      if (conexion.sesion) {
        sesiones.cerrar(
          conexion.sesion,
          conexion.sesion.firma?.validado ? 'firmada' : 'interrumpida',
        )
      }
    })

    socket.on('error', () => {
      conexiones.delete(conexion)
    })
  })

  function autenticar(conexion: Conexion, mensaje: Extract<Mensaje, { tipo: 'autenticar' }>): void {
    const { key, mail, contrasena } = mensaje.payload
    const usuario = buscarPorMail(base, mail)

    if (!usuario || !verificarContrasena(usuario.hash_contrasena, contrasena)) {
      enviarError(
        conexion.socket,
        null,
        mail,
        'credenciales_invalidas',
        'Mail o contrasena incorrectos.',
      )
      conexion.socket.close(4001, 'credenciales_invalidas')
      return
    }

    const auspicio = buscarAuspicioPorKey(base, key)
    if (!auspicio) {
      enviarError(conexion.socket, null, mail, 'key_invalida', 'La key de sesion no existe.')
      conexion.socket.close(4002, 'key_invalida')
      return
    }
    if (auspicio.estado !== 'activo') {
      enviarError(
        conexion.socket,
        null,
        mail,
        'auspicio_inactivo',
        'No hay ningun auspicio de sesion activo.',
      )
      conexion.socket.close(4003, 'auspicio_inactivo')
      return
    }

    // Reanudar la sesion anterior si el alumno trae el id (ventana de gracia).
    const sesionIdPrevio = mensaje.payload.sesion_id ?? null
    let sesion: SesionViva
    let reanudada = false

    if (sesionIdPrevio) {
      const resultado = sesiones.reanudar(sesionIdPrevio, usuario, auspicio.id)
      if (!resultado.ok) {
        const codigo: CodigoError =
          resultado.motivo === 'sesion_expirada' ? 'sesion_expirada' : 'mensaje_invalido'
        enviarError(
          conexion.socket,
          null,
          mail,
          codigo,
          resultado.motivo === 'sesion_expirada'
            ? 'La ventana de gracia de 20 minutos ya vencio.'
            : 'No se puede retomar la sesion anterior.',
        )
        conexion.socket.close(4004, resultado.motivo)
        return
      }
      sesion = resultado.sesion
      reanudada = resultado.reanudada
    } else {
      sesion = sesiones.abrir(usuario, auspicio.id)
    }

    conexion.sesion = sesion

    if (reanudada) {
      // Volver a entrar a la misma sesion es actividad sospechosa critica.
      sesiones.aplicar(sesion, {
        tipo: 'evento',
        sesion_id: sesion.id,
        mail: sesion.mail,
        timestamp: ahora(),
        payload: {
          evento: 'reconexion_misma_sesion',
          severidad: 'critico',
          detalle: 'El alumno salio de la sesion y volvio a entrar.',
        },
      })
    }

    conexion.socket.send(
      JSON.stringify(
        sobre('autenticado', sesion.id, sesion.mail, {
          sesion_id: sesion.id,
          rol: sesion.rol,
          endpoints_permitidos: auspicio.endpoints_permitidos,
        }),
      ),
    )
  }

  return {
    http,
    sesiones,
    puerto: () => {
      const direccion = http.address()
      return typeof direccion === 'object' && direccion !== null ? direccion.port : opciones.puerto
    },
    cerrar: () =>
      new Promise<void>((resolve) => {
        clearInterval(intervalo)
        clearInterval(expiracion)
        for (const conexion of conexiones) {
          conexion.socket.close()
        }
        wss.close(() => http.close(() => resolve()))
      }),
  }
}

/** Busca el auspicio de una sesion. */
function buscarAuspicioPorId(base: Base, id: number): Auspicio | undefined {
  const fila = base.prepare('SELECT * FROM auspicios WHERE id = ?').get(id) as
    Record<string, unknown> | undefined
  if (!fila) return undefined
  let reglas = []
  try {
    reglas = JSON.parse(String(fila['endpoints_permitidos'] ?? '[]'))
  } catch {
    reglas = []
  }
  return {
    id: Number(fila['id']),
    nombre: String(fila['nombre']),
    key: String(fila['key']),
    estado: fila['estado'] === 'cerrado' ? 'cerrado' : 'activo',
    creado_en: String(fila['creado_en']),
    cerrado_en: fila['cerrado_en'] ? String(fila['cerrado_en']) : null,
    endpoints_permitidos: reglas,
  }
}

function enviarError(
  socket: WebSocket,
  sesionId: string | null,
  mail: string,
  codigo: CodigoError,
  texto: string,
): void {
  socket.send(JSON.stringify(sobre('error', sesionId, mail, { codigo, mensaje: texto })))
}

/** Reexport para que el main pueda consultar el auspicio activo. */
export { auspicioActivo }
export type { Auspicio, Usuario }
