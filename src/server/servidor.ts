import { createServer, type Server } from 'node:http'
import { WebSocketServer, type WebSocket } from 'ws'
import type { Base } from '../db/base'
import { validarMensaje } from '../contrato/validar'
import type { Mensaje } from '../contrato/tipos'
import { autenticar } from './autenticacion'
import { GestorDeSesiones, type SesionViva } from './sesiones'

export interface ServidorOpciones {
  puerto: number
  base: Base
}

export interface Servidor {
  http: Server
  sesiones: GestorDeSesiones
  puerto(): number
  cerrar(): Promise<void>
}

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

/**
 * Servidor HTTP + WebSocket del Echo Server.
 * Un solo puerto: el portal de registro, el panel y las conexiones de los chambers.
 */
export function crearServidor(opciones: ServidorOpciones): Servidor {
  const { base } = opciones
  const sesiones = new GestorDeSesiones(base)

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

  wss.on('connection', (socket: WebSocket) => {
    let sesion: SesionViva | null = null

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
        const resultado = autenticar(base, {
          key: mensaje.payload.key,
          mail: mensaje.payload.mail,
          contrasena: mensaje.payload.contrasena,
        })
        if (!resultado.ok) {
          enviarError(
            socket,
            null,
            mensaje.payload.mail,
            resultado.codigo,
            mensajeDeError(resultado.codigo),
          )
          socket.close(4001, resultado.codigo)
          return
        }
        const auspicio = base
          .prepare('SELECT id FROM auspicios WHERE key = ?')
          .get(mensaje.payload.key) as { id: number }
        sesion = sesiones.abrir(resultado.usuario, auspicio.id)
        socket.send(
          JSON.stringify(
            sobre('autenticado', sesion.id, sesion.mail, {
              sesion_id: sesion.id,
              rol: sesion.rol,
            }),
          ),
        )
        return
      }

      if (!sesion) {
        enviarError(
          socket,
          null,
          mensaje.mail,
          'mensaje_invalido',
          'La sesion no esta autenticada.',
        )
        return
      }

      sesiones.aplicar(sesion, mensaje)
    })

    socket.on('close', () => {
      if (sesion) {
        sesiones.cerrar(sesion, sesion.estado === 'abierta' ? 'interrumpida' : sesion.estado)
      }
    })
  })

  return {
    http,
    sesiones,
    puerto: () => {
      const direccion = http.address()
      return typeof direccion === 'object' && direccion !== null ? direccion.port : opciones.puerto
    },
    cerrar: () =>
      new Promise<void>((resolve) => {
        for (const cliente of wss.clients) {
          cliente.close()
        }
        wss.close(() => http.close(() => resolve()))
      }),
  }
}

function enviarError(
  socket: WebSocket,
  sesionId: string | null,
  mail: string,
  codigo:
    | 'credenciales_invalidas'
    | 'key_invalida'
    | 'auspicio_inactivo'
    | 'sesion_expirada'
    | 'mensaje_invalido'
    | 'error_interno',
  texto: string,
): void {
  socket.send(JSON.stringify(sobre('error', sesionId, mail, { codigo, mensaje: texto })))
}

function mensajeDeError(codigo: string): string {
  switch (codigo) {
    case 'key_invalida':
      return 'La key de sesion no existe.'
    case 'auspicio_inactivo':
      return 'No hay ningun auspicio de sesion activo.'
    case 'credenciales_invalidas':
      return 'Mail o contrasena incorrectos.'
    default:
      return 'No se pudo iniciar la sesion.'
  }
}
