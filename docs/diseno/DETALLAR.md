# Diseño: Detallar

Estado: **aprobado por el autor el 5-dic-2026** con las cuatro opciones recomendadas de la sección 8 (1a, 2a, 3a y 4a). Desarrolla el punto «Detallar» de la sección 6 de `CARRILES_MODULOS_Y_DIVIDIR.md`. Carril funcional. El lote 1 está en `main` desde el 6-dic (funcional 90, código 86); el lote 2 parte cuando se acuerde el plan del día.

**Lo que el lote 1 programó distinto de este diseño** (detalle y decisiones pendientes en la consulta 12 de `docs/CONSULTAS_PROYECTO.md`): la región que se infla (sección 4, paso 4) no se protege repitiendo las tangentes con una lista propia de aristas, porque en modelos reales no convergía; sus caras vuelven a la posición original y el resto se detalla, sin repetir. Hay un aviso nuevo, `DETAIL_TOPOLOGY_CHANGED`, que no aplica nada si cambiarían los cuerpos o los agujeros. La tolerancia de coplanaridad quedó fija en 1e-4 mm.

## 1. Qué promete y qué no

**Promete:** redondear el facetado de una malla gruesa. Agrega triángulos solo donde la superficie curva y los pone sobre una superficie lisa que pasa por los vértices originales. Las aristas vivas (ángulo sobre un umbral) y las caras planas quedan como están. Entrega siempre un informe: triángulos antes y después, cuánto se movió la superficie (medido, en mm), cambio de volumen y de medidas, aristas protegidas y regiones que no se tocaron.

**No promete, y lo dice** en el panel, en la respuesta del comando y en la descripción de la herramienta: «Detallar no crea detalle nuevo: redondea lo que el modelo ya trae facetado». No recupera relieve, textura ni lo que se perdió al simplificar o escanear. No distingue un cilindro de 8 lados de un prisma de 8 lados hecho a propósito: decide el ángulo que elige la persona.

Fuera: quitar ruido (eso es Suavizar), subdividir parejo para pintar o texturizar (eso es Refinar), reparar mallas, limitarlo a una zona pintada, cualquier ayuda con IA, la guía con capturas.

## 2. Qué ya existe y qué falta

| Pieza | Dónde | Qué hace hoy |
|---|---|---|
| Refinar | `src/engine/refine.ts` (`refineMeshDetailed`), `refineObject` en `src/core/operations/meshOperations.ts`, comando `refine_mesh` (`src/store/commandBus.ts:347`), `kura_refine_mesh` (`mcp-server/src/tools.ts:895`), panel `src/components/inspector/MeshRefinePanel.tsx` | Subdivide parejo por largo de arista (`refineToLength`) y, con la casilla, suaviza con `smoothOut` a 52,5° fijos. Tope de 120 mil triángulos. Si las medidas cambian más de 0,1 mm o el volumen sale de −8 % a +12 %, descarta todo el suavizado. Devuelve solo las medidas del objeto, sin informe |
| Suavizar | `src/engine/smooth/`, `smooth_mesh`, `kura_smooth_mesh` | Taubin sin cambiar la topología; protege aristas vivas (40°) y bordes; ante daño protege solo esa zona; no aplica si el volumen cambia más de 5 %. Su diseño ya dice que una malla gruesa necesita refinarse antes (`docs/diseno/SUAVIZAR.md:88`) |
| Medir desvío entre dos mallas | `src/engine/simplify/simplifyDeviation.ts` (`maxDistanceTo`, con `three-mesh-bvh`), agujeros y cuerpos en `simplifyGenus.ts` | Lo usa Simplificar para su informe; sirve igual para Detallar |
| Protección de memoria | `runGuardedEngineOperation` en `src/engine/manifoldLifecycle.ts`; envuelve toda tarea del motor (`src/core/operations/engineTasks.ts:221`) y todo manejador sin la app (`mcp-server/src/toolDispatch.ts:118`) | `ENGINE_OUT_OF_MEMORY`: descarta la operación, escena intacta |
| Módulos | Manifiesto en `src/core/modules/<id>/manifest.ts` (ejemplo con acción, panel, comando y herramienta: `fitCheck`), comportamiento en `src/store/modules/<id>/` (`moduleBehaviorTypes.ts`), herramienta en `mcp-server/src/modules/` | El molde para `kura.detail` |

**Falta:** la subdivisión que sigue la curvatura (`refineToTolerance` de Manifold no se usa en el código del producto), el ángulo de arista viva elegible y medido en mm reales, una guarda que proteja solo la región que se infla, un tope de triángulos que no dependa de una fórmula, el informe, la vista previa sin aplicar, y el módulo con su comando, herramienta y panel.

## 3. Lo que se midió

Sondas temporales en Node contra `manifold-3d` 3.5.5 (la instalada), sin versionar. `smoothOut(40°)` más `refineToTolerance(0,02 mm)`, medidas en mm:

| Figura | Triángulos | Distancia a la forma exacta | Volumen contra el exacto | Medidas |
|---|---|---|---|---|
| Esfera r 20, 24×12 | 528 → 5 424 | 0,30 → 0,04 | −2,8 % → −0,3 % | iguales |
| Esfera r 20, 48×24 | 2 208 → 7 488 | 0,08 → 0,02 | −0,7 % → −0,2 % | iguales |
| Toro 20/8, 32×16 | 1 024 → 6 720 | 0,25 → 0,03 | −3,2 % → −0,3 % | iguales |
| Cilindro r 20, 32 lados | 124 → 1 028 | manto sobre el radio | −0,64 % → −0,07 % | iguales, tapas planas |
| Cubo 30; placa 30×30×2 | 12 → 12 | — | sin cambio | iguales |
| Caja con cilindro encima y agujero | 176 → 2 248 | — | +0,12 % | iguales, 1 agujero |
| Prisma de 8 lados (45°) | 28 → 28 | — | sin cambio | con 52,5° pasa a cilindro, +10,9 % |
| **Caja 30 con chaflán a 45°** | 44 → 4 764 | **se infla** | **+3,8 %** | **30 → 33,9** (con 52,5°: 38,3 y +49 %; con 30°: intacta) |

1. **Las tangentes de Manifold quitan el facetado; encadenar lo que existe, no.** Con la misma densidad (13,6 mil triángulos), subdividir en plano y pasar Taubin deja la esfera a 0,33 mm tras 10 pasadas y a 0,22 tras 100; las tangentes la dejan a 0,014 mm.
2. **Hay que acotar el inflado.** La caja con chaflán se abomba aunque sus caras son planas. La causa probable, según la documentación de Manifold y sin demostrar aquí: donde se juntan exactamente dos aristas vivas en un vértice, sus tangentes se alinean y la arista sigue como curva. `Manifold.smooth(malla, aristas)` acepta una lista propia de aristas vivas: con todas las de 30° o más, esa caja queda intacta.
3. **La tolerancia es aproximada:** pedir 0,05 dio 0,078 en la esfera gruesa. El informe mide el resultado; no repite lo pedido.
4. **Costo:** 1,7 s y unos 340 MB del proceso por cada millón de triángulos de salida (0,76 M: 322 MB; 2,4 M: 878 MB; 5,7 M: 2 024 MB y 10 s). Bajar la tolerancia 2,5 veces multiplica los triángulos entre 1,9 y 3,4.
5. Con `refineToLength` las caras del cubo se hunden (volumen 0,83; es lo que hoy corrige `splitSmallSharpFlatFaces`); con `refineToTolerance` cubo y placa quedan intactos.

## 4. Algoritmo propuesto

| Camino | A favor | En contra |
|---|---|---|
| **Tangentes de Manifold y subdivisión por tolerancia** (recomendado). `manifold-3d` 3.5.5, Apache-2.0, ya instalada | Quita el facetado; los vértices originales no se mueven; triángulos solo donde hay curva; el resultado es un sólido válido | Exige malla cerrada; infla bordes en ángulo, así que necesita la guarda |
| Subdividir en plano y suavizar con Taubin (lo que existe, encadenado) | Sin motor nuevo; sirve en mallas abiertas | No quita el facetado (hallazgo 1), encoge y reparte triángulos parejo |
| Subdivisión Loop con `three-subdivide` 1.1.5 (MIT, no instalada; no se probó) | Algoritmo conocido | Mueve los vértices originales y encoge la pieza; dependencia nueva; la verificación de sólido habría que agregarla igual |
| Subdivisión interpolante propia | Control total | Escribir y validar lo que Manifold ya trae |

Pasos, en `src/engine/detail/` (nuevo, puro):

1. **Entrada.** Sólido de Manifold con la escala del objeto aplicada (mm reales), conservando los colores por cara con el registro que ya usa Refinar. Si Manifold no acepta la malla: `MESH_INVALID`.
2. **Tangentes.** `smoothOut(sharpAngleDeg, 0)`: las aristas con ángulo mayor quedan vivas y las caras planas, planas.
3. **Subdivisión con tope.** `refineToTolerance` en escalera: parte con 8 veces la tolerancia pedida y la baja a la mitad en cada paso. No lanza un paso cuya estimación (3 veces los triángulos del anterior) pase `maxTriangles`, y descarta el que igual salga sobre el tope; se queda con el último que cupo y avisa `DETAIL_BUDGET_REACHED` con la tolerancia que logró.
4. **Guarda contra el inflado.** Mide la distancia de la malla nueva a la original (`maxDistanceTo`). Cada triángulo original admite la flecha que su facetado explica: alto por ángulo dividido por 8 en sus aristas lisas, con margen; cero si todas sus aristas son vivas. Lo que la pase (o pase `maxDeviationMm`, si se dio) se protege: se repite con las aristas de esa región como vivas (`Manifold.smooth` con lista propia), la región queda como estaba y se avisa `DETAIL_REGION_PROTECTED`. Dos repeticiones como máximo; si sigue inflada, no se aplica nada y da `DETAIL_OVERSHOOT`. La fórmula exacta la fija quien lo programe; mandan los criterios de la sección 7.
5. **Verificación.** Sólido sin error, los mismos cuerpos y agujeros. Sobre 5 % de cambio de volumen avisa `DETAIL_VOLUME_CHANGED`, sin bloquear (un cilindro de 12 lados gana 4,7 % al redondearse).
6. **Informe**, también con `dryRun`. Si nada cambió: `applied: false`, `DETAIL_NO_CHANGE` y ningún paso de historial.

## 5. Límites y cómo se acota

- **Triángulos:** `maxTriangles` de salida, 300 mil por defecto y 1 millón como máximo. Son los umbrales en que la app ya avisa «malla pesada» y «muy pesada» (`OPERATION_DEFAULTS.heavyMesh`, `src/engine/operationLimits.ts`): por defecto Detallar nunca deja una malla que la app después pide simplificar. Una entrada que ya pasa el tope sale sin cambio.
- **Memoria:** 1 millón de triángulos son unos 340 MB; por defecto, unos 100 MB. La escalera va de grueso a fino, así que la reserva grande ocurre solo en el último paso y ya estimada. El 3-dic el Worker se cayó dentro de `Manifold.refine` al no poder crecer la memoria: Detallar corre como tarea del motor y hereda `ENGINE_OUT_OF_MEMORY` (escena e historial intactos, la operación siguiente funciona).
- **Tiempo:** menos de 2 s de subdivisión por millón, más la medición del desvío. Corre en el Worker, cancelable y con avance por paso.
- **Malla:** cerrada y aceptada por Manifold; si no, «Reparar malla» primero. Una malla ya fina no cambia (la esfera de 48×24 con 0,05 mm queda igual) y lo dice.

## 6. Módulo, comando, herramienta y panel

Módulo `kura.detail`, experimental y apagado por defecto, con manifiesto en `src/core/modules/detail/`. Aporta la acción «Detallar» en el grupo `mesh` del menú Acciones (junto a Simplificar), con panel de objeto.

| Comando | Herramienta | Acceso | Parámetros | Devuelve |
|---|---|---|---|---|
| `detail_mesh` | `kura_detail_mesh` | escritura; con `dryRun` no toca la escena | `objectId`; `toleranceMm` (0,005 a 1; 0,02); `sharpAngleDeg` (1 a 180; 40, igual que Suavizar); `maxTriangles` (1 000 a 1 000 000; 300 000); `maxDeviationMm` (opcional, 0,01 a 10); `dryRun` | `applied`, triángulos antes y después, tolerancia pedida y lograda, `maxDeviationMm` medido, volumen antes y después y su cambio en %, cambio de medidas por eje, aristas protegidas, regiones protegidas, avisos y el texto fijo de la sección 1 |

Funciona con la app por el puente y sin la app (`headlessEngine`). Rangos en `OPERATION_RANGES.detail`; esquema compartido en `src/core/bus/detailSchema.ts`; operación `detailObject` y tarea `detail` del motor; comportamiento en `src/store/modules/detail/`; herramienta en `mcp-server/src/modules/detailTools.ts`. Un solo paso de deshacer.

**Panel básico** (`src/components/modules/detail/`): el texto fijo; tolerancia, ángulo de aristas protegidas y tope de triángulos; «Calcular» (muestra el informe sin aplicar) y «Aplicar»; el informe y los avisos en texto. Sin pulido: foco, teclado y disposición van al carril de interfaz.

## 7. Lotes

Uno a la vez, cada uno por su rama y con `main` funcionando al cerrar. Cierran con `eval-funcional` contra su lista y `eval-codigo` sobre su diff, mínimo 85 en ambos. Sin guía ni capturas (el tablero anota «guía pendiente»).

### Lote 1: motor, comando y herramienta

`dev-motor`, 60 min (tope 120), **4 a 5 puntos**; dos evaluadores, **2 puntos**. Figuras armadas dentro de la prueba, las de la sección 3; valores por defecto salvo que se indique.

1. Esfera 24×12: queda a 0,05 mm o menos del radio exacto y su volumen a menos de 0,5 % del exacto; ningún vértice original se mueve (1e-4 mm).
2. Cilindro: el manto a 0,03 mm o menos del radio; las tapas siguen planas; alto y diámetro iguales (1e-4 mm); volumen a menos de 0,2 % del exacto.
3. Toro y caja con cilindro y agujero: sólido sin error, los mismos cuerpos y agujeros, caja envolvente igual (1e-4 mm).
4. Nada que detallar: cubo, placa y prisma de 8 lados dan `applied: false`, `DETAIL_NO_CHANGE` y la escena sin paso de historial. Con `sharpAngleDeg` 50, el prisma se redondea (volumen +10 % ± 1): el ángulo decide.
5. Guarda: la caja con chaflán queda con medidas y volumen iguales (1e-6 relativo) y `DETAIL_REGION_PROTECTED`. En un objeto con dos cuerpos, esa caja y la esfera, la esfera cumple el criterio 1 y la caja queda igual.
6. Tope: la esfera con `maxTriangles` 2 000 entrega 2 000 triángulos o menos y `DETAIL_BUDGET_REACHED` con la tolerancia lograda; una entrada sobre el tope sale sin cambio.
7. Informe: el `maxDeviationMm` de la esfera coincide con su distancia real a las caras originales (0,33 ± 0,05 mm; el punto más lejano es el centro de cada cara); `dryRun` devuelve el mismo informe y `get_scene_state` queda idéntico; la respuesta y la descripción de la herramienta traen el texto fijo.
8. Escala y colores: el objeto con escala (2, 1, 1) da el mismo resultado que la malla con esa escala ya aplicada (1e-4 mm); una esfera pintada a dos colores conserva cada color en los triángulos nuevos.
9. Comando y herramienta: `detail_mesh` por el bus y `kura_detail_mesh` sin la app devuelven el mismo informe; un valor fuera de rango da error tipado; una malla abierta, `MESH_INVALID`; con el módulo apagado, `module-disabled` y la herramienta no se lista; un deshacer devuelve la malla original.
10. Memoria y tiempo: con el crecimiento de memoria simulado (`src/engine/devGrowLimit.ts`) da `ENGINE_OUT_OF_MEMORY`, la escena queda igual y la operación siguiente funciona. `detail.perf.test.ts`: la esfera llevada a 300 mil triángulos en menos de 5 s y a 1 millón en menos de 15 s.

Validaciones de código: regla nueva en `dependencyRules.test.ts` (`src/engine/detail/` no importa `store`, `components` ni `core`), paridad de módulos y textos en 6 idiomas. Pruebas afectadas a revisar: `moduleParity`, `moduleTools`, `moduleQueries`, `security.test.ts` (herramientas igual a `TOOL_COMMANDS`), `toolRangeParity.test.ts`, los conteos de `mcp.test.ts` y `mcpThreadsExport3mf.test.ts`, `e2e/modulos-registro.spec.ts` y `e2e/qa22-ajustes.spec.ts` (filas de Ajustes › Módulos). No se toca `src/engine/refine.ts`: `refineShape.test.ts` pasa sin editar. `README.md`: «En camino». `docs/MCP.md`: regenerar. **Puede correr de noche:** sí, con las decisiones tomadas.

### Lote 2: panel básico

`dev-ui`, 30 min (tope 60), **2 a 3 puntos**; dos evaluadores, **2 puntos**.

1. Con el módulo encendido, Acciones ofrece «Detallar» y abre su panel con el objeto elegido; apagado, desaparece de menú y paleta.
2. El panel muestra siempre el texto fijo de la sección 1, en los 6 idiomas.
3. «Calcular» muestra el informe (triángulos, desvío medido, volumen, medidas, aristas y regiones protegidas) sin cambiar la escena.
4. «Aplicar» reemplaza la malla; Ctrl+Z la devuelve en un paso.
5. Sin cambio, tope alcanzado y región protegida se dicen en texto, no solo con color.
6. Malla abierta: el panel lo dice y ofrece «Reparar malla»; un campo fuera de rango no aplica nada.
7. Usable a 1024 px.

Recorrido `e2e/detallar.spec.ts`: importar una esfera gruesa (STL generado por la prueba), encender el módulo, Calcular, Aplicar, comprobar los triángulos y deshacer. Prueba de componente del panel. Pruebas afectadas: `rediseno-acciones`, `qa22PaletaSubmenu`, `actionLabels`, `contextPanel`, `CommandPalette`. `README.md`: Detallar pasa a «Qué funciona hoy» como experimental. **Puede correr de noche:** sí (lleva navegador: skill `servidor`).

**Total: 10 a 12 puntos** (6 a 8 de desarrollo y 4 de evaluación).

## 8. Decisiones para el autor

**Decididas el 5-dic-2026:** el autor respondió «Si, dale» a las cuatro opciones recomendadas, la (a) de cada punto. Las otras quedan como registro de lo que se descartó.

1. **Qué pasa con «Refinar».** (a) **Detallar nace como módulo nuevo y Refinar queda igual por ahora (recomendado):** no se rompe nada de lo que hoy usa Refinar (el panel, `refine_mesh` y el aviso de malla gruesa al pintar, `PaintRefineHint.tsx`); cuando Detallar pase a estable, un lote chico le saca a Refinar la casilla «Suavizar» y queda como subdividir parejo. (b) Reemplazar Refinar ya: una sola función, pero cambia comando, panel y pruebas, y Pintar pierde el subdividir parejo; unos 2 puntos más. (c) Sumarlo como un modo dentro del panel de Refinar, sin módulo: más barato, pero rompe la regla de que lo nuevo nace como módulo.
2. **Cuando una parte se infla.** (a) **Proteger solo esa región y detallar el resto, con aviso (recomendado):** una figura sobre una base biselada se detalla igual; es la parte nueva y sin prototipo (cerca de 1 punto del lote 1). (b) Todo o nada, como Refinar hoy: más simple, pero esa figura no se puede detallar sin bajar el ángulo a mano, y entonces también se redondea menos.
3. **Tope de triángulos.** (a) **300 mil por defecto y 1 millón como máximo (recomendado):** coincide con los avisos de malla pesada y usa unos 340 MB en el peor caso. (b) 500 mil y 2 millones: más margen en piezas grandes, pero cerca de 700 MB y el resultado nace con el aviso de «malla pesada».
4. **Cuántos lotes.** La cola del 2-dic decía «diseño breve y un lote». (a) **Dos lotes (recomendado):** motor y panel por separado, 10 a 12 puntos; cada uno queda bajo el tope de objetivos y el motor se evalúa antes de ponerle interfaz. (b) Un solo lote: ahorra 2 puntos de evaluación, pero junta 17 criterios en un encargo y una falla del panel frena el motor.

## 9. Riesgos

- **La protección por región no tiene prototipo.** Se probó que Manifold acepta la lista propia de aristas y que con ella la caja con chaflán queda intacta; no se probó el ciclo completo. Si no converge en el lote, queda la opción 2b sin bloquear lo demás.
- **Las figuras medidas son sintéticas.** Los modelos de `.eval-tmp/modelos` son todos densos. El lote 1 registra, sin umbral, Detallar sobre uno de ellos simplificado antes a unos 5 mil triángulos.
- **La lista propia de aristas da un cilindro menos exacto** que `smoothOut` (−0,36 % contra −0,07 % de volumen). Por eso el paso 2 usa `smoothOut` y la lista propia entra solo al proteger.
- **El ángulo es una frontera dura:** una figura con 9 lados (40°) y otra con 10 (36°) dan resultados distintos. El informe dice cuántas aristas quedaron protegidas.
- **Una versión nueva de Manifold puede cambiar las tangentes.** Las pruebas comparan con tolerancias, no con huellas exactas.
