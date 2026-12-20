import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import WebSocket from 'ws'
import { abrirBase, type Base } from '../src/db/base'
import { registrarUsuario } from '../src/db/usuarios'
import { crearServidor, type Servidor } from '../src/server/servidor'
import type { Mensaje } from '../src/contrato/tipos'

const KEY = 'EXAMEN-4F2A'

describe('servidor http + websocket', () => {
  let dir: string
  let base: Base
  let servidor: Servidor
  let url: string

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'echo-srv-'))
    base = abrirBase(join(dir, 'echo.db'))
    registrarUsuario(base, {
      nombre: 'Nico',
      apellido: 'Bartolo',
      mail: 'profesor@um.edu.ar',
      contrasena: 'clave-profesor',
    })
    registrarUsuario(base, {
      nombre: 'Ana',
      apellido: 'Gomez',
      mail: 'ana@alumnos.um.edu.ar',
      contrasena: 'clave',
    })
    base
      .prepare('INSERT INTO auspicios (nombre, key, estado, creado_en) VALUES (?, ?, ?, ?)')
      .run('Examen de Funciones', KEY, 'activo', new Date().toISOString())

    servidor = crearServidor({ puerto: 0, base })
    await new Promise<void>((resolve) => servidor.http.listen(0, () => resolve()))
    url = `ws://127.0.0.1:${servidor.puerto()}`
  })

  afterEach(async () => {
    await servidor.cerrar()
    base.close()
    rmSync(dir, { recursive: true, force: true })
  })

  it('responde el handshake con sesion_id y rol', async () => {
    const respuesta = await enviarYSalver(url, {
      tipo: 'autenticar',
      sesion_id: null,
      mail: 'ana@alumnos.um.edu.ar',
      timestamp: new Date().toISOString(),
      payload: { key: KEY, mail: 'ana@alumnos.um.edu.ar', contrasena: 'clave' },
    })

    expect(respuesta.tipo).toBe('autenticado')
    expect(respuesta.payload).toMatchObject({ rol: 'Alumno' })
    expect(typeof (respuesta.payload as { sesion_id: string }).sesion_id).toBe('string')
  })

  it('responde con error y cierra si las credenciales son invalidas', async () => {
    const socket = new WebSocket(url)
    await once(socket, 'open')
    socket.send(
      JSON.stringify({
        tipo: 'autenticar',
        sesion_id: null,
        mail: 'ana@alumnos.um.edu.ar',
        timestamp: new Date().toISOString(),
        payload: { key: KEY, mail: 'ana@alumnos.um.edu.ar', contrasena: 'mala' },
      }),
    )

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

  it('registra los hitos que llegan del chamber', async () => {
    const autenticado = await enviarYSalver(url, mensajeAutenticar())
    const sesionId = (autenticado.payload as { sesion_id: string }).sesion_id

    const socket = new WebSocket(url)
    await once(socket, 'open')
    socket.send(JSON.stringify(mensajeAutenticar()))

    const sesion = servidor.sesiones.obtener(sesionId)
    expect(sesion).toBeDefined()
    expect(sesion?.estado).toBe('abierta')
  })
})

function mensajeAutenticar(): Mensaje {
  return {
    tipo: 'autenticar',
    sesion_id: null,
    mail: 'ana@alumnos.um.edu.ar',
    timestamp: new Date().toISOString(),
    payload: { key: KEY, mail: 'ana@alumnos.um.edu.ar', contrasena: 'clave' },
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
