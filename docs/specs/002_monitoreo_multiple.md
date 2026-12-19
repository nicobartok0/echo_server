# 1. Contexto y objetivos

Luego de haber creado una sesión, el profesor debe poder ver cada una de las conexiones en una lista, a la vez que su hito más reciente, las notificaciones de eventos sospechosos y actividades sospechosas críticas, a la vez que tener la oportunidad de tocar un botón para ver la pantalla del alumno que elija.

# 2. Definiciones

Hitos: Acciones típicas de una sesión que vale la pena señalar para ser visto en el momento y a la vez que quede constancia en el log. El catálogo de hitos es compartido y vive en /shared/eventos.md.

Sesión: Periodo validado a través de una firma desde que el entorno se inicializa y el usuario ingresa sus credenciales hasta que termina, ya sea por debug_exit como por sign o por 20 minutos pasados del cierre de la aplicación.

Eventos sospechosos: Eventos que pueden llamar la atención que el alumno haga en una sesión. Ejemplos: Alt + tab, Alt + shift + tab, tecla Windows, intentos de abrir una aplicación bloqueada, intentos de salir de la red permitida...

Actividad sospechosa crítica: Evento sospechoso que es digno de atención especial porque señala intención deliberada de romper el sistema. Quien cree y administre la sesión siempre debe ser alertado de dichas actividades. Ejemplos: alt + F4, ctrl + shift + esc, ctrl + alt + del, intentos de matar el proceso que monitorea, cierre forzado del chamber y posterior reconexión a la misma sesión.

Chamber: Contenedor con terminal autocontenido con limitado acceso externo y imposibilidad de utilizar alt + tab, cerrar clickeando en la cruz ni alt + F4.

# 3. Comportamiento esperado

Inmediatamente después se comenzar la sesión, se muestra la lista de sesiones auspiciadas. A medida que se van conectando los alumnos, se puede ver el nombre, último hito, advertencias (notificaciones sobre eventos sospechosos o actividades sospechosas críticas diferenciadas por color, amarillo evento sospechoso y rojo actividad sospechosa crítica) y un botón con forma de monitor que al clickearlo permite ver en vivo la pantalla del chamber del alumno en cuestión.

La pantalla en vivo se transmite bajo demanda: sólo se pide el streaming de la pantalla del alumno que el profesor está mirando en ese momento y se deja de transmitir cuando deja de mirarla.

# 4. Casos borde

# 5. Fuera del alcance

Manejo de sesión del alumno (responsabilidad de Echo Chamber, no de Echo Server)

Manejo de reservorio (SPEC 003)

Registro de credenciales (SPEC 004)
