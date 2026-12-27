import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import WebSocket from 'ws'
import { abrirBase, type Base } from '../src/db/base'
import { cerrarAuspicio, crearAuspicio, type Auspicio } from '../src/db/auspicios'
import { registrarUsuario } from '../src/db/usuarios'
import { crearServidor, type Servidor } from '../src/server/servidor'
import type { Mensaje } from '../src/contrato/tipos'

const CANTIDAD_ALUMNOS = 30

describe('servidor http + websocket', () => {
  let dir: string
  let dirReservorio: string
  let base: Base
  let servidor: Servidor
  let auspicio: Auspicio
  let url: string

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'echo-srv-'))
    dirReservorio = mkdtempSync(join(tmpdir(), 'echo-reservorio-'))
    base = abrirBase(join(dir, 'echo.db'))
    // El primero que se registra queda como Profesor: los alumnos van después.
    registrarUsuario(base, {
      nombre: 'Docente',
      apellido: 'Titular',
      mail: 'profesor@um.edu.ar',
      contrasena: 'clave',
    })
    for (let i = 0; i < CANTIDAD_ALUMNOS; i += 1) {
      registrarUsuario(base, {
        nombre: `Alumno${i}`,
        apellido: 'Gomez',
        mail: `alumno${i}@alumnos.um.edu.ar`,
        contrasena: 'clave',
      })
    }
    auspicio = crearAuspicio(base, { nombre: 'Examen de Funciones' })

    servidor = crearServidor({ puerto: 0, base, reservorio: dirReservorio })
    await new Promise<void>((resolve) => servidor.http.listen(0, () => resolve()))
    url = `ws://127.0.0.1:${servidor.puerto()}`
  })

  afterEach(async () => {
    await servidor.cerrar()
    base.close()
    rmSync(dir, { recursive: true, force: true })
    rmSync(dirReservorio, { recursive: true, force: true })
  })

  it('responde el handshake con sesion_id, rol y el ruleset', async () => {
    const respuesta = await enviarYSalver(url, mensajeAutenticar(auspicio.key))

    expect(respuesta.tipo).toBe('autenticado')
    const payload = respuesta.payload as {
      sesion_id: string
      rol: string
      endpoints_permitidos: unknown[]
    }
    expect(typeof payload.sesion_id).toBe('string')
    expect(payload.rol).toBe('Alumno')
    expect(payload.endpoints_permitidos).toEqual([])
  })

  it('manda las reglas de acceso del auspicio', async () => {
    // Solo hay un auspicio activo: se cierra el primero para abrir el otro.
    cerrarAuspicio(base, auspicio.id)
    const conReglas = crearAuspicio(base, {
      nombre: 'Examen de APIs',
      endpoints_permitidos: [{ host: 'api.um.edu.ar', prefijo_camino: '/v2' }],
    })

    const respuesta = await enviarYSalver(url, mensajeAutenticar(conReglas.key))
    const payload = respuesta.payload as { endpoints_permitidos: { host: string }[] }
    expect(payload.endpoints_permitidos).toEqual([{ host: 'api.um.edu.ar', prefijo_camino: '/v2' }])
  })

  it('responde con error y cierra si las credenciales son invalidas', async () => {
    const socket = new WebSocket(url)
    await once(socket, 'open')
    const base_ = mensajeAutenticar(auspicio.key)
    socket.send(JSON.stringify({ ...base_, payload: { ...base_.payload, contrasena: 'mala' } }))

    const cruda = await once(socket, 'message')
    const mensaje = JSON.parse(String(cruda)) as Mensaje
    expect(mensaje.tipo).toBe('error')
    expect((mensaje.payload as { codigo: string }).codigo).toBe('credenciales_invalidas')
  })

  it('rechaza mensajes que no cumplen el contrato', async () => {
    const socket = new WebSocket(url)
    await once(socket, 'open')
    socket.send(JSON.stringify({ tipo: 'inventado' }))

    const cruda = await once(socket, 'message')
    const mensaje = JSON.parse(String(cruda)) as Mensaje
    expect(mensaje.tipo).toBe('error')
    expect((mensaje.payload as { codigo: string }).codigo).toBe('mensaje_invalido')
  })

  it('registra la reconexion a la misma sesion como actividad critica', async () => {
    // El alumno entra, se le cae la conexion (la chamber se cierra) y vuelve.
    const socket = new WebSocket(url)
    await once(socket, 'open')
    const primera = mensajeAutenticar(auspicio.key)
    socket.send(JSON.stringify(primera))
    const cruda = await once(socket, 'message')
    const autenticado = JSON.parse(String(cruda)) as Mensaje
    const sesionId = (autenticado.payload as { sesion_id: string }).sesion_id
    socket.close()
    await new Promise((resolve) => setTimeout(resolve, 150))

    // Vuelve a entrar con el id de su sesion.
    const segundo = await enviarYSalver(
      url,
      mensajeAutenticar(auspicio.key, { sesion_id: sesionId }),
    )
    expect((segundo.payload as { sesion_id: string }).sesion_id).toBe(sesionId)

    const sesion = servidor.sesiones.obtener(sesionId)
    expect(sesion?.avisos.some((a) => a.evento === 'reconexion_misma_sesion')).toBe(true)
    expect(sesion?.avisos.find((a) => a.evento === 'reconexion_misma_sesion')?.severidad).toBe(
      'critico',
    )
  })

  it('rechaza reanudar una sesion que no existe', async () => {
    const socket = new WebSocket(url)
    await once(socket, 'open')
    socket.send(JSON.stringify(mensajeAutenticar(auspicio.key, { sesion_id: 'ses_inexistente' })))

    const cruda = await once(socket, 'message')
    const mensaje = JSON.parse(String(cruda)) as Mensaje
    expect(mensaje.tipo).toBe('error')
  })

  it('atiende 30 conexiones simultaneas', async () => {
    const conexiones = await Promise.all(
      Array.from({ length: CANTIDAD_ALUMNOS }, async (_, indice) => {
        const socket = new WebSocket(url)
        await once(socket, 'open')
        socket.send(
          JSON.stringify(
            mensajeAutenticar(auspicio.key, { mail: `alumno${indice}@alumnos.um.edu.ar` }),
          ),
        )
        const cruda = await once(socket, 'message')
        const mensaje = JSON.parse(String(cruda)) as Mensaje
        return { mensaje, socket }
      }),
    )

    for (const { mensaje } of conexiones) {
      expect(mensaje.tipo).toBe('autenticado')
    }
    expect(servidor.sesiones.listar()).toHaveLength(CANTIDAD_ALUMNOS)

    for (const { socket } of conexiones) socket.close()
  })
})

function mensajeAutenticar(
  key: string,
  cambios: { mail?: string; contrasena?: string; sesion_id?: string } = {},
): Mensaje {
  const mail = cambios.mail ?? 'alumno0@alumnos.um.edu.ar'
  return {
    tipo: 'autenticar',
    sesion_id: null,
    mail,
    timestamp: new Date().toISOString(),
    payload: {
      key,
      mail,
      contrasena: cambios.contrasena ?? 'clave',
      ...(cambios.sesion_id ? { sesion_id: cambios.sesion_id } : {}),
    },
  }
}

async function enviarYSalver(url: string, mensaje: Mensaje): Promise<Mensaje> {
  const socket = new WebSocket(url)
  await once(socket, 'open')
  socket.send(JSON.stringify(mensaje))
  const cruda = await once(socket, 'message')
  return JSON.parse(String(cruda)) as Mensaje
}

function once(emitter: WebSocket, evento: 'open' | 'message'): Promise<unknown> {
  return new Promise((resolve) => {
    emitter.once(evento, (dato) => resolve(dato))
  })
}
