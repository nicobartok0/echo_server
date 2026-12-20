import './style.css'

interface SaludServidor {
  puerto: number
  sesiones: number
  ahora: string
}

interface EchoApi {
  salud: () => Promise<SaludServidor>
}

declare global {
  interface Window {
    echo: EchoApi
  }
}

const estado = document.getElementById('estado')

async function refrescar(): Promise<void> {
  try {
    const salud = await window.echo.salud()
    if (estado) {
      estado.textContent = `Escuchando en el puerto ${salud.puerto} · ${salud.sesiones} sesion(es) activa(s)`
      estado.dataset.estado = 'ok'
    }
  } catch (error) {
    if (estado) {
      estado.textContent = `Sin conexion con el proceso principal: ${String(error)}`
      estado.dataset.estado = 'error'
    }
  }
}

void refrescar()
setInterval(() => void refrescar(), 2000)
