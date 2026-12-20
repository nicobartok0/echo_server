import { contextBridge, ipcRenderer } from 'electron'

export interface SaludServidor {
  puerto: number
  sesiones: number
  ahora: string
}

/**
 * Superficie de IPC del Echo Server.
 * El renderer no tiene acceso a Node: solo a lo que se expone aca.
 */
const api = {
  salud: (): Promise<SaludServidor> => ipcRenderer.invoke('servidor:salud'),
}

export type EchoServerApi = typeof api

contextBridge.exposeInMainWorld('echo', api)
