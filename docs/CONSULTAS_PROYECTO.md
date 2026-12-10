# Consultas pendientes

Aquí queda solo lo que espera algo del autor: preguntas por responder y tareas que solo él puede hacer.
Se conversan en la conversación inicial del orquestador, no en otras sesiones.
Lo ya decidido vive en [DECISIONES.md](DECISIONES.md), que parte con el índice de las consultas respondidas. Lo que prepara el orquestador antes de preguntar está en [TRASPASO.md](TRASPASO.md), sección «En preparación».

Actualizado el 10 de diciembre de 2026.

## Preguntas por responder

### 25. El arreglo del guardado quedó en 85 y 84 tras la última ronda: ¿se une a `main`?
El lote que arregla el guardado de proyectos grandes terminó sus dos rondas de corrección sin llegar al mínimo en el evaluador funcional, así que no se unió solo: la regla pide 85 en ambos. La rama `fix/guardar-proyectos-grandes` está completa y en commit (`5b1f992b`). Detalle en `docs/EVALUACIONES.md` (9-dic).
- **Qué arregla:** hoy en `main` no se puede guardar ningún proyecto que tenga una malla de más de 1 millón de triángulos (Saitama, el modelo pelusa). Con la rama, guardar, recargar y reabrir devolvieron la misma escena exacta en todos los casos grandes y reales, y lo confirmaron tres evaluadores distintos.
- **Notas de la última ronda:** código 85 y funcional 84, sin bloqueos. Las rondas anteriores del funcional dieron 84 y 72.
- **Qué le falta, según ambos evaluadores:** cuando lo que no cabe en el archivo es el historial (muchos trazos de pintura sobre un modelo grande), el aviso recomienda Simplificar, que no sirve; lo que sirve es vaciar el historial. Y al guardar una escena de muchas piezas, la página se queda unos 15 segundos sin indicador en un navegador sin GPU.
- **De paso:** el borrador local de una escena grande bajó de 463 a 6 segundos, y la caída al cortar Saitama no se reprodujo ni en la rama ni en `main`.

**Pregunta:** ¿se une igual a `main`?
- **A (recomendada):** sí, tal como está. Lo del historial y el indicador van en el lote siguiente, con un diseño breve antes.
- **B:** todavía no. Primero un lote que resuelva el historial y el indicador, y se evalúa todo de nuevo (unos 3 puntos de la semana). Mientras tanto, `main` sigue sin poder guardar proyectos grandes.

## Tareas del autor (no son preguntas)

- **Abrir en el laminador** los archivos exportados de `.eval-tmp/flujo-principal/` (carpetas `pieza-hueca`, `multicolor` y `corte-en-z`; el mismo contenido está en el artefacto `flujo-principal` de GitHub, que vence el 22-dic) e imprimir una pieza. Bambu Studio sigue sin probar.
- **Dos PR de Dependabot abiertos**, que el orquestador no une ni cierra: el 23 (3 actualizaciones del servidor MCP) y el 28 (12 actualizaciones de la web).
