# Consultas pendientes

Aquí queda solo lo que espera algo del autor: preguntas por responder y tareas que solo él puede hacer.
Se conversan en la conversación inicial del orquestador, no en otras sesiones.
Lo ya decidido vive en [DECISIONES.md](DECISIONES.md), que parte con el índice de las consultas respondidas. Lo que prepara el orquestador antes de preguntar está en [TRASPASO.md](TRASPASO.md), sección «En preparación».

Actualizado el 10 de diciembre de 2026.

## Preguntas por responder

### 26. Repartir separa las partes de una pieza de dos colores: ¿se arregla con un vínculo entre las partes?
Confirmado la noche del 10-dic, midiendo en el motor (detalle en `docs/EVALUACIONES.md`, 10-dic). Al importar un 3MF, cada parte de una pieza de varias partes entra como objeto suelto y nada las une. Repartir trata cada una como una pieza aparte y la apoya en la cama: en el 3MF de llaveros, ninguno de los 35 logos amarillos queda sobre su base negra y una placa termina solo con logos. Ninguna opción del panel lo evita, ni agrupar a mano.

Diseño propuesto (un lote de motor mediano):
- Cada parte recuerda de qué objeto del archivo viene, y eso se guarda en el proyecto.
- Repartir mueve juntas, como un bloque y sin cambiar su posición entre sí, las partes que vienen del mismo objeto.
- Mover una parte a mano no arrastra a las otras ni rompe el vínculo. Dividir o Separar cuerpos sobre una parte la saca del vínculo.
- El árbol de objetos no cambia por ahora.
- De paso se corrige el aviso de malla abierta al importar: hoy dice «4 piezas» cuando son 60, y la oferta de placas lo tapa. Las aristas abiertas de los llaveros ya vienen en el archivo original.
- Queda para después, como lote aparte: que la exportación a 3MF vuelva a escribir cada pieza como un solo objeto con sus partes. Hoy el laminador recibe 95 objetos en vez de 60.

**Pregunta:** ¿se hace así?
- **A (recomendada):** sí, con el vínculo invisible.
- **B:** mejor que cada pieza de varias partes quede como un grupo visible en el árbol. Cambia más cosas: hoy cada grupo de primer nivel se exporta como una placa.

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
