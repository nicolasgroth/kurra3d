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
Reparar quedó arreglado y cerrado el 13-dic (código 86, funcional 90; ver `DECISIONES.md` y `EVALUACIONES.md`). No hay lote abierto ni cola aprobada.

Anotadas de antes: Comprobar encaje marca «Justo» con holgura 0 entre piezas en diagonal que solo se tocan en una arista; separar cuerpos y separar por color cuentan doble el volumen de un modelo que se cruza; y, del lote de la barra (13-dic), el botón Dividir no se habilitó en 240 s con el busto Anubis en cama de 50 mm; y, del lote de la pintura (13-dic), Dividir por zonas con dos partes que se cruzan entrega una sola pieza y no avisa que el plan quedó en una zona (pasa igual sin pintura).

Del lote de Reparar (13-dic): el inspector muestra «Cerrada» para un modelo cerrado que trae una parte al revés, y el usuario solo se entera al dividir (arreglarlo pide interfaz nueva); si ese modelo cabe en la cama, nunca ve el aviso; Dividir por zonas todavía no avisa de una parte al revés; Reparar y Dividir deciden «dentro» con criterios distintos (sin caso reproducido); y el volumen del inspector suma las partes por separado en modelos que se cruzan.

**Pregunta:** ¿se toma alguna ahora, o se sigue con otra cosa del roadmap?
- **A (recomendada):** ninguna por ahora; lo siguiente se elige en una conversación nueva del orquestador, porque esta ya es larga.
- **B:** el aviso del inspector para un modelo cerrado con una parte al revés (pasa por el carril de interfaz).

### 40. Revisión de Codex del 13-dic: ¿con qué parte la siguiente iteración?
El autor pidió el 13-dic a las 14:05 revisar el informe `docs/REVISION_CODEX_2026-12-13.md` (lo escribió Codex; está en la carpeta sin seguimiento en git) para ver qué aplica. Codex probó `main` en `496b36f4` y la rama de Reparar en `4379a220`, antes de su ronda de corrección. Lo que sigue es la lectura del orquestador sobre `main` en `f2909a15`.

- **Ya resuelto (R1).** «Un cruce pequeño convierte un sólido en hueco»: el caso de Codex (cubo de 60 mm que invade el pozo de un cubo de 100 mm) pasa en los 15 órdenes de triángulos. Lo resolvió la regla de orientación relativa del lote de Reparar: una parte que mira hacia fuera nunca se da vuelta por estar dentro de otra. Su propuesta de fondo (prueba exacta de cruce entre superficies) queda como mejora posible, ya sin el daño que la motivaba.
- **Aplica y se reprodujo (R2).** Con más de 64 partes cerradas en una misma malla, Reparar da vuelta un hueco real (queda relleno) y el diagnóstico marca una inversión que no existe: reproducido con 65 y 100 partes; con 64 no pasa. Es el único camino conocido por el que Reparar todavía daña un modelo válido.
- **Aplica, confirmado leyendo el código (R4 y R9).** `composeWithCavities` (`src/engine/meshCavities.ts`) crea sus temporales de Manifold antes del bloque protegido y no los libera si una construcción falla. `src/components/dialogs/threadLengthDefaults.ts` busca un `threadDefaults` que no existe en ese módulo (existe `src/engine/threadDefaults`), de ahí la advertencia al compilar.
- **Sin comprobar por el orquestador (R3 y R8).** Tareas largas del hilo principal al importar 900 000 triángulos en 30 objetos (medido por Codex con el equipo cargado): pide un perfil antes de decidir arreglos. Rótulos difíciles de recuperar y 422 px de lienzo a 1 024 px de ancho: es del carril de interfaz.
- **Ya estaba anotado (R5, R6 y R7).** Simplificar: consultas 37 y 38. Probar las muestras 3MF en el laminador: tarea del autor. Recorrido completo con modelos reales y las fallas sin lote: consulta 39.
- **No aplica tal cual.** El flujo de evaluación que propone (QA en cada lote, un tercer evaluador que también puntúa usabilidad, hasta cinco intentos) contradice las reglas vigentes de `CLAUDE.md` (carril funcional sin QA ni usabilidad, tope de 2 rondas). Cambiarlas es decisión del autor.

Evidencia del orquestador: `.eval-tmp/revision-codex/r1r2.test.ts` (los dos casos de Codex, corridos sobre `main`; fuera de git).

**Pregunta:** ¿con qué parte la siguiente iteración?
- **A (recomendada):** un lote corto de Reparar con R2 (sobre el tope no se da vuelta nada y se avisa; el tope se aplica por grupos de cajas que pueden contenerse) más R4. Después, R9 como cambio mecánico y un perfil de la importación (R3) antes de decidir arreglos.
- **B:** otro orden que indique el autor.

## Tareas del autor (no son preguntas)

- **Abrir en tu laminador las muestras del lote de exportar a 3MF** (consulta 33). El lote está evaluado (código 86, funcional 93) en la rama `feat/exportar-piezas-3mf`, **sin unir hasta que lo pruebes**: es la única comprobación que no puede hacer un agente. Las muestras están en `.eval-tmp/exportar-piezas-3mf/`:
  - `muestra-5-objetos.3mf` (3 KB): deberías ver 5 objetos; 3 de ellos con dos partes (base negra y logo amarillo) y 2 sueltos.
  - `llaveros-piezas.3mf` (27,6 MB): 60 objetos en 2 placas; 35 de ellos con dos partes (base y logo).
  - `llaveros-sueltas.3mf` (27,6 MB): lo mismo con la casilla desmarcada, 95 objetos sueltos, como sale hoy.
  Qué mirar: que el laminador abra el archivo sin error, que cada pieza de dos partes se mueva como una sola y que cada parte conserve su color o extrusor. Con eso le dices al orquestador si se une.
- **Abrir en el laminador** los archivos exportados de `.eval-tmp/flujo-principal/` (carpetas `pieza-hueca`, `multicolor` y `corte-en-z`; el mismo contenido está en el artefacto `flujo-principal` de GitHub, que vence el 22-dic) e imprimir una pieza. Bambu Studio sigue sin probar.
- **Instalar y probar la app de escritorio** (pedido tuyo del 10-dic). El instalador se generó en tu equipo desde `main`, sin firmar y sin publicar: `src-tauri/target/release/bundle/nsis/Kurra Studio_0.5.0_x64-setup.exe` (14,2 MiB) y `src-tauri/target/release/bundle/msi/Kurra Studio_0.5.0_x64_en-US.msi` (15,8 MiB); los dos instalan lo mismo. Como no está firmado, Windows muestra «editor desconocido»: «Más información» y «Ejecutar de todas formas». Qué mirar, porque solo existe en el escritorio: abrir un modelo con el diálogo de Windows y arrastrándolo; guardar un proyecto grande (pelusa o Saitama), cerrar la app y reabrirlo desde «Recientes»; exportar a disco y abrir el archivo en el laminador; la fluidez del visor con tu tarjeta gráfica; y desinstalar desde «Aplicaciones». El orquestador solo comprobó que la app compilada abre y se cierra.
- **Dos PR de Dependabot abiertos**, que el orquestador no une ni cierra: el 23 (3 actualizaciones del servidor MCP) y el 28 (12 actualizaciones de la web).
