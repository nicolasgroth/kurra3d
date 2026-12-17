# Diseño: Dividir como módulo y «Por zonas»

Estado: **aprobado por el autor el 3-dic-2026**, con las tres opciones recomendadas de la sección 10 (1a, 2a y 3a). Desarrolla la sección 5 de `CARRILES_MODULOS_Y_DIVIDIR.md` con el registro de `REGISTRO_DE_MODULOS.md`. Carril funcional. Los lotes de la sección 9 pueden correr de noche con las reglas de «Trabajo de noche» de `CLAUDE.md`.

## 1. Qué resuelve y qué queda fuera

Resuelve: dividir una figura por sus partes (cabeza, brazos, piernas, torso). El sistema propone zonas en colores; la persona une, vuelve a dividir o corta a mano una zona; revisa; y corta. Cada frontera entre zonas se corta con **un plano local** que separa solo esas dos zonas. Uniones, conectores, marcas, firmeza y validación de armado son los de hoy. Las piezas se nombran por su zona y la que no cabe en la cama se marca. Además, Dividir pasa al registro con sus formas activables por separado.

Fuera: el corte que sigue la costura curva (descartado por el autor), el manipulador 3D del plano, elegir zonas haciendo clic en el visor, la guía con capturas, borrar el código de «Por las partes de la figura» y cualquier ayuda con IA.

## 2. Hallazgos de la exploración

Los scripts y resultados de la exploración estaban en `.eval-tmp/exploracion-zonas/` (temporales sin versionar); se borraron el 3-dic al cerrar el lote 2, y lo medido queda en las tablas de esta sección. Nueve modelos reales en Node, cada modelo en su proceso, con tope de 7 min. «Costuras» es `detectStructuralRegions` con sus valores por defecto (28°). «Ramas» es un prototipo de 150 líneas: distancia geodésica desde el centro de la superficie y persistencia de sus extremos (sección 4). Frontera plana: los vértices de la frontera quedan a RMS ≤ 5 % y máximo ≤ 15 % del tamaño del lazo de su mejor plano (PCA), en un solo lazo. Corte limpio: la pieza tiene al menos 90 % de superficie de su zona (pureza) y se lleva al menos 85 % de la zona (completitud).

| Modelo | Tri | Malla | Costuras: zonas, tiempo | Ramas: zonas, tiempo | Fronteras planas | Cortes manifold, error de volumen | Cortes limpios | s por corte |
|---|---|---|---|---|---|---|---|---|
| Frieren | 478 k | cerrada | 1 zona, 38 s | 5, 0,8 s | 2 de 4 | 4 de 4, 3e-13 | 3 de 4 | 2,2 |
| Saitama con base | 1,2 M | 3 cuerpos | 12 (tope), 123 s | 4, 2,0 s | 1 de 3 | 3 de 3, 8e-8 | 2 de 3 | 10,9 |
| Anubis (busto) | 326 k | 8 bordes abiertos | 2, **263 s** | 5, 0,6 s | 1 de 4 | Manifold la rechaza | — | — |
| Nero (pieza mayor) | 73 k | cerrada | 1, 16 s | 1 | — | — | — | — |
| AT-AT | 235 k | 9 cuerpos, 1004 aristas no manifold | 12, 6,9 s | 4, 0,4 s | 2 de 3 | 3 de 3, 2e-9 | 2 de 3 | 1,7 |
| Tinker | 183 k | 3 cuerpos | 7, 80 s | 5, 0,5 s | 2 de 4 | 4 de 4, 1e-16 | 1 de 4 | 1,4 |
| Casco 300 mm | 387 k | 1 arista no manifold | no terminó en 7 min | 3, 1,0 s | 1 de 2 | 2 de 2, 1e-16 | 0 de 2 | 2,5 |
| Sagrado Corazón | 500 k | cerrada | 1, 42 s | 4, 0,7 s | 2 de 3 | 3 de 3, 0 | 2 de 3 | 2,7 |
| Pablo (busto) | 2,4 M | 16 aristas no manifold | no se midió | 4, 4,5 s | 1 de 3 | 3 de 3, 5e-12 | 2 de 3 | 14,6 |

Las columnas de fronteras y cortes son con zonas por ramas. Con zonas por costuras se cortaron 17 fronteras (Saitama, AT-AT, Tinker): todas manifold, pero solo 2 limpias. Los segundos por corte son con «volver a unir»; con la resta de la sección 5 fueron 1 a 2 s hasta 500 k, 7 a 16 s con 1,2 M y 26 a 52 s con 2,4 M.

Conclusiones:

1. **La detección que ya existe no sirve de base para figuras.** Por costuras da una sola zona en Frieren y en Nero, se topa en 12 zonas sin nombre útil en Saitama, y tarda de 7 s a 4,4 min (crece más que lineal: funde regiones de a una y recalcula la adyacencia cada vez; con 12° en vez de 28°, ni Frieren ni Tinker terminaron en 7 min). Sus zonas son caras de superficie, no partes: cortar sus fronteras con un plano dio piezas con 1 %, 6 % y 11 % de pureza (Tinker, AT-AT, Saitama). Las ramas geodésicas encuentran las extremidades en 0,4 a 4,5 s, también en 2,4 M de triángulos.
2. **El corte plano local es viable en geometría.** «Cortar por el plano → separar en cuerpos → volver a unir lo que no es de la zona» dio piezas manifold en los 39 cortes (22 con ramas y 17 con costuras), con error de volumen ≤ 8e-8 relativo, en 1 a 2 s por corte hasta 500 k triángulos, 8 a 12 s con 1,2 M y 12 a 19 s con 2,4 M. El plano infinito cruza otras partes en la mitad de los casos (hasta 15 cuerpos vueltos a unir) y se recuperan sin pérdida. La zona de cada triángulo sobrevive al corte por `runOriginalID` de Manifold, y la tapa del corte trae su propio identificador. Hallazgo práctico: `meshDataToManifold` solo arma esos grupos si el mapa de colores ya viene poblado.
3. **Que la frontera sea plana no basta.** Con ramas, 12 de 22 cortes salieron limpios. De las 11 fronteras planas, 8 dieron corte limpio y 3 no (en Tinker y el casco la superficie vecina sube por sobre el plano y la pieza se la lleva). De las 11 no planas, 4 dieron corte limpio igual. Lo que decide es **simular el corte sobre los triángulos** antes de cortar: la pieza prevista sale de recorrer los triángulos del lado de la zona sin cruzar el plano, sin Manifold y en tiempo lineal.
4. **Malla y cuerpos.** La detección funciona con mallas no manifold; el corte necesita que Manifold las acepte (Anubis no: hay que reparar antes, como en Dividir hoy). Los cuerpos sueltos quedan fuera del corte. Unir de vuelta los trozos deja hasta 4016 cuerpos de volumen cero (astillas); restar la pieza al original casi no deja (riesgo en la sección 11).

## 3. Modelo de datos de las zonas

- **Capa:** motor, `src/engine/zones/` (puro, sin interfaz). La zona es una etiqueta por triángulo; la detección por costuras sigue en `src/engine/segmentation/` y se usa tal cual.
- **Receta (`ZoneRecipe`):** lo que la persona decidió, en datos chicos y serializables: `{ method: 'branches' | 'seams', sensitivity, edits: ZoneEdit[], names }`, con `ZoneEdit` = `merge {zones}` | `redivide {zone, sensitivity?}` | `cut {zone, cut: SplitManualCut}` | `rename {zone, name}`. `resolveZones(mesh, recipe)` da siempre el mismo resultado: etiquetas, zonas (`id`, nombre, color, área, tamaño) y fronteras. Los ids son deterministas: `z1…zn` por área decreciente; al volver a dividir, `z2.1`, `z2.2`; al unir queda el id menor. La app y el MCP mandan la misma receta.
- **Estado transitorio, no se guarda en el `.kura`** (regla 4 del registro: un módulo no guarda nada propio en el proyecto). La sesión vive en `src/store/modules/splitZones/` con la receta, las etiquetas y la huella de la malla (`computeMeshFingerprint`); si la malla cambia, la sesión se descarta con aviso. Las piezas cortadas guardan su zona en `metadata.split` (nombre e id), como hoy guardan su código.
- **Deshacer:** cada edición es un paso de la receta; «Deshacer edición» saca el último y vuelve a resolver. Cortar es un solo paso del historial de la escena, igual que `split_for_bed`.

## 4. Edición de zonas

- **Detectar, método «ramas» (nuevo, por defecto):** distancia geodésica por Dijkstra desde el vértice más cercano al centro de la superficie; persistencia de los extremos con unión de conjuntos, recorriendo los vértices de más lejos a más cerca (regla del más viejo). Cada tramo que nace en un extremo y termina en una fusión con persistencia ≥ `sensitivity` × distancia máxima es una zona; el resto es el núcleo. `sensitivity` por defecto 0,10, rango 0,03 a 0,5. Cada cuerpo suelto se analiza aparte (en el prototipo quedaban todos en el núcleo).
- **Ajuste de la frontera de cada tramo (actualizado el 3-dic-2026, lote 1, con la decisión del autor anotada en `docs/DECISIONES.md`).** El diseño original llevaba la frontera al lazo de nivel más estrecho de la distancia desde la raíz; en el muñeco esos lazos quedan inclinados en las extremidades (la pierna llegaba de z 0 a 63 y el brazo se llevaba parte del torso). Quedó así: se mide desde la punta de la rama; los centros de sus lazos de nivel dan el eje (sigue los codos) y en cada punto del eje se toma la sección plana perpendicular, con la inclinación afinada hacia la sección cerrada más corta (pasos de 16°, 8° y 4°, hasta 40° del eje). La unión es la última sección de la rama antes del salto al cuerpo (una sección que dobla a la más corta); el plano se corre un cuarto de radio hacia la punta y la zona es la parte conexa del lado de la punta, así que su borde queda exactamente en el plano. Si no aparece una unión clara, la rama se queda con los triángulos de la persistencia. Para el tiempo, en mallas de más de 300 mil triángulos la geodésica, la persistencia y este barrido corren sobre una copia reducida con `simplifySloppy` de meshoptimizer (la librería de Simplificar); cada rama se lleva a la malla completa en el mismo orden (por su plano, o por el vértice conservado más cercano si no tiene plano) y la planitud, la pureza y la completitud se comprueban una sola vez sobre la malla completa. Los cuerpos de menos de 20 mil triángulos siguen el camino exacto. La detección base se reusa entre ediciones (caché de quien llama, por huella, método y sensibilidad).
- **Método «costuras»:** `detectStructuralRegions` sin cambios, para piezas mecánicas. Sobre 500 k triángulos el plan avisa que puede tardar minutos (hallazgo 1).
- **Unir:** las zonas elegidas pasan a ser una; la frontera entre ellas desaparece. Conserva el id menor, su nombre y su color.
- **Volver a dividir una zona:** «ramas» solo sobre esa zona, con raíz en su frontera y la mitad de la sensibilidad. Si no aparece ninguna rama nueva (un brazo no tiene más extremos), se usa **estrechamiento**: lazos de nivel desde la frontera, el de menor perímetro entre el 25 % y el 75 % del largo (codo, rodilla, muñeca). Si la zona es compacta (largo menor que 1,5 veces su ancho), avisa que no hay estrechamiento y sugiere el corte propio.
- **Corte propio en una zona:** un plano con el mismo modelo y rangos de cortes a mano (`SplitManualCut`: eje, posición, dos inclinaciones, en ejes del usuario). Parte la zona en dos según el lado de cada triángulo. Esa frontera usa ese plano exacto, sin ajuste.
- **Fragmentos:** después de cada paso, una zona es un conjunto conexo de triángulos. Un trozo de menos de 1 % del área total se funde con la vecina con la que comparte más borde; un trozo mayor pasa a ser zona propia.

## 5. Corte local

**Plan (lectura, sin Manifold).** Por cada par de zonas vecinas: plano por PCA de los vértices de la frontera (o el plano del corte propio). Desde el lote 2, ese plano se afina con una búsqueda acotada (desplazamiento ±10 % del lazo, inclinación ±6°, dos pasadas de 27 candidatos) que maximiza la pureza y la completitud simuladas; con el plano de PCA solo, la mitad de los cortes salió limpio. Cada frontera informa planitud (RMS y máximo en mm y relativos), lazos, pureza y completitud previstas y un estado. Cada zona informa si su pieza prevista cabe en la cama (`fittingRotation` sobre su caja orientada).

**Ejecución (escritura).**

1. Sólido de Manifold del objeto en mundo, con un grupo `runOriginalID` por zona.
2. Orden: el grafo de zonas debe ser un árbol (sección siguiente). Se cortan primero las hojas (las zonas con un solo vecino), con desempate por id, así cada corte separa una pieza del resto que queda.
3. Por cada frontera: `splitByPlane` sobre el cuerpo que contiene a las dos zonas y `decompose` del lado de la zona; la pieza es el cuerpo con más superficie de la zona más los del mismo lado que son mayoritariamente de ella y no son fragmentos. El resto es la otra mitad del mismo `splitByPlane` unida (`add`) a los cuerpos no elegidos de ese lado, sin restar nada; si todo el lado es pieza, el resto es la otra mitad tal cual. Por qué: las tapas de las dos mitades salen del mismo `splitByPlane` y coinciden exactamente, así que la unión no deja pliegues ni cientos de astillas (no se vuelven a unir todos los trozos, solo los pocos no elegidos), mientras que restar al cuerpo un cortador dejaba pliegues de ~1e-3 mm junto al plano que, al exportar en float32 y releer, salían como cuerpos de volumen nulo (Saitama). Una cavidad cerrada va con el cuerpo que la encierra. Los cuerpos de volumen bajo el umbral de descarte de Dividir (`SPLIT_DISCARD_FRAGMENT_MM3` y `SPLIT_DISCARD_FRAGMENT_REL`) son astillas: se descartan y se informan; una pieza bajo `minFragmentMm3` no se separa y su zona sigue con la vecina (`ZONES_PIECE_MERGED`). Se exige que cada corte y la suma final de volúmenes cuadren en 1e-6 relativo.
4. Uniones: por cada plano, los pares de piezas con tapa de ese plano en lados opuestos pasan por `buildTiltedJoint` (eje base = la mayor componente de la normal, así ambas inclinaciones quedan dentro de ±45°), con su registro de conectores por familia de planos. Después, `finishParts` y `settleAssembly` como hoy. El resultado tiene la forma de `BedSplitResult`: placas, instrucciones de armado y exportación funcionan sin cambios.

**Fallos previstos.** Nada se aplica a la escena hasta que todos los cortes y comprobaciones pasan; el objeto original queda intacto si algo falla.

| Caso | Qué se detecta | Qué ve la persona |
|---|---|---|
| Frontera no plana | RMS > 5 % o máximo > 15 % del lazo | Aviso `ZONES_BOUNDARY_NOT_FLAT` en la frontera, con los mm; ofrece unir o corte propio; puede cortar igual |
| Corte sucio (el plano se lleva parte de la vecina) | Pureza prevista < 0,90 o completitud < 0,85 | Aviso `ZONES_CUT_DIRTY` con los porcentajes; mismas opciones |
| Plano que atraviesa otras zonas | Cuerpos del lado de la zona que no son de ella | Nada: quedan en el resto. Solo se informa si además baja la pureza |
| Zonas en ciclo (la mano toca la cadera) | La frontera no es un puente del grafo | Error `ZONES_CYCLE` con las zonas; pide unir o cortar una de ellas. No corta |
| Resultado no manifold o volumen que no cuadra | Estado de Manifold, suma de volúmenes | Error `ZONES_CUT_FAILED` con la frontera; escena sin cambios |
| Zona que no cabe | Caja orientada de la pieza prevista | Aviso `ZONES_PIECE_TOO_BIG` y «Volver a dividir»; no se divide sola, y puede cortar igual |
| Malla que Manifold no acepta | Al empezar el plan | Detecta y edita, pero «Cortar» queda deshabilitado con `MESH_INVALID`: «Reparar malla» primero |

## 6. Dividir como módulo

| Camino | A favor | En contra | Costo |
|---|---|---|---|
| Un solo módulo con tres formas internas | Barato | Las formas no se apagan por separado, como pidió el autor | 2 puntos |
| **Base más un módulo por forma (recomendado)** | Cada forma se apaga sola; la forma nueva nace experimental sin tocar la rejilla; sirve para formas futuras | Dos puntos de extensión nuevos en el registro | 3 puntos más 1 de evaluación de código |
| Tres acciones sueltas en el menú | Sin cambios al registro | Tres entradas casi iguales; repite las opciones de unión | 3 puntos |

- `kura.split` (estable): acción «Dividir» (Shift+C), panel, rejilla, uniones y opciones comunes, `split_for_bed` y `kura_split_for_bed`. Se migra con la receta de la sección 5 del registro, sin cambiar textos, menú ni nombre de comando.
- `kura.split-manual` (experimental, apagado por defecto, lo que ya preveía el registro): la forma «Cortes a mano». Requiere `kura.split`.
- `kura.split-zones` (experimental hasta pasar el mínimo; luego el autor decide si pasa a estable): la forma «Por zonas», con sus comandos y herramientas. Requiere `kura.split`.
- Dos extensiones del manifiesto, con paridad: `splitForms: [{ id, label, order }]`, que el selector de forma del panel lee del registro (no hay lista a mano), y `commandOptions: [{ command, option, value? }]`, una compuerta por parámetro: `split_for_bed` con `cuts` responde `module-disabled` si «Cortes a mano» está apagado (y, según la decisión 3, con `strategy: 'natural'`).
- **«Por las partes de la figura»:** pasa a su propio módulo experimental apagado, `kura.split-natural`, que requiere `kura.split` (decisión 3a).
- **Conectores entre zonas: entran en el lote 2.** El código de uniones ya trabaja por plano y par de piezas (`buildTiltedJoint`); sin conectores, las piezas solo servirían para pegar.

## 7. Comandos y herramientas nuevas

| Comando | Herramienta | Acceso | Parámetros | Devuelve |
|---|---|---|---|---|
| `detect_zones` | `kura_detect_zones` | lectura | `objectId`, `method`, `sensitivity`, `edits`, `names`, cama opcional | Zonas (id, nombre, color, % de área, tamaño en mm, cabe o no), fronteras (zonas, plano en ejes del usuario, planitud, lazos, pureza y completitud previstas, estado), avisos, `meshFingerprint`, `canCut` |
| `split_by_zones` | `kura_split_by_zones` | escritura | La receta, `meshFingerprint`, `dryRun`, `detail` y las mismas opciones de unión, marcas, cama y fragmentos que `kura_split_for_bed` (mismo esquema compartido) | Igual que `split_for_bed`: resumen o plan completo; piezas con su zona |

Funcionan sin la app (motor sin interfaz) y con la app por el puente. Rangos en `OPERATION_RANGES.zones`. Huella distinta de la actual: `ZONES_STALE`.

## 8. Panel básico

Dentro del panel de Dividir, forma «Por zonas»: método y sensibilidad con «Detectar»; la figura coloreada por zona en una capa del visor (no cambia los colores del objeto); lista de zonas con casilla, color, nombre editable, tamaño y «Cabe» o «No cabe»; botones «Unir», «Volver a dividir», «Corte propio» (los mismos campos del editor de cortes a mano) y «Deshacer edición»; fronteras con su estado en texto; las opciones de unión comunes; y «Cortar». Sin pulido: foco, teclado y disposición van al carril de interfaz.

## 9. Lotes

Cada lote por su rama, uno a la vez, con `main` funcionando al cerrar. Ninguno lleva guía ni capturas (el tablero anota «guía pendiente»). Por la regla del 2-dic, **todos cierran con `eval-funcional` contra su lista de criterios y `eval-codigo` sobre su diff**, mínimo 85 en ambos (2 puntos de evaluación por lote). Validación de código en todos: `dependencyRules.test.ts`, paridad de módulos (`moduleParity`, `moduleTools`), textos en 6 idiomas y la suite completa antes de cerrar.

### Lote 1: zonas por ramas, edición y plan (solo lectura)

`dev-motor`, 60 min (tope 120), **4 a 5 puntos**; `eval-funcional` contra esta lista y `eval-codigo`, **2 puntos**. Rutas: `src/engine/zones/` (nuevo), `src/engine/operationLimits.ts`, `src/core/modules/splitZones/`, `src/core/bus/splitZonesSchema.ts`, `src/store/modules/splitZones/`, `mcp-server/src/modules/splitZonesTools.ts`, registro y textos. El módulo nace experimental, sin acción de menú todavía.

Figuras de prueba, armadas con Manifold dentro de la prueba (mm, Z del usuario hacia arriba): **muñeco**: torso cilindro r 20 entre z 40 y 100; cuello r 6 entre z 98 y 112; cabeza esfera r 14 centrada en z 124; piernas r 8 en x ±10 entre z 0 y 42; hombros horizontales r 6 en z 88 desde x ±18 hasta x ±30; brazos verticales r 6 en x ±30 entre z 30 y 92, separados 4 mm del torso, con un codo de r 4,5 en z 60. **Pieza mecánica**: caja de 60 mm con tres cilindros salientes.

1. Muñeco con «ramas»: 6 zonas (núcleo, cabeza, 2 brazos, 2 piernas). La frontera de la cabeza queda en el cuello (z entre 100 y 112), las de las piernas entre z 36 y 46, y las de los brazos dentro del hombro (|x| entre 18 y 30). Todas en estado `ok`. Prueba `zonesBranches.test.ts`.
2. Pieza mecánica con «costuras»: 4 zonas, 3 fronteras planas con RMS < 0,05 mm. Prueba `zonesSeams.test.ts`.
3. Determinismo: dos corridas con la misma malla y receta dan las mismas etiquetas (hash) y los mismos ids.
4. Unir dos zonas: una zona menos, área total igual, la frontera entre ellas desaparece. Deshacer la edición devuelve el hash anterior.
5. Volver a dividir un brazo del muñeco: 2 zonas, frontera a ±3 mm del codo (z 60).
6. Corte propio en una pierna a z = 20: 2 zonas, cada triángulo del lado que le corresponde, y esa frontera usa el plano pedido sin ajuste (normal y desplazamiento iguales en 1e-9).
7. Ninguna zona final mide menos de 1 % del área, y toda zona es conexa (prueba con una malla con un saliente diminuto).
8. Plan: en una esfera con una zona en banda curva, la frontera sale `not-flat`; en un toroide pegado a una caja por dos puntos, `cycle`; en el muñeco con cama de 50 × 50 × 50 mm (con giro, sin diagonal), el núcleo y los brazos salen `too-big` y la cabeza y las piernas no; con cama grande, ninguna.
9. Malla abierta: detecta y edita, `canCut: false` con `MESH_INVALID`.
10. `detect_zones` por el bus y `kura_detect_zones` sin la app devuelven lo mismo (sin tiempos) para el muñeco; un valor fuera de rango da error tipado; una huella vieja da `ZONES_STALE`; con el módulo apagado, `module-disabled` (criterios 3 a 5 del lote 1 del registro).
11. Rendimiento (`zonesRealModels.perf.test.ts`, omite el modelo si falta): ramas más plan en menos de 15 s con Saitama (1,2 M) y menos de 25 s con el de 2,4 M; registra zonas y estados por modelo. (Los topes eran 4 s y 10 s. Medido el 3-dic: 13,0 s y 21,0 s con el barrido sobre la malla completa; 6,5 s y 4,8 s sobre la copia reducida. El autor autorizó subirlos a 15 s y 25 s si la copia reducida no alcanzaba.)

Validaciones de código: determinismo (criterio 3), conexidad y área mínima (criterio 7), umbrales de tiempo en `*.perf.test.ts` (criterio 11), y regla nueva en `dependencyRules.test.ts`: `src/engine/zones/` no importa `store`, `components` ni `core`.

Recorrido e2e: ninguno (no hay panel). Pruebas afectadas a revisar: `moduleParity`, `moduleTools`, `moduleQueries`, `moduleReaders`, `security.test.ts:213` (herramientas igual a `TOOL_COMMANDS`), `toolRangeParity.test.ts`, `mcpThreadsExport3mf.test.ts` (conteos), `mcp.test.ts`, `e2e/modulos-registro.spec.ts` y `e2e/qa22-ajustes.spec.ts` (filas de Ajustes › Módulos). No se toca `src/engine/segmentation/`, así que sus pruebas y la instantánea de `segmentationRegression` deben pasar sin editar. `README.md`: «En camino». `docs/MCP.md`: regenerar (`npm run mcp:build` y `npm run docs:mcp`). **Puede correr de noche:** sí, con las decisiones 1 y 2 tomadas.

### Lote 2: corte local, uniones y piezas (escritura)

`dev-motor`, 60 min (tope 120; mide con modelos reales), **4 a 5 puntos**; `eval-funcional` y `eval-codigo`, **2 puntos**. Rutas: `src/engine/zones/`, `src/engine/split/` (solo exportar lo que hoy es interno, sin cambiar su comportamiento), `src/core/operations/`, `src/store/modules/splitZones/`, `mcp-server/src/modules/`, `mcp-server/src/headlessEngine.ts`, nombres (`ResultNaming` y `headlessNaming.ts`).

1. Muñeco sin conectores: 6 piezas cerradas (estado de Manifold sin error, sin bordes abiertos) y la suma de volúmenes igual al original en 1e-6 relativo.
2. Cada pieza lleva al menos 95 % de la superficie de su zona, y los vértices de sus caras de corte están a menos de 1e-4 mm de su plano.
3. Corte local: el plano de las piernas cruza los dos brazos que cuelgan, y cada brazo sale en una sola pieza con su volumen esperado ±1 %.
4. Con espiga por defecto: 5 uniones, cada una con su `normal` y conector o «para pegar» con aviso; la validación de armado no deja uniones trabadas.
5. Determinismo: dos corridas dan las mismas mallas (hash) y la misma lista de uniones.
6. Ninguna pieza con volumen bajo `minFragmentMm3`; las astillas descartadas se informan y el volumen cuadra.
7. Muñeco más una base suelta: la base queda como su propia pieza, sin cortar.
8. Si un corte falla (prueba con un cortador inyectado que devuelve volumen erróneo), `ZONES_CUT_FAILED` y `get_scene_state` queda idéntico. Con ciclo, `ZONES_CYCLE` y la escena sin cambios.
9. `split_by_zones` en la app y `kura_split_by_zones` sin la app dan las mismas piezas (nombres, volúmenes en 1e-6, uniones). `dryRun` no cambia la escena. Un solo deshacer devuelve la escena original.
10. Piezas nombradas por zona («Muñeco · Zona 2», o el nombre que se le dio), en los 6 idiomas.
11. Afinado del plano: nunca baja la pureza ni la completitud simuladas respecto del plano de PCA (prueba en el muñeco y en una unión en ángulo de 30°), y en los modelos reales cerrados de `.eval-tmp/modelos` la cantidad de fronteras con corte limpio sube respecto de la tabla de la sección 2 (prueba de rendimiento que la registra).
12. Rendimiento (`zonesCut.perf.test.ts`): corte completo de Saitama en menos de 90 s y del modelo de 2,4 M en menos de 180 s, sin cuerpos de volumen cero en las piezas (sin conectores). Al releer cada pieza (`meshDataToManifold` y `decompose`), todo cuerpo tiene volumen mayor que 0. (El tope de Saitama era 60 s; el autor lo subió a 90 s el 3-dic, como guarda de regresión con margen, porque `npm run test:perf` corre los archivos en paralelo. Se medían 56 a 67 s; tras quitar la resta del resto, 47 a 51 s. No hizo falta el respaldo de aceptar cuerpos de menos de 0,001 mm³: el corte ya no los deja. Detalle en `docs/DECISIONES.md`.)

Validaciones de código: manifold y conservación de volumen en cada corte (criterios 1 y 6), determinismo (criterio 5), escena intacta ante un fallo (criterio 8), umbrales en `*.perf.test.ts` (criterio 12) y `dependencyRules.test.ts` sin excepciones nuevas.

Recorrido e2e: ninguno. Pruebas afectadas: las de `src/engine/split/__tests__/` (no deben cambiar), `splitTiltedCrossOrder`, `assemblyLapTilted`, `headlessEquivalence.test.ts`, `headlessUserAxes.test.ts`, los conteos de herramientas del lote 1. `README.md` y `docs/MCP.md` como en el lote 1. **Puede correr de noche:** sí.

### Lote 3: Dividir como módulo

`dev-motor`, 40 min (tope 80), **3 puntos**; `eval-funcional` y `eval-codigo` (cambia arquitectura), **2 puntos**. Rutas: `src/core/modules/` (manifiestos y los dos puntos de extensión), `src/store/modules/`, `src/components/modules/`, `src/components/split/SplitStrategyField.tsx` y el panel, `mcp-server/src/modules/`, y las listas compartidas de la receta de migración.

1. Con los valores por defecto, Dividir (menú, Shift+C, panel, rejilla) muestra y hace lo mismo que hoy: pasan sin editar `e2e/ux7-dividir`, `reales-ui-dividir`, `pulido7-dividir-pegar`, `qa25e-dividir-imanes`, `qa25c-placas`, `instrucciones-armado` y `SplitForBedPanel.test.tsx`.
2. Ajustes › Módulos lista Dividir, Cortes a mano (Experimental, apagado), Por zonas (Experimental, apagado) y Vista de corte.
3. Cortes a mano apagado: el selector no ofrece la forma y `split_for_bed` con `cuts` responde `module-disabled` nombrando «Cortes a mano»; sin `cuts` funciona. Encendido: pasa `e2e/dividir-manual.spec.ts` sin editar.
4. Dividir apagado: desaparecen acción, panel y Shift+C; `split_for_bed` y `kura_split_for_bed` dan `module-disabled`; las dos formas dependientes se apagan con aviso.
5. El selector de forma se arma desde el registro: una prueba con un manifiesto de ejemplo agrega una forma sin editar el panel.
6. La paridad falla si un manifiesto declara `splitForms` o `commandOptions` sin su enlace, o al revés.
7. Los proyectos abren igual con cualquier combinación; el `.kura` no cambia.
8. Sin la app, el servidor MCP lista `kura_split_for_bed` y no las herramientas de los módulos experimentales.

Validaciones de código: paridad con los dos puntos de extensión nuevos (criterio 6), `dependencyRules.test.ts` (los manifiestos siguen sin importar motor ni escena) y ninguna lista compartida editada a mano para las formas.

Recorrido e2e: los del criterio 1 y `dividir-manual` con el módulo encendido. Pruebas afectadas: además, `dividir-partes`, `docs/capturas-dividir-partes` y `qa25g-marca` (usan «Por las partes de la figura»; según la decisión 3), `ajustar-impresora-recorrido`, `rediseno-acciones`, `ux3-forma-numeros`, `ux3-forma-vocabulario`, `qa25g-repartir-atajos`, `qa22-ajustes`, `modulos-registro`, `SplitStrategyField.test.tsx`, `SplitManualCuts.test.tsx`, `splitManualCutsCommand.test.ts`, `qa22PaletaSubmenu`, `actionLabels`, `contextPanel`, `commandBus.test.ts`. `README.md`: Cortes a mano pasa a «experimental, se enciende en Ajustes». `docs/MCP.md`: la nota de módulos de `kura_split_for_bed`. **Puede correr de noche:** sí, con la decisión 3 tomada.

### Lote 4: panel básico de «Por zonas»

`dev-ui`, 30 min (tope 60), **2 a 3 puntos**; `eval-funcional` y `eval-codigo`, **2 puntos**. Rutas: `src/components/modules/splitZones/`, `src/store/modules/splitZones/`, textos.

1. Con el módulo encendido, Dividir ofrece «Por zonas»; «Detectar» colorea la figura por zona y lista las zonas con color, nombre, tamaño y si cabe.
2. Unir dos zonas marcadas deja una menos y recolorea; «Deshacer edición» vuelve atrás.
3. «Volver a dividir» y «Corte propio» funcionan desde el panel, con los resultados de los criterios 5 y 6 del lote 1.
4. Cada frontera muestra su estado en texto, no solo en color.
5. «Cortar» deja en la escena las piezas con el nombre de su zona; Ctrl+Z devuelve el original en un paso.
6. La zona que no cabe dice «No cabe» y ofrece «Volver a dividir».
7. Al cerrar el panel o apagar el módulo, la capa de colores se va y los colores del objeto no cambiaron.
8. Usable a 1024 px y en los 6 idiomas.

Recorrido e2e principal, `e2e/dividir-zonas.spec.ts`: importar el muñeco (STL propio generado por la prueba, nunca uno de `.eval-tmp/modelos`), Dividir › Por zonas › Detectar, unir un brazo con el núcleo, cortar, comprobar 5 piezas con sus nombres y deshacer. Validaciones de código: prueba de componente del panel (lista, unir, deshacer) y la capa del visor montada solo mientras el panel está abierto. Pruebas afectadas: las e2e de Dividir del lote 3, `SplitForBedPanel.test.tsx` y `CommandPalette`. `README.md`: «Por zonas» pasa a «Qué funciona hoy» como experimental. `docs/MCP.md`: sin cambios. **Puede correr de noche:** sí (lleva navegador: skill `servidor`, un proceso a la vez).

Orden y dependencias: cada lote parte de `main` con el anterior ya fusionado; el 3 no depende del 1 ni del 2 y puede ir antes si conviene.

**Total: 21 a 24 puntos** (13 a 16 de desarrollo y 8 de evaluación, con los dos evaluadores en cada lote). Fuera de estos lotes: mejorar el tiempo de «costuras», elegir zonas con clic en el visor, borrar «Por las partes de la figura».

## 10. Decisiones para el autor

**Tomadas el 3-dic-2026: el autor eligió la opción (a) en las tres.** Detección por ramas geodésicas por defecto con costuras como opción; zonas editadas transitorias, en la sesión; «Por las partes de la figura» pasa a módulo experimental apagado en el lote 3, sin borrar código.

1. **Detección de «Por zonas».** (a) **Ramas geodésicas nuevas por defecto y costuras como opción (recomendado):** es lo único que encontró partes en figuras y en menos de 5 s; suma cerca de 1 punto al lote 1. (b) Solo costuras, como estaba previsto: 1 zona en Frieren y Nero, hasta 4,4 min en Anubis y cortes con 1 % de pureza; no da el recorrido del autor. (c) Ramas solas, sin costuras: más simple, pero pierde las piezas mecánicas.
2. **Zonas editadas.** (a) **Transitorias, en la sesión (recomendado):** cumple la regla del registro y cuesta 0; si cierras sin cortar, se pierden las ediciones (se rehacen en segundos). (b) Guardadas en el `.kura` (etiqueta por triángulo más huella): cambia el formato, rompe la regla del registro y toca las cerca de 20 pruebas de proyecto; unos 2 puntos más.
3. **«Por las partes de la figura».** (a) **En el lote 3 pasa a su propio módulo experimental apagado, sin borrar código (recomendado):** deja de verse, `strategy: 'natural'` responde `module-disabled`, y se borra cuando «Por zonas» pase a estable; requiere actualizar `e2e/dividir-partes.spec.ts` y su captura. (b) Borrarla ya: rompe a quien la use por MCP y cuesta 1 punto más. (c) Dejarla visible en Dividir: sin costo, pero convive con una forma que la reemplaza.

## 11. Riesgos

- **Las ramas son una heurística nueva:** poses sentadas, capas, pelo largo o manos apoyadas pueden dar zonas de más o ciclos. Mitigación: unir, volver a dividir, sensibilidad, y el aviso de ciclo en vez de un corte malo.
- **El centro de la superficie como raíz** puede caer mal en figuras sobre una base grande (la base termina en el núcleo). Mitigación: un cuerpo suelto se analiza aparte; si no basta, la raíz pasa al punto de mayor espesor (medible en el lote 1).
- **Tiempo de corte en modelos pesados:** cada corte vuelve a partir el resto grande (26 a 52 s por corte con 2,4 M usando la resta). Mitigación: umbrales en `*.perf.test.ts`, avance por corte, y como mejora posterior cortar solo una caja alrededor del lazo.
- **Uniones con normales arbitrarias:** `buildTiltedJoint` se probó con inclinaciones de cortes a mano; dos inclinaciones de 45° a la vez es el extremo. El criterio 4 del lote 2 lo cubre; si falla, esa unión pasa a pegar con aviso (regla de hoy).
- **Astillas:** unir de vuelta los trozos del resto deja cuerpos de volumen cero: hasta 4016 en el modelo de 2,4 M, y separarlos (`decompose`) tomó 5 min en ese corte. Calcular el resto como «original menos la pieza» (`subtract`) bajó las astillas a 0–13 y el `decompose` a 0,1–1,2 s en Tinker y Saitama, con el mismo volumen; en el corte del modelo de 2,4 M que dejó 4016 astillas, la resta dejó 5 y tardó 26 s en total. A cambio, cada corte del modelo pesado pasa de 12–19 s a 26–52 s. El lote 2 terminó sin la resta: el resto es la otra mitad unida solo a los cuerpos no elegidos (sección 5, paso 3); el criterio 12 mide el modelo pesado.
- **Mallas descargadas no manifold** son comunes (5 de 9 modelos tienen aristas abiertas o no manifold); Manifold rechaza una (Anubis) y suelda las otras. «Reparar malla» ya existe; el plan lo dice antes de cortar.
- **Dos puntos de extensión nuevos en el registro** (lote 3): cambio de arquitectura con evaluación de código; si no llega a 85, «Por zonas» igual funciona como módulo propio con su acción.
