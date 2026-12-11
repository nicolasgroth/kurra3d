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

### 32. Una prueba de rendimiento de Simplificar falla en `main` con el modelo tinker: ¿qué se hace con ella?
`npm run test:perf` tiene un caso (`simplifyRealModels.perf.test.ts`, «tinker: informe al 50 %») que exige que la «versión segura» de Simplificar baje al menos 10 % de los triángulos. Con tinker hoy baja 0,9 % (de 183 306 a 181 602). La prueba es del 25-nov y el motor de Simplificar cambió después; que la versión segura reduce poco en piezas con túneles finos ya estaba anotado como limitación conocida (tinker: 0,3 a 1,5 %). Apareció la noche del 10-dic, al cerrar la tercera ronda de Comprobar encaje: falla igual, con las mismas cifras, en `main` sin ese lote (`998f8986`). Usa un modelo de terceros que no está en el repositorio, así que no corre en `npm test` ni en GitHub: por eso no se había visto. No se buscó desde qué commit falla. El orquestador decidió esa noche no contarla como bloqueo del lote de encaje (se unió con 87 y 86) ni detener la cadena, y no tocar la prueba sin tu respuesta, porque cambiar su umbral es relajar una comprobación. La evidencia está en `.eval-tmp/orquestador/perf-tinker-*.log`.

**Pregunta:** ¿qué se hace con esa prueba?
- **A (recomendada):** un diagnóstico corto, de solo lectura, que diga desde cuándo falla y si 0,9 % es lo mejor que la versión segura puede dar con tinker; con ese dato decides si se ajusta la prueba o se arregla Simplificar.
- **B:** ajustar la prueba a lo que hoy se entrega y dejar anotado el pendiente en Simplificar.
- **C:** tratarlo como defecto y abrir un lote para que la versión segura vuelva a bajar 10 % con tinker.

## Tareas del autor (no son preguntas)

- **Abrir en el laminador** los archivos exportados de `.eval-tmp/flujo-principal/` (carpetas `pieza-hueca`, `multicolor` y `corte-en-z`; el mismo contenido está en el artefacto `flujo-principal` de GitHub, que vence el 22-dic) e imprimir una pieza. Bambu Studio sigue sin probar.
- **Instalar y probar la app de escritorio** (pedido tuyo del 10-dic). El instalador se generó en tu equipo desde `main`, sin firmar y sin publicar: `src-tauri/target/release/bundle/nsis/Kurra Studio_0.5.0_x64-setup.exe` (14,2 MiB) y `src-tauri/target/release/bundle/msi/Kurra Studio_0.5.0_x64_en-US.msi` (15,8 MiB); los dos instalan lo mismo. Como no está firmado, Windows muestra «editor desconocido»: «Más información» y «Ejecutar de todas formas». Qué mirar, porque solo existe en el escritorio: abrir un modelo con el diálogo de Windows y arrastrándolo; guardar un proyecto grande (pelusa o Saitama), cerrar la app y reabrirlo desde «Recientes»; exportar a disco y abrir el archivo en el laminador; la fluidez del visor con tu tarjeta gráfica; y desinstalar desde «Aplicaciones». El orquestador solo comprobó que la app compilada abre y se cierra.
- **Dos PR de Dependabot abiertos**, que el orquestador no une ni cierra: el 23 (3 actualizaciones del servidor MCP) y el 28 (12 actualizaciones de la web).
