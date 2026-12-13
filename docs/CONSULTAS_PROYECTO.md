# Consultas pendientes

Aquí queda solo lo que espera algo del autor: preguntas por responder y tareas que solo él puede hacer.
Se conversan en la conversación inicial del orquestador, no en otras sesiones.
Lo ya decidido vive en [DECISIONES.md](DECISIONES.md), que parte con el índice de las consultas respondidas. Lo que prepara el orquestador antes de preguntar está en [TRASPASO.md](TRASPASO.md), sección «En preparación».

Actualizado el 12 de diciembre de 2026.

## Preguntas por responder

### 37. La prueba de rendimiento de tinker quedó desfasada: ¿se ajusta a la regla que rige hoy?
Viene de la consulta 32. El diagnóstico que pediste se hizo el 11-dic (solo lectura, 12 minutos): Simplificar no tiene un defecto, la que quedó atrás es la prueba. El 29-nov se decidió a propósito que la «versión segura» de Simplificar se ofrezca desde 0,5 % de reducción (antes pedía 10 %), porque con 10 % el modelo tinker se quedaba sin versión segura. La prueba sigue exigiendo 10 %. Con tinker, lo máximo que se puede reducir sin cerrar túneles es cerca de 1 %: desde 2 % ya se cierran túneles reales moviendo la superficie más de 1 mm. La prueba no corre en `npm test` ni en GitHub (usa un modelo de terceros), solo en `npm run test:perf`. Detalle en `docs/EVALUACIONES.md` (11-dic).

**Pregunta:** ¿se ajusta la prueba a la regla que rige hoy?
- **A (recomendada):** sí. La prueba pasa a exigir el mínimo vigente (0,5 %, tomado de la misma constante del código) y suma una comprobación nueva: si la versión segura pierde un túnel, la superficie se movió 0,2 mm o menos. Son unas 5 líneas en un archivo, cambio mecánico y sin evaluadores.
- **B:** dejarla fallando hasta decidir si se quiere un algoritmo que simplifique más protegiendo los túneles (sería una funcionalidad nueva).

### 38. Dos hallazgos del evaluador en Simplificar: ¿se hace un diagnóstico corto?
El evaluador funcional del lote de «Por tolerancia» (12-dic, nota 88) anotó dos cosas que no eran del lote y que conviene entender antes de decidir nada. No se sabe si son defectos ni desde cuándo están.
- **La desviación puede salir subestimada en piezas finas.** En un caso de prueba (dos cubos unidos por un hilo) la app informó 0,067 mm y el evaluador midió 0,100 mm en el hilo. «Por tolerancia» decide con esa medida: si mide de menos, puede entregar un resultado que se pasa de lo pedido.
- **La app y el servidor MCP dieron resultados distintos con la misma esfera** a 0,2 mm: 7 692 triángulos en la app y 4 032 por MCP. Deberían dar lo mismo, porque comparten motor. Con pelusa, además, la reparación de cada uno deja una malla distinta (tolerancia mínima de 0,12 contra 0,13 mm).

La evidencia está en `.eval-tmp/eval-funcional-piso-r2/` y el resumen en `docs/EVALUACIONES.md` (12-dic, «Pendientes sin lote»).

**Pregunta:** ¿se hace un diagnóstico corto de los dos?
- **A (recomendada):** sí. Solo lectura, un agente, unos 15 a 20 minutos y menos de 1 punto de la semana. Dice si cada uno es un defecto, desde cuándo y qué tan grande; con eso decides si va un lote.
- **B:** dejarlos anotados y seguir con el lote 4.

### 39. Dos fallas ya diagnosticadas (la pintura al dividir y el error de la barra de progreso): ¿se arreglan?
Vienen del lote de volumen (12-dic). Pediste el diagnóstico corto esa noche («Sí, lánzalo») y se hizo: un agente, solo lectura, 17 minutos. El detalle está en `.eval-tmp/orquestador/diag-pintura-185.md`.
- **Dividir pierde la pintura por cara: es real y siempre fue así.** Comprobado por cama, con cortes a mano y por zonas: las piezas salen con el color del objeto y sin lo pintado, y no hay aviso (salvo cuando las partes se cruzan). Dividir nunca llevó la cuenta de los colores. Según el código, sin comprobarlo en la app, sí conservan la pintura cortar con un plano, separar cuerpos, las operaciones booleanas, ahuecar, simplificar y reparar. Arreglarlo es un lote de motor, con el mismo mecanismo que ya usan esas operaciones.
- **Error al dividir en muchas piezas: es real, pero el usuario no ve nada.** La división termina, la app sigue usable y no se pierde trabajo; el error queda en la consola y solo se salta una actualización de la barra de progreso. Aparece con unos 50 cortes o más, porque la barra recibe todos los avisos de golpe. Por lectura del código viene del 22-nov. Es probable, sin comprobar, que el error visto una vez al guardar (11-dic) tenga la misma causa. Arreglarlo es cosa de horas, sin diseño y con riesgo bajo.

Siguen anotadas, sin diagnóstico: Reparar puede dar vuelta una de dos partes que se cruzan (después Dividir entrega 63 % menos de volumen y no avisa) y Comprobar encaje marca «Justo» con holgura 0 entre piezas en diagonal que solo se tocan en una arista. Fuera del lote de volumen por diseño: separar cuerpos y separar por color cuentan doble el volumen de un modelo que se cruza; cortar con un plano no se comprobó.

**Pregunta 39a:** ¿se arregla el error de la barra de progreso?
- **A (recomendada):** sí. Lote chico: cerca de 1 hora y 2 a 3 puntos de la semana, con las dos evaluaciones.
- **B:** dejarlo anotado.

**Pregunta 39b:** ¿se hace el lote para que Dividir conserve la pintura? Antes de programar, el orquestador escribe un diseño corto con dos decisiones tuyas:
- **De qué color quedan las tapas de corte y los conectores.** Recomendación del orquestador: el color base de la pieza, porque una tapa puede cruzar varios colores pintados y no hay uno «correcto».
- **Si un modelo pintado cuyas partes se cruzan pasa a unirse como los demás.** Hoy no se une y avisa. Recomendación del orquestador: que se una, siempre que una prueba muestre que la unión conserva la pintura.

## Tareas del autor (no son preguntas)

- **Abrir en tu laminador las muestras del lote de exportar a 3MF** (consulta 33). El lote está evaluado (código 86, funcional 93) en la rama `feat/exportar-piezas-3mf`, **sin unir hasta que lo pruebes**: es la única comprobación que no puede hacer un agente. Las muestras están en `.eval-tmp/exportar-piezas-3mf/`:
  - `muestra-5-objetos.3mf` (3 KB): deberías ver 5 objetos; 3 de ellos con dos partes (base negra y logo amarillo) y 2 sueltos.
  - `llaveros-piezas.3mf` (27,6 MB): 60 objetos en 2 placas; 35 de ellos con dos partes (base y logo).
  - `llaveros-sueltas.3mf` (27,6 MB): lo mismo con la casilla desmarcada, 95 objetos sueltos, como sale hoy.
  Qué mirar: que el laminador abra el archivo sin error, que cada pieza de dos partes se mueva como una sola y que cada parte conserve su color o extrusor. Con eso le dices al orquestador si se une.
- **Abrir en el laminador** los archivos exportados de `.eval-tmp/flujo-principal/` (carpetas `pieza-hueca`, `multicolor` y `corte-en-z`; el mismo contenido está en el artefacto `flujo-principal` de GitHub, que vence el 22-dic) e imprimir una pieza. Bambu Studio sigue sin probar.
- **Instalar y probar la app de escritorio** (pedido tuyo del 10-dic). El instalador se generó en tu equipo desde `main`, sin firmar y sin publicar: `src-tauri/target/release/bundle/nsis/Kurra Studio_0.5.0_x64-setup.exe` (14,2 MiB) y `src-tauri/target/release/bundle/msi/Kurra Studio_0.5.0_x64_en-US.msi` (15,8 MiB); los dos instalan lo mismo. Como no está firmado, Windows muestra «editor desconocido»: «Más información» y «Ejecutar de todas formas». Qué mirar, porque solo existe en el escritorio: abrir un modelo con el diálogo de Windows y arrastrándolo; guardar un proyecto grande (pelusa o Saitama), cerrar la app y reabrirlo desde «Recientes»; exportar a disco y abrir el archivo en el laminador; la fluidez del visor con tu tarjeta gráfica; y desinstalar desde «Aplicaciones». El orquestador solo comprobó que la app compilada abre y se cierra.
- **Dos PR de Dependabot abiertos**, que el orquestador no une ni cierra: el 23 (3 actualizaciones del servidor MCP) y el 28 (12 actualizaciones de la web).
