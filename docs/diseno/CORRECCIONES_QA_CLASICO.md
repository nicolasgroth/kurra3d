# Correcciones del QA de Clásico: placas, importación y uniones al dividir

Estado: **aprobado por el autor el 19-dic-2026** («Has ambos puntos», a la pregunta «¿Apruebas los lotes A y B de corrección, uno tras otro, o solo el A?»), con sus criterios y la unión a `main` si cada lote saca 85 o más en código y en funcional, sin bloqueos y con todo en verde. Escrito por el orquestador el 19-dic-2026 a partir del QA de la interfaz Clásica de la noche del 18-dic (registro en `docs/EVALUACIONES.md`; informe en `.eval-tmp/lote-7-qa/INFORME.md`, fuera de git). Son correcciones del lote 7 del [plan de cierre](../PLAN_CIERRE_24_DIC.md). Carril funcional. No agregan funciones: los dos lotes solo arreglan defectos confirmados.

Van en dos lotes, uno tras otro, cada uno en su propia sesión en Opus 5.5. Quedan fuera, porque cambian lo que el producto hace y esperan una respuesta del autor: la holgura de la clavija cuadrada (consulta 48), el OBJ con Z arriba (consulta 47) y que Alinear y Distribuir ignoren las piezas ocultas.

## Lote A. Placas e importación

Estado: **cerrado y unido a `main` el 19-dic-2026** (código 86, funcional 92 en la primera vuelta, sin bloqueos; registro en `docs/EVALUACIONES.md`). Único cambio fuera de lo escrito aquí: una línea en `src/store/slices/selectionSlice.ts`, dentro de `alignSelectedObjects`, para avisar cuando no cabe ninguna pieza; la autorizó el orquestador tras comprobar que la unión con `codex/foco-08` sigue sin choques.

### Qué se corrige

1. **Importar un modelo pesado sobre un proyecto con placas deja piezas sin placa.** Sobre 400 000 triángulos la importación entra por tandas. Las tandas intermedias reciben placa, pero el cierre las reemplaza por los objetos definitivos, sin placa. Esas piezas quedan fuera al exportar por placas. Medido: 3 STL de 218 000 triángulos con 2 placas dejan 2 de 3 sin placa; `llaveros` sobre placas existentes, 94 de 95. Está desde el 23-nov (`18c3414c`). Archivos: `src/store/importInsertion.ts`, `src/core/scene/plateAdopt.ts`, `src/store/storeContext.ts`.
   **Regla:** toda pieza importada termina en una placa, igual que cuando el modelo entra de una vez.
2. **Duplicar en Armado y volver a Imprimir deja la copia encima del original.** La copia hereda la pose de impresión del original (`copySceneObject` en `src/core/scene/sceneObjects.ts`; `layoutPoses.ts`).
   **Regla:** la copia recibe su propia pose de impresión, desplazada como cuando se duplica en Imprimir. Al volver a Imprimir, original y copia no se solapan. En Armado la copia queda donde hoy.
3. **«Distribuir en cama» pone piezas encima de una bloqueada.** Archivo: `src/core/operations/alignOperations.ts`.
   **Regla:** una pieza bloqueada de la misma placa no se mueve y cuenta como espacio ocupado. Lo que no quepa se queda donde estaba y se avisa con el mensaje que ya existe para la cama sin espacio.
4. **La nota de una placa puede quedar con un carácter partido.** Al cortar a 500 unidades por MCP o por código, un emoji en el borde queda a medias (`src/core/scene/plates.ts`). Por la interfaz no pasa.
   **Regla:** el corte cae siempre entre caracteres completos; el tope de 500 no cambia.

### Criterios de aceptación

1. Importar 3 STL de 218 000 triángulos en un proyecto con 2 placas deja 0 piezas sin placa.
2. `llaveros.3mf` importado sobre placas existentes: 0 de 95 sin placa, y las 95 salen al exportar por placas.
3. La importación sigue siendo un solo paso de deshacer, y la pausa más larga no sube más de 10 % respecto de `main` con 900 000 triángulos y con el modelo pelusa.
4. Duplicar en Armado y volver a Imprimir: las cajas de original y copia no se solapan. Vale también para un grupo y para una pieza dividida en partes.
5. Duplicar en Imprimir da el mismo resultado que en `main`.
6. Distribuir con una pieza bloqueada: 0 solapes con ella, la bloqueada no se mueve y lo que no cabe se avisa.
7. Distribuir sin piezas bloqueadas da el mismo resultado que en `main`.
8. Una nota de 500 unidades con un emoji en el borde no deja un carácter partido, y un `.kura` guardado con ella abre igual.
9. Los `test.fail` de estos cuatro defectos en `e2e/qa26-importar-exportar.spec.ts` y `e2e/qa26-placas.spec.ts` pasan como `test`.
10. `npm test`, `npm run mcp:test` y `npm run build` en verde; `README.md` y `CHANGELOG.md` al día.

### Pruebas afectadas

`src/store/__tests__/importInsertion.test.ts`, `importMainThreadWork.test.ts`, `importOpenMeshPlates.test.ts`, `importSharedInstances.test.ts`, `moveToPlateLlaveros.store.test.ts`, `plateArrange*.test.ts`, `plateHistoryImplicit.store.test.ts`, `mcpPlatesParity.test.ts`; `src/core/scene/__tests__/layoutPoses.test.ts` y `plateArrange*.test.ts`; `src/core/operations/__tests__/alignSpacing.test.ts`; `mcp-server/src/__tests__/plateTools.test.ts`; y los recorridos `e2e/qa26-placas.spec.ts`, `e2e/qa26-importar-exportar.spec.ts` y los de importar del lote 3.

### Costo estimado

2 puntos de la semana: un `dev-motor`, suites, `eval-codigo` y `eval-funcional`.

## Lote B. Uniones que faltan al dividir

Estado: **cerrado y unido a `main` el 19-dic-2026** (código 87, funcional 91 en la primera vuelta, sin bloqueos; registro en `docs/EVALUACIONES.md`). Causa confirmada por la sonda: la pieza que absorbe un fragmento chico pasa a ocupar también la celda del fragmento, y las uniones se buscaban solo desde la celda propia. No hubo que rediseñar las uniones. Único cambio fuera de `src/engine/split/`: en el inspector, la nota de firmeza de una unión ya no repite la misma frase (`SplitJointStrengthNotes.tsx`); la repetición rompía un recorrido.

### Qué se corrige

Al dividir, algunas partes que sí se tocan quedan sin unión registrada. Las partes salen en dos conjuntos sueltos y las instrucciones de armado dicen «Coloca A1b aparte: no tiene uniones con lo ya armado». Caso medido: caja de 90 × 40 × 40 mm, hueca con 2,2 mm de pared, girada 0,35 rad, en cama de 50 mm: 8 contactos de cara y solo 4 uniones. Faltan cuatro, de 100 a 201 mm². El volumen, el cierre de las partes y los colores salen bien.

La causa no está confirmada. La hipótesis es que la unión se pierde al fundir fragmentos chicos (`src/engine/split/`: `splitBodies.ts`, `splitJoints.ts`, `splitExecute.ts`).

**Regla:** todo contacto de cara entre dos partes, sobre el área mínima que ya usa el motor, queda registrado como unión; si no admite conector, queda «para pegar» con su aviso.

El lote parte con una sonda de la causa. Si corregirla exige rediseñar cómo se calculan las uniones, se detiene y vuelve al autor con un diseño.

### Criterios de aceptación

1. En la caja medida se registran los 8 contactos de 100 mm² o más.
2. En esa caja todas las partes quedan en un solo conjunto y ninguna instrucción dice «aparte».
3. Los casos que hoy salen bien conservan el mismo número de uniones (pruebas y capturas de `src/engine/split/__tests__/`), y ningún conector nuevo se solapa con otro ni atraviesa una pared.
4. Barrido de 6 giros y 2 espesores de pared: todo contacto sobre el área mínima tiene unión, o un aviso que lo explica.
5. El tiempo de dividir no sube más de 10 % en las pruebas de rendimiento del área.
6. El `test.fail` de este defecto en `e2e/qa26-dividir.spec.ts` pasa como `test`.
7. `npm test`, `npm run mcp:test` y `npm run build` en verde; `README.md` y `CHANGELOG.md` al día.

En los modelos que hoy sufren el defecto cambian los conectores y las instrucciones: es el resultado que la función ya promete.

### Costo estimado

2 a 3 puntos de la semana: un `dev-motor`, suites, `eval-codigo` y `eval-funcional`.

## Lote E. Drenaje, imprimibilidad en otras placas y consejo de encaje

Estado: **cerrado y unido a `main` el 19-dic-2026** (código 86, funcional 92 en la primera vuelta, sin bloqueos; registro en `docs/EVALUACIONES.md`). El MCP tenía el mismo defecto de imprimibilidad y se corrigió. Aprobado por el autor el 19-dic-2026 para lanzarlo el 20-dic («Sí, mañana», a la pregunta «¿Apruebas el lote E (los 4 fallos, 1,5 a 2 puntos) para lanzarlo mañana?»). **Criterios aprobados por el autor el 19-dic-2026** («Sí, aprobados», a la pregunta «¿Das el visto bueno a los 9 criterios del lote E?»). Sale de la segunda parte del QA de Clásico (19-dic, informe en `.eval-tmp/lote-7-qa2/INFORME.md`, fuera de git; registro en `docs/EVALUACIONES.md`). Corrige cuatro defectos, sin funciones nuevas. Carril funcional.

### Qué se corrige

1. **El orificio de drenaje sale por una esquina.** Al ahuecar un cubo de 40 mm con los valores por defecto, el orificio se centra en una esquina del hueco y corta dos paredes. El punto más bajo del hueco se toma de un vértice, y en un piso plano ese vértice es una esquina (`src/engine/hollow.ts`).
2. **En una pieza girada, el drenaje no queda hacia la cama.** Con la pieza girada 180°, el orificio queda en la cara de arriba: se usa el eje de la pieza y no el del mundo.
3. **Imprimibilidad dice «Excede cama» en cualquier placa que no sea la primera.** Se compara la posición absoluta con una cama centrada en el origen, y no se usa la cama propia de la placa (`src/store/slices/geometrySlice.ts`, `src/engine/printability.ts`; ya existe `plateFrameFor` en `src/core/scene/plateFrame.ts`). `mcp-server/src/headlessPrintability.ts` parece seguir el mismo camino: leído, no probado.
4. **Comprobar encaje aconseja mover una pieza encerrada.** Con holgura pareja por todos lados dice además «sepáralas 0,05 mm», lo que quita holgura del otro lado (`src/engine/fitCheck/runFitCheck.ts`; la regla está escrita en `fitRecommendations.ts`).

**Reglas:** el orificio de drenaje va centrado en la zona más baja del hueco y sale hacia la cama según el giro que la pieza tiene en Imprimir; la imprimibilidad se mide contra la placa y la cama de la pieza; a una pieza encerrada solo se le aconseja agrandar el hueco.

### Criterios de aceptación

1. Cubo de 40 mm ahuecado con los valores por defecto: orificio redondo en el piso, las cuatro caras laterales enteras (1 600 ± 0,5 mm²) y volumen quitado igual a π·r²·pared, con 5 % de margen.
2. Pieza girada 90° y 180°: el orificio sale por la cara que mira a la cama. Con un giro inclinado de 30° sale por la zona más baja y vertical respecto de la cama.
3. Lo que hoy sale bien no cambia: una esfera sigue drenando por el polo y una pieza con varios huecos lleva un orificio por hueco. La malla queda cerrada y es un solo paso de Deshacer.
4. Ahuecar por MCP y por receta da el mismo resultado que en la app.
5. Un cubo centrado en la placa 2, y otro en una placa con cama propia, dan 100/100 sin «Excede cama». Una pieza que sí se sale de su cama lo sigue marcando. En la primera placa nada cambia.
6. Imprimibilidad por MCP: primero una prueba que muestre si tiene el defecto; si lo tiene, se corrige igual y la prueba queda; `docs/MCP.md` se actualiza si cambia lo que devuelve.
7. Pieza centrada en una cavidad cerrada y eje centrado en su agujero, con holgura pareja: el único consejo es agrandar el hueco. Los casos con contacto o solape dan lo mismo que hoy.
8. Los cuatro `test.fail` de `e2e/qa27-*.spec.ts` pasan como `test`.
9. `npm test`, `npm run mcp:test` y `npm run build` en verde; `CHANGELOG.md` al día.

### Cruces con Foco y costo

`codex/foco-08` (`b9f8e04d`) toca `src/components/inspector/HollowPanel.tsx` y `PrintCheckPanel.tsx`: este lote **no los toca**, ni los archivos reservados que se nombran más abajo. Si un arreglo los necesitara, se detiene y avisa. Se compara con la punta de Foco antes de lanzar y al cerrar.

Costo estimado: 1,5 a 2 puntos de la semana (un `dev-motor`, suites, `eval-codigo` y `eval-funcional`).

## Lote G. Medir: volumen de partes que se cruzan y comparten una cara

Estado: **cerrado y unido a `main` la noche del 19-dic-2026** (código 86, funcional 88, una ronda de corrección, sin bloqueos; registro en `docs/EVALUACIONES.md`). **Decidido por el orquestador la noche del 19-dic-2026**, con el encargo del autor de esa noche («organízate para cerrar la mayor cantidad de temas posibles»). El autor no aprobó estos criterios uno por uno: quedan en «Decididas sin el autor» de `docs/DECISIONES.md` para que los revise. Sale del fallo menor m2 del QA de Clásico (18-dic, `.eval-tmp/lote-7-qa/INFORME.md`). Corrige un defecto, sin funciones nuevas ni cambio de comportamiento. Carril funcional. Va después del lote E.

### Qué se corrige

Tres partes que se cruzan, con dos que además comparten una cara exacta: Medir muestra la suma (192 000 mm³) sin nota; el volumen real es 128 000. Sin la cara en común sale bien (144 000). El cálculo está en `src/engine/measure/realVolume.ts` (lote 5, [VOLUMEN_REAL_INSPECTOR.md](VOLUMEN_REAL_INSPECTOR.md)).

**Regla:** nunca se muestra la suma a secas cuando las partes se cruzan. O sale el volumen de la unión, o sale la nota de «aproximado».

### Criterios de aceptación

1. Tres cubos de 40 mm que se cruzan, dos de ellos con una cara exacta en común: Medir y el inspector muestran 128 000 mm³ ± 0,1 %.
2. Si la unión no se puede calcular, se muestra la nota de volumen aproximado, nunca la suma sin aviso. Hay una prueba que fuerza ese camino.
3. Lo que hoy sale bien no cambia: los tres cubos sin cara en común dan 144 000; los dos cubos del lote 5 dan 1 640; partes que solo se tocan no dicen «se cruzan».
4. Por MCP, la medición del mismo caso da lo mismo que en la app.
5. El `test.fail` de `e2e/qa26-patron-color-medir.spec.ts` («tres cubos que se cruzan…») pasa como `test`.
6. El costo no empeora: los casos de rendimiento del lote 5 siguen dentro de sus topes.
7. `npm test`, `npm run mcp:test` y `npm run build` en verde; `CHANGELOG.md` al día.

Fuera de este lote: la holgura de la clavija cuadrada (consulta 48), porque cambia la geometría que se imprime y espera al autor.

Cruces con Foco: `codex/foco-08` no toca `src/engine`. Costo estimado: 1 punto de la semana.

## Cruces con Foco

Comparado el 19-dic con `codex/foco-08` en `b9f8e04d`: la rama no toca ninguno de los archivos nombrados arriba ni `src/engine`. Para no crear cruces, estos lotes **no tocan** `src/store/modelIoActions.ts`, `modelImportBatch.ts`, `slices/ioSlice.ts`, `slices/selectionSlice.ts`, `historyLabels.ts`, `keyboardShortcuts.ts` ni `storeTypes.ts`. Si un arreglo los necesitara, el lote se detiene y avisa. Se vuelve a comparar con la punta de Foco antes de lanzar cada uno.

## Cierre

Cada lote se une a `main` solo con 85 o más en `eval-codigo` y en `eval-funcional`, sin bloqueos y con todo en verde. Tope de 2 rondas de corrección.

## Lote H. Teclado en Clásico y valores iniciales

**Aprobado por el autor el 20-dic** con las dos elecciones recomendadas (criterios 1 y 3) y con los criterios 8 y 9, que salen de dos dudas del QA que también aprobó. Carril de interfaz, un patrón («Escape y foco») aplicado a todos los paneles. Corrige los cuatro defectos menores del QA de teclado (`e2e/qa28-*`, detalle en `docs/EVALUACIONES.md`). No toca el motor. Parte desde `main` con Foco ya unido. Costo estimado: 1 a 1,5 puntos.

Criterios:

1. **Escape desde un campo numérico** (Ahuecar, Dividir, Comprobar imprimibilidad, Patrón, Proyectar texto): el primer Escape devuelve el valor que tenía el campo y el foco **se queda en el campo**; el segundo cierra el panel y el foco vuelve a Acciones. El foco nunca queda en el cuerpo de la página.
2. **Simplificar** se comporta igual que el resto: hoy Escape desde «Arista objetivo (mm)» no hace nada.
3. **Crear cubo de ejemplo con Enter:** el foco pasa a la fila de la pieza creada en el árbol de escena.
4. **Separador «Ancho del panel»:** a 1024 px el botón «Colapsar inspector derecho» no tapa su centro; los dos se pueden usar con el puntero y con teclado.
5. **Historial con varias acciones (QA28-5):** se aísla la condición; si es un defecto, se corrige con su prueba; si no se reproduce, se quita el `fixme` y se anota.
6. Los `test.fail` de `e2e/qa28-teclado-paneles.spec.ts` y `e2e/qa28-teclado-orden.spec.ts` pasan a `test`; los cuatro archivos `qa28-*` dan lo mismo dos veces seguidas.
7. No cambia nada con el puntero: los recorridos existentes de esos paneles siguen en verde, **en Clásico y en Foco** (los paneles son compartidos). Suites y build en verde, `CHANGELOG.md` al día.
8. **Cortador desde imagen** abre con base 2 mm y relieve 12 mm (14 mm de alto), los valores que ya usa el motor para el cortador; la litofanía conserva los suyos (1,2 + 3,2). Cambiar de un modo al otro no arrastra los valores del anterior si la persona no los tocó.
9. **Simplificar «Por tolerancia»** deja de abrir en 0,01 mm. El lote mide con los modelos de `.eval-tmp/modelos` (solo lectura) y con esferas cuánto reducen 0,02, 0,05 y 0,1 mm, y deja como valor inicial el menor de los tres que reduce triángulos en la mayoría de los casos; el número y la tabla de mediciones se anotan en `docs/DECISIONES.md` para el autor. Si el comando o la herramienta MCP tienen su propio valor por defecto, quedan con el mismo, y `docs/MCP.md` lo dice.

Cruce con Foco: `HollowPanel.tsx` y `PrintCheckPanel.tsx` también los tocó Foco; se trabaja sobre lo ya unido y se corren los recorridos `e2e/foco-*` y `e2e/qa-foco-clasico.spec.ts` al cerrar.

## Lote I. Motor: OBJ con Z arriba, clavija cuadrada y porcentaje de la segmentación

**Decisiones del autor del 20-dic** (consultas 47 y 48 y la tercera duda del QA); los criterios los escribió el orquestador a partir de las opciones que eligió. Carril funcional. Costo estimado: 1,5 a 2 puntos.

### Qué se corrige

- **OBJ (consulta 47).** El STL, el PLY y el 3MF salen con Z arriba, como los espera un laminador; el OBJ sale con Y arriba (`src/engine/io/obj.ts`, la cabecera dice `Y-up`) y llega acostado.
- **Clavija cuadrada (consulta 48).** Al dividir con clavija cuadrada y 0,5 mm de tolerancia, la holgura medida es de 0,42 mm; la cilíndrica da lo pedido. El recorrido que lo mide es el `test.fail` de `e2e/qa26-dividir.spec.ts:174`.
- **Segmentación.** El porcentaje de cada parte cuenta triángulos (`src/engine/segmentation/labeling.ts:145`): dos cubos de 20 y 10 mm salen 50 % y 50 %.

### Criterios de aceptación

1. **Exportar OBJ** escribe Z arriba con la misma conversión que el STL (`(x, y, z) → (x, −z, y)`), también las normales; la cabecera dice `Z-up`. La caja de un OBJ y la de un STL exportados de la misma escena coinciden. Vale para la app, los comandos y el servidor MCP.
2. **Ida y vuelta.** Un OBJ exportado por Kurra con Z arriba vuelve a abrirse en la misma posición y orientación, con sus colores. La lectura reconoce nuestros archivos por la cabecera.
3. **OBJ de otros programas y OBJ de Kurra anteriores** (cabecera `Y-up` o sin cabecera) se siguen leyendo como hoy, sin cambio.
4. `docs/MCP.md`, la guía de exportar y el `CHANGELOG.md` dicen que el OBJ sale con Z arriba. Queda una muestra en `.eval-tmp/lote-i/` (un OBJ y el STL de la misma pieza) para que el autor la abra en su laminador.
5. **Clavija cuadrada:** con tolerancia `t`, la holgura medida entre macho y hembra es `t` ± 0,02 mm por lado, para 0,2, 0,3 y 0,5 mm, igual que la cilíndrica. El `test.fail` de `e2e/qa26-dividir.spec.ts` pasa a `test`. La cilíndrica y el tarugo no cambian (misma malla que antes para los mismos parámetros).
6. **Segmentación:** el porcentaje de cada parte se mide por volumen cuando todas las partes detectadas son cuerpos cerrados (dos cubos de 20 y 10 mm: 88,9 % y 11,1 %). Si alguna no es cerrada, todas se miden por área de superficie, nunca por triángulos. Los porcentajes suman 100 (± el redondeo). El resultado no cambia al subdividir la malla. La misma cifra sale en la app y en la herramienta MCP, y el conteo de triángulos sigue disponible como dato aparte.
7. Nada más cambia: importar y exportar STL, PLY, 3MF y GLB dan lo mismo que antes; Dividir sin clavija cuadrada también.
8. `npm test`, `npm run mcp:test` y `npm run build` en verde; los recorridos de exportar, dividir y segmentación en verde, en Clásico y en Foco.

Para revisar con el autor al cierre: en el criterio 3, un OBJ de otro programa que venga con Z arriba seguirá llegando acostado (hoy pasa igual); en el criterio 6, la regla de área cuando una parte no es cerrada es del orquestador.
