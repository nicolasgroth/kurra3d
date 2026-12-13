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

### 39. Reparar da vuelta una parte cuando dos se cruzan: ¿se arregla ahora?
Diagnóstico hecho el 13-dic (solo lectura; detalle en `EVALUACIONES.md`, 13-dic). Reparar decide si una parte es un hueco mirando un solo punto de ella. Si el modelo tiene dos partes cerradas que se cruzan y ese punto cae dentro de la otra, la da vuelta como si fuera un hueco. Pasa también con modelos sin ningún defecto, depende del orden de los triángulos del archivo (8 de 15 órdenes con dos esferas cruzadas; 14 de 15 con esferas y barras), y el diagnóstico de la app marca esos modelos como si tuvieran una parte invertida por la misma causa, así que la propia app invita a repararlos. Después, Dividir entrega mucho menos volumen y no avisa. Los huecos reales (una esfera ahuecada, un sólido dentro de un hueco) y las partes separadas no se ven afectados.

**Pregunta:** ¿se arregla ahora con un lote corto del carril funcional?
- **A (recomendada):** sí. Una parte cuenta como hueco solo si su caja cabe en la de la otra y 8 puntos repartidos sobre ella caen dentro (unas 40 líneas en `src/engine/repair/meshShells.ts`; arregla Reparar y el diagnóstico a la vez), más un aviso en Dividir cuando descarta un hueco que no está dentro de nada. Con sus pruebas, `eval-codigo` y `eval-funcional`. Costo estimado: cerca de 2 puntos de la semana.
- **B:** queda anotado y se ve después.

Siguen anotadas, sin diagnóstico ni lote: Comprobar encaje marca «Justo» con holgura 0 entre piezas en diagonal que solo se tocan en una arista; separar cuerpos y separar por color cuentan doble el volumen de un modelo que se cruza; y, del lote de la barra (13-dic), el botón Dividir no se habilitó en 240 s con el busto Anubis en cama de 50 mm; y, del lote de la pintura (13-dic), Dividir por zonas con dos partes que se cruzan entrega una sola pieza y no avisa que el plan quedó en una zona (pasa igual sin pintura).

## Tareas del autor (no son preguntas)

- **Abrir en tu laminador las muestras del lote de exportar a 3MF** (consulta 33). El lote está evaluado (código 86, funcional 93) en la rama `feat/exportar-piezas-3mf`, **sin unir hasta que lo pruebes**: es la única comprobación que no puede hacer un agente. Las muestras están en `.eval-tmp/exportar-piezas-3mf/`:
  - `muestra-5-objetos.3mf` (3 KB): deberías ver 5 objetos; 3 de ellos con dos partes (base negra y logo amarillo) y 2 sueltos.
  - `llaveros-piezas.3mf` (27,6 MB): 60 objetos en 2 placas; 35 de ellos con dos partes (base y logo).
  - `llaveros-sueltas.3mf` (27,6 MB): lo mismo con la casilla desmarcada, 95 objetos sueltos, como sale hoy.
  Qué mirar: que el laminador abra el archivo sin error, que cada pieza de dos partes se mueva como una sola y que cada parte conserve su color o extrusor. Con eso le dices al orquestador si se une.
- **Abrir en el laminador** los archivos exportados de `.eval-tmp/flujo-principal/` (carpetas `pieza-hueca`, `multicolor` y `corte-en-z`; el mismo contenido está en el artefacto `flujo-principal` de GitHub, que vence el 22-dic) e imprimir una pieza. Bambu Studio sigue sin probar.
- **Instalar y probar la app de escritorio** (pedido tuyo del 10-dic). El instalador se generó en tu equipo desde `main`, sin firmar y sin publicar: `src-tauri/target/release/bundle/nsis/Kurra Studio_0.5.0_x64-setup.exe` (14,2 MiB) y `src-tauri/target/release/bundle/msi/Kurra Studio_0.5.0_x64_en-US.msi` (15,8 MiB); los dos instalan lo mismo. Como no está firmado, Windows muestra «editor desconocido»: «Más información» y «Ejecutar de todas formas». Qué mirar, porque solo existe en el escritorio: abrir un modelo con el diálogo de Windows y arrastrándolo; guardar un proyecto grande (pelusa o Saitama), cerrar la app y reabrirlo desde «Recientes»; exportar a disco y abrir el archivo en el laminador; la fluidez del visor con tu tarjeta gráfica; y desinstalar desde «Aplicaciones». El orquestador solo comprobó que la app compilada abre y se cierra.
- **Dos PR de Dependabot abiertos**, que el orquestador no une ni cierra: el 23 (3 actualizaciones del servidor MCP) y el 28 (12 actualizaciones de la web).
