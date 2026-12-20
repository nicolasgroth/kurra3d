# Volumen real cuando las partes de un modelo se cruzan

Estado: **cerrado y unido a `main` el 17-dic-2026** (código 87, funcional 90, con una ronda de corrección). Aprobado por el autor el 17-dic-2026 («Sí, apruebo el lote 5»), con sus 9 criterios y la unión a `main` si saca 85 o más en código y funcional, sin bloqueos y con todo en verde. Parte después del lote 1. Lote 5 del [plan de cierre](../PLAN_CIERRE_24_DIC.md); consulta 39, de la que el autor tomó este punto. Carril funcional, rama `fix/volumen-real`. Sigue a [VOLUMEN_CASCARAS_CRUZADAS.md](VOLUMEN_CASCARAS_CRUZADAS.md), que ya lo resolvió para Dividir.

## El problema

Si un modelo tiene dos partes cerradas que se meten una en la otra sin estar unidas, la app suma el volumen de cada una y cuenta dos veces lo que comparten. Dos cubos de 10 mm cruzados informan 2 000 mm³ y ocupan 1 640 (revisión de Codex del 15-dic). La pieza se imprime bien: lo que está mal es el número, y sale sin aviso.

Pasa en tres lugares:

1. **El inspector, la herramienta Medir y la medición por MCP** muestran la suma.
2. **Separar cuerpos** entrega cada parte con su volumen correcto, pero nadie avisa que las partes ocupan el mismo lugar.
3. **Separar por color**, lo mismo.

## Qué se propone

1. **Volumen real en el inspector, en Medir y por MCP.** Si el modelo tiene dos o más partes que se cruzan, se calcula el volumen de la unión, con la misma comprobación y los mismos topes que ya usa Dividir (`splitShellUnion.ts`). Corre en el Worker, solo para la pieza que se está mirando o midiendo, y se recuerda por malla. Mientras calcula se ve la suma, marcada como aproximada.
2. **Una línea que lo explica:** «Las partes de este modelo se cruzan; sumadas por separado darían 2 000 mm³». Si el modelo pasa el tope o la unión falla: «Volumen aproximado: las partes de este modelo se cruzan».
3. **Separar cuerpos y separar por color avisan y no cambian lo que entregan:** «2 partes se cruzan: juntas suman 360 mm³ más que el modelo». Unirlas las fundiría en una sola pieza, justo lo contrario de separar.

Un modelo de una sola parte, o con partes que ni se tocan, sale igual que hoy y sin cálculo extra. El dato guardado en el proyecto no cambia, así que el archivo `.kura` tampoco.

## Criterios de aceptación (fijos)

1. Dos cubos de 10 mm cruzados (desplazados 5, 1 y 2 mm) informan 1 640 mm³ en el inspector, en Medir y por MCP, con la línea que lo explica.
2. Dos esferas cruzadas, tres partes en cadena y dos esferas huecas cruzadas dan el volumen de la unión, calculado en la prueba con Manifold y sin usar el código del lote (diferencia relativa 0,000001). Una cavidad nunca se rellena.
3. Con la pieza escalada, girada o en espejo, el volumen es el correcto.
4. Una parte sola, varias separadas, una ahuecada y una malla abierta muestran lo mismo que en `main`, sin línea nueva.
5. Sobre el tope o si la unión falla, se ve la suma y el texto «Volumen aproximado». Nunca queda calculando sin fin, y cambiar de pieza descarta el resultado anterior.
6. La pantalla no se detiene: con un modelo de 2 millones de triángulos y partes que se cruzan, ninguna pausa pasa de 50 ms por este cálculo.
7. Separar cuerpos y separar por color entregan las mismas piezas que en `main` y avisan solo si hay cruce. Lo mismo por MCP.
8. Textos en los 6 idiomas; las comparaciones internas que hoy usan la suma (instrucciones de armado, vínculos entre partes) no cambian.
9. Suites completas, un recorrido nuevo con los dos cubos y `flujo-principal`, en verde.

## Decisiones al implementar

- **Tope con cajas que se tocan (decisión del orquestador, confirmada por el autor el 17-dic. Pregunta del orquestador: las partes tan cerca que podrían tocarse dirán «Volumen aproximado: las partes de este modelo podrían cruzarse», y si están claramente separadas no sale nada. Respuesta del autor: «Me parece bien, sigue con el lote 5»).** Sobre el tope no se sabe si las partes se cruzan, y los criterios 4 y 5 chocaban en un caso borde. Si ninguna caja toca otra, no sale línea aunque el modelo pase el tope (igual que Dividir). Si se tocan y el modelo pasa el tope: «Volumen aproximado: las partes de este modelo podrían cruzarse». Si la unión falla, va el texto de arriba.
- **Partes que solo se tocan (de la sesión de lote).** El cruce cuenta solo si la suma menos la unión supera `max(0,001 mm³, 0,00001 × suma)`. Sin ese umbral, Saitama y el AT-AT, que tienen partes que solo se tocan, mostraban «se cruzan» con dos cifras iguales (diferencias de 0,001 a 0,009 mm³). Dividir no cambia.
- **Marca «aproximado» (de la sesión de lote).** Mientras calcula, la marca aparece a los 300 ms, para que una pieza que vuelve sin cruce no parpadee.
- **El Worker (de la sesión de lote).** Un cálculo que nadie mira se saca de la cola, o se cancela si es la única tarea; si hay otra tarea en el Worker, se deja terminar para no reiniciarlo. Un fallo no se recuerda: el pedido siguiente reintenta.
- **Partes que comparten solo un punto (19-dic-2026, de la sesión del lote G).** Un modelo cerrado de una sola parte con más de 100 000 triángulos no gasta cálculo. La cuenta de partes que lo decide es por vértices, así que dos partes que se cruzan y comparten un solo punto cuentan como una y la app muestra la suma sin línea; hasta 100 000 triángulos, y por MCP sin la app, sale la unión.
- **Partes soldadas por una cara o una arista (19-dic-2026, de la sesión del lote G).** Se separan por aristas antes de comprobar el cruce. Si comprobarlo se estima en más de unos 10 s (`WELDED_CHECK_LIMIT`), o si dos partes superpuestas no se pueden separar, sale «podrían cruzarse». Por ese tope, una malla soldada de más de unos 2,1 millones de triángulos con algún par de cajas que se cruza sale siempre aproximada. Una malla cerrada no tiene este tope, solo los de Dividir.
- **Huecos que se superponen (límite conocido, anterior al lote G).** Si los huecos de dos partes se superponen, los dos pueden quedar asignados a la misma, la otra cuenta como maciza y el volumen sale mayor que el real. Si la unión supera a la suma, sale «Volumen aproximado»; si no, el número sale sin aviso. El criterio 2 («Una cavidad nunca se rellena») no se cumple en ese caso. La causa está en `meshCavities.ts`, que comparte Dividir.

## Fuera del lote

- Una sola parte que se cruza a sí misma, frecuente en bustos de terceros: exige otro cálculo, más caro. Queda como hoy y se anota en el anexo.
- Superficie y estimaciones de material.

## Costo e impacto

- **Costo:** de 2 a 4 puntos de la semana, en vez de los 6 del plan, porque la unión ya existe y está probada. Lleva evaluación de código y funcional.
- **Archivos:** `splitShellUnion.ts` (para compartir la comprobación), una tarea nueva del Worker, `GeometrySection.tsx`, `objectMeasure.ts`, `measureOperations.ts`, `MeasurePanel.tsx`, `measureTools.ts`, `partsSlice.ts`, `colorSplitSolid.ts` y los idiomas.
- **Codex:** al 17-dic `codex/foco-05` no cambia esos componentes, pero `codex/foco-04` tiene cambios sin guardar en los archivos de idiomas. Se revisa al partir.
- **Tiempo del cálculo**, medido el 12-dic en Dividir: 0,3 s con 95 mil triángulos y 4,3 s con 1,9 millones, en segundo plano.
- **Riesgo:** mostrar un número y cambiarlo segundos después. Por eso el primero va marcado como aproximado.
