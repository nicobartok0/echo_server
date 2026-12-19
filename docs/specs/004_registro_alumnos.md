# 1. Contexto y objetivos

Los alumnos deben tener la capacidad de registrarse para que la base local del profesor los identifique. Para ello, el profesor debe poder usar Echo Server para desplegar una página web de acceso por red local en la cual puedan ingresar su nombre, apellido, correo institucional y contraseña.

# 2. Definiciones

Portal de registro: Página web servida por el Echo Server, accesible únicamente en la red local, que toma los datos de inscripción con los protocolos de seguridad correspondientes.

# 3. Comportamiento esperado

El profesor en vez de elegir "Auspiciar una sesión", elije un botón de "Registrar alumnos".

Esta opción le devuelve una dirección IP con un puerto abierto que los alumnos deben ingresar en sus navegadores.

A quienes se conecten a dicho portal de registro, verán una página web en la cual podrán ingresar la información solicitada: nombre, apellido, correo institucional y contraseña.

El portal queda abierto para cualquiera que se conecte en la red local: no se restringe por carrera ni por padrón. El profesor comparte el link del portal con los alumnos al momento de abrirlo y lo cierra cuando termina la inscripción.

Esos datos se guardan en la base local del profesor. La contraseña se guarda únicamente como hash.

El Echo Server guarda el rol de cada usuario. El primer usuario que se registra es el Profesor y todos los demás son Alumnos, por lo que el profesor debe registrarse antes de compartir el link del portal con los alumnos.

# 4. Casos borde

Un alumno que ya está registrado puede volver a registrarse: sus datos se actualizan.

# 5. Fuera del alcance
