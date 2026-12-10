# Consultas pendientes

Aquí queda solo lo que espera algo del autor: preguntas por responder y tareas que solo él puede hacer.
Se conversan en la conversación inicial del orquestador, no en otras sesiones.
Lo ya decidido vive en [DECISIONES.md](DECISIONES.md), que parte con el índice de las consultas respondidas. Lo que prepara el orquestador antes de preguntar está en [TRASPASO.md](TRASPASO.md), sección «En preparación».

Actualizado el 10 de diciembre de 2026.

## Preguntas por responder

### 27. Comprobar encaje marca choques dudosos en modelos reales: ¿se corrige en dos lotes chicos?
Reproducido la noche del 10-dic, midiendo en el motor (detalle en `docs/EVALUACIONES.md`, 10-dic). Son dos causas distintas:
- **Dividir crea solapes reales.** Funde astillas diminutas (de 0 a 2 mm³) en la pieza vecina en vez de descartarlas. Esas astillas sobresalen medio milímetro del plano de corte y producen los 2 choques y los 3 «Justo» del busto. Quitándolas a mano, el busto queda con 0 choques y 0 «Justo».
- **El encaje exagera lo microscópico.** Saitama trae en su malla original cáscaras que se solapan 0,002 mm³. El encaje lo muestra como «choque de 0 mm³» y pide «separar 2,21 mm», porque mide el tamaño de la zona y no el espesor real del solape.

Propuesta:
- **Lote 1, Dividir:** descartar las astillas bajo el umbral antes de fundir, y no fundir una astilla que se solapa con otra pieza. Se pierde como máximo una cienmilésima del volumen.
- **Lote 2, Comprobar encaje:** medir el espesor real del solape y usarlo en el texto de «separar»; bajo 0,01 mm de espesor, tratarlo como contacto y no como choque.
- Los huecos reales que ya trae el modelo (0,06 y 0,10 mm en Saitama) se siguen mostrando como «Justo», porque la medida es correcta.

**Pregunta:** ¿se hacen los dos lotes con esos valores?
- **A (recomendada):** sí, los dos, en ese orden.
- **B:** solo el de Dividir por ahora.

## Tareas del autor (no son preguntas)

- **Abrir en el laminador** los archivos exportados de `.eval-tmp/flujo-principal/` (carpetas `pieza-hueca`, `multicolor` y `corte-en-z`; el mismo contenido está en el artefacto `flujo-principal` de GitHub, que vence el 22-dic) e imprimir una pieza. Bambu Studio sigue sin probar.
- **Instalar y probar la app de escritorio** (pedido tuyo del 10-dic). El instalador se generó en tu equipo desde `main`, sin firmar y sin publicar: `src-tauri/target/release/bundle/nsis/Kurra Studio_0.5.0_x64-setup.exe` (14,2 MiB) y `src-tauri/target/release/bundle/msi/Kurra Studio_0.5.0_x64_en-US.msi` (15,8 MiB); los dos instalan lo mismo. Como no está firmado, Windows muestra «editor desconocido»: «Más información» y «Ejecutar de todas formas». Qué mirar, porque solo existe en el escritorio: abrir un modelo con el diálogo de Windows y arrastrándolo; guardar un proyecto grande (pelusa o Saitama), cerrar la app y reabrirlo desde «Recientes»; exportar a disco y abrir el archivo en el laminador; la fluidez del visor con tu tarjeta gráfica; y desinstalar desde «Aplicaciones». El orquestador solo comprobó que la app compilada abre y se cierra.
- **Dos PR de Dependabot abiertos**, que el orquestador no une ni cierra: el 23 (3 actualizaciones del servidor MCP) y el 28 (12 actualizaciones de la web).
