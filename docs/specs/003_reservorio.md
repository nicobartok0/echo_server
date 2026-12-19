# 1. Contexto y objetivos

La información que produzca la sesión de cada alumno se guardan en un directorio local en el equipo desde el que se auspiciaron las sesiones que estará separado según los apellidos de los alumnos.

# 2. Definiciones

Información de sesión: Alumno, firma, log de eventos del monitor del Echo Chamber, keylog del echo chamber del alumno, clipboard_snapshots.txt

Firma: Validación de que una sesión comenzó y terminó correctamente (sin interrupciones), emitida por el validador del chamber.

clipboard_snapshots.txt: Archivo que guarda una lista del contenido del portapapeles separado por cada vez que el alumno copió algo.

keylog: Log de todos los botones presionados por el alumno en el Echo Chamber, registrado por un keylogger que vive dentro del chamber.

Auspicio: Carpeta que representa un auspicio de sesión. Su nombre es el nombre del auspicio normalizado para poder usarse como nombre de carpeta.

# 3. Comportamiento esperado

Al iniciar un auspicio de sesión, cada alumno iniciará una sesión.

Se genera una carpeta en el reservorio por cada auspicio de sesión, dentro de la cual habrá una carpeta por alumno que tiene abierta la sesión. El nombre de la carpeta del alumno es APELLIDO_NOMBRE.

El reservorio guardará la información que produzcan las sesiones (detallada maś arriba), sea válida o no la sesión (con o sin firma).

El directorio base del reservorio es configurable, con un valor por defecto distinto para cada sistema operativo (Linux y Windows), y nunca se ubica dentro de los repositorios de Echo.

# 4. Casos borde

El nombre del auspicio puede contener caracteres que no son válidos en un nombre de carpeta (por ejemplo, "/"). El nombre de la carpeta del auspicio es una versión normalizada del nombre del auspicio.

Dos alumnos distintos con el mismo nombre y apellido no pueden coexistir en la misma carpeta. En ese caso se les agrega un sufijo numérico para desambiguar.

# 5. Fuera del alcance
