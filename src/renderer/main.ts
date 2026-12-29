import './style.css'

interface ReglaAcceso {
  host: string
  prefijo_camino?: string
  prefijo_secreto?: string
  descripcion?: string
}

interface Auspicio {
  id: number
  nombre: string
  key: string
  estado: 'activo' | 'cerrado'
  endpoints_permitidos: ReglaAcceso[]
}

interface Sesion {
  id: string
  mail: string
  nombre: string
  apellido: string
  estado: string
  ultimo_hito: string | null
  hitos: string[]
  avisos: { evento: string; severidad: string; detalle: string }[]
  firma: { validado: boolean; repositorio: string } | null
}

interface Usuario {
  id?: number
  nombre: string
  apellido: string
  mail: string
  rol: string
}

interface EchoApi {
  registrarUsuario: (datos: {
    nombre: string
    apellido: string
    mail: string
    contrasena: string
  }) => Promise<{ ok: true; usuario: Usuario } | { ok: false; error: string }>
  listarUsuarios: () => Promise<Usuario[]>
  editarUsuario: (datos: {
    id: number
    cambios: {
      nombre?: string
      apellido?: string
      mail?: string
      rol?: string
      contrasena?: string
    }
  }) => Promise<{ ok: true; usuario: Usuario } | { ok: false; error: string }>
  eliminarUsuario: (id: number) => Promise<{ ok: true } | { ok: false; error: string }>
  crearAuspicio: (datos: {
    nombre: string
    endpoints_permitidos?: ReglaAcceso[]
  }) => Promise<{ ok: true; auspicio: Auspicio } | { ok: false; error: string }>
  auspicioActivo: () => Promise<Auspicio | null>
  cerrarAuspicio: (id: number) => Promise<{ ok: true }>
  listarSesiones: () => Promise<Sesion[]>
}

declare global {
  interface Window {
    echo: EchoApi
  }
}

const formAuspicio = document.getElementById('form-auspicio') as HTMLFormElement
const formRegistro = document.getElementById('form-registro') as HTMLFormElement
const errorRegistro = document.getElementById('error-registro')
const botonUsuario = document.getElementById('boton-usuario') as HTMLButtonElement
const botonCancelar = document.getElementById('cancelar-edicion') as HTMLButtonElement
const campoRol = document.getElementById('rol') as HTMLSelectElement
/** Id del usuario que se esta editando (null = alta). */
let usuarioEnEdicion: number | null = null
const nombre = document.getElementById('nombre') as HTMLInputElement
const contenedorReglas = document.getElementById('reglas') as HTMLDivElement
const agregarRegla = document.getElementById('agregar-regla') as HTMLButtonElement
const error = document.getElementById('error')
const auspicioActivo = document.getElementById('auspicio-activo')
const sesiones = document.getElementById('sesiones')
const tablaSesiones = document.getElementById('tabla-sesiones') as HTMLTableElement

function mostrar(elemento: HTMLElement | null): void {
  if (elemento) elemento.classList.remove('oculto')
}

function ocultar(elemento: HTMLElement | null): void {
  if (elemento) elemento.classList.add('oculto')
}

/** Agrega una fila para una regla de acceso. */
function agregarFilaRegla(regla?: ReglaAcceso): void {
  const fila = document.createElement('div')
  fila.className = 'regla'
  fila.innerHTML = `
    <input type="text" placeholder="api.um.edu.ar" class="host" />
    <input type="text" placeholder="/v2 (prefijo de camino)" class="camino" />
    <input type="text" placeholder="um- (prefijo de secreto)" class="secreto" />
    <button type="button" class="secundario quitar">Quitar</button>
  `
  if (regla) {
    ;(fila.querySelector('.host') as HTMLInputElement).value = regla.host ?? ''
    ;(fila.querySelector('.camino') as HTMLInputElement).value = regla.prefijo_camino ?? ''
    ;(fila.querySelector('.secreto') as HTMLInputElement).value = regla.prefijo_secreto ?? ''
  }
  fila.querySelector('.quitar')?.addEventListener('click', () => fila.remove())
  contenedorReglas.appendChild(fila)
}

function leerReglas(): ReglaAcceso[] {
  const reglas: ReglaAcceso[] = []
  for (const fila of contenedorReglas.querySelectorAll('.regla')) {
    const host = (fila.querySelector('.host') as HTMLInputElement).value.trim()
    if (!host) continue
    const camino = (fila.querySelector('.camino') as HTMLInputElement).value.trim()
    const secreto = (fila.querySelector('.secreto') as HTMLInputElement).value.trim()
    reglas.push({
      host,
      ...(camino ? { prefijo_camino: camino } : {}),
      ...(secreto ? { prefijo_secreto: secreto } : {}),
    })
  }
  return reglas
}

agregarRegla.addEventListener('click', () => agregarFilaRegla())

formAuspicio.addEventListener('submit', (evento) => {
  evento.preventDefault()
  void window.echo
    .crearAuspicio({ nombre: nombre.value, endpoints_permitidos: leerReglas() })
    .then((resultado) => {
      if (!resultado.ok) {
        if (error) {
          error.textContent = resultado.error.replace(/^Error:\s*/, '')
          mostrar(error)
        }
        return
      }
      ocultar(error)
      nombre.value = ''
      contenedorReglas.innerHTML = ''
      void refrescarAuspicio()
    })
})

formRegistro?.addEventListener('submit', (evento) => {
  evento.preventDefault()
  const datos = {
    nombre: (document.getElementById('nombre') as HTMLInputElement).value.trim(),
    apellido: (document.getElementById('apellido') as HTMLInputElement).value.trim(),
    mail: (document.getElementById('mail') as HTMLInputElement).value.trim(),
    contrasena: (document.getElementById('contrasena') as HTMLInputElement).value,
  }

  if (usuarioEnEdicion === null) {
    if (!datos.contrasena) {
      mostrarErrorRegistro('La contrasena es obligatoria al registrar un usuario.')
      return
    }
    void window.echo.registrarUsuario(datos).then((resultado) => {
      if (!resultado.ok) {
        mostrarErrorRegistro(resultado.error)
        return
      }
      limpiarFormulario()
      void refrescarUsuarios()
    })
    return
  }

  void window.echo
    .editarUsuario({
      id: usuarioEnEdicion,
      cambios: {
        nombre: datos.nombre,
        apellido: datos.apellido,
        mail: datos.mail,
        rol: campoRol.value,
        ...(datos.contrasena ? { contrasena: datos.contrasena } : {}),
      },
    })
    .then((resultado) => {
      if (!resultado.ok) {
        mostrarErrorRegistro(resultado.error)
        return
      }
      limpiarFormulario()
      void refrescarUsuarios()
    })
})

function mostrarErrorRegistro(error: string): void {
  if (errorRegistro) {
    errorRegistro.textContent = error.replace(/^Error:\s*/, '')
    mostrar(errorRegistro)
  }
}

function limpiarFormulario(): void {
  usuarioEnEdicion = null
  if (botonUsuario) botonUsuario.textContent = 'Registrar'
  if (botonCancelar) ocultar(botonCancelar)
  ;(document.getElementById('nombre') as HTMLInputElement).value = ''
  ;(document.getElementById('apellido') as HTMLInputElement).value = ''
  ;(document.getElementById('mail') as HTMLInputElement).value = ''
  ;(document.getElementById('contrasena') as HTMLInputElement).value = ''
  if (campoRol) campoRol.value = 'Alumno'
  ocultar(errorRegistro)
}

function editarUsuario(id: number): void {
  const usuarios = ultimosUsuarios
  const usuario = usuarios.find((u) => u.id === id)
  if (!usuario) return
  usuarioEnEdicion = id
  ;(document.getElementById('nombre') as HTMLInputElement).value = usuario.nombre
  ;(document.getElementById('apellido') as HTMLInputElement).value = usuario.apellido
  ;(document.getElementById('mail') as HTMLInputElement).value = usuario.mail
  ;(document.getElementById('contrasena') as HTMLInputElement).value = ''
  if (campoRol) campoRol.value = usuario.rol
  if (botonUsuario) botonUsuario.textContent = 'Guardar cambios'
  if (botonCancelar) mostrar(botonCancelar)
  ocultar(errorRegistro)
}

botonCancelar?.addEventListener('click', () => {
  limpiarFormulario()
})

/** Los ultimo usuarios que se listaron, para poder editarlos. */
let ultimosUsuarios: Usuario[] = []

async function refrescarUsuarios(): Promise<void> {
  const usuarios = await window.echo.listarUsuarios()
  ultimosUsuarios = usuarios
  const contenedor = document.getElementById('lista-usuarios')
  if (!contenedor) return
  if (usuarios.length === 0) {
    contenedor.innerHTML = '<p class="vacio">Todavía no hay usuarios registrados.</p>'
    return
  }
  const tabla = document.createElement('table')
  tabla.innerHTML =
    '<thead><tr><th>Alumno</th><th>Correo</th><th>Rol</th><th></th></tr></thead><tbody>' +
    usuarios
      .map(
        (u) =>
          `<tr><td>${u.nombre} ${u.apellido}</td><td>${u.mail}</td>` +
          `<td class="${u.rol === 'Profesor' ? 'destacado' : ''}">${u.rol}</td>` +
          `<td class="acciones">` +
          `<button type="button" class="secundario editar" data-id="${u.id}">Editar</button> ` +
          `<button type="button" class="peligro eliminar" data-id="${u.id}">Eliminar</button>` +
          `</td></tr>`,
      )
      .join('') +
    '</tbody>'
  contenedor.innerHTML = ''
  contenedor.appendChild(tabla)

  for (const boton of contenedor.querySelectorAll('.editar')) {
    boton.addEventListener('click', () => editarUsuario(Number(boton.getAttribute('data-id'))))
  }
  for (const boton of contenedor.querySelectorAll('.eliminar')) {
    boton.addEventListener('click', () => {
      const id = Number(boton.getAttribute('data-id'))
      const usuario = ultimosUsuarios.find((u) => u.id === id)
      if (!usuario) return
      // La confirmacion va en la misma fila: los dialogos nativos del sistema
      // (window.confirm) se rompen con Wayland y matan la app.
      const fila = boton.closest('tr')
      if (!fila) return
      const celda = fila.querySelector('td.acciones') as HTMLTableCellElement
      celda.innerHTML = `
        <span class="apagado">¿Dar de baja a ${usuario.nombre} ${usuario.apellido}?</span>
        <button type="button" class="peligro confirmar">Sí</button>
        <button type="button" class="secundario cancelar">No</button>
      `
      celda.querySelector('.cancelar')?.addEventListener('click', () => void refrescarUsuarios())
      celda.querySelector('.confirmar')?.addEventListener('click', () => {
        void window.echo.eliminarUsuario(id).then((resultado) => {
          if (!resultado.ok) {
            mostrarErrorRegistro(resultado.error)
            return
          }
          if (usuarioEnEdicion === id) limpiarFormulario()
          void refrescarUsuarios()
        })
      })
    })
  }
}

async function refrescarAuspicio(): Promise<void> {
  const auspicio = await window.echo.auspicioActivo()
  if (!auspicio) {
    if (auspicioActivo) {
      auspicioActivo.textContent = 'No hay ningún auspicio activo.'
      auspicioActivo.className = 'vacio'
    }
    return
  }
  if (auspicioActivo) {
    auspicioActivo.className = 'auspicio'
    auspicioActivo.innerHTML = `
      <strong>${auspicio.nombre}</strong>
      <div class="key">Key de sesión: <code>${auspicio.key}</code></div>
      ${
        auspicio.endpoints_permitidos.length
          ? `<div class="apagado">Endpoints adicionales: ${auspicio.endpoints_permitidos
              .map((r) => r.host)
              .join(', ')}</div>`
          : ''
      }
      <button type="button" class="secundario" id="cerrar-auspicio">Cerrar auspicio</button>
    `
    auspicioActivo.querySelector('#cerrar-auspicio')?.addEventListener('click', () => {
      void window.echo.cerrarAuspicio(auspicio.id).then(refrescarAuspicio)
    })
  }
}

async function refrescarSesiones(): Promise<void> {
  const lista = await window.echo.listarSesiones()
  if (lista.length === 0) {
    mostrar(sesiones)
    ocultar(tablaSesiones)
    if (sesiones) sesiones.textContent = 'Todavía no hay sesiones.'
    return
  }
  ocultar(sesiones)
  mostrar(tablaSesiones)
  const cuerpo = tablaSesiones.querySelector('tbody') as HTMLTableSectionElement
  cuerpo.innerHTML = ''
  for (const sesion of lista) {
    const fila = document.createElement('tr')
    const criticas = sesion.avisos.filter((a) => a.severidad === 'critico').length
    const sospechosas = sesion.avisos.length - criticas
    fila.innerHTML = `
      <td>${sesion.nombre} ${sesion.apellido}<br /><span class="apagado">${sesion.mail}</span></td>
      <td>${sesion.estado}</td>
      <td>${sesion.ultimo_hito ?? '—'}</td>
      <td>
        ${criticas ? `<span class="critico">${criticas} crítica(s)</span>` : ''}
        ${sospechosas ? `<span class="sospechoso">${sospechosas} sospechosa(s)</span>` : ''}
        ${!sesion.avisos.length ? '—' : ''}
      </td>
    `
    cuerpo.appendChild(fila)
  }
}

void refrescarAuspicio()
void refrescarUsuarios()
void refrescarSesiones()
setInterval(() => void refrescarSesiones(), 2000)
