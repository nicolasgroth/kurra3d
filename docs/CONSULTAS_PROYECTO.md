# Consultas pendientes

Aquí queda solo lo que espera algo del autor: preguntas por responder y tareas que solo él puede hacer.
Se conversan en la conversación vigente del orquestador (desde el 20-dic, la del relevo de ese día), no en otras sesiones.
Lo ya decidido vive en [DECISIONES.md](DECISIONES.md), que parte con el índice de las consultas respondidas. Lo que prepara el orquestador antes de preguntar está en [TRASPASO.md](TRASPASO.md), sección «En preparación».

Actualizado el 20 de diciembre de 2026.

## Preguntas por responder

**Una pregunta abierta: la 49 (lote M sin unir).** La 47 (OBJ con Z arriba) y la 48 (clavija cuadrada) las respondió el autor el 20-dic y van en el lote de motor I; las tres dudas del QA (Cortador desde imagen, tolerancia inicial de Simplificar y porcentaje de la segmentación) también, ver `DECISIONES.md`. De la 39 queda la lista de referencia para después del 24.

### 49. Lote M sin unir: ¿se une igual, se corrige después del 24 o se descarta?

El lote M (avisos que no tapan, contraste, formatos, un nombre por función y F-02 de Foco) terminó la noche del 22-dic con código 80 y funcional 72, tras las dos rondas de corrección; la rama `fix/lote-m-avisos-textos` está en verde y sin bloqueos duros. Mejora mucho lo que vio la evaluación global (contraste de 1,05:1 a 5,5–7,6:1, «Deshacer» y «Deshecho» en los avisos, motivos en los apagados, nombres parejos, F8), pero quedan los puntos de `ANEXO_DESPUES_DEL_24.md` («Lote M sin unir»). Opciones: (a) unirla por excepción como en la consulta 29; (b) una tercera ronda acotada a los puntos del anexo; (c) dejarla para después del 24. Recomendación de la sesión: (b), porque los arreglos que faltan son chicos y están bien localizados.

### 39. Fallas anotadas sin lote: ¿cuál se mira después?
Reparar quedó arreglado y cerrado el 13-dic en dos lotes: orientación de las partes (código 86, funcional 90) y muchas partes y mallas grandes (código 85, funcional 92); ver `DECISIONES.md` y `EVALUACIONES.md`. No hay lote abierto y la cola que aprobaste (consulta 40) quedó completa. El volumen de los modelos que se cruzan (inspector, Medir, separar cuerpos y por color) se resolvió en el lote 5 del plan de cierre, el 17-dic.

Anotadas de antes: Comprobar encaje marca «Justo» con holgura 0 entre piezas en diagonal que solo se tocan en una arista; y, del lote de la barra (13-dic), el botón Dividir no se habilitó en 240 s con el busto Anubis en cama de 50 mm; y, del lote de la pintura (13-dic), Dividir por zonas con dos partes que se cruzan entrega una sola pieza y no avisa que el plan quedó en una zona (pasa igual sin pintura).

Del primer lote de Reparar (13-dic): Dividir por zonas todavía no avisa de una parte al revés; Reparar y Dividir deciden «dentro» con criterios distintos (sin caso reproducido). El aviso del inspector para un modelo cerrado con una parte al revés (la opción B que tenía esta consulta) se hizo en el segundo lote por decisión del orquestador: está en «Decididas sin el autor» de `DECISIONES.md` para que la revises.

Del segundo lote de Reparar (13-dic): que Reparar quita partes chicas ya se midió y su arreglo está aprobado (consulta 43, en `DECISIONES.md`); reparar un cuerpo de 2 millones de triángulos tarda de 14 a 22 s sin un progreso fiable; con miles de partes una dentro de otra la comparación de cajas crece de forma cuadrática (34 s con 20 000 cubos concéntricos); Reparar varias piezas a la vez no informa las partes sin verificar; y Dividir muestra un aviso por cada parte suelta (80 avisos con 80 partes).

## Tareas del autor (no son preguntas)

- **Abrir en el laminador** los archivos exportados de `.eval-tmp/flujo-principal/` (carpetas `pieza-hueca`, `multicolor` y `corte-en-z`; el mismo contenido está en el artefacto `flujo-principal` de GitHub, que vence el 22-dic) e imprimir una pieza. Bambu Studio sigue sin probar.
- **Abrir en el laminador un OBJ exportado** cuando cierre el lote I, para confirmar que llega parado (consulta 47).
- **PR 28 de Dependabot** (12 actualizaciones de la web): no compila como viene y cambia Tauri a 2.13 solo en JavaScript; decidir si se arregla antes del 24 o después. El 23 quedó aplicado el 20-dic por pedido del autor.
