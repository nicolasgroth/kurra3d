# Consultas pendientes

Aquí queda solo lo que espera algo del autor: preguntas por responder y tareas que solo él puede hacer.
Se conversan en la conversación inicial del orquestador, no en otras sesiones.
Lo ya decidido vive en [DECISIONES.md](DECISIONES.md), que parte con el índice de las consultas respondidas. Lo que prepara el orquestador antes de preguntar está en [TRASPASO.md](TRASPASO.md), sección «En preparación».

Actualizado el 10 de diciembre de 2026.

## Preguntas por responder

### 29. El arreglo de Dividir no llegó al mínimo en la evaluación funcional: ¿qué se hace con la rama?
El lote `fix/dividir-astillas` (el primero de la consulta 27) hace lo que aprobaste: con el busto de Anubis quedan 16 piezas, 0 choques, 0 «Justo» y 60 uniones de corte (antes: 2 choques, 3 «Justo» y 55 uniones), ninguna pieza se solapa con otra y todas las pruebas pasan. Tras las 2 rondas de corrección dio código 87 y funcional 76; el mínimo es 85 (el evaluador de la ronda 1 había dado 88). El 76 baja por un caso que el lote no buscaba arreglar: si el modelo trae cáscaras que se cruzan entre sí (dos esferas solapadas, por ejemplo) y quedan en una celda cortada por varios planos, la pieza informa entre 1,7 % y 5,5 % más volumen del real, sin aviso. La pieza se imprime bien; el error es del volumen informado. Por cómo está hecho (el lote no cambió el corte, solo lo que se hace después con los cuerpos), ese error ya existe en `main`; el orquestador no lo midió. La rama está intacta y sin unir. Detalle en `docs/EVALUACIONES.md` (10-dic, «Dividir no deja astillas fundidas que se solapan»).

**Pregunta:** ¿qué se hace con la rama?
- **A (recomendada):** unirla por excepción, como el arreglo del guardado (consulta 25), y dejar el caso del volumen como pendiente con diseño breve.
- **B:** una tercera ronda solo para detectar y avisar ese caso. Cuesta cerca de 1,5 puntos de la semana, pasa el tope de 2 rondas y un evaluador nuevo puede encontrar otra cosa.
- **C:** dejarla estacionada y seguir con el lote de Comprobar encaje.

## Tareas del autor (no son preguntas)

- **Abrir en el laminador** los archivos exportados de `.eval-tmp/flujo-principal/` (carpetas `pieza-hueca`, `multicolor` y `corte-en-z`; el mismo contenido está en el artefacto `flujo-principal` de GitHub, que vence el 22-dic) e imprimir una pieza. Bambu Studio sigue sin probar.
- **Instalar y probar la app de escritorio** (pedido tuyo del 10-dic). El instalador se generó en tu equipo desde `main`, sin firmar y sin publicar: `src-tauri/target/release/bundle/nsis/Kurra Studio_0.5.0_x64-setup.exe` (14,2 MiB) y `src-tauri/target/release/bundle/msi/Kurra Studio_0.5.0_x64_en-US.msi` (15,8 MiB); los dos instalan lo mismo. Como no está firmado, Windows muestra «editor desconocido»: «Más información» y «Ejecutar de todas formas». Qué mirar, porque solo existe en el escritorio: abrir un modelo con el diálogo de Windows y arrastrándolo; guardar un proyecto grande (pelusa o Saitama), cerrar la app y reabrirlo desde «Recientes»; exportar a disco y abrir el archivo en el laminador; la fluidez del visor con tu tarjeta gráfica; y desinstalar desde «Aplicaciones». El orquestador solo comprobó que la app compilada abre y se cierra.
- **Dos PR de Dependabot abiertos**, que el orquestador no une ni cierra: el 23 (3 actualizaciones del servidor MCP) y el 28 (12 actualizaciones de la web).
