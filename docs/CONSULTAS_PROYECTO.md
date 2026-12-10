# Consultas pendientes

Aquí queda solo lo que espera algo del autor: preguntas por responder y tareas que solo él puede hacer.
Se conversan en la conversación inicial del orquestador, no en otras sesiones.
Lo ya decidido vive en [DECISIONES.md](DECISIONES.md), que parte con el índice de las consultas respondidas. Lo que prepara el orquestador antes de preguntar está en [TRASPASO.md](TRASPASO.md), sección «En preparación».

Actualizado el 10 de diciembre de 2026.

## Preguntas por responder

### 30. `CLAUDE.md` hace que cada sesión cargue el archivo de licencia completo: ¿se corrige esa línea?
La regla de cabeceras de `CLAUDE.md` escribe las cinco etiquetas con arroba. El cargador de instrucciones toma una de ellas (arroba seguida de «license») como una orden de importar el archivo `LICENSE` entero: 35 KB, unos 9 mil tokens que se gastan en cada sesión y en cada agente. La corrección es una sola línea: nombrar las etiquetas sin arroba y remitir a `src/brand.ts` como ejemplo de cabecera. La regla sigue diciendo lo mismo y las cabeceras de los archivos de código no cambian. El orquestador no lo cambia sin tu sí expreso, porque es tu archivo de instrucciones (un intento de cambiarlo sin respuesta tuya fue bloqueado por el control de permisos, con razón).

**Pregunta:** ¿se corrige esa línea de `CLAUDE.md`?
- **A (recomendada):** sí, cambiar la línea.
- **B:** no, dejarla como está.

### 31. El arreglo de Comprobar encaje no llegó al mínimo en la evaluación funcional: ¿qué se hace con la rama?
El lote `fix/encaje-espesor-real` (el segundo de la consulta 27) hace lo que aprobaste con piezas de prueba y con los dos modelos reales: Saitama dividido pasa de 3 choques falsos a 0 y conserva sus dos «Justo» (0,064 y 0,102 mm), el busto de Anubis sigue en 0 choques, 0 «Justo» y 60 uniones de corte, y Comprobar encaje no tarda más. Tras las 2 rondas de corrección dio código 86 y funcional 72; el mínimo es 85. El 72 viene de un defecto que introdujo el propio lote: si una pieza queda encerrada en una cavidad cerrada de otra (una bola dentro de un cascarón, un imán en un bolsillo cerrado) y la roza por todos lados, el cruce se informa como «Choque 300 mm³» cuando en realidad mide 1,6 mm³. En `main` ese caso también sale como choque, pero con el volumen correcto. El arreglo probable es acotado (medir juntas las dos caras de ese cruce hueco). La rama está intacta y sin unir (11 commits, hasta `6bb24e78`). Detalle en `docs/EVALUACIONES.md` (10-dic, «Comprobar encaje mide el espesor real del solape»).

**Pregunta:** ¿qué se hace con la rama?
- **A (recomendada):** una tercera ronda solo para ese defecto, en una sesión nueva y con evaluador nuevo. Cuesta cerca de 2 puntos de la semana y pasa el tope de 2 rondas. Si llega a 85 se une; si no, queda estacionada sin más rondas.
- **B:** unirla por excepción tal como está y arreglar el defecto en un lote aparte. No se recomienda: a diferencia de Dividir (consulta 29), aquí la rama empeora un caso respecto de `main`.
- **C:** dejarla estacionada y seguir con el lote de Repartir (consulta 28). Comprobar encaje queda como está en `main`: Saitama dividido sigue mostrando 3 choques falsos de «0 mm³».

## Tareas del autor (no son preguntas)

- **Abrir en el laminador** los archivos exportados de `.eval-tmp/flujo-principal/` (carpetas `pieza-hueca`, `multicolor` y `corte-en-z`; el mismo contenido está en el artefacto `flujo-principal` de GitHub, que vence el 22-dic) e imprimir una pieza. Bambu Studio sigue sin probar.
- **Instalar y probar la app de escritorio** (pedido tuyo del 10-dic). El instalador se generó en tu equipo desde `main`, sin firmar y sin publicar: `src-tauri/target/release/bundle/nsis/Kurra Studio_0.5.0_x64-setup.exe` (14,2 MiB) y `src-tauri/target/release/bundle/msi/Kurra Studio_0.5.0_x64_en-US.msi` (15,8 MiB); los dos instalan lo mismo. Como no está firmado, Windows muestra «editor desconocido»: «Más información» y «Ejecutar de todas formas». Qué mirar, porque solo existe en el escritorio: abrir un modelo con el diálogo de Windows y arrastrándolo; guardar un proyecto grande (pelusa o Saitama), cerrar la app y reabrirlo desde «Recientes»; exportar a disco y abrir el archivo en el laminador; la fluidez del visor con tu tarjeta gráfica; y desinstalar desde «Aplicaciones». El orquestador solo comprobó que la app compilada abre y se cierra.
- **Dos PR de Dependabot abiertos**, que el orquestador no une ni cierra: el 23 (3 actualizaciones del servidor MCP) y el 28 (12 actualizaciones de la web).
