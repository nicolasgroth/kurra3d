# Consultas pendientes

Aquí queda solo lo que espera algo del autor: preguntas por responder y tareas que solo él puede hacer.
Se conversan en la conversación inicial del orquestador, no en otras sesiones.
Lo ya decidido vive en [DECISIONES.md](DECISIONES.md), que parte con el índice de las consultas respondidas. Lo que prepara el orquestador antes de preguntar está en [TRASPASO.md](TRASPASO.md), sección «En preparación».

Actualizado el 9 de diciembre de 2026.

## Preguntas por responder

### 24. El lote del guardado quedó a un punto del mínimo y detenido: ¿cuándo se reanuda?
El lote que arregla el guardado de proyectos grandes (consulta 23) se detuvo solo: pasó su tope de 3,5 horas y la semana llegó a 96 % (el freno era 97 %). La rama `fix/guardar-proyectos-grandes` quedó sin unir, con todo en commit. Detalle en `docs/EVALUACIONES.md` de esa rama.
- **Lo que ya hace:** Saitama dividido, el modelo pelusa (2 millones de triángulos) y dos escenas generadas de 1,3 y 2,6 millones se guardan, se recargan, se reabren y exportan idéntico. El guardado se cortaba por un tope de 1 millón de triángulos por malla, no por el peso del archivo.
- **Notas:** código 86 (mínimo 85) y funcional 84 (mínimo 85), sin bloqueos.
- **Falta:** una ronda de corrección (probar en el navegador el aviso «no cabe» y una escena grande con varias placas), una evaluación funcional nueva y el cierre. Estimado: 2 puntos de la semana nueva.
- No cabe antes de la renovación de hoy a las 22:00.

**Pregunta:** ¿cuándo se reanuda?
- **A (recomendada):** esta noche, solo. Queda programado un único aviso para las 22:10; el lote termina, se une a `main` solo si llega a 85 con todo en verde, y el informe llega en la mañana. Es una excepción de una vez a la regla de noche que dice que no se programan revisiones automáticas.
- **B:** cuando el autor escriba, esta noche después de las 22:00 o mañana.

### 17. ¿Cuáles son los «otros problemas encolados»?
Falta un dato, sin apuro: cuáles son los «otros problemas encolados» que el autor mencionó el 6-dic. Las recomendaciones de Codex ya se revisaron y quedaron respondidas en la 20. Mientras tanto, la cola sigue el orden de la 20.

## Tareas del autor (no son preguntas)

- **Abrir en el laminador** los archivos exportados de `.eval-tmp/flujo-principal/` (carpetas `pieza-hueca`, `multicolor` y `corte-en-z`; el mismo contenido está en el artefacto `flujo-principal` de GitHub, que vence el 22-dic) e imprimir una pieza. Bambu Studio sigue sin probar.
- **Dos PR de Dependabot abiertos**, que el orquestador no une ni cierra: el 23 (3 actualizaciones del servidor MCP) y el 28 (12 actualizaciones de la web).
