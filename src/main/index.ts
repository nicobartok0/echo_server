import { app, BrowserWindow, ipcMain } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { abrirBase } from '../db/base'
import { crearServidor } from '../server/servidor'

const PUERTO_POR_DEFECTO = 8720
const puerto = Number(process.env['ECHO_SERVER_PUERTO'] ?? PUERTO_POR_DEFECTO)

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
  const servidor = crearServidor({ puerto, base })

  await new Promise<void>((resolve, reject) => {
    servidor.http.once('error', reject)
    servidor.http.listen(puerto, () => resolve())
  })
  console.log(`Echo Server escuchando en el puerto ${servidor.puerto()}`)

  ipcMain.handle('servidor:salud', () => ({
    puerto: servidor.puerto(),
    sesiones: servidor.sesiones.listar().length,
    ahora: new Date().toISOString(),
  }))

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
