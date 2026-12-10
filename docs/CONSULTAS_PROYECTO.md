# Consultas pendientes

Aquí queda solo lo que espera algo del autor: preguntas por responder y tareas que solo él puede hacer.
Se conversan en la conversación inicial del orquestador, no en otras sesiones.
Lo ya decidido vive en [DECISIONES.md](DECISIONES.md), que parte con el índice de las consultas respondidas. Lo que prepara el orquestador antes de preguntar está en [TRASPASO.md](TRASPASO.md), sección «En preparación».

Actualizado el 10 de diciembre de 2026.

## Preguntas por responder

### 28. Con «una placa por color», ¿las piezas de dos colores se pueden separar por color?
Desde el 10-dic Repartir mueve juntas las partes de una pieza que viene de un 3MF (consulta 26). Eso rige con todos los criterios, también con «una placa por color»: un llavero negro con logo amarillo va entero a la placa del negro, y esa placa queda con dos colores. Antes del arreglo ese criterio separaba los colores. Hoy no hay cómo separarlos: el vínculo es invisible y no existe un comando para soltarlo. Importa para quien imprime un color por placa y después pega las partes. Lo levantó el evaluador de código del lote («¿hace falta desvincular partes?»).

**Pregunta:** ¿cómo se permite separar las partes?
- **A (recomendada):** una opción en el panel de Repartir, «Mantener juntas las partes de cada pieza», marcada por defecto. Al desmarcarla, cada parte se reparte por su cuenta y deja de estar vinculada; con «una placa por color» eso da placas de un solo color. Es un lote chico.
- **B:** «una placa por color» separa siempre las partes por color, sin opción nueva. Los otros criterios las siguen moviendo juntas.
- **C:** se queda como está por ahora.

## Tareas del autor (no son preguntas)

- **Abrir en el laminador** los archivos exportados de `.eval-tmp/flujo-principal/` (carpetas `pieza-hueca`, `multicolor` y `corte-en-z`; el mismo contenido está en el artefacto `flujo-principal` de GitHub, que vence el 22-dic) e imprimir una pieza. Bambu Studio sigue sin probar.
- **Instalar y probar la app de escritorio** (pedido tuyo del 10-dic). El instalador se generó en tu equipo desde `main`, sin firmar y sin publicar: `src-tauri/target/release/bundle/nsis/Kurra Studio_0.5.0_x64-setup.exe` (14,2 MiB) y `src-tauri/target/release/bundle/msi/Kurra Studio_0.5.0_x64_en-US.msi` (15,8 MiB); los dos instalan lo mismo. Como no está firmado, Windows muestra «editor desconocido»: «Más información» y «Ejecutar de todas formas». Qué mirar, porque solo existe en el escritorio: abrir un modelo con el diálogo de Windows y arrastrándolo; guardar un proyecto grande (pelusa o Saitama), cerrar la app y reabrirlo desde «Recientes»; exportar a disco y abrir el archivo en el laminador; la fluidez del visor con tu tarjeta gráfica; y desinstalar desde «Aplicaciones». El orquestador solo comprobó que la app compilada abre y se cierra.
- **Dos PR de Dependabot abiertos**, que el orquestador no une ni cierra: el 23 (3 actualizaciones del servidor MCP) y el 28 (12 actualizaciones de la web).
