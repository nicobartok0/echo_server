# Echo Server

Manejador de sesiones de **Echo Chamber**: corre en la máquina del profesor, auspicia los exámenes,
recibe el monitoreo de cada alumno en vivo y guarda la evidencia de cada sesión en el **reservorio**.

## Documentación

| Qué                                    | Dónde                                     |
| -------------------------------------- | ----------------------------------------- |
| Comportamiento (el "qué")              | [`docs/specs/`](docs/specs)               |
| Decisiones de arquitectura (el "cómo") | [`docs/architecture/`](docs/architecture) |
| Contrato con Echo Chamber              | [`shared/`](shared)                       |

## Desarrollo

Requisitos: Node 24 o superior.

```bash
npm install        # el postinstall deja descargado el binario de Electron
npm run dev      # levanta la app con el panel y el servidor HTTP/WebSocket
npm test         # tests
npm run lint     # eslint
npm run typecheck
npm run build    # compila main, preload y renderer a out/
npm run dist     # genera el instalador en release/
```

Electron 45 no descarga su binario en el `postinstall`: lo baja al primer uso. El
`postinstall` de este proyecto se encarga de dejarlo listo, así que `npm run dev` anda de una.
Para saltear esa descarga (por ejemplo en la CI) está `ELECTRON_SKIP_BINARY_DOWNLOAD=1`.

El servidor HTTP/WebSocket escucha en el puerto `8720` por defecto. Se puede cambiar con la variable
de entorno `ECHO_SERVER_PUERTO`.

## Contrato compartido

`shared/` está replicado **idéntico** en `echo_chamber` y `echo_server`. Los tipos de TypeScript se
generan desde el JSON Schema:

```bash
npm run contrato:generar   # regenera src/contrato/tipos.ts
npm run contrato:check      # falla si el archivo generado está desactualizado
npm run contrato:verificar  # compara /shared/ con el del otro repo
```

La CI corre las tres comprobaciones.

## Estado

Scaffolding. Lo que todavía no está implementado está trackeado en
[las issues del repo](https://github.com/nicobartok0/echo_server/issues).
