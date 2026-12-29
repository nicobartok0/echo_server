import { contextBridge, ipcRenderer } from 'electron'

export interface ReglaAcceso {
  host: string
  prefijo_camino?: string
  prefijo_secreto?: string
  descripcion?: string
}

export interface Auspicio {
  id: number
  nombre: string
  key: string
  estado: 'activo' | 'cerrado'
  creado_en: string
  cerrado_en: string | null
  endpoints_permitidos: ReglaAcceso[]
}

export interface Sesion {
  id: string
  mail: string
  nombre: string
  apellido: string
  estado: string
  iniciada_en: string
  cerrada_en: string | null
  ultimo_hito: string | null
  hitos: string[]
  avisos: { evento: string; severidad: string; detalle: string; timestamp: string }[]
  firma: { validado: boolean; repositorio: string; motivo: string | null } | null
}

type Resultado<T> = { ok: true; valor: T } | { ok: false; error: string }

/**
 * Superficie de IPC del Echo Server.
 * El renderer no tiene acceso a Node: solo a lo que se expone aca.
 */
const api = {
  registrarUsuario: (datos: {
    nombre: string
    apellido: string
    mail: string
    contrasena: string
  }): Promise<Resultado<{ nombre: string; apellido: string; rol: string }>> =>
    ipcRenderer.invoke('usuario:registrar', datos),

  editarUsuario: (datos: {
    id: number
    cambios: {
      nombre?: string
      apellido?: string
      mail?: string
      rol?: string
      contrasena?: string
    }
  }): Promise<
    Resultado<{ id: number; nombre: string; apellido: string; mail: string; rol: string }>
  > => ipcRenderer.invoke('usuario:editar', datos),

  eliminarUsuario: (id: number): Promise<{ ok: true } | { ok: false; error: string }> =>
    ipcRenderer.invoke('usuario:eliminar', id),

  listarUsuarios: (): Promise<
    { id: number; nombre: string; apellido: string; mail: string; rol: string }[]
  > => ipcRenderer.invoke('usuario:listar'),

  crearAuspicio: (datos: {
    nombre: string
    endpoints_permitidos?: ReglaAcceso[]
  }): Promise<Resultado<Auspicio>> => ipcRenderer.invoke('auspicio:crear', datos),

  auspicioActivo: (): Promise<Auspicio | null> => ipcRenderer.invoke('auspicio:activo'),
  listarAuspicios: (): Promise<Auspicio[]> => ipcRenderer.invoke('auspicio:listar'),
  cerrarAuspicio: (id: number): Promise<{ ok: true }> => ipcRenderer.invoke('auspicio:cerrar', id),
  actualizarReglas: (datos: {
    id: number
    endpoints_permitidos: ReglaAcceso[]
  }): Promise<Resultado<Auspicio>> => ipcRenderer.invoke('auspicio:reglas', datos),

  listarSesiones: (): Promise<Sesion[]> => ipcRenderer.invoke('sesiones:listar'),
}

export type EchoServerApi = typeof api

contextBridge.exposeInMainWorld('echo', api)
