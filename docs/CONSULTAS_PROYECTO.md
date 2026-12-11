# Consultas pendientes

Aquí queda solo lo que espera algo del autor: preguntas por responder y tareas que solo él puede hacer.
Se conversan en la conversación inicial del orquestador, no en otras sesiones.
Lo ya decidido vive en [DECISIONES.md](DECISIONES.md), que parte con el índice de las consultas respondidas. Lo que prepara el orquestador antes de preguntar está en [TRASPASO.md](TRASPASO.md), sección «En preparación».

Actualizado el 11 de diciembre de 2026.

## Preguntas por responder

### 37. La prueba de rendimiento de tinker quedó desfasada: ¿se ajusta a la regla que rige hoy?
Viene de la consulta 32. El diagnóstico que pediste se hizo el 11-dic (solo lectura, 12 minutos): Simplificar no tiene un defecto, la que quedó atrás es la prueba. El 29-nov se decidió a propósito que la «versión segura» de Simplificar se ofrezca desde 0,5 % de reducción (antes pedía 10 %), porque con 10 % el modelo tinker se quedaba sin versión segura. La prueba sigue exigiendo 10 %. Con tinker, lo máximo que se puede reducir sin cerrar túneles es cerca de 1 %: desde 2 % ya se cierran túneles reales moviendo la superficie más de 1 mm. La prueba no corre en `npm test` ni en GitHub (usa un modelo de terceros), solo en `npm run test:perf`. Detalle en `docs/EVALUACIONES.md` (11-dic).

**Pregunta:** ¿se ajusta la prueba a la regla que rige hoy?
- **A (recomendada):** sí. La prueba pasa a exigir el mínimo vigente (0,5 %, tomado de la misma constante del código) y suma una comprobación nueva: si la versión segura pierde un túnel, la superficie se movió 0,2 mm o menos. Son unas 5 líneas en un archivo, cambio mecánico y sin evaluadores.
- **B:** dejarla fallando hasta decidir si se quiere un algoritmo que simplifique más protegiendo los túneles (sería una funcionalidad nueva).

## Tareas del autor (no son preguntas)

- **Abrir en tu laminador un 3MF con piezas de varias partes**, cuando el lote de la consulta 33 esté listo y antes de unirlo: es la única comprobación de ese lote que no puede hacer un agente. El orquestador te avisa y te deja el archivo.
- **Abrir en el laminador** los archivos exportados de `.eval-tmp/flujo-principal/` (carpetas `pieza-hueca`, `multicolor` y `corte-en-z`; el mismo contenido está en el artefacto `flujo-principal` de GitHub, que vence el 22-dic) e imprimir una pieza. Bambu Studio sigue sin probar.
- **Instalar y probar la app de escritorio** (pedido tuyo del 10-dic). El instalador se generó en tu equipo desde `main`, sin firmar y sin publicar: `src-tauri/target/release/bundle/nsis/Kurra Studio_0.5.0_x64-setup.exe` (14,2 MiB) y `src-tauri/target/release/bundle/msi/Kurra Studio_0.5.0_x64_en-US.msi` (15,8 MiB); los dos instalan lo mismo. Como no está firmado, Windows muestra «editor desconocido»: «Más información» y «Ejecutar de todas formas». Qué mirar, porque solo existe en el escritorio: abrir un modelo con el diálogo de Windows y arrastrándolo; guardar un proyecto grande (pelusa o Saitama), cerrar la app y reabrirlo desde «Recientes»; exportar a disco y abrir el archivo en el laminador; la fluidez del visor con tu tarjeta gráfica; y desinstalar desde «Aplicaciones». El orquestador solo comprobó que la app compilada abre y se cierra.
- **Dos PR de Dependabot abiertos**, que el orquestador no une ni cierra: el 23 (3 actualizaciones del servidor MCP) y el 28 (12 actualizaciones de la web).
