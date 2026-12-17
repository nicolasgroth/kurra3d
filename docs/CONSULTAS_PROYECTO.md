# Consultas pendientes

Aquí queda solo lo que espera algo del autor: preguntas por responder y tareas que solo él puede hacer.
Se conversan en la conversación inicial del orquestador, no en otras sesiones.
Lo ya decidido vive en [DECISIONES.md](DECISIONES.md), que parte con el índice de las consultas respondidas. Lo que prepara el orquestador antes de preguntar está en [TRASPASO.md](TRASPASO.md), sección «En preparación».

Actualizado el 13 de diciembre de 2026.

## Preguntas por responder

**16-dic:** el autor aprobó el [plan de cierre](PLAN_CIERRE_24_DIC.md), que incluye las consultas 37, 38, 41, 42 y 45 con su opción recomendada, y de la 39 solo el volumen de los modelos que se cruzan. Se conservan aquí como referencia hasta que cierre cada lote.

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

Del segundo lote de Reparar (13-dic): que Reparar quita partes chicas ya se midió y su arreglo está aprobado (consulta 43, en `DECISIONES.md`); reparar un cuerpo de 2 millones de triángulos tarda de 14 a 22 s sin un progreso fiable; con miles de partes una dentro de otra la comparación de cajas crece de forma cuadrática (34 s con 20 000 cubos concéntricos); Reparar varias piezas a la vez no informa las partes sin verificar; y Dividir muestra un aviso por cada parte suelta (80 avisos con 80 partes).

**Pregunta:** aparte del arreglo de Reparar ya aprobado (consulta 43), ¿se toma alguna de estas, o se sigue con el roadmap?
- **A (recomendada):** ninguna por ahora; se cierra el arreglo de Reparar y se sigue con el roadmap.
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

### 45. Reparar: los evaluadores dejaron anotados cuatro detalles: ¿se hace un lote de remate?
El lote corto de la consulta 44 cerró el 14-dic con código 86 y funcional 91. Ninguno de estos puntos impide imprimir ni pierde datos; son lo que faltó para una nota más alta (detalle en `docs/EVALUACIONES.md`).

1. **Informe falso.** Si la malla trae una parte abierta de menos de 4 triángulos, Reparar la tapa y después la quita por ser un resto. El resultado está bien, pero el informe la cuenta como agujero tapado y puede salir el aviso de «agujero grande tapado» sin que quede ninguna tapa (medido: cubo de 100 mm más un cuadrado suelto de 60 mm).
2. **Avisos por MCP.** La descripción de `kura_repair_mesh` dice que entrega los avisos del motor, pero sin la app abierta no los entrega. Ya era así antes del lote.
3. **Grieta apenas sobre la tolerancia.** Una grieta de 0,0012 mm en un modelo de 100 mm (la tolerancia es 0,001) se tapa con unas 90 astillas y avisa «agujero grande». Queda cerrada y limpia.
4. **Código.** El reintento vuelve a diagnosticar la malla en vez de reutilizar el diagnóstico; hay claves de texto en caminos que se repiten mucho; faltan pruebas de los casos en que la costura se niega a coser y una prueba donde gane el respaldo de soldadura gruesa (hoy solo está medido en piezas reales).

**Pregunta:** ¿se hace un lote de remate?
- **A (recomendada):** sí, un lote corto con los puntos 1, 2 y 4, después del reinicio del límite semanal. Cerca de 3 puntos, con evaluación de código y funcional. El punto 3 se deja anotado: coser grietas más anchas que la tolerancia cambia resultados y pide diseño.
- **B:** se deja todo anotado y se sigue con el roadmap.

## Tareas del autor (no son preguntas)

- **Abrir en tu laminador las muestras del lote de exportar a 3MF** (consulta 33). El lote está evaluado (código 86, funcional 93) en la rama `feat/exportar-piezas-3mf`, **sin unir hasta que lo pruebes**: es la única comprobación que no puede hacer un agente. **Primera prueba, 16-dic, en ElegooSlicer:** abren sin error, pero sin colores y con todo en una bandeja. La causa fue la muestra: se generó sin proyecto de ejemplo del laminador, y sin él el laminador ignora bandejas y colores (ya lo dice la ayuda de Exportar › 3MF › Laminador). **Las muestras nuevas**, con el perfil del autor, están en `.eval-tmp/exportar-piezas-3mf/con-perfil/`; si el laminador pregunta, hay que elegir «Load Whole File»:
  - `1-muestra-5-objetos.3mf` (4 KB): deberías ver 5 objetos; 3 de ellos con dos partes (base negra y logo amarillo) y 2 sueltos.
  - `2-llaveros-piezas.3mf` (27,6 MB): 60 objetos en 2 placas; 35 de ellos con dos partes (base y logo).
  - `3-llaveros-sueltas.3mf` (27,6 MB): lo mismo con la casilla desmarcada, 95 objetos sueltos en 2 placas, como sale hoy.
  Qué mirar: que el laminador abra el archivo sin error, que cada pieza de dos partes se mueva como una sola y que cada parte conserve su color o extrusor. Con eso le dices al orquestador si se une.
- **Abrir en el laminador** los archivos exportados de `.eval-tmp/flujo-principal/` (carpetas `pieza-hueca`, `multicolor` y `corte-en-z`; el mismo contenido está en el artefacto `flujo-principal` de GitHub, que vence el 22-dic) e imprimir una pieza. Bambu Studio sigue sin probar.
- **Instalar y probar la app de escritorio** (pedido tuyo del 10-dic). El instalador se generó en tu equipo desde `main`, sin firmar y sin publicar: `src-tauri/target/release/bundle/nsis/Kurra Studio_0.5.0_x64-setup.exe` (14,2 MiB) y `src-tauri/target/release/bundle/msi/Kurra Studio_0.5.0_x64_en-US.msi` (15,8 MiB); los dos instalan lo mismo. Como no está firmado, Windows muestra «editor desconocido»: «Más información» y «Ejecutar de todas formas». Qué mirar, porque solo existe en el escritorio: abrir un modelo con el diálogo de Windows y arrastrándolo; guardar un proyecto grande (pelusa o Saitama), cerrar la app y reabrirlo desde «Recientes»; exportar a disco y abrir el archivo en el laminador; la fluidez del visor con tu tarjeta gráfica; y desinstalar desde «Aplicaciones». El orquestador solo comprobó que la app compilada abre y se cierra.
- **Dos PR de Dependabot abiertos**, que el orquestador no une ni cierra: el 23 (3 actualizaciones del servidor MCP) y el 28 (12 actualizaciones de la web).
