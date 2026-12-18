# Notas por placa y versión 8 del `.kura`

Estado: **cerrado y unido a `main` el 17-dic-2026** (código 88, funcional 88, sin bloqueos; registro en [EVALUACIONES](../EVALUACIONES.md)). **Aprobado por el autor el 17-dic-2026** («Sí, apruebo»), con sus 9 criterios y la unión a `main` si saca 85 o más en código y en funcional, sin bloqueos y con todo en verde. Revisión hecha por el orquestador el 17-dic-2026 (el autor: «Sí, revísalas mañana» y luego «Sí, adelántala»). Lote del motor dentro de la entrada de Foco (lote 6 del [plan de cierre](../PLAN_CIERRE_24_DIC.md)). Cambio de Codex en `codex/placas-notas-v8` (`3df17016`). Carril funcional.

## Qué agrega

Un lápiz en la tira de placas abre un cuadro con el nombre y una descripción de hasta 500 caracteres. La nota se ve en la ficha, entra al historial y se guarda en el proyecto. Funciona también con una sola placa.

- **`.kura`:** la imagen interior pasa a la versión 8 solo si hay una nota en la escena, en Deshacer o en Rehacer. Sin notas, el archivo se escribe como hoy.
- **3MF de la escena completa:** la nota viaja en `Metadata/kura_scene.json`, dentro de los datos de Kurra. El laminador no la muestra. Al exportar una sola placa no viaja.

## Qué se comprobó

Unido a `main` (`808956d9`) en una copia aparte, sin commit. Git lo une sin choques.

| Comprobación | Resultado |
|---|---|
| Tipos y `npm test` completo | Tipos correctos. Falla una prueba por un archivo de Codex (hallazgo 1); el resto pasa |
| `npm run mcp:test` | 355 de 355 |
| Navegador, a 1024 y 1280 px | Crear la nota, guardar el `.kura` y leerlo, exportar a 3MF e importarlo, y recuperar el borrador tras recargar: la nota vuelve idéntica, con saltos de línea, HTML como texto y emoji. Sin errores en la consola ni desborde |
| Crear la nota | No mueve piezas |
| 3MF con y sin nota | La geometría es idéntica byte a byte; cambian los datos de Kurra y el nombre de la placa en `model_settings.config` |
| Cambiar cama, renombrar, borrar la placa y deshacer | Conservan la nota |
| Borrar la nota | Sin historial, el archivo vuelve a la versión de antes |
| 256 placas con 500 caracteres chinos | 0,4 MB de datos de escena, con un tope de 4 MB |
| Recorridos existentes de placas | 142 recorridos de 11 archivos, todos pasan |

## Hallazgos

1. **Deja `npm test` en rojo.** `src/components/__tests__/plateNotePreview.test.tsx` no lleva la cabecera de autoría.
2. **Una app anterior dice «dañado» en vez de «versión más nueva».** `decodeProject` informa una versión interior desconocida como `invalid`. Comprobado con la versión siguiente a la que conoce: sin sobre responde `unsupported`; dentro del sobre comprimido, que es como se guarda siempre, responde `invalid`. Viene de `main` desde la versión 7 y contradice lo que dice el comentario del códec. El archivo no se pierde, pero el mensaje puede llevar a borrarlo. El arreglo sirve desde esta versión en adelante: el instalador del 10-dic seguirá diciendo «dañado» ante un proyecto con notas. No hay versiones publicadas en GitHub.
3. **MCP no ve la nota.** `list_plates` no la entrega, ni con la app ni sin ella.
4. **No hay recorrido de navegador** de las notas en la rama.
5. **Choca con Foco.** `codex/foco-08` y esta rama tocan `PlateStrip.tsx` y `HelpTooltipLayer.tsx`, y Git no los une solo. Si las notas entran primero, Codex actualiza Foco sobre `main` y resuelve el cruce en su rama.

## Qué se hace

Rama `feat/notas-de-placa` desde `main`, con el commit de Codex unido y las correcciones encima. La rama de Codex no se toca.

- Cabecera que falta.
- Versión interior mayor que la conocida: `unsupported`, con el mensaje que ya existe en los 6 idiomas. Una imagen dañada sigue siendo `invalid`.
- `list_plates` entrega `description` cuando la placa la tiene, por los dos caminos. Solo lectura: editarla por MCP queda para después.
- Un recorrido de navegador con crear, guardar, reabrir, 3MF y borrador.

## Criterios de aceptación

1. Sin notas, el `.kura` sale con la misma versión interior y los mismos bytes que en `main`.
2. Con una nota en la escena, en Deshacer o en Rehacer, se escribe la versión 8 y al abrirla todo vuelve idéntico, también desde el borrador de recuperación.
3. Los proyectos de las versiones 1 a 7 abren igual que hoy.
4. Un proyecto con una versión interior más nueva dice que necesita una versión compatible de Kurra, con y sin sobre. Uno dañado sigue diciendo que está dañado.
5. Crear, editar o borrar una nota es un solo paso de Deshacer y no mueve ninguna pieza.
6. El 3MF de la escena completa conserva las notas al volver a Kurra, y lo impreso es idéntico con y sin notas.
7. Una nota de tipo inválido o de más de 500 caracteres en un `.kura` se rechaza sin tocar la escena abierta. En un 3MF, la nota larga se recorta y la inválida no bloquea la importación de las piezas.
8. `list_plates` entrega la nota con la app y sin ella, y no cambia nada más de su respuesta.
9. Textos en 6 idiomas; `npm test`, `npm run mcp:test`, `npm run build` y los recorridos de placas en verde.

Se une a `main` con 85 o más en código y en funcional, sin bloqueos. Estimado: de 2 a 3 puntos de la semana.

## Fuera de alcance

Editar notas por MCP, mostrarlas en el laminador y el ajuste visual de la tira (carril de interfaz, lote 7). Un emoji justo en el carácter 500 puede quedar cortado en un signo suelto; no afecta al archivo.
