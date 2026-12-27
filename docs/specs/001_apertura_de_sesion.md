# 1. Contexto y objetivos

El programa debe poder ponerle nombre a un auspicio de sesión, ejemplo: Examen de Funciones de Python 23/04. El programa generará una key para pasarle a los alumnos y los archivos que correspondan a cada sesión auspiciada deben ser guardados en el reservorio.

# 2. Definiciones

Sesión: Periodo validado a través de una firma desde que el entorno se inicializa y el usuario ingresa sus credenciales hasta que termina, ya sea por debug_exit como por sign o por 20 minutos pasados del cierre de la aplicación.

Auspicio de sesión: Proceso en el cual el Echo Server permite que varias sesiones de alumnos distintos se conecten al mismo tiempo y tengan la posibilidad de ser validadas. Sólo puede haber un auspicio activo a la vez.

Reservorio: Carpeta de archivos locales del Echo Server donde se guardan los resultados de las sesiones de cada alumno (no producciones de código, sino información sobre la sesión en sí)

Información de sesión: Alumno, firma, log de eventos del monitor del Echo Chamber, keylogger del echo chamber del alumno, clipboard_snapshots.txt

Firma: Validación de que la sesión comenzó y terminó correctamente (sin interrupciones), emitida por el validador del chamber. El Echo Server la registra tal como la recibe.

Key de sesión: Palabra clave generada por el Echo Server con el cual los alumnos pueden iniciar su sesión, conectándose desde sus chambers.

# 3. Comportamiento esperado

Se abre el programa de Echo Server. Da la opción de iniciar un auspicio de sesiones.

Al clickear en iniciar el auspicio de sesiones, el programa provee un key de sesión.

El auspicio puede llevar además un **ruleset**: las reglas de acceso a endpoints adicionales que el alumno puede consultar en este examen (host, prefijo de camino opcional y prefijo de secreto opcional). El ruleset viaja al chamber al autenticar la sesión y se puede cambiar con el examen en curso. Ver la spec `007_ruleset_de_endpoints` (chamber).

Cada alumno se va a conectar desde su Echo Chamber con el key de sesión y sus credenciales (correo institucional, contraseña, guardadas en el registro por el servidor para ser autenticadas). El servidor contrasta el mail con su base de datos para resolver nombre y apellido del alumno, y crea la carpeta correspondiente en el reservorio.

Cuando los alumnos terminan de trabajar en sus repositorios, van a firmar el resultado desde el chamber. Echo Server va a recibir la firma y guardar el finalizado de la sesión en su base, con la información de sesión en un reservorio con el nombre del alumno.

Si un usuario termina su sesión sin firmar o sale de su chamber sin terminar, también se guarda su información de sesión pero no estará firmada su sesión, por lo que no será válida. El Echo Server se encargará de recibir esos datos y guardarlos donde corresponde, localmente.

# 4. Casos borde

# 5. Fuera del alcance

Manejo de sesión del alumno (responsabilidad de Echo Chamber, no de Echo Server)

Manejo de reservorio (SPEC 003)

Monitoreo de auspicio de sesión (SPEC 002)

Registro de credenciales (SPEC 004)
