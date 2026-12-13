# Consultas pendientes

Aquí queda solo lo que espera algo del autor: preguntas por responder y tareas que solo él puede hacer.
Se conversan en la conversación inicial del orquestador, no en otras sesiones.
Lo ya decidido vive en [DECISIONES.md](DECISIONES.md), que parte con el índice de las consultas respondidas. Lo que prepara el orquestador antes de preguntar está en [TRASPASO.md](TRASPASO.md), sección «En preparación».

Actualizado el 13 de diciembre de 2026.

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

### 39. Fallas anotadas sin lote: ¿cuál se mira después?
Reparar quedó arreglado y cerrado el 13-dic en dos lotes: orientación de las partes (código 86, funcional 90) y muchas partes y mallas grandes (código 85, funcional 92); ver `DECISIONES.md` y `EVALUACIONES.md`. No hay lote abierto y la cola que aprobaste (consulta 40) quedó completa.

Anotadas de antes: Comprobar encaje marca «Justo» con holgura 0 entre piezas en diagonal que solo se tocan en una arista; separar cuerpos y separar por color cuentan doble el volumen de un modelo que se cruza; y, del lote de la barra (13-dic), el botón Dividir no se habilitó en 240 s con el busto Anubis en cama de 50 mm; y, del lote de la pintura (13-dic), Dividir por zonas con dos partes que se cruzan entrega una sola pieza y no avisa que el plan quedó en una zona (pasa igual sin pintura).

Del primer lote de Reparar (13-dic): Dividir por zonas todavía no avisa de una parte al revés; Reparar y Dividir deciden «dentro» con criterios distintos (sin caso reproducido); y el volumen del inspector suma las partes por separado en modelos que se cruzan. El aviso del inspector para un modelo cerrado con una parte al revés (la opción B que tenía esta consulta) se hizo en el segundo lote por decisión del orquestador: está en «Decididas sin el autor» de `DECISIONES.md` para que la revises.

Del segundo lote de Reparar (13-dic): que Reparar quita partes chicas ya se midió (elegiste ese diagnóstico el 13-dic) y pasó a la consulta 43; reparar un cuerpo de 2 millones de triángulos tarda de 14 a 22 s sin un progreso fiable; con miles de partes una dentro de otra la comparación de cajas crece de forma cuadrática (34 s con 20 000 cubos concéntricos); Reparar varias piezas a la vez no informa las partes sin verificar; y Dividir muestra un aviso por cada parte suelta (80 avisos con 80 partes).

**Pregunta:** aparte de la consulta 43, ¿se toma alguna de estas, o se sigue con el roadmap?
- **A (recomendada):** ninguna por ahora; primero se decide la consulta 43 y se sigue con el roadmap.
- **B:** se mide otra de la lista, la que indiques, igual que se hizo con Reparar.

### 41. El diálogo de roscas y los comandos proponen largos distintos: ¿se unifican?
Salió al quitar la advertencia de compilación (R9, 13-dic). Hay dos reglas para el largo por defecto de una rosca. El diálogo de la app (`src/components/dialogs/threadLengthDefaults.ts`) propone: perno 2,5 veces el diámetro, tuerca 0,8 veces (redondeada a 0,5 mm) y agujero roscado 2 veces. El motor (`src/engine/threadDefaults.ts`), que usan los comandos que llegan sin largo (bus y MCP), propone: perno y agujero 2,5 veces, y tuerca 0,8 veces redondeada a 0,1 mm. Con M8: el diálogo propone un agujero de 16 mm y una tuerca de 6,5 mm; por comando salen 20 mm y 6,4 mm. El comentario del motor dice que el diálogo usa su regla, pero nunca estuvo conectado.

**Pregunta:** ¿se deja una sola regla?
- **A (recomendada):** sí, la del motor: el diálogo pasa a proponer 2,5 veces el diámetro para el agujero roscado (igual que el perno) y la tuerca con un decimal. Cambio chico; lo que ya escribiste a mano en el diálogo no se toca.
- **B:** sí, la del diálogo: el motor pasa a 2 veces para el agujero y cambia lo que sale por MCP.
- **C:** se deja como está.

### 42. La app se queda pegada un instante al importar modelos grandes: ¿se arregla?
Medido el 13-dic (R3 de la revisión de Codex; detalle en `docs/EVALUACIONES.md`). En producción y con el equipo en reposo, al importar la interfaz se detiene entre 0,14 y 0,5 segundos: 0,14 s con 30 objetos de 30 000 triángulos, 0,27 s con un objeto de 900 000 y 0,48 s con la pelusa (2 millones). Es mucho menos que lo que midió Codex (1,4 a 2,5 s, con el equipo cargado), pero con un equipo lento se acerca a 1 segundo. Lo que propuso Codex (repartir la inserción por tiempo) no ayuda al peor caso, que es una sola malla grande.

La medición encontró dos causas baratas de arreglar, que además pesan en cada cambio de la escena y no solo al importar: la app recalcula la caja de cada modelo recorriendo todos sus vértices varias veces por pantalla, y la paleta de comandos vuelve a contar los cuerpos de cada malla aunque esté cerrada.

**Pregunta:** ¿se arregla?
- **A (recomendada):** sí, un lote corto con esas dos causas (guardar la caja de cada malla y sacar el conteo de cuerpos de la pantalla), sin cambiar ningún resultado. Estimación sin medir: la pelusa bajaría de 0,48 a unos 0,25 s. Cerca de 3 puntos de la semana, con evaluación de código y funcional.
- **B:** se deja anotado y se sigue con el roadmap; hoy la detención es de medio segundo en el peor modelo medido.

### 43. Reparar puede borrar partes chicas y pierde detalle en modelos que vienen en metros: ¿se arregla?
Medido el 13-dic, solo en el motor (detalle en `docs/EVALUACIONES.md`). Salieron dos cosas:

1. **Reparar borra toda parte suelta que mida menos del 1 % del largo del modelo, aunque esté bien hecha.** En un letrero de 200 mm borró 60 puntos en relieve de 1,5 mm. En una placa de puras piezas chicas las borra todas y termina con un error que no explica la causa (el modelo queda como estaba). En tus 23 archivos reales (162 piezas) no borró nada que importe: solo 6 burbujas interiores de menos de 1 mm.
2. **Reparar trabaja con las medidas del archivo, no con las de la escena.** En un archivo en metros el modelo mide cerca de 1 unidad, y Reparar junta todos los puntos que están a menos de una milésima de eso. Tu pelusa pasó de 1 995 274 a 1 769 778 triángulos y `busto_personal_fernando.stl` de 1 499 888 a 1 304 872 (11 y 13 % menos), con el mismo volumen. En esos archivos, además, borraría cualquier parte suelta de hasta un 10 % del tamaño del modelo, aunque se le pida conservarlas. Escalar el modelo en la app no lo evita.

Reparar avisa cuántas partes quitó y se puede deshacer. La misma limpieza la usan Dividir y Dividir por zonas cuando una pieza no cierra.

**Pregunta:** ¿se arregla?
- **A (recomendada):** sí, un lote corto de Reparar con las dos cosas: tolerancias según el tamaño del modelo, conservar las partes chicas que están cerradas y bien hechas (se siguen quitando los restos abiertos o sin volumen) y nunca borrar todo. Cambia un resultado: lo que hoy se borra como «astilla» cerrada quedaría en el modelo. Cerca de 3 puntos de la semana, con evaluación de código y funcional; antes de programar te muestro el diseño.
- **B:** solo el punto 2 (los archivos en metros), que es lo que toca a tus modelos; cerca de 2 puntos.
- **C:** se deja anotado y se sigue con el roadmap.

## Tareas del autor (no son preguntas)

- **Abrir en tu laminador las muestras del lote de exportar a 3MF** (consulta 33). El lote está evaluado (código 86, funcional 93) en la rama `feat/exportar-piezas-3mf`, **sin unir hasta que lo pruebes**: es la única comprobación que no puede hacer un agente. Las muestras están en `.eval-tmp/exportar-piezas-3mf/`:
  - `muestra-5-objetos.3mf` (3 KB): deberías ver 5 objetos; 3 de ellos con dos partes (base negra y logo amarillo) y 2 sueltos.
  - `llaveros-piezas.3mf` (27,6 MB): 60 objetos en 2 placas; 35 de ellos con dos partes (base y logo).
  - `llaveros-sueltas.3mf` (27,6 MB): lo mismo con la casilla desmarcada, 95 objetos sueltos, como sale hoy.
  Qué mirar: que el laminador abra el archivo sin error, que cada pieza de dos partes se mueva como una sola y que cada parte conserve su color o extrusor. Con eso le dices al orquestador si se une.
- **Abrir en el laminador** los archivos exportados de `.eval-tmp/flujo-principal/` (carpetas `pieza-hueca`, `multicolor` y `corte-en-z`; el mismo contenido está en el artefacto `flujo-principal` de GitHub, que vence el 22-dic) e imprimir una pieza. Bambu Studio sigue sin probar.
- **Instalar y probar la app de escritorio** (pedido tuyo del 10-dic). El instalador se generó en tu equipo desde `main`, sin firmar y sin publicar: `src-tauri/target/release/bundle/nsis/Kurra Studio_0.5.0_x64-setup.exe` (14,2 MiB) y `src-tauri/target/release/bundle/msi/Kurra Studio_0.5.0_x64_en-US.msi` (15,8 MiB); los dos instalan lo mismo. Como no está firmado, Windows muestra «editor desconocido»: «Más información» y «Ejecutar de todas formas». Qué mirar, porque solo existe en el escritorio: abrir un modelo con el diálogo de Windows y arrastrándolo; guardar un proyecto grande (pelusa o Saitama), cerrar la app y reabrirlo desde «Recientes»; exportar a disco y abrir el archivo en el laminador; la fluidez del visor con tu tarjeta gráfica; y desinstalar desde «Aplicaciones». El orquestador solo comprobó que la app compilada abre y se cierra.
- **Dos PR de Dependabot abiertos**, que el orquestador no une ni cierra: el 23 (3 actualizaciones del servidor MCP) y el 28 (12 actualizaciones de la web).
