import { app, BrowserWindow, ipcMain } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { cargarConfiguracion } from '../config'
import { abrirBase } from '../db/base'
import {
  actualizarReglas,
  auspicioActivo,
  cerrarAuspicio,
  crearAuspicio,
  listarAuspicios,
  type ReglaAcceso,
} from '../db/auspicios'
import { registrarUsuario } from '../db/usuarios'
import { crearServidor } from '../server/servidor'

const configuracion = cargarConfiguracion()
const puerto = configuracion.puerto

let ventana: BrowserWindow | null = null

function rutaPreload(): string {
  const mjs = join(__dirname, '../preload/index.mjs')
  return existsSync(mjs) ? mjs : join(__dirname, '../preload/index.js')
}

async function crearVentana(): Promise<void> {
  ventana = new BrowserWindow({
    width: 1200,
    height: 800,
    show: false,
    title: 'Echo Server',
    webPreferences: {
      preload: rutaPreload(),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  ventana.on('ready-to-show', () => ventana?.show())
  await ventana.loadFile(join(__dirname, '../renderer/index.html'))
}

app.whenReady().then(async () => {
  const base = abrirBase(join(app.getPath('userData'), 'echo.db'))
  const servidor = crearServidor({
    puerto,
    base,
    reservorio: configuracion.reservorio,
    intervaloExpiracion: configuracion.intervaloExpiracion,
  })
  console.log(`Reservorio: ${configuracion.reservorio}`)

  await new Promise<void>((resolve, reject) => {
    servidor.http.once('error', reject)
    servidor.http.listen(puerto, () => resolve())
  })
  console.log(`Echo Server escuchando en el puerto ${servidor.puerto()}`)

  // --- registro de usuarios (lo usa el portal de registro) ---
  ipcMain.handle('usuario:registrar', (_evento, datos) => {
    try {
      const usuario = registrarUsuario(base, datos)
      return {
        ok: true,
        usuario: { nombre: usuario.nombre, apellido: usuario.apellido, rol: usuario.rol },
      }
    } catch (error) {
      return { ok: false, error: String(error) }
    }
  })

  // --- auspicios ---
  ipcMain.handle(
    'auspicio:crear',
    (_evento, datos: { nombre: string; endpoints_permitidos?: ReglaAcceso[] }) => {
      try {
        const auspicio = crearAuspicio(base, datos)
        return { ok: true, auspicio }
      } catch (error) {
        return { ok: false, error: String(error) }
      }
    },
  )

  ipcMain.handle('auspicio:activo', () => auspicioActivo(base) ?? null)
  ipcMain.handle('auspicio:listar', () => listarAuspicios(base))
  ipcMain.handle('auspicio:cerrar', (_evento, id: number) => {
    cerrarAuspicio(base, id)
    return { ok: true }
  })
  ipcMain.handle(
    'auspicio:reglas',
    (_evento, datos: { id: number; endpoints_permitidos: ReglaAcceso[] }) => {
      try {
        return { ok: true, auspicio: actualizarReglas(base, datos.id, datos.endpoints_permitidos) }
      } catch (error) {
        return { ok: false, error: String(error) }
      }
    },
  )

  // --- sesiones en vivo ---
  ipcMain.handle('sesiones:listar', () => servidor.sesiones.listar())

  await crearVentana()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void crearVentana()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
