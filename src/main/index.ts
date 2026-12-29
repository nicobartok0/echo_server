import { app, BrowserWindow, ipcMain } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { cargarConfiguracion, type Configuracion } from '../config'
import { abrirBase } from '../db/base'
import {
  actualizarReglas,
  auspicioActivo,
  cerrarAuspicio,
  crearAuspicio,
  listarAuspicios,
  type ReglaAcceso,
} from '../db/auspicios'
import {
  editarUsuario,
  eliminarUsuario,
  listarUsuarios,
  registrarUsuario,
  type CambiosDeUsuario,
} from '../db/usuarios'
import { crearServidor } from '../server/servidor'

let configuracion: Configuracion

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
  // En desarrollo, electron-vite sirve el renderer desde el servidor de Vite
  // (ELECTRON_RENDERER_URL). En produccion, desde el archivo compilado.
  // Sin esto, en `npm run dev` se carga el renderer viejo que quedo en out/.
  if (process.env['ELECTRON_RENDERER_URL']) {
    await ventana.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    await ventana.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(async () => {
  configuracion = cargarConfiguracion(app.getPath('userData'))
  const base = abrirBase(join(app.getPath('userData'), 'echo.db'))
  const servidor = crearServidor({
    puerto: configuracion.puerto,
    base,
    reservorio: configuracion.reservorio,
    intervaloExpiracion: configuracion.intervaloExpiracion,
  })
  console.log(`Reservorio: ${configuracion.reservorio}`)

  await new Promise<void>((resolve, reject) => {
    servidor.http.once('error', reject)
    servidor.http.listen(configuracion.puerto, () => resolve())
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

  ipcMain.handle('usuario:editar', (_evento, datos: { id: number; cambios: CambiosDeUsuario }) => {
    try {
      const usuario = editarUsuario(base, datos.id, datos.cambios)
      return {
        ok: true,
        usuario: {
          nombre: usuario.nombre,
          apellido: usuario.apellido,
          mail: usuario.mail,
          rol: usuario.rol,
        },
      }
    } catch (error) {
      return { ok: false, error: String(error) }
    }
  })

  ipcMain.handle('usuario:eliminar', (_evento, id: number) => {
    try {
      eliminarUsuario(base, id)
      return { ok: true }
    } catch (error) {
      return { ok: false, error: String(error) }
    }
  })

  ipcMain.handle('usuario:listar', () =>
    listarUsuarios(base).map((u) => ({
      id: u.id,
      nombre: u.nombre,
      apellido: u.apellido,
      mail: u.mail,
      rol: u.rol,
    })),
  )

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
