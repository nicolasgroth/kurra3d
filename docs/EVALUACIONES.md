# Registro de evaluaciones de Kura3D

Notas de los evaluadores independientes (`eval-usabilidad`, `eval-codigo`, `eval-funcional`) por lote y por versión. Reglas en [CLAUDE.md](../CLAUDE.md). Los evaluadores no leen este archivo.

Las notas anteriores al 21 de noviembre de 2026 están en [PLAN_DESARROLLO.md](PLAN_DESARROLLO.md) y se hicieron con otra rúbrica (una sola nota ponderada, evaluador con acceso al umbral); no son comparables con las de aquí.

| Fecha | Alcance | Usabilidad | Código | Funcional | Bloqueos | Resultado |
|---|---|---|---|---|---|---|

Cada fila enlaza o resume el motivo de cada nota y lo que falta para 100.

Los lotes hasta el 9 de diciembre de 2026 están en [historico/EVALUACIONES_HASTA_2026-12-09.md](historico/EVALUACIONES_HASTA_2026-12-09.md).

## 10-dic-2026 · Investigaciones de la noche (sin cambios de código)

No son lotes ni evaluaciones: tres encargos de solo lectura a `dev-motor` (Opus), lanzados por el orquestador uno a la vez después de que el autor pidió seguir toda la noche (fila del 2026-12-10 en `docs/DECISIONES.md`). Todo se midió en el motor, en Node, sobre `main` `caeb9ea0`; nada se probó en el navegador. La evidencia quedó fuera de git, en `.eval-tmp/investigacion-repartir/`, `.eval-tmp/investigacion-encaje/` y `.eval-tmp/investigacion-simplificar/`. El orquestador comprobó que el árbol quedó limpio; no repitió las mediciones.

**1. Repartir con piezas de dos colores: confirmado.**
- Con un 3MF generado de tres objetos de dos partes, ningún logo conserva su posición sobre su base después de Repartir (0 de 3). Con `llaveros.3mf` (95 objetos, 35 pares): 0 de 35 logos conservan su posición, 2 de 35 quedan en la placa de su base y la placa 3 lleva solo logos.
- Causa: la importación aplana los componentes del 3MF y cada parte entra como objeto suelto (`src/engine/io/threeMfImport.ts:293-302`); el objeto de origen no llega a la escena (`src/store/importGrouping.ts:73-87`); el reparto trata cada sólido como un bloque (`src/core/scene/plateArrange.ts:119-132`). Ninguna opción del panel lo evita, ni agrupar a mano. La exportación escribe 95 objetos sueltos donde el original tenía 60.
- Aristas abiertas de los llaveros: ya vienen en el archivo original (24 en cada tapa, 30 en cada caja; los logos, 0). Lo que falla es el aviso al importar: dice «4 piezas» porque cuenta mallas únicas (`importResultNotices.ts:121`), cuando son 60, y la oferta de placas lo reemplaza en el emergente (`uiSlice.ts:242-252`).
- Propuesta: que cada parte recuerde su objeto de origen y que el reparto mueva juntas las que lo comparten (lote de motor mediano). Se pregunta en la consulta 26.

**2. Comprobar encaje con modelos reales: reproducido, con dos causas.**
- Busto de Anubis (16 piezas): 2 choques de 2,07 y 2,05 mm³ y 3 «Justo», igual que el evaluador. Los choques son solapes reales que crea Dividir: funde fragmentos de 0 a 2 mm³ en la pieza vecina antes de descartar los diminutos (`src/engine/split/splitBodies.ts:165-203`), y esos fragmentos sobresalen de 0,53 a 0,61 mm del plano de corte. Los «Justo» son el mismo saliente tocando a piezas que no son pareja. Quitando a mano los 4 fragmentos: 0 choques, 0 «Justo» y 60 uniones de corte.
- Saitama (10 piezas): 4 choques «de 0 mm³». Tres son solapes de 0,0001 a 0,002 mm³ entre cáscaras que ya se solapan en el modelo original; el cuarto son astillas numéricas de caras coplanares. El encaje acepta como choque cualquier volumen sobre 1e-6 mm³ (`pairGeometry.ts:17,33`), redondea a «0» y calcula «separa 2,21 mm» con el lado menor de la caja de la zona más la holgura (`fitResolution.ts:73-78`). Dos «Justo» de 0,06 y 0,10 mm son medidas correctas de huecos del original.
- Propuesta: primero Dividir (descartar antes de fundir y no fundir un fragmento que se solapa con otra pieza) y después Comprobar encaje (espesor real del solape y un mínimo bajo el cual es contacto). Se pregunta en la consulta 27.

**3. Simplificar con `modelo_pelusa_v1.stl`.**
- El modelo: 1 995 274 triángulos al importar (3,4 s). Mide 0,99 mm de lado mayor y la app ofrece «Escalar ×100» (queda en 87,4 × 98,8 × 59,2 mm). La malla no es manifold (8 aristas no manifold, 9 cáscaras); Reparar tarda 33 s y deja 1 770 822 triángulos en un solo cuerpo.
- «Por cantidad» funciona bien y rápido: al 50 %, 25 % y 10 % no hay avisos (10 %: 176 424 triángulos en 18 s, volumen −0,15 %, desviación máxima 0,235 mm). Desde el 5 % aparece el aviso de desviación alta (1,8 mm).
- «Por tolerancia» se traba bajo 0,2 mm: con 0,02, 0,05 y 0,1 mm tarda de 40 a 146 s y no entrega nada (`tolerance_stalled`); con 0,2 mm deja 258 610 triángulos en 117 s y con 0,5 mm, 114 328 en 57 s, sin avisos. «Sin pérdida» se rechaza (desviación de 0,10 mm y cuerpos partidos). La causa del atasco no se ubicó.
- Efecto: el STL baja de 95 MB a 5,5 MB y el `.kura` queda en 1,6 MB. Pico de memoria del proceso: 2,66 GB, al reparar.
- Tres STL para que el autor los mire, en `.eval-tmp/investigacion-simplificar/salida/`: 25 % (442 054 triángulos), 10 % (176 424) y tolerancia 0,5 mm (114 328).

**Consumo.** dev-motor, Opus: Repartir, 5,4 min y 186 723 tokens; Comprobar encaje, 11,8 min y 219 230 tokens; Simplificar, 17,6 min y 167 929 tokens. La semana, renovada el 9-dic a las 22:00, iba en 4 % al terminar la noche (lote de guardado incluido).

## 10-dic-2026 · Repartir mueve juntas las partes de una pieza (consulta 26), carril funcional (cerrado; código 87, funcional 88)

Rama `fix/repartir-partes-juntas`, desde `main` `e51c8348`, en el directorio principal. Coordinó una sesión de lote en Opus 5.5 con esfuerzo `high` (regla 13). Los 16 criterios los fijó el orquestador tras la consulta 26 («Si, has el vinculo invisible»); están numerados en `docs/TRASPASO.md`.

**Qué cambió.**
- **El vínculo** (`258239c1`, `183f5af8`, `02404807`): `SceneObject.pieceRef`, distinto de `groupRef` y `plateRef`. Nace al importar (`importedPieceRefs` en `src/store/importGrouping.ts`, reglas en `src/core/scene/pieceLinks.ts`): un id nuevo por ítem de `<build>` de un 3MF con dos o más partes y por importación; instancias repetidas de una malla y dos importaciones del mismo archivo no lo comparten. Sobrevive a la agrupación del importador y a «Convertir en placas».
- **Guardado** (`d3ba5ca8`): `pieceRef: optional(id)` en `projectSchema.ts` (mismo control que los demás ids). Versión interior nueva del `.kura`, la 7 (`PIECES_FORMAT_VERSION`; la 6 es el sobre comprimido), escrita solo si la escena o su historial usan el vínculo; sin vínculo sale la versión de antes (3, 4 o 5). Una imagen de versión anterior con `pieceRef` se rechaza, como `plateRef` antes de la 4. El borrador local (formato propio) lo conserva sin cambio de versión. El 3MF de escena guarda `piece` en `kura_scene.json` (entero acotado; si no valida, se descartan los metadatos) y al reimportar recupera el vínculo con ids nuevos.
- **Repartir** (`98796a0d`, `9d1900be`, `cacebf7d`, y la tolerancia después de evaluar): `src/core/scene/plateArrangePieces.ts`. Las partes de un vínculo forman un bloque cuyo líder es la parte principal; las otras viajan como acompañantes rígidos, con el mecanismo de agregados y negativos de grupo (vista previa y Deshacer único sin cambios). «Una placa por objeto» (`plateSpread.ts`) cuenta el bloque como un objeto y traslada cada parte una sola vez.
- **Operaciones** (`183f5af8`, `ff67d2df`): conservan el vínculo mover, girar, escalar, nombre, color, visibilidad, bloqueo, grupo, placa, Reparar, Simplificar, Suavizar, Ahuecar, pintar, Aplicar restas (`keepPieceRef`), la fusión de postes, Deshacer y Rehacer. Lo pierden lo que crean Dividir, Cortar, Separar cuerpos, separar por color, Unir, Restar, Intersecar y Combinar. `copySceneObject` lo descarta: Duplicar, Patrón, Espejo con copia y recetas nunca vinculan la copia al original; con `relinkCopies`, las copias juntas de dos o más partes de un mismo vínculo quedan vinculadas entre sí con un id nuevo (prefijo `piece_`). En Alt-arrastre la copia que queda en su lugar conserva el vínculo y la arrastrada sale. Eliminar una parte deja a las demás vinculadas; un vínculo de una sola parte no tiene efecto. No hay copiar y pegar de objetos en la app.
- **MCP** (`317d5205`, `57bffc36`): `pieceId` en el estado de escena (app y sin interfaz) y reparto por bloques con el mismo motor; sin interfaz no se importa 3MF, así que ahí es `null`. `docs/MCP.md` al día.
- **Aviso de malla abierta** (`b8896b4a`, `1059ecb9`): cuenta piezas de la escena; la reparación sigue siendo una por malla única aplicada a todas sus piezas. Con oferta de placas, un solo emergente de advertencia con las dos acciones («Convertir en placas» y «Reparar todas»), texto `importReal.platesWithOpenMesh` en los 6 idiomas.
- **Recorrido** (`3e1cbd8f`, ajustado por la sesión para producción): `e2e/repartir-partes-juntas.spec.ts`.

**Decisiones de los criterios.**
- Criterio 4: con «Cara plana abajo», el bloque gira rígido según la pose de la parte principal. Si con ese giro otra parte sólida quedaría bajo ella (tolerancia de 1 µm, por el redondeo de float32), se conserva la orientación y el informe lo dice en `keptOrientation`.
- Criterio 5, parte principal: el sólido no agregado de mayor volumen absoluto en mundo; en empate, el primero en el orden de la escena. Decide placa, grupo y color.
- Criterio 13: un solo emergente con las dos acciones, dentro de la regla del emergente único; sin oferta de placas el aviso de malla abierta sale solo, como antes.

**Medidas.**
- 3MF generado (3 objetos de 2 partes y 2 de 1): antes 0 de 3 logos sobre su base; ahora 3 de 3 en compacto, con placas del laminador, «por grupo» y «una placa por objeto» (diferencia de centros ≤ 1e-6 mm).
- `llaveros.3mf` (95 objetos, 35 vínculos de 2 partes): 35 de 35 logos sobre su base, 2 placas, ninguna con solo logos; el motor tarda 24 ms y la app unos 20 s (95 s el 9-dic, antes del lote). El aviso dice «60 piezas tienen la malla abierta»; «Reparar todas», unos 28 s, deja 0 de 60 abiertas.
- `plateArrange.perf.test.ts` pasa con su umbral.

**Pruebas revisadas (regla 10).** Unitarias y de store de reparto, importación de 3MF, avisos al importar, esquema del proyecto y duplicar; `mcp-server` (`plateTools`, `headlessEquivalence`); recorridos `placas-repartir`, `qa25g-repartir-atajos`, `qa25h-repartir`, `oferta-placas-importar`, `qa26-mensajes-placas`, `import-export`, `ux-escena-importar` y `qa18-ida-vuelta-3mf`. Actualizadas: `projectCodec.test.ts`, `projectCodecV6.test.ts`, `projectPlates.test.ts` y `projectRoleMigration.test.ts` (usaban 7 como «versión futura»; ahora 8). Ningún recorrido existente cambió. Nuevas: `pieceLinks`, `plateArrangePieces`, `plateSpreadPieces`, `projectPieceRef`, `pieceLinkArrange.store`, `pieceLinkOperations.store`, `importOpenMeshPlates`, `pieceLink3mfRoundTrip.store`, `mcp-server/.../pieceLinkArrange` y el recorrido nuevo. La prueba con `llaveros.3mf` vive fuera de git (`.eval-tmp/investigacion-repartir/`).

**Verificación sobre el código final.**
- `npx tsc -b`: bien. `npm test`: 5444 de 5444 (713 archivos). `npm run mcp:test`: 324 de 324 (55 archivos). `npm run build` y `check-dev-hooks`: bien.
- `e2e/repartir-partes-juntas.spec.ts` contra la compilación de producción en 5241: **3 corridas seguidas, 1 de 1 cada una** (16 a 18 s). `e2e/flujo-principal.spec.ts` contra producción: 6 de 6. Los ocho recorridos afectados más el nuevo contra desarrollo en 5189: 63 en verde y 1 omitida (34,8 min; enlazan stores de desarrollo, por eso no corren contra producción). Servidores detenidos con `procesos.ps1 -Cerrar -Solo`.
- GitHub, sobre `main` `feb258d8` ([corrida 48565446410](https://github.com/nicolasgroth/kurra3d/actions/runs/48565446410)): los cuatro trabajos en verde al primer intento (`main-flow-e2e` en 1 min 55 s; pruebas web en 9 min 12 s) y CodeQL en verde.

**Notas** (a ciegas, sin bloqueos duros).
- **eval-codigo, ronda 1: 76.** Diseño limpio y reglas puras compartidas por app y MCP, pero un doble traslado confirmado en «Una placa por objeto»: una parte negativa del grupo de su principal se movía dos veces y quedaba en otra placa. También: el campo nuevo sin versión de formato (una app anterior decía «inválido» en vez de «versión no admitida»), huecos de pruebas (una placa por objeto con negativa, bloqueada y en armado; «por color» con un bloque), costo O(n²) en `carryParts`, prefijos de id distintos en Patrón y Espejo, y un texto armado por concatenación. Todo corregido en la ronda 1 por dev-motor.
- **eval-codigo, ronda 2 (evaluador nuevo): 87.** Validación estricta en `.kura` y `kura_scene.json`, compatibilidad con versión 7 solo cuando se usa, copias sin vínculo al original, nadie se traslada dos veces, casos borde con pruebas y paridad app/MCP. Para 100, en orden: tolerancia de «cara plana» realista con prueba al ras (**hecha después de evaluar**: 1 µm y prueba de ruido float32); sacar el armado del bloque de `arrangeOnPlates`; en `plateSpread`, calcular acompañantes solo para piezas con bloque y un índice por id por vuelta; no escribir vínculos de una sola parte (hoy fuerzan la versión 7); no crear el vínculo al importar como referencia, o dejarlo como decisión; reutilizar el tipo `AddToast` y un ayudante común para `pieceId`/`plateId`; partir líneas largas de `modelIoActions.ts` y corregir una aserción que siempre se cumple en `plateSpreadPieces.test.ts`; consultar al autor si hace falta «Desvincular partes».
- **eval-funcional: 88** (sobre la compilación previa a la ronda 1 de código). Importar 92: vínculos correctos con piezas de 2 y 3 partes, instancias repetidas, piezas giradas e importación doble; `llaveros` da 35 vínculos; la ida y vuelta por el 3MF de la app los recupera. Repartir 88: rigidez ≤ 1,4e-5 mm en todos los criterios, «cara plana», Deshacer, mover a mano, selección parcial, bloqueos, partes ocultas y bloque que no cabe; Duplicar y Separar cuerpos según las reglas. Guardar y reabrir 92 (`.kura`, borrador y un proyecto anterior). Aviso 85: «7 piezas» y «60 piezas» con las dos acciones a la vista y reparación completa. Para 100: exportar cada pieza vinculada como un objeto de varias partes (lote siguiente); bajar los ~20 s de Repartir con `llaveros`; que el aviso de bloqueo diga que la pieza completa queda quieta y que el mensaje de reparación cuente bien (tras reparar 7 piezas dice «Se cerró 1 agujero grande») y confirme cuántas piezas reparó; la misma unidad «pieza» en el alcance y el resumen del panel; cubrir Cortar y Dividir, Repartir por MCP, «por grupo» con grupos reales, la cara plana con otra parte debajo y un `.kura` grande con vínculos.

**Decisiones de la sesión de lote, sin el autor.**
- Versión interior 7 del `.kura` para el vínculo, por la convención del códec (cada campo nuevo sube la versión para que una app anterior diga «versión no admitida»).
- Una principal bloqueada también se informa al repartir toda la escena (a diferencia de una pieza suelta bloqueada, las otras partes del bloque están libres y no se mueven).
- La recuperación del vínculo al reimportar el 3MF de escena entró en este lote (un campo acotado en `kura_scene.json`, unas 15 líneas); el laminador sigue recibiendo cada parte como objeto suelto, que es el lote siguiente.
- El recorrido nuevo abre la app sin enlazar los stores de desarrollo, para correr también contra producción.
- Tras la ronda 1 de código no se reevaluó lo funcional (88 sobre la compilación anterior); los cambios de la ronda quedan cubiertos por las suites, el recorrido nuevo y `flujo-principal` contra la compilación final.

**Consumo.**

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| dev-motor (lote y ronda 1) | Opus 5.5 | 63 min + 10 min | 222 702 |
| eval-codigo, ronda 1 | Opus 5.5 | 6 min | 186 227 |
| eval-funcional | Opus 5.5 | 38 min | 194 488 |
| eval-codigo, ronda 2 | Opus 5.5 | 7 min | 169 418 |
| Sesión de lote (análisis, revisión, verificación, registros) | Opus 5.5, esfuerzo `high` | unas 3 h | unos 260 mil de contexto |

La semana pasó de 6 % a 10 % (al cerrar los registros).

**Pendiente sin lote.** Los puntos 2 a 8 de eval-codigo, ronda 2; los puntos 2 a 5 de eval-funcional; exportar cada pieza como un objeto de varias partes en el 3MF (lote siguiente de este tema).


## 10-dic-2026 · Dividir no deja astillas fundidas que se solapan (consulta 27, lote 1), carril funcional (unido por excepción, consulta 29; código 87, funcional 76)

Rama `fix/dividir-astillas`, desde `main` `5fcc94e2`, en el directorio principal; 7 commits, de `ee30b696` a `905886de`. Quedó sin unir tras las 2 rondas y el autor decidió unirla **por excepción** (consulta 29: «A: unir por excepción»): unión `e1d1062d` del 10-dic. Coordinó una sesión de lote en Opus 5.5 con esfuerzo `high` (regla 13). Los 10 criterios los fijó el orquestador (`.eval-tmp/orquestador/criterios-dividir-astillas.md`) y están numerados en `docs/TRASPASO.md`.

**Diagnóstico (criterio 1).** El solape no lo crean las uniones ni `completeSplit`, sino `buildBodies`. La malla reparada del busto de Anubis es un solo componente, pero se cruza consigo misma cerca del plano z = 19,5: al cortarla, la punta del pliegue queda como cuerpo aparte metido dentro de la pieza de su celda (astilla de 2,338 mm³ dentro de B1b·2 con 2,0723 mm³ de solape; 2,306 mm³ dentro de A1b·2 con 2,0542). `buildBodies` fundía esa astilla en la pieza de abajo (B1a, A1a; `SPLIT_FRAGMENT_MERGED`, saliente 0,61 mm) y el solape pasaba a ser entre piezas: son exactamente los 2,07 y 2,05 mm³ que daba Comprobar encaje. Las astillas de 0,29 mm³ (A3a, B3a) no se solapan con nada: son las que daban los «Justo». Prueba que falla con una pieza generada: `ee30b696`. Detalle: `.eval-tmp/agentes/dev-motor-astillas-diagnostico.md`.

**Qué cambió** (`src/engine/split/`).
- `buildBodies` en tres pasos: descarta las astillas bajo el umbral de descarte (informa solo el material perdido: la parte metida en otro cuerpo de su celda no cuenta; `splitSlivers.ts`); une en uno los cuerpos de una misma celda que se solapan más de 0,001 mm³ (`splitOverlaps.ts`, por cadenas); y funde los fragmentos bajo `minFragmentMm3` en una vecina solo si no quedan solapados con otra pieza (búsqueda por cajas, celdas diagonales incluidas), o los deja como pieza propia (`SPLIT_FRAGMENT_KEPT`). Aviso nuevo `SPLIT_PIECES_OVERLAP` (pieza, otra, volumen) si queda un solape, con textos en los 6 idiomas (`funcionalR2.ts`). Umbrales sin cambio; la constante de solape (`SPLIT_OVERLAP_EPS_MM3`) es absoluta, 0,001 mm³, como fija el criterio 4.
- Volumen de control (`splitExecute.ts`): lo cortado se sigue comparando con el modelo original (tolerancia de siempre, `ASSEMBLY_VOLUME_MISMATCH`); si la malla se cruza consigo misma, las piezas se comparan con el sólido real y el resultado trae `solidVolumeMm3` (en MCP, `volumes.solid`). `docs/MCP.md` no describe esos volúmenes: sin cambios.
- Estructura: `Cell`, `cellKey` y `SplitBody` pasan a `splitCell.ts`; `buildBodies` devuelve el tipo `BuiltBodies`.

**Quién usa `buildBodies`.** `splitExecute.ts` (Dividir automático, a mano e inclinado; también el comando y el MCP) y `splitOccupancy.ts` (piezas previstas del plan, que siguen coincidiendo con la ejecución; prueba propia). «Por zonas» no lo usa (su descarte está en `zoneCutExecute.ts`): sin cambios.

**Medidas.**

| | Antes | Después (código final) |
|---|---|---|
| Busto, cama 120 × 120 × 130: piezas | 16 | 16 |
| Busto: avisos | 4 `SPLIT_FRAGMENT_MERGED` de astillas de 0,29 a 2,3 mm³ | ninguno; 5 astillas descartadas, 1,1 mm³ perdidos (los otros 4,1 estaban dentro de otras piezas) |
| Busto: solape máximo entre pares | 2,0723 mm³ | 0,00084 mm³ |
| Busto: Comprobar encaje | 2 choques, 3 «Justo», 55 uniones de corte | 0 choques, 0 «Justo», 60 uniones de corte |
| Busto: tiempos (plan + ejecución) | 5,2 + 9,7 s | 3,5 + 5,3 s |
| Saitama (cama 50 × 50 × 60) | 10 piezas, 32 fusiones, 2 descartes | 9 piezas (B1b·1 y B1b·2 se solapaban 0,0019 mm³ y se unen); las 5 fusiones de menos de 1 mm³ pasan a descarte; solape máximo 0,00069 mm³; 26,2 + 30,0 s (antes 43,6 + 47,0) |

Casos del primer evaluador funcional (cuerpos solapados en una misma celda: diente, lámina, laja, cáscara anidada, dientes en una pared, cilindro cruzado, diente en la pared de un hueco): de 1 a 6 choques y hasta 767 000 mm³ de solape antes de la ronda 1; 0 y 0 después. La prueba con el busto y Saitama vive fuera de git (`.eval-tmp/investigacion-encaje/h_medir.inv.test.ts` y `ronda2/`).

**Pruebas revisadas (regla 10).** `splitTinyFragments`, `splitFragmentMerge`, `splitHollow`, `splitSolidRegression` (con su snapshot), `zonesCut`, `splitConnectorMatrix`, `splitMagnet*`, `splitThinWall`, `splitJointDefaults`, `ux9Textos`, `mcp-server` (`splitZonesSchemaParity` y el resto de la suite), `e2e/qa25d-varios` (solo imprime textos), `flujo-principal`, `dividir-hueco` y `encaje-ui`. Ninguna se actualizó. No había pruebas de rendimiento de dividir. Nuevas: `splitSliverOverlap.test.ts`, `splitOverlaps.test.ts`, `splitBodies.perf.test.ts` (esfera de 524 288 triángulos con fragmentos: 1,0 a 1,5 s, tope 4 s) y `e2e/dividir-astillas.spec.ts` (dos recorridos solo por la interfaz; con el código anterior fallan).

**Verificación sobre el código final (rama).** `npx tsc -b`: bien. `npm test`: 5456 de 5456 (715 archivos). `npm run mcp:test`: 324 de 324. `npm run build` y `check-dev-hooks`: bien. `e2e/dividir-astillas.spec.ts` contra desarrollo en 5189: **3 corridas seguidas, 2 de 2 cada una**. `flujo-principal`, `dividir-hueco` y `encaje-ui`: 8 de 8. No se subió nada: sin corrida en GitHub.

**Notas** (a ciegas, sin bloqueos duros).
- **eval-codigo, ronda 0: 74.** Pedía unir el fragmento con el cuerpo de su celda con el que se solapa (hecho en la ronda 1), fundir primero y descartar después (no se hizo: el criterio 2, aprobado por el autor, fija lo contrario) y acotar el costo de las intersecciones.
- **eval-funcional, ronda 0: 64.** El busto quedaba bien, pero los cuerpos solapados de una misma celda sobre el umbral de descarte quedaban como pieza propia metida en la principal (de 12 a 767 000 mm³ de choque). Corregido en la ronda 1.
- **eval-codigo, ronda 1: 84.** Control de volumen debilitado (la referencia pasaba a ser lo cortado), intersecciones repetidas, sin aviso si quedaba solape, celdas diagonales sin mirar. Corregido en la ronda 2.
- **eval-funcional, ronda 1: 88** (sobre la compilación de la ronda 1). 34 divisiones sin solapes entre piezas; para 100: cáscaras coincidentes con las caras del modelo (entrada degenerada) y el volumen descartado inflado cuando la astilla estaba dentro de otro cuerpo (corregido en la ronda 2).
- **eval-codigo, ronda 2: 87.** Diseño en tres pasos legible, cajas antes de cada intersección, pruebas que detectan el fallo, i18n completo. Para 100, en orden: el aviso `SPLIT_PIECES_OVERLAP` sale dos veces si el respaldo de la unión deja un fragmento conservado; el sólido real se activa con cualquier solape mayor que 0 (debería usar `SPLIT_OVERLAP_EPS_MM3`); la comparación de lo cortado corre aunque `validateAssembly` sea `false` y puede dar un segundo `ASSEMBLY_VOLUME_MISMATCH`; dos astillas solapadas cuya unión supera el umbral se descartan (consecuencia del orden aprobado, decisión del autor); faltan pruebas del respaldo con fragmentos, de `volumes.solid` en MCP y de esos dos puntos de volumen; bajar el tope de la prueba de rendimiento pequeña; ruta absoluta de la captura del recorrido.
- **eval-funcional, ronda 2: 76** (sobre la compilación final). Las piezas nunca se solapan entre sí, las astillas se descartan o se unen bien, el busto cuadra al 0,001 % en tres variantes y Comprobar encaje da 0/0/60 en motor y en la app. Baja por el volumen: si dos cáscaras que se cruzan quedan en una celda acotada por varios planos, el corte de Manifold las deja como **un solo cuerpo** que se solapa consigo mismo; no se detecta, y la pieza y el sólido real informados quedan con más volumen del real, sin aviso (dos esferas solapadas en cama de 40³: +4,04 %; esferas con barras finas: +1,67 % sin conector y +5,55 % con espigas). La pieza se imprime bien; el fallo es de información. Para 100: detectar el cuerpo que se solapa consigo mismo y limpiarlo o avisar; validar el sólido real contra una unión independiente cortando por varios ejes; revisar piezas con varios cuerpos sueltos con espigas. Fuera de alcance, anotado: choques de 0 mm³ y espesor cero en caras de corte, y pares «Justo» entre piezas que no son pareja por fragmentos grandes fundidos (busto escalado ×1,3).
- Nota de la sesión: el «volumen cuadra con el sólido del modelo» lo agregó la sesión al alcance de los evaluadores funcionales de las rondas 1 y 2; la sección «Evaluación» de la especificación pide solo que las piezas no se solapen, que no queden astillas y que las uniones de corte sigan completas, y eso el evaluador de la ronda 2 lo da por cumplido.

**Decisiones de la sesión de lote, sin el autor.**
- No se aplicó «fundir primero y descartar después» (eval-codigo, ronda 0): contradice el criterio 2.
- Los cuerpos de una misma celda que se solapan se unen en uno, de cualquier tamaño (lo pidieron los dos evaluadores de la ronda 0): son el mismo sólido del modelo y la unión no sale de la celda. Saitama baja de 10 a 9 piezas por eso.
- Con malla que se cruza consigo misma, las piezas se comparan con el sólido real y lo cortado con el modelo original (en vez de la referencia única de antes, que contaba dos veces lo solapado).
- Aviso nuevo `SPLIT_PIECES_OVERLAP` en vez de ampliar `SPLIT_FRAGMENT_KEPT`.
- Fuera del lote: mallas degeneradas con cáscaras coincidentes con las caras del modelo, redondear «0 mm³» a «< 0,01», y el aviso `SPLIT_FRAGMENTS_DISCARDED` que sale dos veces en el resultado (viene de antes del lote).
- La rama quedó sin unir: tras las 2 rondas, eval-funcional dio 76. La unión por excepción la decidió el autor (consulta 29).

**Consumo.**

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| dev-motor (diagnóstico y arreglo) | Opus 5.5 | 35 min | 240 321 |
| dev-motor, ronda 1 | Opus 5.5 | 22 min | 316 932 |
| dev-motor, ronda 2 | Opus 5.5 | 26 min | 208 299 |
| eval-codigo, ronda 0 | Opus 5.5 | 2 min | 105 192 |
| eval-funcional, ronda 0 | Opus 5.5 | 15 min | 216 675 |
| eval-codigo, ronda 1 | Opus 5.5 | 3 min | 131 742 |
| eval-funcional, ronda 1 | Opus 5.5 | 16 min | 212 811 |
| eval-codigo, ronda 2 | Opus 5.5 | 3 min | 136 066 |
| eval-funcional, ronda 2 | Opus 5.5 | 27 min | 235 854 |
| Sesión de lote (análisis, revisión, verificación, registros) | Opus 5.5, esfuerzo `high` | unas 3 h | unos 250 mil de contexto |

La semana pasó de 11 % a 15 %.

**Cierre por excepción (consulta 29).** Antes de unir se midió en `main` (`6c320dac`, sin el código de la rama) el caso del último evaluador funcional: dos esferas solapadas en cama de 40³ informaban 247 849,6 mm³ frente a 192 420,6 reales (**+28,8 %**, 44 piezas) y las esferas con barras finas en cama de 60³, 1 154 237,2 frente a 811 708,3 (**+42,2 %**, 75 piezas), con el exceso repartido en piezas que se solapaban (avisos `ASSEMBLY_INTERFERENCE`). Sobre la unión, el mismo caso da +4,04 % (27 piezas) y +1,67 % (36 piezas): la rama no empeora el volumen informado, lo reduce; el exceso que queda está dentro de una sola pieza y no lleva aviso. Suites sobre la unión: `npm test` 5456 de 5456 (715 archivos), `npm run mcp:test` 324 de 324, `npm run build` y `check-dev-hooks` bien, y `e2e/dividir-astillas.spec.ts` contra desarrollo en 5189: 2 de 2. Resultado en GitHub sobre `c387acaf`, que incluye la unión `e1d1062d`: los 4 trabajos de «Kurra Studio CI» en verde (corrida 48632158985: MCP, Web/TypeScript/Manifold, E2E con la compilación de producción y Tauri en Rust) y CodeQL en verde (48632158956); lo comprobó también el orquestador. Consumo del cierre: sesión de lote en Opus 5.5, esfuerzo `high`, unos 30 min y unos 60 mil tokens nuevos de contexto, sin agentes.

**Pendiente.** Diseño breve para detectar el cuerpo que se solapa consigo mismo (una pieza formada por cáscaras que se cruzan puede informar entre 1,7 % y 5,5 % más volumen del real, sin aviso; la pieza se imprime bien; falta un diseño breve). Los puntos de eval-codigo ronda 2 y de eval-funcional ronda 2 listados arriba.

## 10-dic-2026 · Comprobar encaje mide el espesor real del solape (consulta 27, lote 2), carril funcional (unido en la tercera ronda, consulta 31; código 87, funcional 86)

Rama `fix/encaje-espesor-real`, desde `main` `3ab22843`, en el directorio principal; 11 commits, de `c3eaf04b` a `6bb24e78`, no subida. Coordinó una sesión de lote en Opus 5.5 con esfuerzo `high` (regla 13), de 17:01 a unas 19:30. Los 12 criterios los fijó el orquestador (`.eval-tmp/orquestador/criterios-encaje-espesor-real.md`) y están numerados en `docs/TRASPASO.md`. **Quedó sin unir**: tras las 2 rondas de corrección, eval-funcional dio 72 (mínimo 85).

**Diagnóstico (criterio 1).** (a) Dos cubos de 6 mm girados 30°/30° y solapados 0,0001 mm: salía choque de 0,004 mm³ escrito «0 mm³», `depthMm` 3 (lado menor de una zona de 3,0 × 7,5 × 7,8 mm) y «separa unos 3,25 mm». (b) Lámina de 1 mm entre cubos girados: volumen 100 mm³ bien, pero `depthMm` 5,87 (lado menor de la caja) y «separa 6,12». Detalle: `.eval-tmp/agentes/dev-motor-encaje-diagnostico.md`.

**Qué cambió** (`src/engine/fitCheck/`). `overlapThickness.ts`: espesor real por muestreo de la superficie de cada parte de la intersección (`decompose`) contra el BVH de la otra pieza (vértices, centros y búsqueda por patrón en los triángulos más hondos; con paso sobre 3000 triángulos); copias encimadas por 2·volumen ÷ área. `FIT_MIN_OVERLAP_MM = 0,01` (contacto bajo él, con las reglas que ya existían); `MAX_MEASURED_PARTS = 16` partes por par. Las parejas de corte comparan `CUT_JOINT_MAX_OVERLAP_MM` (sin cambio) con el espesor real. «separa» (`separationSearch.ts`): el movimiento más corto por un eje, entre los candidatos probados, que deja el par sin choque (comprobado con intersecciones, tope de 8 por par, cancelable) y alargado hasta la holgura deseada; redondeo hacia arriba. «menos de 0,01 mm³» con claves nuevas en 6 idiomas. Un contacto entre caras coplanares ya no informa el punto en el origen (three-mesh-bvh deja el segmento en 0,0,0; ya pasaba antes del lote con volumen bajo `FIT_MIN_VOLUME_MM3`). `kura_check_fit` describe `depthMm` y el mínimo; `docs/MCP.md` sección 5 y tabla. «agrandar» y `pairApprox.ts` sin cambio (la ruta aproximada sigue dando choque de ~1,26 mm³ al caso 1a).

**Medidas** (motor, mismas piezas antes y después; `.eval-tmp/investigacion-encaje/*-encaje-{antes,final}.log`).

| | `main` | Rama (código final) |
|---|---|---|
| Saitama, cama 50 × 50 × 60 (9 piezas) | 3 choques, 2 «Justo», 5 uniones de corte; 15,0 s | 0 choques, 4 «Justo», 6 uniones de corte; 11,1 a 13,1 s |
| Busto de Anubis, cama 120 × 120 × 130 (16 piezas) | 0 choques, 0 «Justo», 60 uniones de corte; 6,7 s | igual; 4,0 a 5,0 s |

Saitama par por par (los 4 choques de la investigación eran 3 en este `main`: B1b·1 × B1b·2 ya no existe porque el lote 1 unió esas piezas). B1a × B1b (copia simplificada; antes choque «0 mm³», profundidad 6,84, «separa 7,09»): unión de corte; espesor 0,0273 mm en la copia simplificada (0,0031 en la malla completa): queda unión porque no pasa de 0,05, no porque baje de 0,01. B1a × B2a·2 (antes 0,001 mm³, profundidad 1,6, «separa 1,85»): «Justo» 0, espesor 0,0045. B2a·1 × B1b (antes «0 mm³», profundidad 0,03): «Justo» 0, espesor 0,0010. Los «Justo» de 0,064 y 0,102 mm siguen iguales. Piezas generadas (criterios 2 a 6): 0,2 / 1 / 5 mm alineadas y giradas, esquina 2, pared curva 0,05, 0,005 contacto, 0,02 choque, hueco 0,06 «Justo»: todo dentro de tolerancia; `fitCheck.perf.test.ts` sin tocar umbrales (más un caso de pieza encerrada, 5,8 s con el umbral existente de 15 s).

**Pruebas revisadas (regla 10).** Actualizadas o nuevas: `fitCheckThickness`, `fitCheckThicknessRoutes`, `fitCheckSeparate`, `fitCheckSeparationSearch`, `fitCheckContactPoint`, `fitCheckTestUtils` (nuevos), `fitCheck.perf` (caso nuevo), `fitCheckText` y `fitCheckPanel` (texto «menos de 0,01 mm³»), `e2e/encaje-espesor.spec.ts` (nuevo; 3 de 3 seguidas con el código de la primera entrega). Sin cambios: `fitCheck`, `fitCheckCutJoint`, `fitCheckAfterFit`, `splitMagnetFit`, `threadPairFit`, `threadsScrewFit`, `fitCheckBus`, `layout.store`, `fitCheckModule`, `storeEngineFlows`, `functional`, `checkFitTool`, `fitCheckModuleTool`, `headlessEquivalence`; e2e `encaje-ui`, `qa20-ver-encaje`, `qa20-encaje-pesado`, `flujo-principal`, `dividir-astillas` (11 de 11 y 2 de 2 con la primera entrega); revisados con grep: `e2e/docs/capturas-encaje`, `placas-armado`, `placas-usab`, `qa22-ajustes`.

**Verificación sobre el código final (rama, `6bb24e78`).** `npx tsc -b`: bien. `npm test`: 5491 pasan y 10 omitidas en 720 archivos; `src/core/__tests__/splitZonesOperations.test.ts` falló al cargar en la corrida completa (error del motor de Dividir por zonas, que no usa este código) y corrido solo pasa 10 de 10. `npm run mcp:test`: 324 de 324. `fitCheck.perf.test.ts`: 2 de 2 con los umbrales de siempre. No se corrió `npm run build` del repositorio (la compilación de evaluación salió en `.eval-tmp/dist-encaje` sin errores). Los recorridos de navegador no se repitieron sobre las rondas 1 y 2 (la rama no se une). No se subió nada: sin corrida en GitHub.

**Notas** (a ciegas, sin bloqueos duros).
- **eval-codigo, ronda 0: 86.** Pedía acotar el «separa» de respaldo, pruebas de las rutas nuevas (copia simplificada, muestreo con paso), un solo criterio de «menos de 0,01 mm³» y comentarios. Hecho antes de la evaluación funcional (y de paso: copias encimadas ocultaban un choque de 1000 mm³).
- **eval-funcional, ronda 0: 70** (compilación `a00678fc`). Medida exacta, pero «separa» no liberaba solapes de más de media pieza, pasadores metidos a medias ni piezas encerradas (regresión del lote: antes liberaba el lado de la caja). Corregido en la ronda 1.
- **eval-codigo, ronda 1: 84.** Dos criterios de «libre», costo sin tope, duplicados, umbral en ms en la suite normal, fuga si `intersect` lanza. Corregido en la ronda 2.
- **eval-funcional, ronda 1: 84** (compilación `d1cfa2ee`). «separa» dejaba ~0,21 mm en piezas giradas y el redondeo dejaba 0,249. Corregido en la ronda 2.
- **eval-codigo, ronda 2: 86.** Para 100: medir contra `main` el caso de pieza encerrada; descartar astillas antes del tope de 16 partes (hoy, 16 astillas grandes podrían ocultar un choque chico y hondo); `bvhOf` repetido en pruebas; opción `indirect` del BVH dispareja; `AXES` y `boxOf` a un módulo común.
- **eval-funcional, ronda 2: 72** (compilación `6bb24e78`). Profundidad exacta en más de 30 escenas, umbral de 0,01 respetado, nunca «0 mm³», «separa» libera en 16 de 17 casos, la app coincide con el motor. Baja por un defecto **introducido por el lote**: una pieza encerrada en una cavidad cerrada (imán de 10 × 10 × 3 en bolsillo cerrado de 9,99 × 9,99 × 2,99, bola en cascarón) da una intersección hueca que `decompose()` parte en la cáscara exterior (volumen positivo) y la interior (negativo); se mide solo la positiva, que es la pieza entera: un contacto de 0,005 sale «Choque 300 mm³» (real 1,598) y una bola en cascarón ri 4,97 da 522,86 mm³ (real 9,36). En `main` el volumen era el real (el choque también era falso). Además: «separa» no deja la holgura si el par se toca en otro lado (cubo en una U), un pasador descentrado recibe «separa» en vez de «centrar y agrandar», copias encimadas con profundidad 10, redondeo distinto entre panel y texto (31,2 y 31,24).
- Fuera de alcance, anotado sin corregir: pares sobre copia simplificada miden unos 0,025 mm menos (choques de menos de ~0,035 pasan por contacto; una unión de corte corrida 0,03 sale choque 0,051), piezas del mismo corte que Dividir no registró como pareja salen «Justo» 0 (Saitama B1a × B2a·2 y B2a·1 × B1b), el panel no muestra el espesor y no abrió sin selección tras abrir un segundo proyecto, y `depthMm` sigue la definición fijada (un solape de 8 mm entre cubos de 10 mide 2, lo que sobresale).

**Decisiones de la sesión de lote, sin el autor.**
- El caso de 0,03 mm entre piezas del mismo corte que queda como unión (eval-funcional, ronda 0) no se corrigió: es lo que pide el criterio 4.
- Se aplicaron las correcciones de eval-codigo de la ronda 0 antes de la evaluación funcional, para evaluar el código final.
- «separa» pasó a buscar un movimiento que libere (con intersecciones) en vez de solo espesor + holgura: el criterio 5 pide que libere en los casos del criterio 2, y la regla simple empeoraba los solapes hondos.
- Las rondas 1 y 2 usaron un dev-motor nuevo cada una (el primero tenía el contexto muy cargado).
- La prueba «barra que atraviesa una pared» cambió su cifra de 2,25 a 13,25 (la anterior no liberaba).
- La rama no se unió: tras las 2 rondas eval-funcional dio 72.

**Consumo.**

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| dev-motor (diagnóstico, arreglo, MCP, e2e) | Opus 5.5 | 55 min | 278 553 |
| dev-motor, punto en el origen y pulido de código (mismo agente) | Opus 5.5 | 10 min | 328 937 de contexto final |
| eval-codigo, ronda 0 | Opus 5.5 | 5 min | 142 009 |
| eval-funcional, ronda 0 | Opus 5.5 | 8 min | 178 217 |
| dev-motor, ronda 1 | Opus 5.5 | 7 min | 169 337 |
| eval-codigo, ronda 1 | Opus 5.5 | 3 min | 161 766 |
| eval-funcional, ronda 1 | Opus 5.5 | 29 min | 191 972 |
| dev-motor, ronda 2 | Opus 5.5 | 10 min | 194 787 |
| eval-codigo, ronda 2 | Opus 5.5 | 4 min | 156 671 |
| eval-funcional, ronda 2 | Opus 5.5 | 9 min | 168 807 |
| Sesión de lote (análisis, medición, revisión, registros) | Opus 5.5, esfuerzo `high` | unas 2 h 30 min | unos 350 mil de contexto |

### Ronda 3 (10-dic, noche; aprobada por el autor como excepción al tope de 2 rondas, consulta 31)

Solo el defecto de la pieza encerrada en una cavidad cerrada. Coordinó una sesión de lote nueva (Opus 5.5, esfuerzo `high`), de 20:20 a 22:00 aprox., en el directorio principal sobre la misma rama. Commits `73b6ea31` (prueba que falla), `c1978bc2` (arreglo), `33dd6478` (`docs/MCP.md`), `8294f2b1` (consejo «Justo» sin mover) y `3e306ad5` (cabecera). Unión en `main`: `3edec4d2`.

**Diagnóstico.** La intersección de una pieza encerrada es hueca; `decompose()` la entrega como el cuerpo exterior (volumen positivo, la pieza entera) y la superficie de la cavidad (volumen negativo), y solo se medía el primero.

| Caso (piezas generadas) | Rama en `6bb24e78` | `main` | Ahora |
|---|---|---|---|
| Bola r 5 en cascarón cerrado ri 4,995 (0,005 mm; real 1,565 mm³) | choque 522,28 mm³, depth 10 | choque 1,565, depth 10 | «Justo» 0, sin ofrecer moverla |
| Imán 10 × 3 × 10 en bolsillo cerrado 9,99 × 2,99 × 9,99 (real 1,598) | choque 300, depth 3 | choque 1,598, depth 3 | «Justo» 0, sin ofrecer moverlo |
| Bola en cascarón ri 4,8 (0,2 mm; real 60,200 en la malla de la prueba) | choque 522,28, depth 0,2 | choque 60,2, depth 10 | choque 60,200, depth 0,200, «agranda 0,45 por lado» |
| Imán en bolsillo 9,6 × 2,6 × 9,6 (real 60,384) | choque 300, depth 0,2 | choque 60,384, depth 3 | choque 60,384, depth 0,200, «agranda 0,45 por lado» |

**Qué cambió.** `src/engine/fitCheck/intersectionParts.ts` (nuevo): cada cavidad de la intersección vuelve al cuerpo que la encierra (`cavityHosts` de `meshCavities.ts`, por contención real) y la parte se mide entera: volumen neto, área total y espesor sobre la superficie exterior y la de la cavidad juntas. Las partes se ordenan por 2·volumen ÷ área (antes por volumen), así las astillas más delgadas que el mínimo quedan al final y no consumen el tope de 16 partes por par (prueba con 20 láminas y un cubo grueso). `runFitCheck.ts`: con volumen en común sin choque la holgura es 0 (la bola de 0,005 salía «Justo» 0,005). Con esa intersección hueca el consejo «Justo» es `fitCheck.rec.tightEnclosed` (agrandar o achicar, sin dirección; 6 idiomas): mover una pieza encerrada no la libera. Un roce de 0,005 entre dos cubos sigue ofreciendo separar (prueba). Constantes, textos existentes y criterios sin cambio. Pruebas nuevas: `fitCheckEnclosed.test.ts` (7).

**Verificación.** Rama (`3e306ad5`): `npx tsc -b` limpio; `npm test` 721 de 721 archivos y 5508 pruebas, con `splitZonesOperations.test.ts` en verde dentro de la suite completa (en la ronda 2 falló al cargar y pasó sola; esta vez pasó las dos veces que corrió la suite completa, así que no se investigó en `main`); `npm run mcp:test` 324 de 324; `e2e/encaje-espesor.spec.ts` 3 de 3 seguidas; `encaje-ui`, `qa20-ver-encaje`, `qa20-encaje-pesado`, `flujo-principal` y `dividir-astillas` 13 de 13 (servidor de desarrollo en 5189). Sobre `main` con la unión: `npx tsc -b`, `npm test` (721/5508), `npm run mcp:test` (324) y `npm run build` en verde. `npm run test:perf` sobre `main` con la unión: la corrida completa se cortó por el tope de 15 min de la sesión, con un trabajo pesado de otro proyecto del autor ocupando el equipo (`tools/tramo.mjs`, «pc_heavy»), y alcanzó a marcar 6 fallas: `meshBodies` (1016 ms contra 1000), `detail` (esfera de 300 mil triángulos), `zonesRealModels` (16,4 s contra 15), `magnetDenseMesh` (507 ms contra 300), `threeMfMeshScan` y `simplifyRealModels` (tinker). Corridas de a una: `fitCheck.perf` 2 de 2, `meshBodies`, `detail`, `zonesRealModels`, `magnetDenseMesh` y `threeMfMeshScan` en verde (eran tiempos por la carga; ninguna usa código del lote). `simplifyRealModels.perf` sigue fallando, y no por tiempo: tinker reparado, la versión segura baja de 183 306 a 181 602 triángulos (−0,9 %) y la prueba exige menos de 164 975,4 (−10 %). Falla igual, con las mismas cifras, en `998f8986` (`main` sin el lote, en una copia de trabajo temporal ya quitada): es anterior al lote y ajena a él. El origen probable es `ac33ad29` (Simplificar: el tope de volumen de la regla destructiva baja de 25 % a 10 %), **no verificado**. El orquestador decidió unir igual y anotarla como pendiente (opción A). Logs: `.eval-tmp/orquestador/perf-tinker-main-998f8986.log` y `perf-tinker-con-lote.log`.

**Pasada propia** (motor sobre los `.kura` regenerados con `3e306ad5`): generadas iguales a la ronda 2 (0,2 / 1 / 5 alineadas y giradas, esquina 2, pared curva 0,05, 0,02 choque, 0,005 contacto, hueco 0,06 «Justo»); encerradas como en la tabla (bola 0,2: 60,27 mm³ con 128 segmentos, 60,35 analítico); cascarón con holgura 0,3: «bien» 0,3. Saitama: 0 choques, 4 «Justo» (0, 0, 0,064, 0,102), 6 uniones de corte, 13,2 s (tope 18,75); busto: 0, 0 y 60, 5,3 s (tope 8,4).

**Notas** (a ciegas, sin bloqueos duros).
- **eval-codigo: 87** (diff `6bb24e78..HEAD`). Correcto y acotado, reusa `cavityHosts`, sin fugas de Manifold, pruebas que fallan si se rompe. Para 100: que `measureIntersection` diga si alguna parte es hueca (hoy el caso de contacto descompone y busca cavidades dos veces); que la zona y el punto de una parte hueca caigan en el cruce y no en el centro de la cavidad; pruebas de un vaso abierto con la pieza rozando dentro, de una cavidad sin cuerpo y de una cavidad antes que su cuerpo; sumar el solape a `missingMm` de `tightEnclosed` o anotar que se desprecia; documentar que `closest` no cuadra con holgura 0 cuando hay solape.
- **eval-funcional: 86** (compilación de producción `3e306ad5` en el 5241, motor y MCP). Promesas de medida, mínimo, pieza encerrada, huecos reales, modelos reales y paridad web = motor = MCP cumplidas con cifras exactas contra su propia medición (volumen con Manifold, espesor por muestreo de 40 mil puntos); los 13 «separa» que probó liberan y dejan la holgura pedida; busto 60 uniones con volumen máximo 0,0008 mm³. Para 100: la dirección de «sepáralas» en un «Justo» con holgura 0 sale de una diferencia de puntos casi nula (ruido: en cara a cara y en Roce 0,005 mover A hacia +X choca; en Saitama B1a × B2a·2 no libera); «agranda» ignora la penetración hacia el lado abierto de un bolsillo (imán metido 1 mm en el fondo de un bolsillo abierto arriba: pide 0,45 por lado en X y el choque sigue); «sepáralas {missingMm}» de un «Justo» no alcanza la holgura en piezas giradas u orgánicas (0,212 y 0,191); un bolsillo con paredes al ras debería pasar a «agranda»; encabezado «31,2 mm³» y texto «31,24 mm³». Aparte, sin puntuar: pares de piezas no vecinas de Saitama salen «unión de corte» aunque se separen 0,15 mm; en las aristas cóncavas de un bolsillo cerrado su medición llega a 0,28 y el motor informa 0,2.

**Incidente.** Al medir `main`, el dev-motor creó un worktree con una unión a `node_modules`; `git worktree remove --force` siguió la unión y empezó a borrar el `node_modules` del repositorio. Lo cortó en unos 2 minutos: se perdió `node_modules/.bin` (y `.package-lock.json`); lo rehízo con `npm rebuild --ignore-scripts`, sin red. `npm ls` no muestra paquetes faltantes y todas las suites pasaron después. Para la próxima: quitar la unión con `rmdir` antes de `git worktree remove`.

**Decisiones de la sesión, sin el autor.**
- Se pidió al dev un ajuste más allá de la medida: con una pieza encerrada en contacto, el consejo «Justo» decía «o sepáralas 0,25 mm hacia …», un movimiento que no la libera; el encargo pide que el consejo no prometa eso. Se resolvió con una clave nueva (6 idiomas) solo para ese caso; los demás «Justo» quedan igual.
- La evidencia del evaluador de la ronda 2 se movió a `.eval-tmp/eval-encaje-r2-evidencia/` para que los evaluadores nuevos trabajaran a ciegas.
- Conflictos de la unión en `docs/TABLERO.md` y `docs/TRASPASO.md` (del commit de arranque del lote): se tomó la versión de `main` y se actualizaron a mano.

**Consumo, ronda 3.**

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| dev-motor (prueba, arreglo, consejo «Justo» sin mover) | Opus 5.5 | 17 min | 179 304 |
| eval-codigo | Opus 5.5 | 2 min | 108 400 |
| eval-funcional | Opus 5.5 | 26 min | 185 770 |
| Sesión de lote (lectura, integración, suites, recorridos, pasada propia, cierre) | Opus 5.5, esfuerzo `high` | 1 h 50 min aprox. | unos 290 mil de contexto |

Semana de uso: 21 % al empezar y 23 % al cerrar.

## 11-dic-2026 · Repartir: casilla para separar las partes de una pieza (consulta 28), carril funcional (cerrado en la primera ronda; código 87, funcional 88)

Rama `feat/repartir-separar-partes`, desde `main` `66f03c3d`, en el directorio principal; unida en `4873de01`. Trabajo de la noche del 10 al 11-dic. **Coordinó el orquestador (Fable 5.2) con agentes directos**, no una sesión de lote en Opus: la app rechazó `start_session` porque el turno no venía de un mensaje del autor (ver `docs/DECISIONES.md`, 11-dic). Los 10 criterios los fijó el orquestador tras la consulta 28 («A: casilla en Repartir»).

**Criterios (10).** Motor: 1) opción booleana con valor por defecto verdadero y, con él, plan e informe idénticos a los de antes; 2) en falso, cada parte se reparte suelta en las cuatro formas y con «una placa por color» ninguna placa queda con dos colores; 3) al aplicar en falso, las partes movidas quedan sin vínculo y las quietas lo conservan, el informe dice cuántas piezas se separaron, un Deshacer lo devuelve todo y la vista previa no suelta nada; 4) después de separar, las partes son objetos sueltos, y guardar y reabrir conserva el resultado. Panel: 5) casilla marcada, con ayuda, solo si hay piezas de dos o más partes, con teclado, nombre accesible y sin cortes a 1024 px; 6) el resumen y el aviso dicen cuántas piezas se separan, en los 6 idiomas. MCP: 7) `kura_arrange_on_plates` acepta el parámetro y devuelve la cifra. Pruebas y registros: 8) recorrido de navegador que pasa 3 veces seguidas y `flujo-principal` en verde; 9) pruebas afectadas revisadas; 10) registros al día.

**Qué cambió** (21 archivos, +825 −34).
- **Motor** (`fbfe175c`): `ArrangeOptions.keepPartsTogether`, verdadero en `ARRANGE_DEFAULTS`. En falso, `plateArrange.ts` y `plateSpread.ts` no arman bloques por vínculo: cada parte se reparte como objeto suelto; los agregados y negativos de grupo siguen con su pieza. El informe trae `separated`, las piezas de dos o más partes que se separan.
- **Aplicar** (`eb555c8a`): `releasedParts` y `unlinkParts` en `src/core/scene/pieceLinks.ts`. Con la opción en falso, las partes que el reparto movió pierden `pieceRef` en el mismo paso de Deshacer; las quietas (bloqueadas, en placa bloqueada o fuera del alcance) lo conservan. La vista previa y `dryRun` no sueltan nada. El estado de la opción vive en `src/store/plateArrangePanel.ts` y no se recuerda.
- **Comando y MCP** (`18e66989`): `arrange_on_plates` (`src/core/bus/plateArrangeSchema.ts`) y `kura_arrange_on_plates` (`mcp-server/src/plateTools.ts`) aceptan `keepPartsTogether` (un valor que no es booleano se rechaza) y devuelven `separated`. `docs/MCP.md` regenerado.
- **Panel** (`6b74b604`): `src/components/plates/PlateArrangeKeepParts.tsx`, bajo la orientación; aparece solo si entre las piezas a repartir hay alguna de dos o más partes. Resumen «Se separarán N piezas» y aviso «N piezas separadas». Cuatro claves nuevas en los 6 idiomas (`src/i18n/locales/placasRepartirUi.ts`).
- **Recorrido** (`deb8114f`): `e2e/repartir-separar-partes.spec.ts`. `bd287c27` deja la prueba con `llaveros.3mf` sin tipos de Node para que `tsc -b` pase.

**Decisiones del orquestador en los criterios.** La casilla rige con las cuatro formas de repartir; solo aparece si hay piezas de dos o más partes; no se recuerda, porque desmarcarla tiene un efecto que dura; la vista previa nunca suelta nada; se sueltan solo las partes que el reparto movió.

**Decisiones de los dev, sin el autor.** Toda parte movida que tenía vínculo lo pierde, también la que queda sola en el suyo. «Piezas separadas» cuenta solo piezas de dos o más partes. La respuesta del comando y de MCP trae siempre `separated` (0 si no se separó nada); el informe interno lo trae solo con la opción en falso. Sin interfaz, MCP también suelta vínculos si la escena los trae. `kura_spread_one_plate_per_object` no recibió el parámetro.

**Medidas** (eval-funcional, sobre la compilación de producción de `deb8114f` servida en 5241, y por MCP).
- 3MF generado (5 objetos: 3 de dos partes, base negra y logo amarillo, y 2 de una parte): con la casilla marcada, las cuatro formas dejan cada logo sobre su base. Desmarcada y con «una placa por color»: la vista previa dice «Se separarán 3 piezas»; al aplicar quedan 3 placas de un solo color y ningún vínculo, con el aviso «3 piezas separadas». Ctrl+Z y Ctrl+Y dejan escenas idénticas a las de antes y después. Guardar y reabrir, igual.
- `llaveros.3mf` (95 objetos, 35 pares base y logo): 35 piezas separadas en 3 placas de un solo color; aplicar tarda 26,9 s; Deshacer devuelve el vínculo a las 70 partes.
- MCP: con `dryRun` devuelve `separated: 3` sin mover nada; un valor que no es booleano se rechaza.

**Pruebas** (regla 10). Nuevas: `src/core/scene/__tests__/plateArrangeSeparate.test.ts` (11), `src/store/__tests__/pieceLinkSeparate.store.test.ts` (15) y `e2e/repartir-separar-partes.spec.ts`. Actualizadas: `PlateArrangePanel.test.tsx` (2 casos más) y `mcp-server/src/__tests__/pieceLinkArrange.test.ts`. Ninguna prueba existente tuvo que cambiar su expectativa: con el valor por defecto el reparto es el de antes. La prueba con `llaveros.3mf` se salta sola si el modelo no está (no corre en GitHub). Las capturas de `docs/guia/` no cambian: la guía de Repartir usa primitivas sin vínculo, y sin piezas de varias partes la casilla no aparece (comprobado en el código, no regenerando las capturas).

**Verificación sobre el código final** (`deb8114f`; el merge `4873de01` tiene el mismo árbol).
- `npx tsc -b`: bien. `npm test`: 5536 de 5536 (723 archivos). `npm run mcp:test`: 326 de 326 (55 archivos). `npm run build`: bien.
- Contra desarrollo en 5189: `e2e/repartir-separar-partes.spec.ts` 3 corridas seguidas en verde (unos 20 s cada una), `e2e/repartir-partes-juntas.spec.ts` 1 de 1, `e2e/flujo-principal.spec.ts` 6 de 6, y `e2e/qa22-ajustes.spec.ts:532` en verde al repetirlo solo (la primera vez falló al cargar `window.__s`, un fallo de preparación ya conocido).
- Contra la compilación de producción en 5241 (orquestador, 11-dic): `flujo-principal` 6 de 6 y `repartir-partes-juntas` 1 de 1. El recorrido nuevo **no corre contra producción**: cuenta los colores por placa leyendo el store de desarrollo (`/src/store/useKuraStore.ts`). Contra producción, la casilla la midió el evaluador funcional a mano.
- `npm run test:perf` completo (86 min, con el equipo ocupado): 100 de 103. Tres fallas: `detail.perf` (5538 ms con tope 5000) y `magnetDenseMesh.perf` (306 ms con tope 300), que **pasan al repetirlas solas** (2417 ms la primera); y `simplifyRealModels.perf`, «tinker: informe al 50 %», con las mismas cifras de la consulta 32 (181 602 frente a 164 975,4), que ya falla en `main` sin el lote. `plateArrange.perf.test.ts` pasa. Ninguna se contó como bloqueo.
- Servidores detenidos con `procesos.ps1 -Cerrar -Solo`.

**GitHub.** Sobre `main` `8dd8a1c8` ([corrida 48710194005](https://github.com/nicolasgroth/kurra3d/actions/runs/48710194005)): los cuatro trabajos en verde al primer intento, y CodeQL en verde.

**Notas** (a ciegas, sin bloqueos duros; primera ronda, sin correcciones).
- **eval-codigo: 87.** Para 100, en orden: (1) `spread_one_plate_per_object` y `kura_spread_one_plate_per_object` no aceptan `keepPartsTogether` (`src/core/bus/plateCommandSchemas.ts:119`, `mcp-server/src/plateTools.ts:116`): el panel separa con «una placa por objeto» y el comando y MCP no pueden; (2) `separated` tiene tres formas (`plateArrangeTypes.ts:96`, `plateSpread.ts:42`, `platesSlice.ts:775` y `platesTypes.ts:72`): dejarlo como número siempre presente; (3) sacar el texto del resumen del JSX a un selector memorizado y suscrito al store (ternario anidado en `PlateArrangePanel.tsx:128`; `plateArrangeWouldSeparate()` se llama en cada dibujo leyendo `getState()`; el `useMemo` de `:109` lee estado no reactivo); (4) documentar en `pieceLinks.ts` qué pasa con la parte quieta que queda con un vínculo sin pareja; (5) la prueba con `llaveros.3mf` usa `skipIf` y no corre en GitHub: un 3MF versionado o dejarlo anotado.
- **eval-funcional: 88.** Para 100: (1) con alcance «selección» y «una placa por color», la pieza separada puede caer en una placa que ya mezcla 3 colores: evitarlo o avisarlo en la vista previa; (2) el aviso de piezas bloqueadas no dice que una pieza bloqueada conserva su vínculo (MCP devuelve `skipped: []`); (3) no midió Rehacer ni la casilla al reabrir el panel con `llaveros.3mf` (su corrida topó con el límite de 290 s; guardar un proyecto de 1,5 MB es lento).

**No verificado.** Tema oscuro; errores en la consola del navegador; las capturas de la guía no se regeneraron; el orquestador no hizo una pasada propia por la interfaz (se apoyó en las tablas de los dev, las suites, los recorridos y la medición del evaluador funcional).

**Consumo.**

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| dev-motor (motor, aplicar, comando y MCP) | Opus 5.5 | 10 min | 203 510 |
| dev-ui (panel, textos, recorrido, suites) | Sonnet | 28 min | 153 467 |
| eval-codigo | Opus 5.5 | 2 min | 115 398 |
| eval-funcional | Opus 5.5 | 35 min | 172 949 |
| Orquestador (criterios, encargos, revisión, rendimiento, recorridos contra producción, registros, cierre) | Fable 5.2 | unas 2 h 35 min (22:25 a 01:00; 86 min son la suite de rendimiento) | la conversación pasó de 200 mil de contexto a las 22:15 y se resumió una vez durante el lote |

Semana de uso: 23 % al empezar (22:15) y 25 % a las 00:55, con las dos notas ya entregadas.

**Pendiente sin lote.** Los cinco puntos de eval-codigo y los tres de eval-funcional. El primero de código (el parámetro en «una placa por objeto» por comando y MCP) es el más útil y es chico.

## 11-dic-2026 · Noche del 10 al 11: diagnóstico de «Por tolerancia» en Simplificar y tres diseños propuestos (sin cambios de código)

Punto 3 del plan de la noche: trabajo de solo lectura, con la semana en 25 %. Nada se programó. Todo quedó como propuesta para el autor, en las consultas 33 a 36.

### Simplificar con el modelo pelusa: por qué «Por tolerancia» no entrega bajo 0,2 mm

Un `dev-motor` en modo investigación, sobre `main` `8dd8a1c8`, en Node (sin navegador ni Worker) y con la misma preparación del 10-dic: importar, escalar ×100 y Reparar (36 s; 1 770 822 triángulos). El informe completo y los guiones están fuera de git: `.eval-tmp/orquestador/diag-tolerancia.md` y `.eval-tmp/diag-tolerancia/`.

| Modo | Tolerancia | Intentos | Tiempo | Resultado |
|---|---|---|---|---|
| Por tolerancia | 0,3 mm | 2 | 42,7 s | 114 328 triángulos, desviación 0,235 mm, aplicado |
| Por tolerancia | 0,2 mm | 8 (4 con vértices fijos) | 142,5 s | 258 610 triángulos, desviación 0,179 mm, aplicado solo gracias al reintento con vértices fijos |
| Por tolerancia | 0,1 mm | 9 (4 con vértices fijos) | 137,5 s | nada (`no_reduction`, `tolerance_stalled`) |
| Por tolerancia | 0,05 mm | 9 (4 con vértices fijos) | 156,5 s | nada (`no_reduction`, `tolerance_stalled`) |
| Sin pérdida | 0,001 mm | 1 | 3,4 s | rechazado: desviación 0,108 mm (límite 0,01) y «1 cuerpo pasó a 2» |

- **No hay bucle colgado ni tope de tiempo.** La búsqueda termina sola en 8 o 9 intentos y concluye, con razón, que ningún nivel cumple (`src/engine/simplify/simplifySearch.ts:121-145`; `simplifyDetailed.ts:230` y `:242`).
- **Causa (medido).** La malla reparada tiene 9 325 vértices en pliegues: anillos de caras con normales opuestas, casi todos de valencia 3 y con volumen casi nulo. La reducción los quita incluso en su nivel más fino (error 0,001 mm) y la verificación densa, que mide punto a punto, ve hasta **0,118 mm** de diferencia. Ese es el piso; en el nivel 12 sube a 0,169 mm. Por qué la reducción los colapsa sin costo es inferido, no medido.
- **Límite o defecto.** Que no haya resultado bajo unos 0,12 mm es un límite real de este algoritmo con esta malla. Los defectos son dos: tarda 140 a 160 s en descubrirlo (chequeos densos de 6 a 8 s cada uno, `simplifyCandidates.ts:179-200`, y 4 reintentos con vértices fijos de 13 a 26 s que no pueden ganar, `:243-289`), y el aviso no dice cuál es la tolerancia mínima posible.
- **«Sin pérdida».** El rechazo por desviación es correcto: también aplana los pliegues (0,108 mm contra un límite de 0,01 mm; `simplifyDetailed.ts:245`, `simplifyTypes.ts:308-312`). El aviso de cuerpos (`bodies_split`) es falso: el segundo cuerpo es una astilla invertida de 6 triángulos y −0,0002 mm³, que la vía con pérdida sí descarta (`dropFlatBodies`, `meshoptDecimate.ts:188-206`).
- **Propuestas, sin implementar.** (1) Probar el nivel más fino apenas falle el primero; si tampoco cumple, cortar sin reintentos y avisar con la tolerancia mínima posible. Chico y de riesgo bajo; el agente estima que bajaría de unos 140 s a 20 o 30 s (estimado, no medido). (2) Descartar las astillas antes de contar cuerpos en «Sin pérdida»: muy chico. (3) Quitar los pliegues de volumen cero antes de simplificar y medir contra esa malla limpia: mediano, de riesgo medio, y quizás va mejor en Reparar; haría que 0,05 a 0,1 mm sí entreguen.
- **No verificado.** Si los pliegues vienen en el STL o los deja Reparar; la corrida en el navegador (los tiempos son de Node; el 10-dic la misma corrida de 0,2 mm dio 117 s); 0,02 mm no se repitió; el efecto de las propuestas; el origen de los 0,235 mm que aparecen igual al 25 %, al 10 % y con 0,3 mm.

### Tres diseños breves, como propuesta sin aprobar

- `docs/diseno/EXPORTAR_PIEZAS_3MF.md` (consulta 33): que cada pieza vinculada salga en el 3MF como un objeto con sus partes (`<components>` del estándar y una `<part>` por parte para Bambu Studio y OrcaSlicer). Hoy el escritor único (`src/engine/io/threeMfExport.ts`) emite un objeto por parte.
- `docs/diseno/VOLUMEN_CASCARAS_CRUZADAS.md` (consulta 34): reproducir el volumen inflado (+1,7 % a +5,5 %), unir las cáscaras que se cruzan antes de cortar cuando cueste poco y avisar «volumen aproximado» cuando no.
- `docs/historico/diseno/HISTORIAL_PINTURA_Y_GUARDADO.md` (consulta 35): que Guardar recorte el historial para que siempre quepa y lo avise, y que la barra de avance parta antes de armar el documento. Al guardar, cada trazo de pintura se convierte en una copia completa de los colores y cuenta como la malla entera contra el tope de triángulos.

Los escribió el orquestador con una hoja de hechos que un agente leyó en el código (archivo y línea de cada dato). El orquestador comprobó por su cuenta los tres hechos de fondo: el escritor de 3MF no usa `<components>` y pone una sola `<part>` por objeto; `captureProject` llama a `materializeHistory` después del recorte; y el paso 2 de `buildBodies` solo compara cuerpos distintos de una celda. **No verificado:** ningún diseño está probado; el cuerpo que se solapa consigo mismo no se reprodujo; ningún archivo se abrió en un laminador.

**Consumo.**

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| dev-motor (diagnóstico, solo lectura) | Opus 5.5 | 15 min | 176 869 |
| Agente general (hoja de hechos, solo lectura) | Sonnet | 4 min | 237 007 |
| Orquestador (encargos, diseños, consultas, registros) | Fable 5.2 | unos 35 min | contexto en 227 mil a la 01:20 |

Semana de uso: 25 % al empezar el punto 3 y 26 % a la 01:20. La noche completa: de 21 % a 26 %.

## 11-dic-2026 · Guardar un modelo grande pintado: el historial que cabe y la barra desde el inicio (consulta 35, paso 1), carril funcional (cerrado en la primera ronda; código 87, funcional 89)

Rama `fix/guardar-historial-cabe`, desde `main` `acc061cf`, en el directorio principal. **Coordinó una sesión de lote en Opus 5.5, esfuerzo `high`**, lanzada por el orquestador. Diseño aprobado por el autor el 11-dic (consulta 35): `docs/historico/diseno/HISTORIAL_PINTURA_Y_GUARDADO.md`, solo el paso 1; los 7 criterios son los de su sección «Criterios de aceptación del paso 1».

**Qué cambió** (18 archivos, +1099 −90; commits `9d7317ec`, `260f68ad`, `420921e9`, `db562cab`).
- **Recorte que cabe** (`src/project/historyFileFit.ts`): después del recorte habitual (40 pasos / 64 MB), si la escena con su historial no cabe, una búsqueda binaria con `projectFileExcess` (la misma cuenta de la revisión de límites) deja los pasos más recientes que caben, en el mismo orden de descarte de `trimHistory` y pudiendo quedar en cero. Si la escena sola no cabe, devuelve el recorte habitual y su exceso, como antes. `src/store/projectDocument.ts` lo memoriza por historial y escena y expone `fileHistoryFitOf` y `captureProjectAsync`.
- **Guardar** (`src/store/slices/documentSlice.ts`): una sola instantánea del store al pedir guardar; ya elegido el archivo (en la web, tras el selector, que conserva el gesto), la fase `save:prepare` se muestra, se cede un cuadro y el documento se arma con `materializeHistoryAsync` (`src/store/historySteps.ts`, un generador común con la versión síncrona; cede cada 30 ms). El aviso de guardado suma «Se conservaron los últimos N pasos…» solo si hubo recorte por no caber (`src/project/historyFitText.ts`).
- **Aviso anticipado** (`src/components/ProjectFileLimitNotice.tsx`): un aviso `info` una vez por `projectDraftId` cuando el historial deja de caber entero; el aviso «no cabe» del pie ya solo sale por la escena.
- **Avance** (`src/store/saveProgress.ts`, `OperationProgressBar`, `saveProgressLabel`): fase `save:prepare` indeterminada; dentro de una fase, a lo más un aviso cada 100 ms.
- **Textos:** 9 claves nuevas en los 6 idiomas en `src/i18n/locales/guardadoAvance.ts`.

**Decisiones sin el autor.**
- Sesión de lote: el aviso de pasos conservados sale solo cuando se descartaron pasos por no caber; el recorte habitual a 40 pasos sigue silencioso, como antes (si no, todo proyecto con más de 40 pasos avisaría en cada guardado). N cuenta los pasos de Deshacer y de Rehacer que viajan en el archivo.
- dev-motor: el aviso anticipado es informativo (un `warning` taparía el aviso de éxito del guardado) y vive en el mismo componente del pie; el aviso de guardado conserva el nombre del archivo; la fase de preparar va después del selector web; la barra de preparar no tiene porcentaje; el avance se limita a uno cada 100 ms por fase (hipótesis para un React #185 «Maximum update depth» que vio una vez al guardar la placa pintada sin GPU; no se repitió en las dos corridas posteriores del recorrido). El borrador local usa el mismo recorte.

**Medidas.**
- Qué tardaban los 15 s con `llaveros.3mf` (dev-motor, navegador real, 95 piezas y 61 pasos): no era el armado del documento (`projectFileExcessOf` 0,3–0,5 ms, `captureProject` 0,5 ms, copia al Worker 33 ms), sino el dibujo del visor sin GPU (1,7–2 s por cuadro) más la espera de 400 ms de la barra.
- Criterio 5 (eval-funcional, GTX 1080 Ti): con GPU el guardado completo de las 95 piezas dura 326–351 ms (cuadro más largo 110 ms, tarea larga máxima 57 ms) y la barra no llega a mostrarse. Con render por software (Chromium sin ventana) la barra aparece 3,86 s después del clic y el guardado termina a los 5,6 s. **El criterio de menos de 1 s no se cumple sin GPU**: lo frena el dibujo del visor, no el guardado. La fase «Preparando el proyecto» no llegó a verse en pantalla en ninguno de los dos casos.
- Criterio 1 (eval-funcional, `modelo_pelusa_v1.stl`, 1 995 274 triángulos, 15 trazos): guardar 14,8 s, archivo de 30,4 MB, «últimos 9 pasos»; reabrir 11,6 s con colores idénticos al estado 15; Deshacer recorre 14 → 6 y Rehacer vuelve a 15, exactos. Con 6 trazos deshechos: 3 pasos de Deshacer y 6 de Rehacer, exactos. Prueba de rendimiento `saveHistoryFit2M.perf`: 2 de 2 (34 s).
- Criterio 3: bytes idénticos a `main` en 5 escenas (movimientos, deshechos, 50 pasos, 10 trazos sobre 200 mil triángulos, 2 millones con 9 trazos).
- Criterio 4: 10 001 objetos, malla de 11 millones y 5 piezas de 4,5 millones: mismo error que `main`.
- Criterio 7: sale en el trazo 10 con «últimos 9 pasos» y no se repite; vuelve tras Nuevo; nunca con una pieza chica (35 trazos).
- `e2e/guardar-grande.spec.ts` (placa de 2,7 millones): aviso en el trazo 7 con 6 pasos, guardar 53 s, archivo de 14,5 MB, reabrir 24,7 s con Deshacer habilitado.

**Pruebas** (regla 10). Nuevas: `src/project/__tests__/historyFileFit.test.ts`, `src/store/__tests__/saveHistoryFit.store.test.ts`, `src/store/__tests__/savePrepare.store.test.ts`, `src/store/__tests__/saveHistoryFit2M.perf.test.ts`. Actualizadas: `e2e/guardar-grande.spec.ts` (segunda prueba reescrita), `projectFileLimitNotice.test.tsx`, `saveProgress.store.test.ts`. Revisadas sin cambios y en verde: `historyBudget` (unidad y store), `projectFileFit.coherence`, `saveProgressBar`, `OperationProgressBar`, códec, borrador local (`projectRecovery*`, `recoveryDraftFormat`), paridad de i18n y `e2e/ux-escena-guardar.spec.ts`.

**Verificación sobre el código final** (`db562cab`).
- `npx tsc -b` y `npm run build`: bien. `npx vitest run`: 5557 de 5557 (726 archivos). `npm run mcp:test`: 326 de 326 (55 archivos).
- Contra la compilación de producción en 5241: `guardar-grande` 2 de 2 (19,6 min; sesión de lote) y otra vez 2 de 2 (28,6 min; eval-funcional), sin errores de consola; `flujo-principal` 6 de 6.
- Contra desarrollo: `ux-escena-guardar` 3 de 3 (contra producción falla porque importa `/src`, como siempre).
- `npm run test:perf` completo no se corrió; solo `saveHistoryFit2M.perf`.

**Notas** (a ciegas, sin bloqueos duros; primera ronda, sin correcciones).
- **eval-codigo: 87.** Para 100: (1) `fileHistory` ahora depende de la escena y lo llaman `isProjectDirty` (selectores en `App.tsx`, `ProjectButton`, `ProjectSummary`) y el borrador con `state` y `previous`: la memoria de un solo resultado se pisa y cada cambio de escena corre `projectFileExcess` varias veces (unas 7 si no cabe); comparar contra el recorte base o guardar dos resultados, con una prueba de rendimiento con los selectores activos; (2) el recorte se activa también con excesos estimados (`manifest`, `bytes`): recortar solo con exceso exacto o reintentar si el códec rechaza; (3) quitar el respaldo síncrono `prepared.document ?? captureProject` (`documentSlice.ts:296`), que no corre; (4) la cifra del aviso anticipado y la del guardado salen de lugares distintos, y `warnedDraft` vive en el componente (si se vuelve a montar, avisa otra vez); (5) el limitador del avance no envía el último valor de una fase; (6) `nextFrame` depende de `requestAnimationFrame`: con la pestaña oculta el guardado espera a que vuelva a verse; (7) el recorrido exige exactamente 7 trazos.
- **eval-funcional: 89** (criterios: 1 → 95, 2 → 88, 3 → 97, 4 → 95, 5 → 72, 6 → 95, 7 → 92). Para 100: (1) barra visible en menos de 1 s también sin GPU y fase «Preparando» visible (mostrarla sin esperar un cuadro o pausar el dibujo del visor al guardar; revisar la espera de 400 ms); (2) el aviso cuenta los pasos de Rehacer como «pasos de Deshacer» (3 + 6 dice «los últimos 9 pasos de Deshacer»): separar o decir «pasos del historial»; (3) bajar los 12–15 s de guardar y reabrir con 2 millones; (4) acortar el recorrido (16 de sus 28 min son esperar el aviso sin GPU); (5) probar Abrir y Recuperar con el aviso anticipado en el navegador; (6) comparar bytes en el camino de Tauri.

**No verificado.** El camino de escritorio (Tauri); el aviso anticipado tras Abrir o Recuperar en el navegador (solo Nuevo, en prueba); cuánto bloquea el borrador local con un modelo grande pintado (ahora guarda unos 6 trazos materializados, antes se negaba); la causa del React #185 (no se repitió); un exceso estimado de bytes o manifiesto; tema oscuro. La sesión de lote no hizo una pasada propia por la interfaz: se apoyó en los recorridos y en la medición del evaluador funcional.

**Consumo.**

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| dev-motor (recorte, avisos, fase de preparar, pruebas, recorrido) | Opus 5.5 | 1 h 45 min | 317 847 |
| eval-codigo | Opus 5.5 | 7 min | 143 886 |
| eval-funcional | Opus 5.5 | 43 min | 178 109 |
| Sesión de lote (lectura, encargos, revisión del diff, suites, recorridos, registros, cierre) | Opus 5.5, esfuerzo `high` | unas 3 h 30 min (08:13 a 11:45 aprox.; unos 50 min son recorridos largos) | no medido |

**Pendiente sin lote.** Los siete puntos de eval-codigo y los seis de eval-funcional. Los más útiles y chicos: el texto que mezcla Deshacer y Rehacer, y el costo de `fileHistory` en `isProjectDirty`. La barra sin GPU depende del visor y pide un diseño breve.

## 11-dic-2026 · Diagnóstico de la prueba de rendimiento de tinker (consulta 32), solo lectura, sin notas

Pedido por el autor el 11-dic («Sí, haz un diagnóstico corto, parte con eso»). Lo lanzó el orquestador (Fable) como agente directo; no cambió código ni pruebas. Detalle y registros en `.eval-tmp/orquestador/diag-tinker.md` y `.eval-tmp/diag-tinker/` (fuera de git).

**Resultado.** La prueba quedó desfasada; Simplificar no tiene un defecto. `simplifyRealModels.perf.test.ts` («tinker: informe al 50 %») exige que la versión segura baje al menos 10 % de los triángulos. El commit `44a312d9` (29-nov) bajó a propósito el mínimo de la versión segura de 10 % a 0,5 % (`SIMPLIFY_SAFE_MIN_REDUCTION_REL`, de 0,1 a 0,005), porque con 10 % tinker se quedaba sin versión segura a 0,5 mm; la prueba no se actualizó. Antes de ese commit la prueba pasaba porque no había versión segura que comprobar (deducido del código, no medido).

**Medidas** (modelo tinker, 183 306 triángulos, 124 túneles).
- `fb1d4559` (anterior al cambio): la prueba pasa. `44a312d9` y `main`: falla con 181 602 triángulos (−0,9 %), 123 túneles y 0,119 mm de desviación.
- Frontera, pidiendo cada reducción: −1 %, 123 túneles y 0,091 mm (todavía segura); −2 %, 121 túneles y 1,06 mm; −5 %, 119 y 1,06 mm; −10 %, 118 y 1,08 mm; −20 %, 114 y 1,58 mm.
- La versión segura óptima con tinker está entre −0,93 % y −1,12 %. Desde −2 % se cierran túneles reales moviendo la superficie más de 1 mm, que es lo que la regla de 0,2 mm (`SIMPLIFY_HOLE_LOSS_MIN_DEVIATION_MM`) impide. Reducir más sin cerrar túneles pide un algoritmo de decimado que los proteja: sería una funcionalidad nueva.

**Recomendación del agente** (pendiente de la respuesta del autor, consulta 37): que la prueba exija el mínimo vigente importando la constante y agregue una comprobación: si la versión segura pierde un túnel, su desviación máxima es de 0,2 mm o menos. Unas 5 líneas en un archivo; cambio mecánico, sin evaluadores.

**Comprobado por el orquestador en el código:** la constante y su comentario (`src/engine/simplify/simplifyTypes.ts`) y la aserción de la prueba (líneas 62 y 63).

**No verificado.** La cifra exacta de la versión segura en `fb1d4559`; la desviación exacta de los intentos de 181 260 y 180 776 triángulos; cuál de los túneles se cierra; nada en navegador.

**Consumo.**

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| dev-motor (diagnóstico, solo lectura) | Opus 5.5 | 12 min de trabajo (08:08 a 08:20; el informe del agente decía 18 min) | 135 701 (133 656 al entregar; el resto al reenviar el mismo informe cuando terminaron sus tareas de fondo) |

### Lectura del orquestador sobre el cierre del lote de Guardar (11-dic)

Comprobado por el orquestador antes de informar al autor: `main` y `origin/main` en `3ef215af` (unión sin avance rápido), árbol limpio, rama borrada, sin servidores del lote, y la sección del lote con sus dos notas (87 y 89). **El criterio 5 quedó cumplido a medias** (el evaluador le puso 72): con tarjeta gráfica el guardado completo de 95 piezas dura 0,33 a 0,35 s y la barra no alcanza a mostrarse; sin tarjeta gráfica la barra aparece a los 3,86 s, porque el dibujo del visor tarda 1,7 a 2 s por cuadro. Se unió porque las dos notas pasan el mínimo y no hay bloqueo duro; el orquestador no abre un lote para la barra sin tarjeta gráfica y lo deja anotado en `docs/DECISIONES.md` para que el autor lo revise.

## 11-dic-2026 · Exportar a 3MF cada pieza como un objeto con sus partes (consulta 33), carril funcional (evaluado en la primera ronda, sin unir; código 86, funcional 93)

Rama `feat/exportar-piezas-3mf`, desde `main` `58805624`, en el directorio principal. **Coordinó una sesión de lote en Opus 5.5, esfuerzo `high`**, lanzada por el orquestador. Diseño aprobado por el autor el 11-dic (consulta 33, opción A con su agregado: una casilla para exportar las partes sueltas): `docs/diseno/EXPORTAR_PIEZAS_3MF.md`, con 7 criterios. **No se une**: antes, el autor abre un archivo exportado en su laminador.

**Qué cambió** (26 archivos de código y pruebas, +1221 −95; commits `0040e7ac`, `bf3c83f8`, `a80436e4`, `c18d0597`).
- **Escritor** (`src/engine/io/threeMfExport.ts`, `threeMfPieces.ts` nuevo): las partes visibles de una pieza (`pieceRef`) que quedan en la misma placa, si son dos o más, salen como un `<object>` contenedor con un `<component>` por parte (sin transformación: las mallas ya van en mundo) y un solo `<item>` de `<build>`, con el `transform` de placa. Las mallas conservan sus ids (índice + 2) y los contenedores van al final, así que `kura_scene.json` no cambia; el ítem del contenedor ocupa el lugar de su primera parte en el build y en la placa. En `model_settings.config`, un `<object>` por pieza con una `<part>` por parte (nombre y extrusor de su color). `piecePartGroups` es la regla de qué partes salen juntas; la asignación de placas se extrajo sin cambios a `threeMfPlateAssign.ts`.
- **Parámetro `piecesAsObjects`** (verdadero por defecto) en `ThreeMfSlicerOptions`, la petición de exportar de la app, `export_3mf` (`parseExport`) y `kura_export_3mf` (con la app y sin ella).
- **Casilla** (`src/components/dialogs/PieceExportOption.tsx`, `src/store/pieceExportPreview.ts`): en Exportar › 3MF, marcada por defecto, visible solo si lo exportado tiene piezas de dos o más partes que saldrían juntas.
- **«Un archivo por pieza»** (`src/store/splitExport.ts`): en 3MF, un archivo por pieza vinculada con sus partes, apoyada como bloque en el origen.
- **Textos:** 2 claves nuevas en los 6 idiomas (`src/i18n/locales/placasExportar.ts`). `docs/MCP.md` al día (tabla regenerada con `npm run docs:mcp` y una viñeta en «Placas»).

**Decisiones sin el autor.**
- Orquestador: que la casilla parta marcada (el diseño lo dice; es su interpretación de la respuesta del autor).
- Sesión de lote: el nombre `piecesAsObjects`; ids de malla sin cambio y contenedores al final; el `transform` de placa en el ítem del contenedor; el `extruder` del objeto en `model_settings.config` es el de la primera parte (eval-codigo lo marca: el nombre sale de la parte principal; no cambia nada en el laminador mientras cada parte declare el suyo); la casilla y su texto los hizo el mismo dev-motor (panel básico).
- dev-motor: `filament_slots` del contenedor es la unión de los filamentos de sus partes (base primero), solo si son dos o más; el contenedor toma el nombre de la parte principal (la de mayor volumen); una pieza con 2 partes en una placa y 1 en otra junta las 2 de la misma placa («misma placa» del diseño); en «Un archivo por pieza» el bloque se apoya en el origen y el archivo toma el nombre de la parte principal.

**Medidas.**
- Criterio 1 (eval-funcional, escena propia de 4 piezas de 2, 3, 2 y 2 partes y 2 sueltas): 6 ítems y 4 contenedores; reimportar el 3MF de escena devuelve 11 de 11 objetos, los mismos vínculos y colores, error máximo de caja 4,8e-7 mm; pintura por cara conservada. El 3MF sin escena recupera los vínculos desde los componentes.
- Criterio 4: con `llaveros.3mf` y escenas propias, la app, `export_3mf` con bytes y MCP sin cabeza dan bytes idénticos con el parámetro ausente, en falso y en verdadero.
- Criterio 5: `llaveros.3mf` importa 95 partes (35 piezas de 2 y 25 sueltas) en 1,8 s; exporta 60 ítems y 35 contenedores en 9,1 s (27,6 MB); reimporta en 12,1 s con los mismos 35 vínculos.
- Criterio 7 (eval-funcional, copia de `main` con `git archive`): en falso, bytes idénticos en escena, selección, cm, in, `llaveros`, «Un archivo por pieza» (ZIP entrada por entrada), placas en un archivo y un 3MF por placa; una escena sin vínculos con la opción por defecto también.
- Precisión de ida y vuelta fuera de este lote: con `llaveros`, 7,6e-6 mm por float32 en coordenadas de unos 128 mm; en cm o in, hasta 1,3e-4 mm. El 1e-6 mm del criterio 1 se cumple en mm con coordenadas chicas.

**Pruebas** (regla 10). Nuevas: `src/engine/__tests__/threeMfPiecesExport.test.ts`, `threeMfPiecesBytes.test.ts`, `piecesExportScenes.ts`, `src/store/__tests__/piecesExport3mf.store.test.ts`, `piecesExportLlaveros.store.test.ts`, `src/components/__tests__/ExportDialogPieces.test.tsx`. Actualizadas: `splitExport.test.ts`, `mcp-server/src/__tests__/headlessEquivalence.test.ts`, `e2e/repartir-partes-juntas.spec.ts` (5 ítems con la casilla, 8 sin ella). Revisadas sin cambios y en verde: `exportRoundTrip`, `threeMfSlicerPlates`, `threeMfSlicerProject`, `kuraSceneRoundTrip`, `pieceLink3mfRoundTrip.store`, `ExportDialogPlates`, `ExportDialogScope`, `import-export`, `repartir-separar-partes`, `e2e/qa18-ida-vuelta-3mf.spec.ts`, `e2e/qa25e-exportar-placas.spec.ts` y `e2e/flujo-principal.spec.ts`.

**Verificación sobre el código final** (`c18d0597`).
- `npm run build`: bien. `npx vitest run` (`npm test`): 5589 de 5589 (731 archivos). `npm run mcp:test`: 327 de 327 (55 archivos).
- Contra desarrollo en 5243: `repartir-partes-juntas`, `qa18-ida-vuelta-3mf`, `qa25e-exportar-placas` y `flujo-principal`, 11 de 11 (dev-motor y otra vez eval-funcional).
- Archivos de muestra para el autor, generados con la app web desde la rama (escena completa) en `.eval-tmp/exportar-piezas-3mf/`, fuera de git: `llaveros-piezas.3mf` (60 objetos, 35 de dos partes; 95 partes; 2 placas), `llaveros-sueltas.3mf` (95 objetos sueltos; 2 placas) y `muestra-5-objetos.3mf` (5 objetos: 3 de dos partes, base negra y logo amarillo, y 2 sueltos; 8 partes).

**Notas** (a ciegas, sin bloqueos duros; primera ronda, sin correcciones).
- **eval-codigo: 86.** Para 100: (1) la vista previa del diálogo (`pieceExportPreview.ts`) repite a mano las ramas de `exportModel`: sacar un plan común que usen las dos (las pruebas de calce no cubren «Un archivo por pieza» ni la disposición de impresión); (2) el `useMemo` del diálogo lee el store sin depender de `groups`, `layout`, `printerProfile` ni `customBedDimensions`; (3) la agrupación por vínculo existe dos veces (`piecePartGroups` y `pieceBlocks`), y `blockReadyAtOrigin` copia el cálculo de caja de `printReadyAtOrigin`; (4) el contenedor toma el nombre de la parte principal y el extrusor de la primera; faltan pruebas de piezas de 3 o más partes y de nombres con `&<"`; (5) el parámetro se agrega de forma condicional en cinco sitios; (6) tipos: `present` sobre arreglos dispersos, `plateOf` admite `null`, un `import()` en línea y un ciclo de tipos entre `threeMfPlateAssign` y `threeMfExport`; (7) hacer reproducible la huella de `main` de la prueba byte a byte; (8) `docs/MCP.md` y `README.md` (hechos en el cierre).
- **eval-funcional: 93.** Para 100: (1) abrir el archivo en Bambu Studio u OrcaSlicer y confirmar que lee `<components>` sin `p:path` como un objeto de varias partes con su extrusor por parte; (2) acotar el 1e-6 mm del criterio 1 a mm con coordenadas chicas (float32); (3) en «Un archivo por pieza», una pieza vinculada pierde la orientación de impresión de `metadata.split.print` (solo traslada); no se pudo provocar.

**No verificado.** Ningún laminador real abrió los archivos (lo hace el autor antes de unir); PrusaSlicer (`Slic3r_PE_model.config`) queda fuera; el camino de escritorio (Tauri); el esquema del asistente IA (`src/ai/toolSchemas.ts`) no expone `piecesAsObjects` (el comando sí lo acepta). La sesión de lote no hizo una pasada propia por la casilla en pantalla: la vio en el recorrido y al generar las muestras.

**Consumo.**

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| dev-motor (escritor, app, comando, MCP, casilla, pruebas, recorrido) | Opus 5.5 | 33 min | 302 344 |
| eval-codigo | Opus 5.5 | 4 min | 137 870 |
| eval-funcional | Opus 5.5 | 16 min | 157 328 |
| Sesión de lote (lectura, encargos, revisión del diff, suites, muestras, registros, cierre) | Opus 5.5, esfuerzo `high` | unas 1 h 40 min (13:35 a 15:15 aprox.; unos 15 min generando muestras) | no medido |

**Pendiente.** Que el autor abra `llaveros-piezas.3mf` y `muestra-5-objetos.3mf` en su laminador y decida si se une. Sin lote: los ocho puntos de eval-codigo (el más útil, el plan común de exportar para el diálogo) y el tercero de eval-funcional.
## 12-dic-2026 · Simplificar «Por tolerancia»: piso temprano, tolerancia mínima y tiempo estimado (consulta 36), carril funcional (cerrado en la segunda ronda; código 87, funcional 88)

Rama `fix/simplificar-tolerancia-piso`, unida a `main` en `315b62c1` el 12-dic (la primera ronda la dejó sin unir a las 06:45). Diseño con 13 criterios fijos en `docs/historico/diseno/SIMPLIFICAR_TOLERANCIA_PISO.md`. Coordinó una sesión de lote (Opus 5.5, esfuerzo alto): de 02:10 a 06:45, y de 17:15 a 18:00 la segunda ronda del funcional y el cierre.

**Qué hace la rama.** Si ni el nivel más fino de la escala cumple la tolerancia pedida, lo dice pronto (`tolerance_floor` + `no_reduction`) con la tolerancia mínima que sí funciona (`toleranceFloorMm`, redondeada hacia arriba a la centésima), y esa cifra funciona al pedirla. Quita el `bodies_split` falso de «Sin pérdida» en astillas planas. La malla y el BVH se arman una vez por intento. Tiempo estimado en la barra y el panel (reemplaza la nota fija), y Esc y Cancelar cortan también la vista previa. `kura_simplify_mesh` documenta el piso.

**Medido con el modelo pelusa (casi 2 millones de triángulos), en Node, antes → después:** 0,05 mm 171,3 → 61,8 s (piso 0,12 mm); 0,1 mm 134,1 → 65,1 s (piso 0,12 mm); 0,2 mm 121,9 → 145,3 s (+19 %, mismo resultado: 258 610 triángulos y 0,179 mm); 0,3 mm 36,7 → 39,1 s (mismo resultado: 114 328). Pedir 0,12 mm aplica 968 250 triángulos con 0,1179 mm. Decisión del orquestador del 12-dic sobre el criterio 5: una tolerancia que hoy entrega debe entregar lo mismo y no quedar más lenta más allá del ruido (≤ +20 % con pelusa a 0,2 y 0,3 mm); el reintento en el nivel 0 es opcional (criterio 2).

**Tinker a 0,1 mm (versión segura), misma sesión:** rama 182 150 triángulos = `main` de hoy 182 150. La prueba de tinker al 50 % sigue en 181 602 contra 164 975,4 (previo, no se tocó).

**Suites en la rama:** `npm test` 733 archivos y 5591 pruebas en verde; `npm run mcp:test` 55 y 327 en verde; `tsc -b` y compilación en verde. Sin carga: la prueba de rendimiento de tinker (`simplifyMeshopt.perf`, umbral de 300 s por caso) pasó sola en la rama (23,8 min en total); el recorrido del reloj y Cancelar (criterio 8) pasó 3 veces seguidas con el equipo libre, sin tocar el tope de 5 s (6 de 6, vista previa y aplicar); 38 de 39 recorridos de navegador de Simplificar y del flujo principal en verde; `guardar-grande` agotó su espera de descarga (5 min) con el equipo cargado por la ronda 1 del funcional, sin repetirse a solas (20 min).

| Evaluador | Ronda | Nota | Compilación | Motivo principal |
|---|---|---|---|---|
| eval-codigo | 1 | **87** | diff del lote hasta `3a722539` | Pidió: un reintento de la sonda del piso contado dos veces, `simplifyEta` sin «none» bajo el mínimo, texto de `tolerance_floor` sin cifra. Corregido en `ca956e20`. Queda: el reloj del panel cuenta desde el montaje, el intervalo de 250 ms, aserciones con textos literales. |
| eval-funcional | 2 | **88** (a 87, b 89, c 93, d 85) | `a5055109` servida en 5241 | Sin bloqueos. Lo que pide para 100, en los pendientes sin lote de arriba. |
| eval-funcional | 1 | **74** (a 70, b 68, c 85, d 80) | `ca956e20` servida en 5241 | No alcanzó a probar pelusa: Reparar se colgó con el equipo cargado por recorridos del propio lote (error de coordinación: el evaluador debe correr con el equipo libre). Pidió quitar «no es un tope» en «Por tolerancia» y poner en condicional lo no aplicado (corregido en `a5055109`); estimado corto 2 a 3 veces con carga; una vez vio un cuelgue al cancelar un aplicar «Por tolerancia» y cambiar a «Por cantidad», sin reproducir. |

**Ronda 2 del funcional** (equipo libre, con pelusa, compilación de `a5055109` servida en 5241, 37 min): **88**, sin bloqueos. a. Tolerancia que la malla no cumple **87**: `pliegues` a 0,05 mm responde en 1,2 s con piso 0,10 mm, y pedir 0,10 aplica 492 → 12 con 0,095 mm (Hausdorff independiente 0,0950); pelusa a 0,05 y 0,1 mm avisa a los 105 y 108 s con piso 0,12 mm, y pedir 0,12 aplica 1 770 822 → 968 250 sin pasarse. b. Tolerancias que se cumplen **89**: pelusa a 0,2 → 258 610 y a 0,3 → 114 328 (27 s), agujeros 2 → 2, exportación de ida y vuelta igual. c. «Sin pérdida» **93**: la astilla ya no acusa dos cuerpos; `dos-cubos-hilo` sí avisa 1 → 2, en condicional. d. Mientras corre **85**: Cancelar con el botón y con Escape deja la app libre en 9 a 69 ms en los tres modos, en vista previa y al aplicar; cancelar un aplicar «Por tolerancia» y seguir de inmediato con «Por cantidad» funciona (un solo paso en el historial).

**Comprobado antes de unir, sobre `a5055109`:** `npm test`, `npm run mcp:test` y `npm run build` en verde (npm test: 733 archivos y 5592 pruebas; npm run mcp:test: 55 y 327; npm run build en verde).

**Pendientes sin lote.** Del funcional (ronda 2): (1) en el navegador, con pelusa, el aviso del piso llega a unos 105 s; (2) dos textos engañosos: «No habría triángulos que quitar» cuando sí los hay pero no sin pasar la tolerancia, y la nota fija «en mallas grandes puede tardar hasta un minuto» al lado de un estimado de 2 min; (3) el estimado empeora tras el primer intento («cerca de 1 min» en una corrida de 180 s) y el reloj muestra «161,5 s» en vez de minutos; (4) la desviación sale subestimada en piezas finas (0,067 contra 0,100 medido en el hilo de `dos-cubos-hilo`); (5) la app y MCP dan resultados distintos con la misma esfera a 0,2 mm (7 692 contra 4 032 triángulos) y la reparación de cada uno deja otra malla en pelusa (piso 0,12 contra 0,13). De `eval-codigo`: el reloj del panel cuenta desde que se monta y no desde que empezó la operación; una fuga improbable si `decompose` lanza; la vía con pérdida borra cavidades (anterior al lote); el intervalo fijo de 250 ms; aserciones con textos literales.

**Consumo.**

| Agente | Modelo | Tokens |
|---|---|---|
| dev-motor (primera vuelta) | Opus 5.5 | unos 237 000 |
| dev-motor (segunda vuelta: malla y BVH una vez, sonda del piso) | Opus 5.5 | unos 274 000 |
| dev-ui (tiempo estimado, Esc y Cancelar en la vista previa, calibración) | Sonnet | unos 222 000 |
| eval-codigo | Opus 5.5 | unos 156 000 |
| eval-funcional (ronda 1, 53 min) | Opus 5.5 | 172 971 |
| eval-funcional (ronda 2, 37 min) | Opus 5.5 | 224 135 |

## 12-dic-2026 · Dividir: volumen real en modelos cuyas cáscaras se cruzan (consulta 34, lote 4), carril funcional (cerrado en la segunda ronda; código 86, funcional 88)

Rama `fix/volumen-cascaras-cruzadas`, unida a `main` en `4c849d4a`. Diseño con 14 criterios fijos en `docs/diseno/VOLUMEN_CASCARAS_CRUZADAS.md`. Coordinó una sesión de lote (Opus 5.5, esfuerzo alto), de 19:30 a 22:20 del 12-dic, sin el autor.

**Criterio 1, diagnóstico (antes de programar).** Reproducido con modelos generados (`splitCrossedShells.test.ts`, `crossedShellsFixtures.ts`; esferas de radio 30, más solapadas que las del evaluador del 10-dic): (a) dos esferas, cama 40³: 27 piezas, 206 607,7 mm³ contra 181 077,7 reales (**+14,1 %**), en B2b, B2a y B3b; (b) esferas con barras, cama 60³, sin conector: −0,03 % (el exceso de B1b y C2b se compensa con fusiones de fragmentos); con espigas: **+20,4 %** (B2b, C2b, B3b). En todos los casos el exceso es de **un cuerpo que se solapa consigo mismo**: ningún par de piezas se solapa y no sale `SPLIT_PIECES_OVERLAP`. Por qué el lote de astillas resolvió el solape por celda y no antes de cortar: ni el código, ni los commits `05f77742` y `38a22407`, ni `docs/` lo dicen.

**Qué hace la rama.** Módulo nuevo `src/engine/split/splitShellUnion.ts` (y `zones/zoneShellUnion.ts`): separa las cáscaras con sus cavidades, prefiltra por cajas, aplica el tope antes de cualquier intersección, detecta el cruce por intersección exacta sobre `SPLIT_OVERLAP_EPS_MM3` y une por grupos con Manifold; plan, caché de cortes, vista previa y ejecución cortan el mismo sólido. `sourceVolumeMm3` sigue siendo el original; `solidVolumeMm3` y `volumes.solid` pasan a ser el real; `ASSEMBLY_VOLUME_MISMATCH` compara contra el real. Avisos `SPLIT_SHELLS_UNITED` y `SPLIT_SHELLS_NOT_UNITED` (`reason`: `limit`, `paint`, `failed`, cada uno con su texto).

| Criterio | Qué se hizo | Resultado |
|---|---|---|
| 1. Diagnóstico | Pruebas que fallaban en `main` | Cumple (ver arriba) |
| 2. Unir antes de cortar | Casos (a) y (b) | Cumple: piezas + descartado = real (1e-6), sin solapes, sin `SPLIT_PIECES_OVERLAP`; con espigas dentro de 0,5 % |
| 3. Caminos | Por cama, cortes a mano y por zonas | Cumple. Por zonas no pasa por `buildBodies` (se lee el criterio como los tres caminos que nombra). Con el caso (a), separar cuerpos y separar por color dan 2 partes de 223 930,5 mm³ (doble conteo) sin aviso; cortar con un plano no se verificó |
| 4. Lo que no se cruza | Esfera, dos separadas, ahuecada | Cumple: mismas piezas, volúmenes y avisos con y sin unión. Tres pruebas de `splitSliverOverlap` usan cáscaras que se cruzan: corren con el tope en 0 (camino de respaldo) sin cambiar valores, y las mismas geometrías con la unión están en `splitShellUnionPaths` (decisión de la sesión de lote) |
| 5. Cavidades | Dos esferas huecas solapadas | Se unen respetando los huecos (piezas = real con 1e-6) |
| 6. Pintura | Dos esferas pintadas | No se une y avisa (`reason: paint`). **Dividir ya pierde la pintura por cara en todo modelo, también en `main`** (las piezas salen con `obj.color`); el aviso lo dice desde la ronda 2 |
| 7. Tope | Medido (tabla abajo) | `SHELL_UNION_LIMITS = { maxShells: 800, maxTriangles: 4 000 000, maxPairs: 25 000 }`, con tope inyectable en prueba |
| 8. Avisos | Tabla de avisos en prueba | Cumple, 6 idiomas |
| 9. Tiempo sin cruces | Medido en la misma sesión, `main` contra rama, alternando | Cumple: busto 8,05–8,63 s contra 8,14–8,47 s; `splitBodies.perf` 676/1067 ms contra 673/1018 ms (esa prueba llama a `buildBodies` directo, no pasa por la unión) |
| 10. Modelos reales | `splitCrossedShellsReal.perf.test.ts` | Busto: 1 cáscara, sin aviso, 16 piezas, 0/0/60. Saitama: se une (2 cáscaras con 0,003 mm³ de cruce), volumen −0,001 mm³, **8 piezas en vez de 9** (dos cuerpos pasan a uno al unir), 0 choques y 6 uniones de corte, pero **4 «Justo»**: los dos de `main` (0,064 y 0,102 mm) y dos nuevos con holgura 0 entre piezas en diagonal que se tocan en una arista |
| 11. MCP | `splitCrossedShellsTool.test.ts` | Cumple; `docs/MCP.md` al día a mano (la sección no se genera) |
| 12. Recorrido | `e2e/dividir-cascaras-cruzadas.spec.ts` | 3 de 3 seguidas en cada ronda; `flujo-principal`, `dividir-astillas`, `dividir-hueco`, `dividir-zonas`, `dividir-manual` y `encaje-ui` 16 de 16 |
| 13. Pruebas afectadas | Análisis de impacto antes de programar | Revisadas: `split/__tests__`, `engine/__tests__/split*`, zonas, MCP de dividir, encaje y ajuste a la cama, perf del área y los `e2e` de dividir y encaje. Actualizada solo `splitSliverOverlap` (tope en 0) |
| 14. Registros | Este cierre | Hecho; las capturas de `docs/guia/` no cambian (ningún texto suyo cambió) |

**Tope (criterio 7), detección + unión en este equipo:** 2 esferas 95 mil triángulos 0,26 s; 479 mil 1,1 s; 1,9 M 4,3 s; 3,8 M 8,7 s; ~6 M el WASM se queda sin memoria. 50 esferas chicas 0,14 s; 500 4,1 s; 2000 44 s. Rejillas de barras: 400 pares 0,11 s; 2 500 0,75 s; 10 000 3,3 s; 22 500 8,1 s; 40 000 15,8 s.

**Suites sobre el código final (`4c373d5e`):** `npx tsc -b` limpio; `npm test` 737 archivos y 5617 pruebas en verde (una corrida anterior cayó con la caída conocida del worker, 3221225477, en `splitAutoSize.test.ts`, que pasa sola); `npm run mcp:test` 56 y 329; `npm run build` bien; `splitBodies.perf` 657/1018 ms.

| Evaluador | Ronda | Nota | Compilación | Motivo principal |
|---|---|---|---|---|
| eval-codigo | 1 | 84 | diff hasta `d8c55735` | El tope no acotaba los pares; camino `failed` y zonas sin pruebas; «pintado» distinto por camino; comentario desactualizado. Corregido en `38852e62` |
| eval-codigo | 2 | **86** | diff hasta `38852e62` | Sin bloqueos. Para 100: prueba de la ejecución sin corte guardado; `boxPairs` reusa cajas y acota candidatos antes del tope; `count` del aviso por pares; cavidades sueltas y cuerpos bajo 1e-6 mm³ que la unión deja fuera (`buildBodies` en `main` ya los descarta por celda, así que no cambia lo que se imprime); liberar `zs.solid` si lanza `treeOf`; `isPainted` junto a `hasPaintedFaces`; union-find común. La ronda 2 del funcional (`4c373d5e`) solo cambió textos y su prueba |
| eval-funcional | 1 | 82 | `38852e62` servida en 5241 | Volumen exacto en todos los casos que se cruzan; bajó por la pintura que Dividir pierde (previo al lote) y porque el aviso solo hablaba del volumen. Corregido en `4c373d5e`: el aviso `paint` dice que Dividir no conserva la pintura por cara, y `failed` tiene su texto |
| eval-funcional | 2 | **88** | `4c373d5e` servida en 5241, equipo libre | Sin bloqueos. Para 100: unir también los pintados (la pintura se pierde igual) o pasar la pintura a la unión; Comprobar encaje marca «Justo» con holgura 0 entre piezas en diagonal con espigas (deberían ser uniones de corte); Reparar invierte una de dos cáscaras que se cruzan como si fuera hueco y Dividir entrega −63 % sin aviso (previo al lote); el recorrido del lote solo corre con el servidor de desarrollo; probar `failed` con un modelo real |

**Pendientes sin lote.** (1) Dividir pierde la pintura por cara en todo modelo (previo; contradice el criterio del autor de que dividir conserve los colores). (2) Comprobar encaje clasifica como «Justo» con holgura 0 el contacto en arista entre piezas en diagonal (Saitama y caso (a) con espigas). (3) Reparar invierte una de dos cáscaras que se cruzan (`reorientedShells: 1`). (4) Error de React #185 al dividir dos esferas separadas en cama de 40 mm (54 piezas); también ocurre en `main` (comprobado con la compilación de `main` servida). (5) Una sola cáscara que se cruza a sí misma sigue sin aviso (fuera del lote por diseño). (6) Los hallazgos de código de la ronda 2.

**Decisiones de la sesión de lote sin el autor.** Las tres pruebas de `splitSliverOverlap` con cáscaras metidas corren con el tope en 0 en vez de cambiar sus valores (criterio 4 al pie de la letra), con espejo por la unión. Por zonas también une, aunque no pasa por `buildBodies`. Los «Justo» nuevos de Saitama se anotan y no se cuentan como fallo del criterio 10 (no son choques ni uniones perdidas). Ronda 2 hecha por la sesión de lote (solo textos de aviso y su prueba).

**Consumo y tiempos.**

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| dev-motor (diagnóstico, motor, avisos, MCP, recorrido y ronda 1) | Opus 5.5 | unos 47 min | unos 366 000 (acumulado) |
| eval-codigo ronda 1 | Opus 5.5 | 3 min | 129 794 |
| eval-codigo ronda 2 | Opus 5.5 | 4 min | 126 915 |
| eval-funcional ronda 1 | Opus 5.5 | 23 min | 169 731 |
| eval-funcional ronda 2 | Opus 5.5 | 10 min | 159 547 |
| Sesión de lote | Opus 5.5, esfuerzo alto | unas 2 h 50 min | unos 280 000 de contexto |

## 13-dic-2026 · Barra de progreso ante ráfagas de avisos (consulta 39, pregunta 39a), carril funcional (cerrado con una ronda de corrección; código 88, funcional 88)

Rama `fix/barra-progreso-rafaga`, unida a `main` en `c18a98f7`. Sin diseño (arreglo de un defecto); 12 criterios fijos en el encargo. **Coordinó el orquestador (Fable) con agentes directos**, del 12-dic a las 23:10 al 13-dic a las 02:10, porque la app rechazó lanzar la sesión de lote (el autor estaba por Remote Control). Antes, el 12-dic, un diagnóstico de solo lectura encontró la causa.

**El defecto.** Dividir dos esferas separadas (radio 30, x = ±40) en cama de 40 mm da 54 piezas; el corte se reutiliza del plan y `splitExecute.ts` emite 53 avisos de fase en unos 28 ms. Cada aviso llegaba al estado y la barra (`OperationProgressBar.tsx`) rearmaba su reloj en un efecto que dependía del objeto de progreso completo: React lanzaba el error 185 («Maximum update depth exceeded») en la consola. La división terminaba y no se perdía trabajo.

**Qué hace la rama.** (A) El efecto del reloj depende de `startedAt`: se arma una vez por operación. (B) `patchProgress` no escribe si ningún campo cambia, y los avisos de `runEngine` y de `startEngineJob` pasan por un agrupador nuevo (`src/store/progressCoalescer.ts`): el primero se escribe de inmediato y del mismo cuadro queda solo el último; al terminar se escribe el aviso pendiente, y tras cancelar no se escribe nada. No se tocó geometría.

| Criterio | Resultado |
|---|---|
| 1. Reproducir primero | Cumple: el error apareció en `main` al primer intento |
| 2. Sin error | Cumple: cero errores y cero avisos en la consola, 54 piezas; 5 + 3 + 3 veces en desarrollo y 3 en la compilación servida (ronda inicial). El evaluador funcional lo confirmó sobre la compilación final |
| 3. Se corrige la causa | Cumple, sin `try/catch` ni consola silenciada. No reutiliza el limitador de Guardar (100 ms por fase) porque ese descarta los avisos intermedios sin escribir el último |
| 4. La barra sigue funcionando | Cumple por pruebas y por el evaluador (nombre, fase, tiempo que avanza, desaparece al terminar). Cambió una prueba existente: `engineWorker.test.ts` espera la fase `compute`, que ahora llega en el cuadro siguiente |
| 5. Pruebas nuevas | `progressBurst.store.test.ts` (7 pruebas; 4 fallan con el `storeContext` de `main`) y `OperationProgressBarBurst.test.tsx` (lanza el error 185 con el componente de `main`); cuadros manejados a mano, sin esperas reales |
| 6. Guardar | Solo por lectura: Guardar no pasa por `patchProgress` (usa su propio limitador) pero sí por la misma barra, así que le aplica el arreglo A. **El error visto una vez el 11-dic no se reprodujo: no se afirma que quedó arreglado** |
| 7. Mismo patrón en otros componentes | `SimplifyEstimateNote` no es el mismo defecto (actualiza una vez por operación). Pendiente: la importación escribe una vez por pieza, sin agrupar |
| 8. Lo que se imprime no cambia | No se tocó geometría; 54 piezas; el evaluador midió 223 475 mm³ exportados contra 224 585 del original (−0,49 %, alojamientos de conectores) |
| 9. Tiempo | Con poco margen y pocas muestras: +2,4 % sobre `main` (6754 contra 6915 ms, 3 muestras alternadas, incluye 3 s fijos de espera; +4,3 % sin ellos). El evaluador no comparó contra `main` |
| 10. Recorrido | `e2e/dividir-muchos-cortes.spec.ts`, 3 de 3; falla con los archivos de `main` en desarrollo (sobre la compilación de producción de `main` no se comprobó) |
| 11. Pruebas afectadas | Revisadas: `OperationProgressBar`, `saveProgressBar`, `SimplifyUsabilidad`, `engineWorker`, `engineWorkerCreation`, `cancelModes`, `uxEscena` y los recorridos `import-fluida`, `reales-ui-progreso` y `simplificar-reloj-cancelar`. Actualizada solo `engineWorker` |
| 12. Registros | Este cierre. Sin cambios en `README.md`, `docs/FUNCIONALIDADES.md` ni guías: no cambia lo que el usuario ve ni hay textos nuevos |

**Suites de cierre sobre el código final (`f680ece6`), corridas por el orquestador en una sola cadena, de a una:** `npm test` 739 archivos y 5627 pruebas en verde, sin el corte conocido de Vitest; `npm run mcp:test` 56 archivos y 329 pruebas; `npm run build` en verde con `check-dev-hooks` ok; `e2e/dividir-muchos-cortes.spec.ts` repetido 3 veces, 3 de 3; `flujo-principal`, `dividir-astillas`, `dividir-manual` y `encaje-ui`, 11 de 11; otros 31 recorridos (Comprobar encaje con `encaje-espesor` y `qa20-*`, asistentes, placas y Repartir, importación y progreso), 229 de 229 en 1 hora con un worker; y, ya sobre `main` unido, los dos recorridos de recetas (`acople-tuberia` y `tapa-roscada`), 5 de 5. Todos contra el servidor de desarrollo. `npx tsc -b` limpio (lo corrió `dev-mecanico`).

| Evaluador | Ronda | Nota | Motivo principal |
|---|---|---|---|
| eval-codigo | 1 | 84 | Sin bloqueos. Faltaban pruebas de fin de operación, cancelación y dos operaciones seguidas a nivel del estado; las pruebas dependían de esperas reales; el agrupador solo cubría `runEngine`. Corregido en `f680ece6` |
| eval-codigo | 2 | **88** | Sin bloqueos. Lo que pide para 100, en los pendientes de abajo |
| eval-funcional | 1 | **88** | Sin bloqueos, sobre la compilación de `f680ece6` servida en 5241: consola limpia en el caso de referencia y en un modelo real de 12 MB; cancelar y encadenar bien; Simplificar, Guardar (75 MB) e importar muestran la barra. Comprobar encaje y Repartir tardaron menos de 400 ms y la barra no alcanzó a verse |

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| dev-motor (diagnóstico de solo lectura, 12-dic) | Opus | 17 min | 160 mil |
| dev-motor (arreglo y ronda 1) | Opus | 45 min + 16 min | 204 mil (acumulado) |
| eval-codigo, ronda 1 | Opus | 3 min | 98 mil |
| eval-codigo, ronda 2 | Opus | 4 min | 107 mil |
| eval-funcional | Opus | 22 min | 128 mil |
| dev-mecanico (suites de cierre; detenido) | Haiku | unos 5 min (detenido) | 83 mil |
| Coordinación y suites de cierre | Fable (orquestador, agentes directos) | 23:10 a 02:10 | contexto del orquestador de unos 175 a unos 240 mil tokens; la conversación se compactó sola hacia las 00:55 y al cierre está en unos 130 mil; semana de 55 % a 57 % |

**Decisiones sin el autor.** El agente de suites (`dev-mecanico`, Haiku) entregó dos veces sin esperar sus resultados: el orquestador lo detuvo, con solo `npx tsc -b` confirmado, y corrió las suites él mismo. El agrupador se extendió a `startEngineJob` en la ronda 1, por pedido de la revisión de código: toca Comprobar encaje, la vista previa de recetas y Repartir en placas (sus recorridos se corrieron en las suites de cierre). No se usó una librería para agrupar (unas 30 líneas propias). Los evaluadores corrieron de a uno.

**Pendientes sin lote.** Del código: (1) el contrato de `onProgress` en `startEngineJob` cambió sin documentarse (puede saltarse fases intermedias y llamarse justo después de que la tarea resuelve); `assistantPreview.ts:161` arma su tope de «receta pesada» solo si recibe la fase `compute`, lo que hoy funciona porque las recetas no emiten avisos después, y ninguna prueba cubre ese acoplamiento; (2) la prueba de cancelación no aísla la condición del vaciado en `storeContext.ts:365`; (3) faltan pruebas de dos operaciones seguidas en la barra y de la ruta sin `requestAnimationFrame`; (4) la importación (`ioSlice.ts:73-76`) sigue escribiendo una vez por pieza; (5) menores: `startEngineJob` devuelve una copia del trabajo, `.then(settle, settle)` da por manejado el rechazo, y el programador de cuadros es estado global del módulo. Del funcional: (6) el contador de cortes de Dividir casi no se ve (unos 6 s de barra sin fase y después salta de «Cortando 2 de 59» a «Preparando uniones» en 8 ms); (7) al importar, la barra dice «Procesando…» en vez de «Importando»; (8) el planificador de Dividir limitó las pruebas: una esfera de 60 mm pide 125 piezas en cama de 30 y el botón queda deshabilitado por el máximo de 64 piezas, y con el busto Anubis en cama de 50 el botón no se habilitó en 240 s (fuera de este lote, sin diagnosticar); (9) no se probó una ráfaga de más de 64 cortes.

**No verificado.** Que el error al guardar del 11-dic tuviera la misma causa; el tiempo contra `main` con más de 3 muestras; el recorrido nuevo contra la compilación de producción de `main`; el camino de escritorio (Tauri).

## 13-dic-2026 · Dividir conserva la pintura por cara (consulta 39), carril funcional (cerrado en la primera ronda; código 87, funcional 88)

Rama `feat/dividir-conserva-pintura`, unida a `main` en `91df0aa5`. Diseño aprobado por el autor el 13-dic: `docs/diseno/DIVIDIR_CONSERVA_PINTURA.md`, 13 criterios fijos. **Coordinó el orquestador (Fable) con agentes directos**, el 13-dic de las 07:49 a las 09:40, porque la app volvió a rechazar la sesión de lote (el autor seguía por Remote Control).

**El defecto.** Dividir nunca llevó la cuenta del color: al dividir un modelo pintado, por cama, con cortes a mano o por zonas, todas las piezas salían lisas, del color base, sin aviso.

**Qué hace la rama.** Dividir usa el registro de colores que ya usaba el resto del producto (un grupo de Manifold por color). Un módulo nuevo, `src/engine/split/splitPaint.ts`, arma ese registro solo si el modelo está pintado y lo pasa de forma explícita a cada paso que arma, cierra o repara piezas. En zonas, `zoneSolid.ts` usa un grupo por par de zona y color. La clave de la caché de cortes lleva una huella de la pintura. Se retira el motivo `paint` del aviso de «no se unió». De paso, la soldadura de respaldo de `meshDataToManifold` (`src/engine/manifoldKernel.ts`, compartido con las demás operaciones) ahora conserva los colores en vez de perderlos.

| Criterio | Resultado |
|---|---|
| 1. Reproducir primero | Cumple: en la base del lote fallaban por cama (400 caras originales con color equivocado), con un corte a mano (512) y por zonas (915), en el motor y por MCP |
| 2. Las caras originales conservan su color | Cumple: cero caras con un color que el modelo no tenía en ese lugar, en los tres caminos; superficie por color dentro de 0,5 %. El evaluador lo confirmó con 12 colores y 7 tipos de unión (0 caras mal coloreadas) y con un borde de pintura justo sobre el corte (8400 y 6600 mm² exactos) |
| 3. Caras nuevas del color base | Cumple: tapas y caras de espiga, tarugo fijo, cola de milano, solape, tarugo suelto e imán, con marca grabada. El evaluador auditó entre 3 mil y 19 mil caras nuevas por caso sin encontrar otra cosa que el color base. **Ajuste a la letra del criterio:** una pieza lleva `faceColors` si alguna de sus caras no es del color base, también cuando tiene un solo color pintado (ver decisiones) |
| 4. Tres caminos, app y MCP | Cumple por MCP (`kura_split_for_bed` por cama y con un corte a mano, `kura_split_by_zones`); en zonas la superficie por zona no cambia. **En la app el evaluador recorrió solo la división por cama**; cortes a mano y por zonas con pintura quedaron probados por MCP y por pruebas del motor |
| 5. Ningún paso despinta | Cumple con una salvedad: probadas la reparación (quitando un triángulo pintado) y la soldadura de vértices sueltos; **el camino de cierre que reconstruye con Manifold no se logró forzar con un modelo pintado** y queda por lectura de código |
| 6. Partes que se cruzan | Quedó la unión: dos esferas solapadas (roja con un trazo azul, y verde) se unen, sale `SPLIT_SHELLS_UNITED`, cada cara exterior conserva el color de su esfera y la suma de volúmenes coincide con el real (1e-6). El motivo `paint` se retiró del tipo, de los 6 idiomas y de las pruebas |
| 7. La forma no cambia | Sin pintura: 7 de 7 casos idénticos a `main` por hash de malla, volúmenes, avisos y uniones. Con pintura: mismo número de piezas y volumen por pieza dentro de 0,01 %; Comprobar encaje (`kura_check_fit`) da los mismos estados |
| 8. Caché de cortes | Cumple: con otra pintura no se reutiliza el corte; con la misma, la ejecución sigue reutilizando el corte del plan |
| 9. Tiempo | `splitBodies.perf.test.ts` sin tocar su tope. Esfera de 1.152 triángulos: 344 ms en `main`, 341 en la rama sin pintar, 343 con pintura. Esfera de 500 mil triángulos con una mitad pintada: 17.454, 17.550 (+0,6 %) y 17.491 ms |
| 10. Deshacer, rehacer y guardar | Cumple por el recorrido de navegador (píxeles); el evaluador lo repitió en la compilación servida y reabrió el `.kura` en un navegador limpio |
| 11. Recorrido | `e2e/dividir-pintura.spec.ts`, 3 de 3; compara la proporción de píxeles de cada color antes y después de dividir, al deshacer, al rehacer y al reabrir |
| 12. Pruebas afectadas | Análisis en el informe del desarrollador. Actualizadas `splitShellUnion.test.ts` y `zonesCrossedShells.test.ts`. El motivo `paint` no aparecía en `e2e/` ni en `docs/guia` |
| 13. Registros | Este cierre: `CHANGELOG.md`, `README.md`, `docs/FUNCIONALIDADES.md`, `docs/TABLERO.md` (guía pendiente), `docs/TRASPASO.md`; `docs/MCP.md` lo actualizó el lote (una frase) |

**Suites de cierre sobre el código final (`d485372c`), corridas por el orquestador en una sola cadena, de a una:** `npx tsc -b` limpio; `npm test` 741 archivos y 5639 pruebas en verde; `npm run mcp:test` 57 archivos y 333 pruebas; `npm run build` en verde con `check-dev-hooks` ok; rendimiento de `splitBodies`, 2 de 2; `e2e/dividir-pintura.spec.ts` repetido 3 veces, 3 de 3; `flujo-principal`, `dividir-astillas`, `dividir-hueco`, `dividir-zonas`, `dividir-manual`, `dividir-cascaras-cruzadas` y `dividir-muchos-cortes`, 17 de 17; otros 11 recorridos de dividir, pintura, separar por color y encaje, 19 de 20: falló una vez `ux8-menu-pintura.spec.ts:115` (el gancho `__r3f` de la vista aún no existía; no toca código de este lote) y, repetido 3 veces, ese archivo pasó 18 de 18. Todos contra el servidor de desarrollo.

| Evaluador | Ronda | Nota | Motivo principal |
|---|---|---|---|
| eval-codigo | 1 | **87** | Sin bloqueos. Cambio acotado, un solo registro de colores pasado de forma explícita, el modelo sin pintar sigue el mismo camino, pruebas que miden comportamiento real. Baja por el cambio sin prueba directa en el núcleo compartido, supuestos sin comprobación y lógica de paleta repetida |
| eval-funcional | 1 | **88** | Sin bloqueos, por MCP y sobre la compilación servida en 5241: cero caras mal coloreadas en todo lo medido, modelo real de 1,2 millones de triángulos pintado en dos mitades dividido en 13 piezas en 55 s, ida y vuelta por `.kura` y 3MF sin pérdida. Baja porque «por zonas» con dos partes que se cruzan entrega una sola pieza sin avisar (pasa igual sin pintura) y porque en la app solo recorrió la división por cama |

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| dev-motor | Opus | 52 min | 327 mil |
| eval-codigo | Opus | 3 min | 141 mil |
| eval-funcional | Opus | 24 min | 175 mil |
| Coordinación, diseño y suites de cierre | Fable (orquestador, agentes directos) | 07:49 a 09:40 | contexto del orquestador en unos 272 mil tokens al cierre; semana de 58 % a 60 % |

**Decisiones sin el autor.** (1) Del desarrollador, aceptada por el orquestador: el criterio 3 decía que una pieza lleva `faceColors` «solo si tiene más de un color», lo que chocaba con el criterio 2 cuando una pieza queda entera de un color pintado; se aplicó la regla «lleva `faceColors` si alguna cara no es del color base», que es lo que decía la decisión del orquestador en el diseño. El lote no se detuvo por eso; queda anotado en el diseño. (2) Del desarrollador: tocó `meshDataToManifold` en el núcleo compartido (fuera de la lista del encargo) para que la soldadura de respaldo conserve la pintura; sin pintura el resultado es idéntico a `main`. (3) Del desarrollador: en Dividir por zonas, si no llega el color del objeto no se sigue la pintura (hoy siempre llega). (4) Del desarrollador: el recorrido de navegador desactiva el selector de archivos para que Guardar descargue el `.kura`. (5) Del orquestador: con 87 y 88 no se abrió ronda de corrección; lo que piden los evaluadores queda como pendiente sin lote.

**Pendientes sin lote.** Del código: (1) falta una prueba directa del reintento soldado de `meshDataToManifold` con `faceColors` (`manifoldKernel.ts:287`); (2) el color de tapas y conectores depende de que el color base sea el primero del registro (`manifoldKernel.ts:411`) en vez de pasarse de forma explícita, y `splitSourceSolid` copia los colores sobre la malla de mundo sin comprobar que tenga el mismo número de triángulos (`splitShellUnion.ts:196`); (3) `color` es opcional en la entrada de Dividir por zonas (`zoneCutExecute.ts:62`): si faltara, la pintura se perdería sin aviso; (4) la normalización de colores y el armado de la paleta se repiten en `splitPaint.ts`, `zoneSolid.ts` y `manifoldKernel.ts`, y se recorren todas las caras varias veces por división; (5) faltan pruebas de zonas con conectores y pintura, y una con muchos colores; (6) sobra el reexport de `isPainted` en `splitShellUnion.ts:32`; (7) el recorrido nuevo tiene esperas fijas, un `catch` que se traga un error y usa `any`. Del funcional: (8) Dividir por zonas con dos partes que se cruzan entrega una sola pieza y no avisa que el plan quedó en una zona (`kura_detect_zones` propone 2); pasa igual sin pintura; (9) falta un recorrido en la app de cortes a mano y por zonas con un modelo pintado; (10) los fragmentos que Dividir descarta se llevan cerca de 0,15 % de la superficie pintada, sin aviso. De las suites: (11) `e2e/ux8-menu-pintura.spec.ts:115` falló 1 vez de 4 porque `aPixel` (`e2e/ux-movil-helpers.ts:46`) pidió el gancho `__r3f` de la vista antes de que existiera; es intermitente y no toca código de este lote, y la causa de fondo no se diagnosticó.

**No verificado.** El camino de cierre que reconstruye con Manifold con un modelo pintado; Comprobar encaje y Repartir en placas con piezas pintadas desde la app (solo por MCP); importar en la app un 3MF real que ya venga pintado; releer en un laminador el 3MF exportado; el tiempo de la primera división en la app (el evaluador anotó 124 s para 19 piezas, pero ese número es el tope de espera de 120 s de su guion más 3 s fijos, `flow.mjs:55`, no un tiempo real: la división en 3 piezas midió 1,2 s); la app de escritorio (Tauri). El evaluador funcional borró un 3MF temporal que su exportación por MCP dejó en `~/Kura3D/exports` (archivo suyo).

## 13-dic-2026 · Diagnóstico de Reparar con partes que se cruzan (consulta 39), solo lectura, sin notas

Pedido por el autor el 13-dic a las 10:59 («Si, ve ese tema de reparar», a la pregunta «¿Lanzo el diagnóstico corto de Reparar, o paramos aquí por hoy?»). Lo lanzó el orquestador (Fable) como agente directo (`dev-motor`, Opus); no cambió código ni pruebas. Informe y registros en `.eval-tmp/orquestador/diag-reparar.md` y `.eval-tmp/diag-reparar/` (fuera de git).

**Resultado.** La causa está confirmada. `nestingDepth` (`src/engine/repair/meshShells.ts:147-163`) decide si una cáscara cerrada está dentro de otra con un solo punto: el centro de su primer triángulo. `finishShells` (`src/engine/repair/meshRepair.ts:340-348`) da vuelta toda cáscara cuyo signo de volumen no calza con esa cuenta. Cuando dos partes se cruzan, una está en parte dentro de la otra: si su primer triángulo cae dentro, Reparar la toma por un hueco y la invierte. El resultado depende del orden de los triángulos del archivo, no de la forma. `diagnoseMesh` (`src/engine/repair/meshDiagnose.ts:156-158`) usa la misma función: marca como «invertida» una malla válida (y así la app ofrece repararla) y, después de la inversión, la da por limpia.

**Medidas** (15 órdenes de triángulos por caso: el original, 4 rotaciones y 10 barajas con semilla fija; «mal» = alguna cáscara queda con el signo equivocado).

| Caso | Mal hoy | Mal con el prototipo | Ejemplo, volumen por cáscara en mm³ |
|---|---|---|---|
| Dos esferas cruzadas, válidas | 8 de 15 | 0 de 15 | [111 965, 111 965] → [111 965, −111 965] |
| Las mismas sin el primer triángulo | 9 de 15 | sin medir | → [111 832, −111 965] |
| Esferas con 3 barras | 14 de 15 | 0 de 15 | se invierten una esfera y dos barras |
| Rejillas de barras 4×4 y 12×12 | 0 de 15 | 0 de 15 | sin cambios |
| Control: esferas separadas | 0 de 15 | 0 de 15 | sin cambios |
| Control: esfera ahuecada | 0 de 15 | 0 de 15 | la cavidad sigue en −44 156 |
| Control: sólido dentro de una cavidad | 0 de 15 | 0 de 15 | [111 965, −44 156, 4 147] intacto |
| Dos esferas huecas que se solapan | 10 de 15 | 0 de 15 | se invierte una exterior o una cavidad |
| Dos esferas, 160 000 triángulos, orden original | 1 de 1 | 0 de 1 | |

**Por dónde llega un usuario** (leído en el código, sin recorrer la app). El botón Reparar del inspector, de la paleta y del aviso de importación (`src/store/slices/ioSlice.ts:80` → `src/core/operations/meshOperations.ts:46`); `kura_repair_mesh` (`mcp-server/src/repairTools.ts:55`), que con `dryRun` además entrega el falso «invertida»; y un camino automático, el cierre de piezas de Dividir (`src/engine/split/splitMeshClean.ts:76`), que solo entra con una pieza que no cerró y que todavía trae cáscaras cruzadas (sin medir). El cierre de piezas por zonas está protegido porque rechaza cambios de volumen de más de 1 % (`src/engine/zones/zonePieceRepair.ts:65`). Importar no repara por su cuenta.

**Por qué Dividir no avisa después.** La malla reparada queda con volumen con signo 0 y dos componentes [111 965, −111 965]. La unión de cáscaras cruzadas trata la parte invertida como una cavidad sin cáscara que la encierre y la descarta (`src/engine/split/meshCavities.ts:76-80`), queda un solo cuerpo y sale sin aviso (`src/engine/split/splitShellUnion.ts:119`). Medido: volumen 0 y `warning: null`; el recorrido por el código es lectura. Hoy ninguna comprobación lo detecta.

**Opciones que dejó el agente.** (A, la que recomienda) una cáscara cuenta como anidada solo si su caja cabe en la de la otra y 8 puntos repartidos sobre ella dan «dentro»: unas 40 líneas en `meshShells.ts`, arregla reparar y diagnosticar a la vez, 0 errores en la tabla con el prototipo (`.eval-tmp/diag-reparar/nestingProto.ts`) y cuesta lo mismo o menos que hoy (19 ms contra 28 ms con 160 000 triángulos; unos 20 ms más cuando hay cavidades reales). Riesgo que queda: una cáscara que asoma apenas de otra, con la caja contenida y los 8 puntos dentro, se seguiría invirtiendo. Como red de seguridad, unas 10 líneas para que Dividir avise cuando descarta una cavidad sin cáscara que la encierre. (B) reutilizar `enclosingShells` de `shellNesting.ts`: unifica el criterio con Dividir, pero conserva un solo punto dentro de la caja; unas 60 líneas. (C) A más una guarda que no invierta si las cáscaras se cruzan: lo más seguro, de 80 a 120 líneas y más cómputo.

**Prueba que hoy falla** (para el arreglo): `meshOfShells(twoSpheres(w))` por `repairMeshData`, esperando `reorientedShells === 0`, `diagnoseMesh(m).invertedShells === 0` y volumen con signo cercano a +223 930 mm³. Hoy solo `src/engine/__tests__/meshRepair.test.ts:122` y `:142` cubren la orientación de cáscaras, y ninguna tiene cáscaras cruzadas.

**Comprobado por el orquestador.** El código de `nestingDepth` y `finishShells` (leído antes de lanzar al agente); la medición clave, repetida con el guion del agente (`verify.test.ts`, que llama al `repairMeshVerified` real): dos esferas cruzadas y válidas dan `reorientedShells: 1`, ningún aviso, y el diagnóstico previo las marca con una cáscara invertida. `git status` limpio después del agente y ningún puerto 51xx a 52xx abierto.

| Agente | Modelo | Duración | Tokens | Qué hizo |
|---|---|---|---|---|
| dev-motor (diagnóstico) | Opus | 4 min 28 s | 143 mil | Reprodujo, midió 9 casos por 15 órdenes, prototipo fuera de git, informe |

El agente escribió en su resumen que usó «unos 25 minutos»; el registro del sistema y su latido (11:01 a 11:05) dicen 4 minutos y medio.

**No verificado.** La suma de piezas de Dividir (65 984 mm³) es del evaluador del 12-dic y no se repitió; el camino automático de `splitMeshClean.ts:76`; el recorrido en la app y `kura_repair_mesh` por MCP real; el prototipo solo se probó sobre la decisión de anidamiento, no integrado en la reparación completa ni en el caso con defecto; ningún modelo real de `.eval-tmp/modelos`.

## 13-dic-2026 · Reparar: orientación de las partes cerradas (consulta 39), carril funcional (cerrado con una ronda de corrección; código 86, funcional 90)

Rama `fix/reparar-cascaras-cruzadas`, unida a `main` en `65dac217`. Sin documento de diseño: el arreglo salió del diagnóstico de la sección anterior y el autor lo aprobó el 13-dic a las 11:29 («Sí, arréglalo», a «¿Arreglo Reparar ahora con un lote corto, o lo dejamos anotado?»). Encargo con 13 criterios fijos en `.eval-tmp/orquestador/encargo-reparar-cascaras-cruzadas.md` (fuera de git). Lo coordinó el orquestador (Fable) con agentes directos, porque la app no deja lanzar sesiones de lote mientras el autor está por Remote Control.

**El defecto.** Reparar decidía con un solo punto si una cáscara cerrada estaba dentro de otra y daba vuelta la que solo se cruzaba con otra (ver la sección del diagnóstico). El diagnóstico la marcaba invertida por la misma causa.

**Qué hace la rama.** (1) `shellContainers` (`src/engine/repair/meshShells.ts`): una cáscara está dentro de otra solo si su caja cabe en la de la otra y 8 centros de triángulo repartidos dan «dentro» todos, cada uno por mayoría de 3 rayos (`pointInsideShell`, el mismo criterio de Dividir y Separar). (2) `shellsToFlip` (`src/engine/repair/shellOrientation.ts`, nuevo), que usan Reparar y el diagnóstico: se conserva la orientación relativa que trae el archivo entre una parte y las que tiene dentro; solo se da vuelta una cáscara negativa que queda en un vacío (sin contenedor, o con su contenedor inmediato convertido en cavidad) y, con ella, todo lo que contiene. Una cáscara negativa cuya caja cabe en la de una cáscara abierta no se juzga. (3) El resumen de Reparar informa aparte las partes dadas vuelta (`repair.part.shellsFlipped`, 6 idiomas). (4) Dividir por cama y con cortes a mano: con partes al revés sueltas, `uniteCrossedShells` corta el modelo sin ellas y devuelve `SPLIT_SHELLS_INVERTED`, que en la app es una advertencia que queda a la vista.

| Criterio | Resultado |
|---|---|
| 1. Prueba que falla primero | Cumple: en la base `reorientedShells` daba 1; contra el `meshShells.ts` de `main` fallaban 6 de las 13 pruebas nuevas |
| 2. Órdenes de triángulos | Cumple: 15 órdenes; esferas cruzadas, esferas con barras y esferas huecas solapadas sin ninguna cáscara con el signo equivocado |
| 3. Con defecto | Cumple: sin el primer triángulo, cerrada, las dos positivas y volumen a menos de 1 % |
| 4. Lo que funcionaba sigue igual | Cumple: esfera ahuecada, sólido dentro de cavidad, esferas separadas; el modelo dañado por la falla antigua vuelve a positivo |
| 5. Cavidades reales bajo giros | Cumple: 200 giros rígidos con órdenes distintos, 0 cambios de signo en cuatro modelos (incluye cavidad a 3 mm de la pared y cubo con hueco cúbico) |
| 6. Diagnóstico coherente | Cumple: 0 invertidas en los modelos válidos, 1 en el dañado; desde la corrección es la misma función que usa Reparar |
| 7. Tope y tiempo | Cumple: tope de 64 cáscaras sin cambios; con 160 000 triángulos la decisión tarda 6,5 a 10,2 ms (12,5 a 28,9 en `main`) y la reparación completa 909 a 1025 ms (925 a 1113 en `main`) |
| 8. Aviso en Dividir, motor | Cumple: cantidad 1 en el modelo dañado por cama de 40 mm y con un corte a mano; no aparece en los cuatro controles, que dan piezas idénticas a `main` |
| 9. Aviso en la app y por MCP | Cumple por MCP y en el recorrido; texto en 6 idiomas; `docs/MCP.md` al día. Por zonas no avisa (pendiente) |
| 10. De punta a punta por MCP | Cumple: reparar y dividir en cama de 40 mm suma 181 077,70 mm³ contra 181 077,70 reales, también con el defecto |
| 11. Recorrido en navegador | `e2e/reparar-cascaras-cruzadas.spec.ts`, 2 recorridos: modelo válido (inspector sin invertidas, Reparar sin cambios, Dividir con el volumen real) y modelo dañado (aviso a la vista, sin el aviso de diferencia de volumen) |
| 12. Sin regresiones | Ver las suites de cierre |
| 13. Pruebas afectadas | Análisis en el informe del desarrollador; se actualizó `e2e/dividir-cascaras-cruzadas.spec.ts` (helper compartido) y `src/store/__tests__/mensajesUsab.test.ts` |

**Ronda de corrección 1** (por el funcional en 82). C1: con una parte al revés suelta que cruzaba a otra, las piezas sumaban la parte buena menos el solape (66 126 mm³); ahora se corta el modelo sin esa parte y suman 111 965,24 contra 111 965. C2: la app mostraba «difieren del original en 2539938122,86 % del volumen»; ya no sale, y el aviso de la parte al revés queda a la vista. C3: «1 cara reorientada» pasó a «1 parte dada vuelta». C5: pedidos del evaluador de código (sin arreglo por triángulo en el bucle, `unionInfoOf`, prueba de `onLooseCavities`, fixtures compartidos). D1, por decisión del autor a las 12:48 («Sí, déjala como sólido»): la regla de orientación relativa, con 9 casos en 15 órdenes y 4 de ellos con 200 giros. D2: el diagnóstico de una malla abierta ya no marca invertido el hueco de una parte con un agujero. C4 quedó pendiente: pide interfaz nueva.

**Suites de cierre sobre el código final (`ce979793`), corridas por el orquestador en una sola cadena, de a una:** `npx tsc -b` limpio; `npm test` 746 archivos y 5683 pruebas; `npm run mcp:test` 58 archivos y 337 pruebas; `npm run build` con `check-dev-hooks` en verde; `npm run test:perf` de `splitBodies` y `meshBodies`, 4 de 4; `e2e/reparar-cascaras-cruzadas` repetido 3 veces, 6 de 6; 10 recorridos de Dividir y Reparar (`flujo-principal`, `qa14-hueco-y-reparar`, `dividir-cascaras-cruzadas`, `dividir-zonas-abiertas`, `dividir-pintura`, `dividir-muchos-cortes`, `dividir-manual`, `dividir-zonas`, `dividir-hueco`, `dividir-astillas`), 21 de 21; y 9 de mensajes, placas, simplificar y separar por color, 122 de 122. La unión no trajo nada más: `main` no tenía commits fuera de la rama.

| Evaluador | Ronda | Nota | Motivo principal |
|---|---|---|---|
| eval-codigo | 1 | **86** | Sin bloqueos. Cambio central correcto y pruebas de buena calidad; el aviso no estaba donde se descarta la cáscara, faltaba medir el volumen de las piezas y había duplicación |
| eval-funcional | 1 | **82** | Sin bloqueos. Partes cruzadas bien en 11 formas; fallos: un sólido entero dentro de otro se volvía hueco (−12,5 %, ya pasaba en `main`), diagnóstico incoherente con mallas abiertas, piezas sin el solape al dividir con una parte al revés, porcentaje absurdo en la app y «1 cara reorientada» |
| eval-codigo | 2 | **86** | Sin bloqueos. Una sola función decide qué se da vuelta; pruebas serias. Para 100: un solo criterio de «dentro» para Reparar y Dividir, prueba de rendimiento del peor caso, casos borde de Dividir y aviso en zonas |
| eval-funcional | 2 | **90** | Sin bloqueos. 33 casos por motor y MCP con 0,000 % de error de volumen; anidamientos de 4 niveles; modelos enteros al revés; mallas abiertas; en la app a 1024 y 1280 px los tres recorridos. Para 100: el inspector no avisa de una parte al revés en un modelo cerrado; si el modelo cabe en la cama nunca se ve el aviso; el volumen del inspector suma las partes por separado |

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| dev-motor, entrega | Opus | 49 min | 236 mil |
| dev-motor, ronda de corrección 1 | Opus | 20 min | 325 mil |
| eval-codigo, ronda 1 | Opus | 3 min | 111 mil |
| eval-funcional, ronda 1 | Opus | 16 min | 147 mil |
| eval-codigo, ronda 2 | Opus | 3 min | 113 mil |
| eval-funcional, ronda 2 | Opus | 11 min | 140 mil |
| Coordinación, encargo y suites de cierre | Fable (orquestador, agentes directos) | 11:29 a 14:01 | la semana pasó de 60 % a 64 % |

El desarrollador escribió en sus informes que usó «unos 65» y «unos 75» minutos; el registro del sistema dice 49 y 20.

**Decisiones.** Del autor: arreglar ahora (11:29) y dejar como sólido la parte que está entera dentro de otra (12:48). Del orquestador: mandar la corrección de C1 a C5 sin esperar esa respuesta, porque no dependían de ella; repetir también la evaluación de código tras la corrección, porque el diff creció de 16 a 27 archivos; aceptar C4 como pendiente, porque pide interfaz nueva; decirle a los evaluadores de la ronda 2 la regla de producto como parte de lo que la funcionalidad promete. Del desarrollador, aceptadas: reutilizar `pointInsideShell` en vez de una librería externa; el aviso en un campo aparte (`invertedWarning`); el aviso como advertencia que no caduca.

**Pendientes sin lote.** (1) El inspector muestra «Cerrada» para un modelo cerrado con una parte al revés: solo diagnostica las mallas que no cierran (`MeshStatusStat`, `PrintCheckPanel`); arreglarlo pide diagnosticar siempre y un estado nuevo en la tarjeta. (2) Si el modelo cabe en la cama no se divide y el aviso de la parte al revés nunca aparece. (3) Dividir por zonas y el cierre de piezas (`src/engine/split/splitBodies.ts:161`) siguen descartando en silencio las partes al revés; zonas recibe ahora el sólido sin ellas, sin prueba propia. (4) Reparar y Dividir deciden «dentro» con criterios distintos (8 puntos unánimes contra un vértice en `cavityHosts`, `src/engine/meshCavities.ts:27-30`): una cáscara al revés que cruza a otra y cuya caja cabe en la de esa otra podría quedar suelta para Reparar y cavidad para Dividir; no se reprodujo. (5) Sin prueba de rendimiento del peor caso de `shellContainers`; sobre 64 cáscaras se da vuelta toda cáscara negativa, cavidades reales incluidas (ya pasaba antes). (6) Aserción débil en `shellOrientationRule.test.ts:105`. (7) Casos borde de Dividir: con todo el modelo al revés avisa «no se incluyó» aunque sí se cortó, y una pieza única al revés no lleva aviso (`splitShellUnion.ts`). (8) La elección del contenedor inmediato supone contención transitiva, sin comentario ni prueba (`shellOrientation.ts`). (9) Una cáscara que apenas asoma de otra, con la caja contenida y los 8 puntos dentro, se seguiría tomando por contenida (un cubo con una barra que asoma 0,3 mm pasó bien). (10) El volumen del inspector suma las partes por separado en modelos que se cruzan o se contienen (223 930 contra 181 078 reales; 72 000 contra 64 000). (11) Por decisión del autor, un hueco que viene con las caras hacia fuera ya no se corrige solo.

**No verificado.** Los cortes a mano en la app (módulo apagado; solo por MCP); modelos de más de 1 millón de triángulos; la exportación 3MF después de reparar; zonas con el modelo dañado; la regla con una cáscara dentro de dos cáscaras de primer nivel que se cruzan; ningún modelo real con partes cruzadas (los de `.eval-tmp/modelos` son de una sola cáscara); la app de escritorio.

## 13-dic-2026 · Reparar con muchas partes y mallas grandes (consulta 40, R2 y R4 de la revisión de Codex), carril funcional (cerrado con una ronda de corrección; código 85, funcional 92)

Rama `fix/reparar-tope-partes`, unida a `main` en `306f6853`. Sin documento de diseño: sale de la revisión de Codex del 13-dic (`docs/REVISION_CODEX_2026-12-13.md`, sin seguimiento en git), contrastada con `main` por el orquestador (consulta 40). El autor aprobó el orden el 13-dic a las 14:37 («No, me parece bien ese orden, dale») y que se coordinara en la misma conversación a las 14:53 («Sigue tu», a «¿Abres tú la conversación nueva desde la app de escritorio, o sigo yo aquí con el lote?»). Encargo con 11 criterios fijos en `.eval-tmp/orquestador/encargo-reparar-tope-partes.md` (fuera de git). Lo coordinó el orquestador (Fable) con agentes directos, en una rama creada desde `main` en el mismo directorio, porque la app rechazó lanzar sesiones mientras el autor estaba por Remote Control.

**El defecto.** `shellContainers` dejaba de probar la contención cuando la malla traía más de 64 cáscaras cerradas (`MAX_NESTING_SHELLS`): «no se probó» y «no está dentro de nada» eran lo mismo, así que Reparar tomaba un hueco real por una parte al revés suelta y lo daba vuelta, y el diagnóstico marcaba una inversión que no existía. Reproducido por el orquestador sobre `main` con el caso de Codex (cubo de 20 mm con hueco de 10 mm más cubos sueltos): con 64 partes pasa, con 65 y 100 el hueco queda relleno. Además `composeWithCavities` creaba sus temporales de Manifold antes del bloque protegido y no los liberaba si una construcción fallaba (R4).

**Qué hace la rama.** (1) `src/engine/repair/shellContainers.ts` (nuevo, sale de `meshShells.ts`): el tope es de trabajo, no de cantidad de partes; el presupuesto es el mayor entre 40 millones de pruebas rayo-triángulo y 24 por triángulo de la malla (`nestingDefaults.ts`), así que un hueco dentro de un cuerpo de cualquier tamaño siempre se decide; descuenta el trabajo real. (2) `shellBoxIndex.ts`: grilla 3D para encontrar qué cajas contienen a cuál sin comparar todas contra todas. (3) `shellRayIndex.ts`: por cada dirección de rayo, una grilla 2D en el plano perpendicular; mismo resultado que `pointInsideShell`, que no cambió. (4) Lo que no se alcanza a probar queda «sin decidir»: `shellsToFlip` (`shellOrientation.ts`) devuelve qué se da vuelta y qué quedó sin verificar (lo sin decidir y lo que está dentro de algo sin decidir); eso no se da vuelta ni cuenta como invertido. (5) `diagnoseMesh` y el informe de Reparar traen `unverifiedShells`; `clean` exige que sea 0. Reparar no repite el diagnóstico final cuando no cambió nada. (6) App: el resumen de Reparar dice cuántas partes quedaron sin verificar; `MeshStatusStat` diagnostica en segundo plano las mallas cerradas, una vez por versión de malla, y si hay partes al revés o sin verificar lo dice junto a «Cerrada» (sin el visto) con el botón Reparar. Textos en 6 idiomas. (7) MCP: `kura_diagnose_mesh` y `kura_repair_mesh` devuelven `unverifiedShells`; `docs/MCP.md` al día. (8) `composeWithCavities` (`src/engine/meshCavities.ts`) registra cada temporal al crearlo y lo libera una sola vez en `finally`.

| Criterio | Resultado |
|---|---|
| 1. Prueba que falla primero | Cumple: `meshRepairManyShells.test.ts`; sobre `main` fallaban 15 de 16 casos. La reproducción de Codex pasa 4 de 4 (corrida también por el orquestador) |
| 2. Muchas partes | Cumple: 64, 65, 100, 500 y 2 000 partes, con 5 órdenes de triángulos en 65 y 500; el hueco se conserva y el volumen queda dentro de ±0,01 % |
| 3. Lo dañado se sigue arreglando | Cumple con 100 y 500 partes: parte suelta al revés, cuerpo con hueco entero al revés y 20 cuerpos con hueco |
| 4. Presupuesto agotado | Cumple: `meshRepairNestingBudget.test.ts`; lo sin decidir no cambia de signo ni suma a invertidas, `clean` queda en falso y reparar dos veces da lo mismo |
| 5. Tiempo acotado | Cumple: dos esferas cruzadas de 161 000 triángulos, 11,8 ms (11,9 en `main`); 2 000 cubos y un hueco, 254 ms; 500 huecos en un cuerpo de 210 800 triángulos, 1,6 s con todo decidido (4,6 s y 492 sin verificar antes de la corrección) |
| 6. Lo que funcionaba sigue igual | Cumple: las pruebas de Reparar, orientación, huecos y Dividir pasan sin cambiar sus valores; ninguna fijaba el comportamiento sobre el tope |
| 7. App | Cumple tras la corrección: resumen de Reparar y estado de la malla, también en mallas cerradas |
| 8. MCP | Cumple: prueba con 100 partes y un hueco, y prueba con partes sin verificar (presupuesto simulado) |
| 9. R4, liberación | Cumple: `meshCavitiesCompose.test.ts` hace fallar cada construcción con un motor simulado que cuenta los `delete()`; sobre el código anterior fallaban 4 puntos |
| 10. Pruebas afectadas | Análisis en los informes del desarrollador; solo hubo que actualizar `repairSummaryText.test.ts` y `meshRepairNestingBudget.test.ts` |
| 11. Cierre técnico | Ver las suites de cierre |

**Corrección previa a evaluar (revisión del orquestador).** La primera entrega dejaba «sin verificar» un hueco dentro de un cuerpo de más de 1,67 millones de triángulos, que en `main` sí se decidía. Se corrigió antes de evaluar con la regla de escala (24 pruebas por triángulo de la malla como mínimo) y una prueba con una esfera de 1,8 millones de triángulos.

**Ronda de corrección 1** (código 84 y funcional 82). C1: la comparación de cajas era cuadrática y había quedado sin tope (3,6 s por llamada con 20 000 partes); con la grilla 3D el diagnóstico de 20 000 partes baja a 0,6 s y el de 50 000, de 36 s a 1,4 s. C2: con cientos de huecos casi todo quedaba sin verificar (343 huecos en 84 000 triángulos: 324; 512 en 326 000: 507; 1 000 en 617 000: 998); con los rayos acelerados y el presupuesto por trabajo real los tres casos quedan con 0 sin verificar, en 0,7, 2,3 y 4,6 s. C3: las opciones del anidamiento dejan de ser un objeto global mutable; se reusa `boxInside`; Reparar no repite el diagnóstico final si nada cambió; prueba MCP con partes sin verificar. C4: el inspector avisa en mallas cerradas (un STL de 500 cubos con 4 al revés mostraba «Cerrada» con el visto y 487 000 mm³; ahora avisa «4 partes al revés», repara desde ahí y el volumen queda en 505 000 mm³).

**Suites de cierre sobre el código final (`03fdd182`), corridas por el orquestador en una sola cadena, de a una:** `npx tsc -b` limpio; `npm test` 754 archivos y 5732 pruebas en verde; `npm run mcp:test` 60 archivos y 339 pruebas; `npm run build` en verde con `check-dev-hooks: ok (22 archivos)`; `npm run test:perf -- splitBodies meshBodies meshRepairManyShells` 3 archivos y 10 pruebas; recorridos de Reparar e inspector (`reparar-partes-al-reves-cerrada`, `reales-ui-malla`, `reparar-cascaras-cruzadas`, `qa14-hueco-y-reparar`, `ux3-edicion-reparar`, `ux6-inspector-reparar`) 11 de 11; recorridos de Dividir (`flujo-principal`, `dividir-cascaras-cruzadas`, `dividir-zonas`, `dividir-zonas-abiertas`, `dividir-hueco`, `dividir-pintura`, `dividir-muchos-cortes`, `dividir-manual`) 17 de 17; otros (`centro-mensajes`, `qa25-centro-mensajes`, `qa20-recorrido-real`, `placas-repartir`) 45 de 45. Todo con salida 0, de 16:32 a 17:04. El árbol unido a `main` es idéntico al probado.

| Evaluador | Ronda | Nota | Motivo principal |
|---|---|---|---|
| eval-codigo | 1 | **84** | Sin bloqueos. Diseño limpio y estado «sin decidir» explícito; la comparación de cajas era cuadrática y sin tope (3,8 s con 20 000 partes), las opciones de prueba eran estado global mutable, un auxiliar duplicado y faltaba cobertura MCP |
| eval-funcional | 1 | **82** | Sin bloqueos. Motor y MCP cumplen en 27 casos; el techo lo ponía la app: el inspector decía «Cerrada» sin diagnosticar las mallas cerradas, y el presupuesto alcanzaba poco (94 % sin verificar con 343 huecos) |
| eval-codigo | 2 | **85** | Sin bloqueos. Bien dividido y con pruebas de equivalencia contra el método directo. Para 100: la comparación de cajas y las listas de candidatas quedan fuera del presupuesto y crecen de forma cuadrática con miles de partes una dentro de otra (34 s y 200 millones de entradas con 20 000 cubos concéntricos); el cálculo de rayos está copiado en dos archivos |
| eval-funcional | 2 | **92** | Sin bloqueos. Todos los casos prometidos con volumen exacto: 65 a 20 000 partes, mallas dañadas, 343 a 1 000 huecos, cuerpo de 1,9 millones de triángulos, modelos reales (Ocarina, Phoenix, Anubis, pelusa) y la app a 1 024 px (225 partes al revés avisadas y reparadas). Para 100: 14 a 22 s para reparar el cuerpo de 1,9 millones; «sin verificar» no se puede provocar desde la app ni por MCP |

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| dev-motor, entrega | Opus | 23 min | 202 mil |
| dev-motor, corrección previa a evaluar | Opus | 4 min | 216 mil |
| eval-codigo, ronda 1 | Opus | 3 min | 115 mil |
| eval-funcional, ronda 1 | Opus | 20 min | 146 mil |
| dev-motor, ronda de corrección 1 | Opus | 33 min | 306 mil |
| eval-codigo, ronda 2 | Opus | 4 min | 117 mil |
| eval-funcional, ronda 2 | Opus | 10 min | 116 mil |
| Coordinación, encargo y suites de cierre | Fable (orquestador, agentes directos) | 14:54 a 17:04 | la semana pasó de 64 % a 67 % |

El orquestador estimó el lote en cerca de 2 puntos de la semana; con la ronda de corrección costó más (ver la última fila).

**Decisiones.** Del autor: el orden de la iteración (14:37) y coordinar el lote en la misma conversación (14:53). Del orquestador: devolver la entrega antes de evaluar por el retroceso en cuerpos grandes; meter en la ronda de corrección el aviso del inspector para mallas cerradas, que era la opción B de la consulta 39 y el autor no había elegido (el criterio 7 del encargo ya lo pedía y era lo que ponía techo a la nota funcional; queda en «Decididas sin el autor» de `docs/DECISIONES.md`); meter también los rayos acelerados, que el encargo había dejado fuera de alcance, porque los dos evaluadores apuntaron al alcance del presupuesto; y reevaluar con dos evaluadores nuevos.

**Pendientes sin lote.** (1) Reparar quita por «astilla» partes cerradas chicas cuando el modelo mide mucho más que cada parte: con 20 000 cubos en una placa de más de 2 m descartó el cubo con hueco (`removeTinyShells`, activado por defecto; ya pasaba antes; la prueba de 20 000 partes lo apaga). Sin medir más; es el único de la lista que puede dañar un modelo. (2) La comparación de cajas y las listas de candidatas están fuera del presupuesto: con miles de partes una dentro de otra crecen de forma cuadrática (5 000 cubos concéntricos, 1,2 s; 20 000, 34 s y 200 millones de entradas). (3) Reparar un cuerpo de unos 2 millones de triángulos tarda 14 a 22 s (29 s la pelusa), sin un progreso fiable. (4) «Sin verificar» no se puede provocar desde la app ni por MCP: su texto en el inspector solo está cubierto por pruebas de componente. (5) Reparar varias piezas a la vez (`repairObjectMeshes`) no informa las partes sin verificar. (6) El cálculo de rayos (Möller–Trumbore) está copiado en `shellRayIndex.ts` y `shellNesting.ts`; el índice de rayos crea un arreglo por triángulo al armarse; las opciones internas del anidamiento entran como parámetro posicional en `diagnoseMesh` y `repairMeshData`; la condición «sin cambios» de `meshRepair.ts` es implícita. (7) Dividir muestra un aviso por cada parte suelta (80 avisos con 80 partes). (8) A 768 px de alto el estado de la malla queda bajo el pliegue del inspector (carril de interfaz).

**No verificado.** El texto de «sin verificar» en el inspector con un caso real; Dividir por cama y por zonas con modelos huecos en un recorrido propio (solo las suites existentes); 20 000 partes con las opciones por defecto de Reparar; el cuerpo de 1,8 millones de triángulos dentro de la app web; la liberación de `composeWithCavities` con un fallo real de Manifold (solo con un motor simulado); la app de escritorio.

## 13-dic-2026 · Advertencia de roscas al compilar (consulta 40, R9 de la revisión de Codex), cambio mecánico, sin evaluadores

Rama `fix/roscas-aviso-compilacion`, unida a `main` en `64a20f4b`. Segundo punto del orden que el autor aprobó el 13-dic a las 14:37. Un commit (`4fae54a1`), un archivo: `src/components/dialogs/threadLengthDefaults.ts` pierde la consulta a `threadsEngine.threadDefaults` (no existe en `src/engine/threads`, así que nunca se ejecutaba) y queda solo con el cálculo que ya corría. Antes, `npm run build` avisaba «[IMPORT_IS_UNDEFINED] Import `threadDefaults` will always be undefined because there is no matching export in 'src/engine/threads.ts'»; después no aparece. Sin cambio de valores ni de comportamiento, por eso no llevó evaluadores (regla de uso de tokens de `CLAUDE.md`).

**Comprobación del orquestador sobre `4fae54a1`:** `npx tsc -b` limpio; `npm test` 754 archivos y 5732 pruebas en verde; `npm run build` en verde, sin ninguna línea con `threadDefaults` ni `IMPORT_IS_UNDEFINED`; recorridos `e2e/tapa-roscada.spec.ts` y `e2e/ux-cierre-rosca-error.spec.ts` 5 de 5. No se corrió `npm run mcp:test` (el servidor MCP no usa ese archivo). `defaultThreadLength` solo se usa en `ThreadModal.tsx`; ninguna prueba hubo que cambiar.

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| dev-mecanico | Haiku | 1 min | 74 mil |
| Coordinación y pruebas de cierre | Fable (orquestador) | hasta las 17:15 | semana en 68 % |

**Decisión del orquestador.** No se conectó el diálogo a `threadDefaults` de `src/engine/threadDefaults.ts`, que era lo que el código antiguo parecía querer: esa función da otros valores (agujero roscado 2,5·d en vez de 2·d; tuerca redondeada a 0,1 mm en vez de 0,5) y cambiar lo que propone el diálogo es decisión del autor. Quedó como consulta 41.

**No verificado.** La app de escritorio.

## 13-dic-2026 · Perfil de la importación (consulta 40, R3 de la revisión de Codex), solo medición, sin notas

Tercer punto del orden que el autor aprobó el 13-dic a las 14:37. Un agente `dev-motor`, solo lectura, sobre `main` en `e6ae3625`; no cambió código. Informe completo, guiones, modelos generados, perfiles de CPU y datos crudos en `.eval-tmp/perfil-importacion/` (fuera de git; `informe.md`). El orquestador no repitió las mediciones: comprobó que el árbol quedó limpio y sin servidores.

**Cómo se midió.** Compilación de producción con `vite preview` en el puerto 5196, Chromium de Playwright a 1 280 px, GPU real, equipo en reposo (CPU al 3 %); 3 repeticiones por caso en un contexto nuevo, mediana; tareas largas con `PerformanceObserver` (`longtask`, más de 50 ms); atribución con perfil de CPU del hilo principal y los mapas de fuente de `dist/`.

| Caso | Total | Tareas de más de 50 ms | Suma | La más larga |
|---|---|---|---|---|
| 100 000 triángulos, STL | 481 ms | 1 | 150 ms | 150 ms |
| 30 objetos de 30 000 triángulos, 3MF (el caso de la revisión) | 3 354 ms | 3 | 263 ms | 140 ms |
| 900 000 triángulos en un objeto, STL | 1 277 ms | 1 | 273 ms | 269 ms |
| Spiral Phoenix (253 000) | 771 ms | 1 | 180 ms | 180 ms |
| Pelusa (2 millones) | 3 543 ms | 2 | 613 ms | 476 ms |

Con el hilo principal frenado 4 veces (CDP): 593 ms la más larga en el caso de 30 objetos y 1 121 ms en el de 900 000. Con el servidor de desarrollo: 304 y 721 ms. Las repeticiones varían ±3 %, salvo la primera de dos casos (20 a 40 % más lenta en el total, por calentamiento).

**Conclusión.** La observación de Codex se confirma solo en parte. El patrón existe (el montaje en el hilo principal va en bloques, uno por tanda de 400 000 triángulos), pero en producción y en reposo las tareas son de 140 a 480 ms, no de 1,4 a 2,5 s, y no se reprodujeron «decenas de segundos». El caso de 30 objetos ya cumple la meta de 200 ms que proponía la revisión. Lo que la pasa es una sola malla grande, y eso no lo arreglan las tandas por tiempo de cuadro, porque una tanda nunca parte un objeto (`src/store/importInsertion.ts:37`).

**Dónde se va el tiempo del hilo principal** (peso dentro del tramo largo en el caso de 30 objetos, el de 900 000 y la pelusa): (1) cajas envolventes que se recalculan recorriendo todos los vértices varias veces por render: 16, 17 y 23 %, hasta 153 ms (`viewportHelpers.ts:32`, `core/scene/overlap.ts:14`, `cameraFraming.ts:28`, `utils/selectionBounds.ts:30`); (2) conteo de cuerpos en el hilo principal, porque la paleta de comandos recalcula la disponibilidad de todas las acciones cada vez que cambian los objetos aunque esté cerrada: 2, 9 y 19 %, hasta 124 ms (`CommandPalette.tsx:942`, `actionsCatalog.ts:75`, `engine/io/meshBodies.ts:179`); (3) render de React de la interfaz: 39, 42 y 38 % (lo propio que más pesa: `topbarFit.ts:53`, que mide el DOM); (4) geometría de Three.js y pliegue: 5, 8 y 9 % (`SceneMeshItem.tsx:111`, `creasedGeometry.ts:16`); (5) trabajo propio de la importación en la tienda: 5, 12 y 11 % (`engineWire.ts:95`, `modelIoActions.ts:188`, `importPlacement.ts:137`). El primer render WebGL suma otro 14 a 23 %. Ya corren en el Worker: lectura y análisis del archivo, estadísticas, diagnóstico de malla y sombreado con pliegue.

**Opciones de arreglo que dejó el agente (sin implementar), de mejor a peor relación entre beneficio y esfuerzo.** (1) Sacar el conteo de cuerpos del render (que lo devuelva el Worker, o calcular las acciones solo con la paleta abierta): 124 ms menos en la pelusa; esfuerzo y riesgo bajos. (2) Caja local memorizada por malla: 57 a 153 ms menos y además acelera cada interacción posterior que mueva objetos; esfuerzo bajo a medio; riesgo medio, porque una caja holgada cambiaría los avisos de borde de cama y de solape (habría que mantenerla exacta). (3) Tandas por tiempo, lo que proponía la revisión: ayuda solo en equipos lentos con muchas piezas y no a la malla única grande; esfuerzo y riesgo medios. Estimación del agente, sin medir: con 1 y 2 la pelusa quedaría en unos 250 ms y el caso de 900 000 en unos 190 ms.

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| dev-motor, medición | Opus | 15 min | 147 mil |
| Coordinación | Fable (orquestador) | hasta las 17:32 | semana en 68 % |

**No verificado.** Un equipo realmente cargado (se aproximó frenando el hilo principal por CDP, que quizá no frena igual al Worker); otra máquina o una GPU integrada; el Worker no se perfiló; la demora de un clic real después de importar; la app de escritorio. Los pesos son sobre el tramo de tareas largas seguidas, no sobre cada tarea.

## 13-dic-2026 · Diagnóstico: ¿Reparar quita partes chicas legítimas? (consulta 39), solo medición, sin notas

El autor eligió la opción A de la consulta 39 el 13-dic («Sí, diagnostícalo»). Lo hizo el orquestador, sin agentes y solo lectura, sobre `main` en `664b9938`; no cambió código. Guiones y resultados en `.eval-tmp/diagnostico-astillas/` (fuera de git): `sinteticos.test.ts` (16 casos armados), `reales.test.ts` (162 piezas de 23 archivos de `.eval-tmp/modelos`, 28,9 millones de triángulos; el STL de 205 MB se omitió, pero su pieza entró por el 3MF), `siempre.test.ts` y `escala.test.ts`.

**La regla (leída en `finishShells`, `src/engine/repair/meshRepair.ts`).** Con más de una parte, Reparar quita una parte si tiene menos de 4 triángulos; o si su volumen es menor que el mayor entre 0,001 mm³ y una milmillonésima del cubo del lado mayor del modelo; o si su lado mayor mide menos del 1 % del lado mayor del modelo y está abierta, o cerrada con la opción `removeTinyShells`, que viene encendida. La app no muestra esa opción (solo el comando y `kura_repair_mesh`). El diagnóstico cuenta los «cuerpos sueltos diminutos» con otro corte (2 %) y no los trata como defecto: una malla puede salir «limpia» y Reparar igual la cambia. La misma reparación, con las opciones por defecto, la usan Dividir cuando una pieza no cierra (`split/splitMeshClean.ts`), Dividir por color y Dividir por zonas (`zones/zonePieceRepair.ts`), y los paneles de Simplificar y Detalle también llaman a Reparar.

**Hallazgo 1: el corte por tamaño borra partes cerradas y válidas.** Casos armados (motor, `repairMeshData` y `repairMeshVerified`):

| Caso | Resultado |
|---|---|
| Letrero de 200 mm con 60 puntos en relieve de 1,5 mm (cuerpos aparte metidos en la base; el diagnóstico dice «limpia») | Quita los 60 puntos |
| El mismo con puntos de 2,5 mm, o con `removeTinyShells: false` | No quita nada |
| Placa de 225 cubos de 2 mm repartidos en 226 mm (y otra de 19 881 cubos en 422 mm) | Todas las partes quedan bajo el corte: las quita todas, la salida queda vacía y `repairMeshVerified` lanza `MESH_REPAIR_FAILED` («no logró un sólido cerrado: quedan 0 agujeros»); el modelo no cambia |
| Placa de 400 cubos de 5 mm en 242 mm | No quita nada |
| Cubo de 100 mm con un hueco interior de 0,8 mm | Quita el hueco (queda macizo); con uno de 5 mm no |
| Cuerpo de 250 mm y una parte suelta de 1, 2 y 2,4 mm; de 2,6 y 3 mm | La quita; la conserva. El corte es el 1 % del lado mayor |
| Cuerpo de 250 mm y un pasador de 1 × 1 × 3 mm | Lo conserva: cuenta solo el lado más largo de la parte |

En los modelos reales, de 162 piezas esta regla actuó en una sola (`cubo_infinito.stl`, dentro de `pack_fidget_NG.3mf`): 6 huecos interiores de hasta 0,72 mm, 0,07 mm³ en total. En otras 16 piezas Reparar quitó partes, pero son las que quita con cualquier opción (abiertas y bajo el corte, sin volumen o de menos de 4 triángulos); en los modelos en milímetros esas piezas quedaron con entre 2 y 8 076 triángulos menos (el cuerpo de `DAFFY.3mf` perdió 6 499 partes y quedó con 8 076 triángulos menos). Ningún modelo real perdió una parte cerrada y válida por tamaño.

**Hallazgo 2 (no se buscaba): las tolerancias son absolutas y Reparar trabaja en las unidades del archivo.** La soldadura (0,001) y el piso de volumen (0,001) no dependen del tamaño del modelo, y el ajuste de unidades de la app («Escalar ×100») cambia solo la escala del objeto (`src/store/unitRescale.ts`), no la malla. En un archivo en metros (modelo de cerca de 1 unidad) eso equivale, después de escalar ×100, a soldar a 0,1 mm y a borrar toda parte suelta de menos de 1 000 mm³. Medido en los dos modelos del autor que vienen así:

| Modelo | Triángulos antes y después | Vértices fundidos | Triángulos degenerados quitados | Agujeros que cerró | Partes quitadas | Volumen |
|---|---|---|---|---|---|---|
| `busto_personal_fernando.stl` (0,95 unidades; cerrada) | 1 499 888 → 1 304 872 (13 % menos) | 97 685 | 191 634 | 240 | 8 | igual |
| `modelo_pelusa_v1.stl` (0,99 unidades) | 1 995 274 → 1 769 778 (11 % menos) | 111 307 | 219 950 | 500 | 196 | 0,003 % más |

Con una soldadura mil veces más fina (`weldMm: 1e-6`) los mismos modelos quedan en 1 499 888 y 1 995 236 triángulos, con 3 y 249 degenerados y 0 y 3 partes quitadas: la pérdida viene de la soldadura absoluta. Caso armado: en un modelo de 1 unidad, una parte suelta cerrada de 0,09 (9 % del modelo) se quita aunque se pida conservar las diminutas; el mismo modelo a escala real (1 000 mm y 90 mm) la conserva. Los dos modelos reales no perdieron partes propias porque cada uno es una sola parte.

**Conclusión.** La sospecha se confirma en el motor y no en los modelos reales medidos: el corte del 1 % puede borrar detalles cerrados y válidos (puntos en relieve, pasadores, huecos chicos), y en una placa de puras piezas chicas hace fallar Reparar con un mensaje que no explica la causa; en los 23 archivos reales no borró nada legítimo. Lo que sí toca a modelos del autor es el hallazgo 2: en archivos en metros Reparar pierde entre 11 y 13 % de los triángulos y borraría partes sueltas de hasta un 10 % del tamaño del modelo. Si se arregla y cómo es decisión del autor: consulta 43.

| Quién | Modelo | Duración | Costo |
|---|---|---|---|
| Orquestador, sin agentes | Fable | de las 18:35 a las 19:03 | semana de 68 a 69 % |

**No verificado.** No se probó en la app ni por MCP (solo el motor, con las mismas funciones que usa la app). No se midió cuánto detalle visible pierde un modelo en metros (solo triángulos y volumen). Las partes que se quitan con cualquier opción no se caracterizaron una por una: en tres piezas de `DAFFY.3mf` son 65, 37 y 10 trozos de unos 90 triángulos cada uno, que por la regla miden menos del 1 % de la pieza o no llegan a 0,001 mm³. No se midió el efecto en Dividir ni en Dividir por zonas.

## 14-dic-2026 · Reparar: partes chicas, tolerancias según el tamaño y partes que se tocan (consulta 43), carril funcional (cerrado con dos rondas de corrección; código 88, funcional 86)

Lote `fix/reparar-partes-chicas-escala`, diseño en `docs/historico/diseno/REPARAR_PARTES_CHICAS_Y_ESCALA.md` (13 criterios), aprobado por el autor el 13-dic («Dale con todo eso y trabaja durante toda la noche…»). Corrió de noche y sin el autor, como único lote de la cola. Lo coordinó el orquestador en su misma conversación (Fable), sin sesión de lote. Unido a `main` en `7e15ea1a` (9 commits, 38 archivos).

**Qué cambió.** Reparar deja de quitar por defecto las partes cerradas con volumen (`removeTinyShells` pasa a `false`) y solo quita restos; una sola regla de «parte diminuta» para el diagnóstico y para Reparar; tolerancias según el tamaño del modelo (soldadura, corrimiento, área degenerada, piso de volumen); error propio `MESH_REPAIR_EMPTY` cuando no quedaría nada; botón «Quitar diminutos» en el inspector; mismo valor por defecto en el comando y en `kura_repair_mesh`. Agregado durante el lote: las partes cerradas que se tocan conservan sus caras y su volumen, y el aviso `REPAIR_VOLUME_CHANGED`.

| Evaluación | Sobre | Código | Funcional |
|---|---|---|---|
| 1 | `3ec10ef1` | 86 | 80 |
| 2, evaluadores nuevos | `d5338e53` | 84 | 86 |
| 3, evaluador de código nuevo | `8ff0bcb1` | 88 | no se repitió |

Sin bloqueos duros en ninguna.

**Qué encontró cada evaluación y qué se hizo.**

- **Evaluación 1.** Funcional 80: todo lo del diseño pasó con números; bajó por una falla previa de `main`: las partes cerradas que se tocan cara con cara, con las diagonales de las caras en contacto cruzadas, perdían volumen (placa de 5 × 5 cubos de 2 mm: de 200 a 54,66 mm³; 15 × 15: 92 % menos) y la malla salía «cerrada y limpia». Causa: al separar vértices compartidos solo se unían las caras a través de aristas con exactamente dos caras. Código 86: textos que prometían más que el código y caminos nuevos sin prueba. Ronda 1: emparejar por cuerpo las caras de las aristas con más de dos caras, avisar si el volumen de un sólido cambia más de 1 %, y los puntos de código.
- **Revisión del orquestador a la ronda 1, antes de evaluar.** (a) Con las placas giradas o lejos del origen el arreglo fallaba (de 1,4 % a 12,4 % de volumen perdido): el empate entre caras coincidentes usaba un ángulo fijo; se cambió por una tolerancia geométrica (`coincidentFaceMm`). (b) Con las 162 piezas reales, 6 que antes cerraban dejaban de cerrar; se agregó la garantía: reparar con y sin emparejar y quedarse con el mejor resultado.
- **Evaluación 2.** Código 84: el piso de volumen se aplicaba a partes abiertas con un volumen que depende de la posición (venía de `main`); faltaban pruebas unitarias de `pairEdgeFan` y `chooseRepair`; un `catch` demasiado amplio; una regla repetida en dos archivos. Funcional 86: 40 casos, todos cerrados y aceptados por Manifold; bajó porque el alcance prometía «menos de 0,1 %» de cambio de volumen en las partes que se tocan, y en placas densas (50 × 50 y 141 × 141 cubos de 2 mm) fue 0,23 %, y 1,13 % en una placa de 15 × 15 de lado 0,006, donde además saltó el aviso de volumen. Esa cifra la redactó el orquestador a partir de pocos casos; lo real es que cada cara en contacto retrocede el corrimiento (0,002 mm en modelos de 100 mm o más). Ronda 2: los puntos de código, sin tocar esa cifra en el código.
- **Evaluación 3.** Código 88. Quedan como mejoras: `fanMode` y `nesting` en la firma pública de `repairMeshData` aunque solo los usan las pruebas; el conteo de aristas emparejadas se cambia por fuera; el aviso de volumen salta también tras quitar diminutos; `coincidentFaceMm` no sigue un `weldMm` explícito; falta una prueba de rendimiento de la doble reparación. Anotado en la consulta 44.

**Comprobación con modelos reales** (orquestador; 162 piezas de 23 archivos de `.eval-tmp/modelos`, 28,9 millones de triángulos; guiones fuera de git en `.eval-tmp/diagnostico-astillas/`):

| | `main` antes del lote | Al cerrar (`8ff0bcb1`) |
|---|---|---|
| Piezas que no cierran tras Reparar | no medido | 0 |
| Piezas «no limpias» tras Reparar | 14 | 12 |
| `busto_personal_fernando.stl` (en metros) | pierde el 13 % de los triángulos | no se toca |
| `modelo_pelusa_v1.stl` (en metros) | pierde el 11 % | conserva el 99,9926 % y queda limpia |
| Mayor cambio de volumen en una pieza | no medido | 3,5e-7 relativo |

La primera reparación de las 162 piezas tarda 444 s (433 s antes del arreglo de las partes que se tocan). Las mallas grandes que emparejan caras y no quedan perfectas se reparan dos veces: `pedido_felipe…3mf`, de 4,3 millones de triángulos, pasa de 68 a 116 s.

**Suites al cerrar** (orquestador, sobre `8ff0bcb1`, de a una): `npx tsc -b` limpio; `npm test` 762 archivos y 5 791 pruebas; `npm run mcp:test` 61 archivos y 340 pruebas; `npm run build` sin errores; Playwright, 6 recorridos de Reparar: 9 pruebas en verde.

**Decisiones del orquestador.** Las siete están en `docs/DECISIONES.md` (14-dic); el autor puede corregirlas. La que más pesa: tras la ronda 2 se reevaluó solo el código, y el evaluador funcional no corrió sobre el commit final.

**Deslices del orquestador.** (1) El encargo decía no tocar el área degenerada; la medición con modelos reales mostró que había que hacerlo. (2) La promesa de «menos de 0,1 %» en el alcance de la evaluación 2. (3) La carpeta del evaluador funcional de la evaluación 2 ya existía de otro lote del 13-dic y tenía dentro el informe de ese evaluador, con su nota; no se sabe si lo leyó. (4) Una medición de tiempo corrió junto con las suites y dio 35 % más; repetida sin otra carga dio 2,5 %.

| Quién | Modelo | Duración | Tokens |
|---|---|---|---|
| Orquestador (coordinó el lote) | Fable | de las 23:40 del 13-dic a las 03:10 del 14-dic | semana de 70 a 79 % (todo el lote) |
| `dev-motor`, un solo agente en 5 tramos | Opus | 24,7 + 9 + 20 + 27,6 + 15 min | 356 658 acumulados hasta la ronda 1; el aviso de la ronda 2 informó 120 933 |
| `eval-codigo` 1 | Opus | 7,9 min | 130 890 |
| `eval-funcional` 1 | Opus | 10 min | 107 754 |
| `eval-codigo` 2 | Opus | 4,8 min | 142 519 |
| `eval-funcional` 2 | Opus | 6,3 min | 105 519 |
| `eval-codigo` 3 | Opus | 5,7 min | 136 406 |

**No verificado.** Nada se probó en la app instalada ni con Tauri. El evaluador funcional no corrió sobre el commit final. Las aristas con más de dos caras cuyas caras no tienen una orientación coherente siguen por el camino anterior. La garantía de «nunca peor» se probó con un caso armado y con las 162 piezas reales, no con una demostración. Lo que apareció al medir y no se arregló está en la consulta 44.

## 14-dic-2026 · Diagnóstico: por qué Reparar cambia mallas limpias y deja caras degeneradas (consulta 44), solo medición, sin notas

El autor eligió el lote corto de la consulta 44 («Lote corto», 14-dic). Antes de diseñar se midió la causa de las tres fallas. Lo hizo un agente `dev-motor`, solo lectura, sobre `main` en `da6bd6aa`, con una copia instrumentada del código fuera de git; no cambió nada del repositorio. Informe y datos en `.eval-tmp/diagnostico-reparar-44/` (fuera de git).

**Falla 1: 18 de 77 piezas limpias cambian al reparar.** Manifold acepta las 18 entradas sin reparar. Ninguna dio vuelta caras ni partes.

| Grupo | Piezas | Causa |
|---|---|---|
| Reparar las toca sin necesidad | 10 | La soldadura automática (`1e-5 ×` lado, hasta 0,001 mm) es entre 10 y 1 000 veces más gruesa que la del diagnóstico (`1e-6`) y colapsa aristas cortas válidas. Una pieza de `DAFFY.3mf` queda, justo después de soldar, con 1 220 triángulos colapsados, 1 349 duplicados, 2 368 aristas con más de dos caras y 3 079 partes. Con `weldMm: 1e-6` las 10 salen sin cambio. Las 2 que terminan «no limpias» son de este grupo |
| Defecto real que el diagnóstico no cuenta | 8 | Vértices pellizcados (Reparar separa entre 3 y 4 244 también con soldadura fina). 4 de ellas tienen además de 1 a 5 aristas con más de dos caras: `clean` no exige ese contador en cero |

Además, Reparar no es idempotente en las piezas donde separa vértices: una segunda llamada vuelve a fundir y a separar (en una pieza, 410 vértices fundidos y 411 separados), porque el corrimiento deja copias más cerca que la soldadura.

**Falla 2: 12 piezas quedan con caras degeneradas o duplicadas.** Todas son tapas de agujeros; ninguna es un triángulo original. En las 12, los agujeros no tienen área: su borde es colineal (grietas en T). La tapa solo puede tener área cero, la pasada siguiente la quita, el agujero se reabre y se tapa igual; el bucle termina en una pasada que tapó sin limpiar. Una segunda llamada repite el ciclo idéntico. En 3 piezas de `DAFFY.3mf` hay además tapas hechas con copias separadas que tienen área en doble precisión y colapsan en las coordenadas de salida.

**Falla 3: 2 piezas de `DAFFY.3mf` no convergen.** Con 3, 6 o 12 pasadas el resultado es idéntico (y el tiempo sube de 69 a 113 y 204 s en la pieza mayor). Las partes diminutas y las aristas con más de dos caras no existen en el estado de trabajo: aparecen al diagnosticar la salida, porque las tapas colapsadas unen vértices. Por eso «Quitar diminutos» no las ve. Una de las dos piezas viene rota de origen (19 110 aristas con más de dos caras).

**Conclusión.** Tres causas, no una: soldadura más gruesa que el diagnóstico, una definición de «limpia» incompleta, y el cierre de agujeros sin área. El diseño está en `docs/diseno/REPARAR_LIMPIAS_Y_GRIETAS.md`.

| Quién | Modelo | Duración | Tokens |
|---|---|---|---|
| `dev-motor`, solo medición | Opus | 48 min (de las 07:26 a las 08:14) | 189 406 |
| Orquestador (encargo, comprobación y diseño) | Fable | de las 07:25 a las 08:19 | semana de 79 a 80 % |

**No verificado.** No se implementó ningún arreglo: no está medido que las 162 piezas sigan cerrando con los cambios propuestos. No se identificó qué par de copias colapsa en cada tapa. No se sabe si algún laminador rechaza los vértices pellizcados. 47 tapas de dos piezas no se listaron una por una. Del informe del agente, el orquestador comprobó en el código la definición de `clean` y que la soldadura se aplica a todos los vértices; el resto son mediciones del agente.

## 14-dic-2026 · Reparar: no tocar las mallas limpias y coser las grietas (consulta 44, lote corto), carril funcional (cerrado con una ronda de corrección; código 86, funcional 91)

Rama `fix/reparar-limpias-y-grietas`, 10 commits, unida a `main` en `4726d80a` con `--no-ff` y subida; «Kurra Studio CI» y CodeQL en verde sobre ese commit. Diseño aprobado por el autor («Sí, completo»): `docs/diseno/REPARAR_LIMPIAS_Y_GRIETAS.md`. Lo coordinó el orquestador (Fable, `claude-fable-5-2`) en su conversación: la app no dejó lanzar la sesión de lote y el autor eligió «Coordínalo aquí».

**Notas** (evaluadores a ciegas, Opus, nuevos en cada vuelta):

| Vuelta | Commit | Código | Funcional | Bloqueos |
|---|---|---|---|---|
| 1 | `28e9d67d` | 84 | 84 | ninguno |
| 2, tras la ronda de corrección | `07502419` | 86 | 91 | ninguno |

- **Código 1 (84):** sin prueba el reintento de `repairMeshVerified` ni la limpieza de restos de `keepCleanMesh`; contador de 8 bits que se desbordaba en `repairWeld.ts`; condición duplicada; respaldo de soldadura que podía reparar hasta 4 veces sin prueba de rendimiento; costura con costo por grieta sin acotar.
- **Funcional 1 (84):** aviso falso de «agujero grande tapado» al coser una grieta; la soldadura por grilla no fundía una grieta menor que la tolerancia según su posición (queda cerrada y limpia, pero tapada con tiras). Lo segundo ya era así antes del lote.
- **Código 2 (86), para llegar a 100:** `repairMeshFull` vuelve a diagnosticar y descarta `nesting`; claves de texto en `weldByDistance`, `fillRound` y `stitchCrack`; la revisión final del bucle de pasadas queda acotada, no garantizada; faltan pruebas unitarias de los rechazos de `stitchCrack` y del límite de la fusión en cadena; `perimeterMm: 0` en los agujeros sin cerrar.
- **Funcional 2 (91), para llegar a 100:** una parte abierta de menos de 4 triángulos se tapa y después se quita, pero el informe la cuenta como agujero tapado y puede salir un `REPAIR_LARGE_HOLES_FILLED` falso; una grieta apenas sobre la tolerancia (0,0012 mm en 100 mm) se tapa con astillas y avisa «agujero grande». Ambos pasaron a la consulta 45.

**Medición del orquestador sobre `07502419`** (162 piezas reales de `.eval-tmp/modelos`, contra la línea base de `main` antes del lote):

| | Antes del lote | Después |
|---|---|---|
| Piezas limpias que cambian al reparar | 18 de 77 | 0 de 73 (4 de las 77 tienen aristas con más de dos caras y ya no cuentan como limpias) |
| Piezas que terminan limpias | 150 | 161 |
| Con caras degeneradas o duplicadas después | 12 | 1 (`DAFFY.3mf`, pieza 0, rota de origen: 30 y 4) |
| Que dejan de cerrar | 0 | 0 |
| Mayor cambio relativo de volumen en piezas cerradas | 3,5e-7 | 1,28e-7 |
| Segunda reparación cambia una pieza limpia | sin medir | 0 de 161 |
| Tiempo total | 444 s | 370 s |

La corrección no cambió ninguna pieza respecto de la medición previa a ella (0 distintas). `modelo_pelusa_v1.stl` conserva 99,999 % de sus triángulos y queda limpio; el busto en metros queda intacto. Sobre el commit final: `npx tsc -b` sin errores; `npm test` 766 archivos y 5 819 pruebas; `npm run mcp:test` 62 y 342; `npm run build` correcto; rendimiento de Reparar 3 archivos y 8 pruebas; los seis recorridos de Reparar en navegador, 9 pruebas.

**Agentes:**

| Agente | Modelo | Duración | Tokens | Resultado |
|---|---|---|---|---|
| `dev-motor`: diagnóstico y desarrollo (el mismo agente) | Opus | diagnóstico 48 min; desarrollo: primera entrega a las 14:20 (4 h 18 en reloj desde las 10:02, tope 2 h) y un tramo final acotado con un commit más | 356 904 acumulados (189 406 del diagnóstico) | 5 commits |
| `eval-codigo` 1 | Opus | 2,3 min | 125 753 | 84 |
| `eval-funcional` 1 | Opus | 8,8 min | 146 326 | 84 |
| `dev-motor` de la corrección (agente nuevo) | Opus | 39,9 min | 188 993 | 5 commits |
| `eval-codigo` 2 | Opus | 1,7 min | 117 153 | 86 |
| `eval-funcional` 2 | Opus | 5,8 min | 137 489 | 91 |

**Uso:** la semana pasó de 80 % a 92 %; la estimación era de 4 a 6 puntos. Al llegar a 88 % (tope avisado: 87 %) el orquestador detuvo el lote y preguntó; el autor respondió «Sigue ahora».

**Lo que salió mal y se anota:**
- El primer desarrollador pasó su tope de 2 horas: su medición del tercer cambio tardó 93 minutos (una sola pieza, `DAFFY.3mf` pieza 0, 83 minutos, porque la costura recorría todos los triángulos por grieta) y el agente quedó esperándola. Se corrigió antes del commit. Desde entonces el orquestador vigila el proceso de cada sonda larga con una espera acotada, en vez de esperar solo el aviso del agente.
- Un aviso de seguridad del sistema marcó el trabajo de ese agente sin dar motivo. El orquestador revisó archivos tocados, remoto y código: nada fuera de las rutas permitidas, sin push, geometría pura.
- Desliz del orquestador en el primer alcance funcional: prometió de forma general que las grietas bajo la tolerancia se cierran soldando, cuando solo estaba medido en un caso; el evaluador encontró que dependía de la posición. La corrección lo arregló de raíz (soldadura por distancia) y el segundo alcance promete solo lo medido.
- La estimación de costo quedó corta: el lote gastó más del doble de lo estimado, sobre todo por la conversación larga del orquestador.

## 16-dic-2026 · Noche: lote 1 al día y diagnóstico de Simplificar (consulta 38), sin notas

**Lote 1, `feat/exportar-piezas-3mf` (sin unir).** Al día con `main` en `697ddaa0` (local). `npm test` 771 archivos y 5 851 pruebas; `npm run mcp:test` 62 y 343; `npm run build` correcto; recorridos `repartir-partes-juntas`, `repartir-separar-partes`, `qa18-ida-vuelta-3mf`, `qa25e-exportar-placas` y `flujo-principal`, 12 de 12. Las muestras del 11-dic se exportaron sin proyecto de ejemplo del laminador: por eso el autor no vio colores ni bandejas. Se rehicieron.

**Diagnóstico de Simplificar.** Un agente `dev-motor` (Opus), solo lectura: 19 min, 172 303 tokens. El orquestador comprobó la causa en el código y corrió la esfera en un navegador real (el agente solo pudo en Node): 399 616 a 5 702 triángulos a 0,2 mm, igual que en Node. Resultado y recomendación en `docs/diseno/ROSCAS_Y_PRUEBA_TINKER.md`; medidas fuera de git en `.eval-tmp/diag-simplificar-38/`. **Sin verificar:** los STL originales del evaluador (ya no existen), la pelusa y cuánto tiempo agregaría el arreglo.

**Reparar (consulta 45), medición previa al diseño.** El informe falso se reproduce (cubo de 100 mm más un cuadrado suelto de 60 mm). Los avisos de `kura_repair_mesh` sin la app sí llegan: ese punto de la consulta estaba equivocado.

**Uso:** la semana quedó en 2 %. Coordinó el orquestador (Fable).

## 17-dic-2026 · Remate de Reparar: un informe que dice la verdad (consulta 45, lote 2 del plan de cierre), carril funcional (cerrado en la primera vuelta; código 86, funcional 90)

Rama `fix/reparar-remate` desde `2db0a4a5`, 6 commits del desarrollador más el de registros, unida a `main` con `--no-ff` y subida. Diseño aprobado por el autor («Sí, apruebo el diseño del lote 2, dale»): `docs/diseno/REPARAR_REMATE.md`. Lo coordinó una sesión de lote (Opus, `claude-opus-5-5`, esfuerzo alto) lanzada por el orquestador, de noche y sin el autor, del 16-dic 23:40 al 17-dic cerca de las 01:20.

**Notas** (evaluadores a ciegas, Opus):

| Vuelta | Commit | Código | Funcional | Bloqueos |
|---|---|---|---|---|
| 1 | `4704b48d` | 86 | 90 | ninguno |

- **Funcional, ronda 2 (93):** los 9 puntos, de punta a punta en la app a 1024×768, en Clásico y en Foco.
  - El caso de flecha y Escape en «Pared mínima» revierte el texto y `aria-valuenow`, y «Validar» usa 0,8.
  - Los cuatro campos de Simplificar con teclado funcionan.
  - El cubo con Enter queda en la fila del árbol (Clásico) y en el visor (Foco).
  - Bus y MCP dan 0,05; el panel, la Ocarina −18,7 %.
  - Para llegar a 100: en Foco, dejar el foco en la pieza creada; decidir si «Imagen a 3D» olvida lo elegido al cerrarse; que el clic en «Crear cubo» no deje el foco en el cuerpo de la página (anterior al lote).
- **Código (86), para llegar a 100:** el invariante de `RepairWork.hole` es opcional e implícito (`tagAdded` marca por diferencia de largo y `tally` informa 0 en silencio si falta); la unión de tapas (`borderHoles`) no tiene prueba de integración; ninguna prueba fija la malla de salida contra mallas guardadas; comentarios inexactos en `holeLedger.ts` y `MeshRepairReport` sin decir que los conteos son de la malla final; `cappedSizesMm` sobrante en el retorno de `fillHoles`; una aserción débil (`/1/`) y una línea de cabecera larga.
- **Funcional (90), para llegar a 100:** `removedDuplicate` y `removedDegenerate` siguen contando tapas propias que después se quitan; faltaba listar los cambios de informe con su causa (abajo); no corrió los recorridos en navegador (no se le permitió levantar servidor; los corrió la sesión de lote, 9 de 9); el texto «0 aristas con más de dos caras resueltas» con solo vértices separados (ya era así); `checkDevHooks` intermitente en `mcp:test`.

**Criterios:** los 10 cumplen. 1 a 3 en el motor, el texto de la app (`repairSummaryText`) y `kura_repair_mesh` sin la app. 4: 163 de 163 piezas reales (todas las de `.eval-tmp/modelos`; el encargo decía 162) con vértices, índices y colores idénticos a `main`, medido por el desarrollador y de nuevo por el evaluador; ningún aviso cambió. 5 a 8 con pruebas nuevas (la soldadura gruesa se armó en unos 10 min). 9: +1,05 % (570,9 contra 576,9 s) y +0,40 % (574,8 contra 577,1 s), con el orden alternado por pieza. 10: pruebas de Reparar y recorridos en verde.

**Piezas cuyo informe cambió** (agujeros cerrados, `main` → rama; la malla es la misma):

| Pieza | Agujeros (triángulos agregados) | Causa |
|---|---|---|
| `DAFFY.3mf`, pieza 0 | 11 383 → 2 555 (56 608 → 29 170) | 3 233 tapas quitadas por degeneradas, duplicadas o con aristas de más de dos caras; 5 595 se fueron con las 6 247 partes quitadas |
| `Starwars_AT-AT.3mf`, piezas 9 a 12 | 3 → 1 (6 → 1) | el mismo agujero tapado tres veces |
| `DAFFY.3mf`, pieza 2 | 2 → 1 (4 → 2) | la tapa se fue con su parte |
| `busto_pablo_victor.stl` | 17 → 13 (21 → 13) | tapas degeneradas y una parte quitada |
| `modelo_pelusa_v1.stl` | 5 → 3 (10 → 5) | tapas quitadas antes del final; el evaluador contó 5 triángulos nuevos en la salida, lo mismo que informa la rama |
| `pedido_felipe…` (.3mf y .stl) | 30 → 28 y 32 → 30 | tapas degeneradas y dos partes quitadas |
| `busto_anubis_gotico.stl`, `obj_1_tinker`, `pack_fidget_NG.3mf` pieza 3 | sin cambio (−1 a −3 triángulos) | triángulos de tapa quitados por degenerados o duplicados |

**Comprobaciones de la sesión de lote sobre `4704b48d`:** `npx tsc -b` sin errores; `npm test` 770 de 771 archivos y 5 831 de 5 836 pruebas, con una caída del worker de vitest (0xC0000005) en `projectionStlRoundTrip`, que la rama no toca y pasó sola (30 de 30); `npm run mcp:test` 63 archivos y 344 pruebas; `npm run build` correcto; recorridos `qa14-hueco-y-reparar`, `reparar-cascaras-cruzadas`, `reparar-partes-al-reves-cerrada`, `reparar-quitar-diminutos`, `ux3-edicion-reparar` y `ux6-inspector-reparar`, 9 de 9, con servidor propio en el 5189.

**Agentes:**

| Agente | Modelo | Duración | Tokens | Resultado |
|---|---|---|---|---|
| `dev-motor` | Opus | 40,8 min (tope 80) | 238 645 | 6 commits |
| `eval-codigo` | Opus | 3,8 min | 111 800 | 86 |
| `eval-funcional` | Opus | 35,6 min | 150 112 | 90 |

**Uso:** la semana pasó de 2 % a 3 % (estimado de 3 a 5 puntos).

## 17-dic-2026 · Roscas con una sola regla y prueba de tinker al día (consultas 41 y 37, lote 4 del plan de cierre), carril funcional (cerrado en la primera vuelta; código 88, funcional 92)

Rama `fix/roscas-una-regla` desde `fa450c16`, 3 commits del desarrollador más el de registros, unida a `main` con `--no-ff`. Diseño aprobado por el autor («Apruebo también el diseño del lote 4, sigue con ese después»): `docs/diseno/ROSCAS_Y_PRUEBA_TINKER.md`. Lo coordinó el orquestador (Fable) desde su conversación, de noche: la app no dejó abrir una sesión de lote sin un mensaje del autor, y para ese caso él había pedido que lo coordinara el orquestador.

**Notas** (evaluadores a ciegas, Opus):

| Vuelta | Commit | Código | Funcional | Bloqueos |
|---|---|---|---|---|
| 1 | `14e28936` | 88 | 92 | ninguno |

- **Código (88), para llegar a 100:** la pareja perno y tuerca toma el largo del último tipo elegido (ya era así en `main`; consulta 46); la prueba de Simplificar reescribe las reglas del motor (`isUsefulSafeReduction`, `holes_lost`) en vez de importarlas y fija 0,005 a mano en un caso; diámetro, tipo y paso iniciales escritos a mano en `ThreadModal.tsx`; el rango del campo de holgura (0 a 0,8) no es el del motor (0 a 1,5), ya en `main`; dos pruebas del motor importan los presets desde la carpeta de interfaz.
- **Funcional (92), para llegar a 100:** una prueba que compare el diálogo con la pieza que entrega `kura_create_thread` sin largo; que la prueba de Simplificar exija que tinker ofrezca versión segura (hoy pasa en silencio si no la ofrece); medir también la pareja con los largos del agujero.

**Criterios:** los 6 cumplen. 1: 90 de 90 casos en navegador (25 medidas por 3 tipos y 5 diámetros escritos) iguales a la regla del motor. 2: un largo de 33 mm escrito a mano se mantiene al cambiar tipo y diámetro, y al cerrar y reabrir. 3: 26 diámetros por 3 tipos dan malla cerrada con el alto pedido; el evaluador midió además 7 piezas creadas en la app, de M3 a M64. 4: el lote no toca `src/core` ni `mcp-server`, y una prueba guarda los valores de `main` para 25 diámetros. 5: 6 de 6 con los cuatro modelos presentes; un caso falso con 99 501 de 100 000 triángulos falla y con 99 500 pasa. 6: ningún recorrido existente miraba un largo que cambiara; se agregó uno.

**Largos que propone el diálogo** (`main` → rama):

| | Perno | Tuerca | Agujero |
|---|---|---|---|
| M3 | 7,5 | 4 → 2,4 | 6 → 7,5 |
| M8 | 20 | 6,5 → 6,4 | 16 → 20 |
| M64 | 120 → 160 | 51 → 51,2 | 120 → 160 |

**Comprobaciones del orquestador sobre `14e28936`:** `npm test` 773 archivos y 5 852 pruebas; `npm run mcp:test` 63 y 344; `npm run build` correcto; recorridos `roscas-largo-inicial`, `tapa-roscada`, `acople-tuberia`, `gen-ui-detalles` y `flujo-principal`, 15 de 15, con servidor propio en el 5189. El desarrollador corrió además `gen-ui-colocacion`, `qa15-generadores`, `qa16-reverificacion`, `rediseno-3a-ajustes` y parte de `qa22-ajustes` (pruebas 24 a 43; las anteriores no corrieron por su tope de tiempo y fijan largos explícitos).

**Agentes:**

| Agente | Modelo | Duración | Tokens | Resultado |
|---|---|---|---|---|
| `dev-motor` | Opus | 32,3 min (tope 40) | 172 214 | 3 commits |
| `eval-codigo` | Opus | 2,5 min | 105 421 | 88 |
| `eval-funcional` | Opus | 22,0 min | 104 802 | 92 |

## 17-dic-2026 · Importar sin pausa (consulta 42, lote 3 del plan de cierre), carril funcional (cerrado con una ronda de corrección; código 88, funcional 87)

Rama `fix/importar-sin-pausa` desde `e7791b83`: 3 commits del desarrollador y 1 de la ronda de corrección (`27ad8bae`), unida a `main` con `--no-ff`. Diseño aprobado por el autor: `docs/diseno/IMPORTAR_SIN_PAUSA.md`. Coordinó una sesión de lote (Opus 5.5, esfuerzo alto). El criterio 6 no llegó al 30 % con 900 000 triángulos y el autor aceptó esa diferencia (ver `DECISIONES.md`, 17-dic).

**Notas** (evaluadores a ciegas, Opus):

| Vuelta | Commit | Código | Funcional | Bloqueos |
|---|---|---|---|---|
| 1 | `18ea67b0` | 87 | 87 | ninguno |
| 2 (corrección) | `27ad8bae` | 88 (evaluador nuevo) | no se repitió | ninguno |

- **Código, primera vuelta (87):** la paleta quedaba vacía durante su cierre animado (unos 350 ms) y anunciaba «sin resultados»; un comentario sobre NaN era inexacto; duplicación de la unión de cajas en cuatro archivos; la caché girada guarda una sola entrada por malla. La ronda corrigió los dos primeros.
- **Código, segunda vuelta (88), para llegar a 100:** juntar la unión de cajas en `meshBox.ts` (`sceneFootprint`, `unitRescale`, `centerOnBed`, `patterns`); pasar `computeTransformedMinY` a la caja guardada; sacar de la renderización la escritura de la lista de la paleta; clave de la cuenta de cuerpos por topología (pintar crea otro objeto y la cuenta se repite); documentar o ampliar la caché girada; alias sobrantes en las pruebas.
- **Funcional (87), para llegar a 100:** que la pausa con 900 000 triángulos baje 30 % con margen (midió entre −26 y −30 %, media −28 %); igualar o documentar el trato de coordenadas NaN; comparar la paleta abierta contra `main` en el navegador.

**Criterios:** 1, cajas iguales: el evaluador comparó las funciones reales de `main` y la rama (8 funciones, 11 poses, 5 mallas, caché caliente y orden inverso): diferencia 0. 2, sin cajas viejas: la prueba de escena recorre importar, mover, girar, escalar, espejar, duplicar, deshacer, rehacer, apoyar, centrar y pintar; el evaluador sumó una malla compartida por dos piezas con giros alternados. 3, mismos avisos: 1 800 comparaciones en 300 escenas al azar, 0 diferencias. 4, «Separar cuerpos»: un espía comprueba que la pantalla no cuenta tras importar; la cuenta del Worker coincide con la de la pantalla en 5 casos. 5, paleta: cerrada no calcula, abierta muestra lo mismo y conserva la lista al cerrarse. 6, pausa: tabla abajo; no llega al 30 % con 900 000 (excepción del autor). 7, suites y recorridos: abajo.

**Pausa más larga al importar** (método del 13-dic, compilación de producción, `main` y rama en la misma sesión, mediana de 3; carga de fondo de apps del autor igual para las dos; detalle en `.eval-tmp/lote-importar/informe.md`):

| Caso | `main` | Rama | Cambio |
|---|---|---|---|
| 100 000 triángulos, STL | 170 ms | 135 ms | −20,6 % |
| 30 objetos de 30 000, 3MF | 142 ms | 114 ms | −19,7 % |
| 900 000 triángulos, STL | 291 ms | 208 ms | −28,5 % |
| Spiral Phoenix (253 000) | 196 ms | 149 ms | −24,0 % |
| Pelusa (2 millones) | 493 ms | 273 ms | −44,6 % |

En el perfil de la rama con 900 000 ya no aparecen la cuenta de cuerpos ni los recorridos de cajas; queda el redimensionado del lienzo (99 ms), React, `topbarFit.ts` y el primer cuadro, fuera del lote.

**Comprobaciones de la sesión de lote sobre `27ad8bae`:** `npx tsc -b` correcto; `npm test` 777 archivos y 5 879 pruebas (1 omitida); `npm run mcp:test` 63 y 344; `npm run build` correcto. Recorridos con Vite propio en el 5212: `import-fluida`, `oferta-placas-importar`, `flujo-principal`, `patrones`, `qa22-ajustes`, `qa25a-orientar`, `qa25a-barra-flotante`, `qa25h-repartir`, `rediseno-3b-paleta`, `repartir-partes-juntas` y `ux-escena-importar`: 87 en verde, 2 saltados (`import-export`, sin sus archivos de prueba; `qa25a-orientar:186`, sin recomendada que aplicar) y 1 fallo previo: `qa25h-repartir:173` («Cara plana abajo» con una pieza real) agota su tope en `main` igual que en la rama. `qa22-ajustes` con `llaveros.3mf` (191 objetos) vive al borde de su tope en las dos versiones: en desarrollo y con traza se pasan ambas; en producción, alternando 3 y 3, la rama importa ese archivo por segunda vez en 1 915 ms y `main` en 2 172 ms (tarea más larga 234 contra 285 ms).

**Agentes:**

| Agente | Modelo | Duración | Tokens | Resultado |
|---|---|---|---|---|
| `dev-motor` (primer intento) | Opus | 4,7 min | 161 651 | Sin cambios: el entorno no lo dejó escribir en la copia creada a mano; dejó el análisis |
| `dev-motor` | Opus | 22,5 min (tope 60) | 195 113 | 3 commits |
| `eval-codigo` | Opus | 16,8 min | 130 838 | 87 |
| `eval-funcional` | Opus | 27,4 min | 148 230 | 87 |
| `dev-ui`, corrección | Sonnet | cortado al cerrarse la app (unos 13 min) | sin registro | Cambio sin commit; la sesión lo revisó y commiteó |
| `eval-codigo`, segunda vuelta | Opus | 6,5 min | 138 440 | 88 |
| Sesión de lote | Opus 5.5, esfuerzo alto | 6:50 a 10:50 | semana de 5 % a 7 % (con el orquestador) | |

## 17-dic-2026 · Exportar a 3MF por pieza con bandejas centradas (consulta 33, lote 1 del plan de cierre), carril funcional (cerrado con una ronda de corrección; código 87, funcional 87)

Rama `feat/exportar-piezas-3mf`: la del 11-dic (código 86, funcional 93) puesta al día con `main` `31d9cdc0` (`0fb4177e`; conflicto solo en `CHANGELOG.md`; en `modelIoActions.ts` quedan los cambios del lote 3 y los de la rama), 2 commits del arreglo (`c3d9bd79`, `4ca68442`) y 1 de la ronda de corrección (`9dad54ff`). Diseño aprobado por el autor: `docs/diseno/CENTRAR_BANDEJAS_3MF.md`. Coordinó una sesión de lote (Opus 5.5, esfuerzo alto). Evaluación nueva sobre la rama completa (las dos funcionalidades).

**Qué cambió:** `src/engine/io/threeMfTrayCentering.ts` (nuevo) centra en su cama cada bandeja que sale de un grupo raíz, según la caja XY de lo que imprime, y mueve todo el grupo (ocultos, negativos, subgrupos) con `relativeToOrigin`; el corrimiento viaja como `plateOffset` en `kura_scene.json`, el mismo mecanismo de las placas reales. Solo se activa con cama y sin placas reales. Ronda 1: `export_3mf` con bytes sobre la escena completa escribe el mismo archivo que la app (`fullSceneObjects` en `plateExportFlow.ts`, compartido con `exportModel` y la vista previa); lo impreso sin grupo va con la primera bandeja; el extrusor del contenedor sale de la parte principal; la caja usa `applyTransformToMesh`; `piecesAsObjects` en el esquema del chat.

**Notas** (evaluadores a ciegas, Opus):

| Vuelta | Commit | Código | Funcional | Bloqueos |
|---|---|---|---|---|
| 1 | `4ca68442` | 88 | 78 | ninguno |
| 2 (corrección) | `9dad54ff` | 87 (evaluador nuevo) | 87 (evaluador nuevo) | ninguno |

- **Funcional, primera vuelta (78):** `export_3mf` con bytes (MCP con la app conectada) no centraba: 33 de 60 piezas fuera de la cama y un archivo distinto del de la app; un objeto suelto fuera de los grupos anulaba todas las bandejas. La ronda corrigió los dos.
- **Funcional, segunda vuelta (87; piezas 88, bandejas 87), para llegar a 100:** abrirlo en un laminador real; centrar también la exportación de «Selección» de una bandeja corrida; que el comando respete `objectIds`; avisar cuando algo queda fuera de su cama; `plateCount` correcto; conservar los extrusores originales; no repetir mallas (27,6 MB contra 1,1 MB).
- **Código, segunda vuelta (87; piezas 88, bandejas 86), para llegar a 100:** decidir qué pasa con una pieza vinculada que cruza el borde del grupo raíz; respetar o rechazar `objectIds`; un solo tipo de opciones 3MF con `piecesAsObjects` resuelto en un lugar; un plan de escritura común para `exportModel` y la vista previa; caja sin copiar la malla; dependencias del `useMemo`; prueba del esquema del chat. Lo que no se hizo quedó en `docs/ANEXO_DESPUES_DEL_24.md`.

**Criterios** (modelo real `llaveros.3mf`, cama 256): 1, cada bandeja en su lugar: bandeja 1 X 9,3382–246,6618 / Y 9,2251–246,7749 y bandeja 2 X 15,7805–240,2195 / Y 15,7805–240,2195, contra el original diferencia menor que 0,0001 mm, 0 piezas fuera, con la casilla marcada y desmarcada (medido por el desarrollador, los dos evaluadores y el orquestador con medidores propios). 2, con placas reales, una sola bandeja o sin cama, el escritor da los mismos bytes (huellas SHA-256 fijadas antes del cambio). Por el comando con bytes, con placas reales o una bandeja, el archivo agrega `Metadata/kura_scene.json` y su tipo de contenido; `3D/3dmodel.model`, `model_settings.config` y el resultado del comando son idénticos a `0fb4177e` (5 escenas, entre ellas `llaveros.3mf` convertido en placas): desvío del criterio aceptado por el autor (Pregunta del orquestador: «¿Aceptas que el 3MF exportado por MCP lleve también los datos de escena, y que con eso se una el lote 1 a `main`?». Respuesta del autor, 17-dic: «Sí, acepto y únelo»). 3, al reabrir: 95 objetos, grupos, estado, vínculos, ocultos y negativos iguales, desviación máxima 1,5e-5 mm.

**Comprobaciones de la sesión de lote sobre `9dad54ff`:** `npx tsc -b` correcto; `npm test` 784 archivos y 5 927 pruebas (1 omitida; una falla de `repoRules` por un archivo temporal propio sin cabecera, borrado y repetida en verde); `npm run mcp:test` 63 y 345; `npm run build` correcto. Recorridos con Vite propio en el 5212: `import-export`, `qa18-ida-vuelta-3mf`, `qa25e-exportar-placas`, `repartir-partes-juntas`, `import-fluida`, `oferta-placas-importar` y `qa25j-placas`: 11 pasan y 1 omitida por diseño. `qa25j-placas` «3MF real de laminador con placas» falló 2 veces de 4 con el equipo cargado; medido después, alternando 4 vueltas en `main` y 4 en la rama (CPU 6 a 11 % al partir), las 8 pasan y deshacer «Convertir en placas» tarda 7 130 a 7 304 ms en `main` y 7 141 a 7 274 ms en la rama, contra una espera de 10 s: es previo, anotado en el anexo. Muestras para el orquestador, exportadas con la app web y el perfil de ejemplo: `.eval-tmp/exportar-piezas-3mf/centradas/`.

**Agentes:**

| Agente | Modelo | Duración | Tokens | Resultado |
|---|---|---|---|---|
| `dev-motor` | Opus | 17,9 min (tope 60) | 207 894 | 2 commits |
| `eval-codigo` | Opus | 7,8 min | 174 542 | 88 |
| `eval-funcional` | Opus | 17,8 min | 146 334 | 78 |
| `dev-motor`, corrección (mismo agente) | Opus | 12,9 min | 268 142 | 1 commit |
| `eval-codigo`, segunda vuelta | Opus | 6,9 min hasta su informe | 178 230 | 87 |
| `eval-funcional`, segunda vuelta | Opus | 22,8 min | 163 597 | 87 |
| Sesión de lote | Opus 5.5, esfuerzo alto | 10:56 a 14:30 | semana en 10 % a las 14:08 (con el orquestador) | |

## 17-dic-2026 · Volumen real cuando las partes se cruzan (consulta 39, lote 5 del plan de cierre), carril funcional (cerrado con una ronda de corrección; código 87, funcional 90)

Rama `fix/volumen-real` desde `main` `c0f195c9`: 4 commits de entrega (`dbd3b504`, `b391eb8a`, `9957779c`, `91d04336`), 2 de la ronda de corrección (`3f60a4c4`, `8160cacd`), 1 de endurecimiento tras la ronda 2 (`42231892`) y 1 de la sesión de lote en la prueba de pausas (`335d07ca`). Diseño aprobado por el autor: `docs/diseno/VOLUMEN_REAL_INSPECTOR.md`. Coordinó una sesión de lote (Opus 5.5, esfuerzo alto).

**Qué cambió:** `src/engine/measure/realVolume.ts` (nuevo) calcula el volumen de la unión de una malla local con `uniteCrossedShells` y `SHELL_UNION_LIMITS` de Dividir, después de un filtro lineal que no toca Manifold con una parte, partes con cajas separadas, una ahuecada o una malla abierta. Es una tarea nueva del Worker (`realVolume`), con cola propia y recuerdo por malla (`src/store/realVolumeRequest.ts`); sin la app, `mcp-server/src/headlessRealVolume.ts`. Una sola función decide qué se muestra (`realVolumeShown.ts`), para el inspector, Medir y `measure_object`. Separar cuerpos y por color agregan `PARTS_OVERLAP` sin cambiar las piezas; con la app conectada, `toolDispatch` lleva los avisos en el sobre cuando el resultado es una lista.

**Antes de programar:** la sesión revisó los 9 criterios contra el código y encontró tres cosas. (1) Choque entre los criterios 4 y 5 sobre el tope: lo resolvió el orquestador con la regla de las cajas que se tocan. (2) Con la app conectada, `mergeWarnings` perdía los avisos de los comandos que devuelven una lista (hoy ya le pasaba a `split_by_color`): quedó dentro del lote. (3) Ningún modelo de `.eval-tmp/modelos` tiene partes que se crucen de verdad: se aceptó combinar dos modelos reales.

**Notas** (evaluadores a ciegas, Opus):

| Vuelta | Commit | Código | Funcional | Bloqueos |
|---|---|---|---|---|
| 1 | `91d04336` | 86 | 84 | ninguno |
| 2 (corrección) | `8160cacd` | 87 (evaluador nuevo) | 90 (evaluador nuevo) | ninguno |

- **Funcional, primera vuelta (84):** falso cruce en el AT-AT. Dos caras que solo se tocan daban «se cruzan» con dos cifras iguales, y Separar avisaba «0,001 mm³ más»; el umbral era absoluto. Además, un cálculo descartado retenía el Worker 1,6 s. La ronda agregó el umbral relativo (1e-5 × suma), la cola cancelable y el motivo leído una sola vez.
- **Funcional, segunda vuelta (90), para llegar a 100:** que cambiar de pieza no retrase a la siguiente (4,9 s contra 3,7 s); que el aviso de importación no diga «2 cuerpos separados» de dos cubos que se cruzan; fijar por escrito que, sobre el tope, cajas que solo comparten una cara no cuentan; `PARTS_OVERLAP` en las unidades del usuario.
- **Código, primera vuelta (86):** cascos al revés mezclados en la suma, Separar que fallaba si fallaba el aviso, la regla de qué mostrar repetida y MCP sin la app sin recuerdo. Se corrigieron en la ronda.
- **Código, segunda vuelta (87), para llegar a 100:** relanzar los errores fatales del WASM y no recordar `failed`, los dos hechos en `42231892` después de la nota; cancelar aunque haya otras tareas; pasar a Separar la unión ya calculada; una sola función para el factor de escala.

**Criterios medidos:** 1, 1 640 mm³ en el inspector, Medir, el comando y MCP por los dos caminos, con la línea. 2, esferas, cadena y esferas huecas: diferencia relativa menor que 1e-6 contra Manifold aparte; la cavidad no se rellena. 3, escala, giro y espejo correctos. 4, una parte, varias separadas o que se tocan, una ahuecada y una malla abierta: igual que `main`, sin línea. 5, tope y fallo: la suma y «Volumen aproximado»; cambiar de pieza descarta; nunca queda calculando. 6, la peor pausa atribuible al cálculo fue de 16 ms, en la copia y el envío de la malla al Worker, sin tareas largas al llegar el resultado. Se midió con dos esferas cruzadas de 1 996 000 triángulos (Worker 34,8 s) y con dos copias desplazadas de Saitama, 2 400 156 triángulos (Worker 93 s). CPU de fondo de 11 a 27 % al partir y de 94 a 100 % durante la prueba, por el cálculo y el dibujo de la propia prueba. 7, mismas piezas que `main` (mismo hash de malla en 12 casos) y aviso solo con cruce, también por MCP por los dos caminos. 8, textos en 6 idiomas; `stats.volumeMm3` sin cambio. 9, las suites, `volumen-real` y `flujo-principal` en verde.

**Modelos reales:** se revisaron uno a uno los 24 archivos de `.eval-tmp/modelos` (12 STL y 12 3MF), 163 objetos en total. Ninguno tiene partes que se crucen. Saitama (3MF y STL) y el AT-AT Body_A tienen partes que solo se tocan (0,001 a 0,009 mm³) y, con el umbral, dan lo mismo que en `main`. Como modelo real cruzado se combinaron Frieren y Ocarina (515 828 triángulos): unión de 198 984,17 mm³, igual a la de Manifold calculada aparte (error 1,2e-10), contra una suma de 211 998,15 mm³. Escalado ×1,2 y girado salen exactos, y Separar entrega 2 piezas con el aviso de 13 013,98 mm³. Resultados en `.eval-tmp/volumen-real/`.

**Comprobaciones de la sesión de lote sobre `42231892`:** `npx tsc -b` correcto; vitest completo, 791 archivos y 5 989 pruebas (1 omitida); `npm run mcp:test`, 65 archivos y 355 pruebas; `npm run build` correcto. Recorridos con Vite propio en el 5212: `volumen-real` y `flujo-principal`, 7 de 7. La prueba de pausas no admitía archivos de más de 50 MB y se corrigió (`335d07ca`).

**Agentes:**

| Agente | Modelo | Duración | Tokens | Resultado |
|---|---|---|---|---|
| `dev-motor` | Opus | 50 min (tope 120) | 341 816 | 4 commits |
| `eval-codigo` | Opus | 3,1 min | 142 614 | 86 |
| `eval-funcional` | Opus | 17,5 min | 171 027 | 84 |
| `dev-motor`, corrección (mismo agente) | Opus | 31,8 min (tope 70) | 228 957 | 2 commits |
| `eval-codigo`, segunda vuelta | Opus | 4,2 min | 142 121 | 87 |
| `eval-funcional`, segunda vuelta | Opus | 15,7 min | 181 027 | 90 |
| `dev-motor`, endurecimiento (mismo agente) | Opus | 2,9 min | 243 505 | 1 commit |
| Sesión de lote | Opus 5.5, esfuerzo alto | 14:30 a 17:30 | semana de 11 % a 14 % | |

## 17-dic-2026 · Notas por placa y versión 8 del `.kura` (lote del motor de la entrada de Foco), carril funcional (cerrado en la primera vuelta; código 88, funcional 88)

Rama `feat/notas-de-placa` desde `main` `e5d2f700`, con el commit de Codex `3df17016` unido sin cambios (`e66e7889`, conserva su autoría): 6 commits de entrega (`c38446cb`, `856cca36`, `a23733f2`, `50afc97d`, `1b0065a8`, `25d09dce`) y 2 de endurecimiento después de la nota (`678f52c2`, `ad25930e`). Diseño aprobado por el autor: `docs/diseno/NOTAS_DE_PLACA_V8.md`. Coordinó una sesión de lote (Opus 5.5, esfuerzo alto).

**Qué cambió sobre el commit de Codex:** cabecera de autoría en `plateNotePreview.test.tsx`; `decodeProject` informa `unsupported` una versión interior mayor que la última conocida dentro del sobre (antes `invalid`), y sigue en `invalid` lo dañado (magia mala, versión 0, sobre anidado, imagen truncada); `plateToUser` agrega `description` solo si la placa tiene nota, la misma función para la app y sin ella; recorrido `e2e/placas-notas.spec.ts` a 1024 px. Endurecimiento: `plateMetaOf` descarta sola una nota que no es texto en `kura_scene.json` y conserva placas, grupos y posiciones (antes se perdían todas las placas y la escena se recentraba); «Editar placa» solo en el paso que el store marca como edición de la placa implícita.

**Notas** (evaluadores a ciegas, Opus):

| Vuelta | Commit | Código | Funcional | Bloqueos |
|---|---|---|---|---|
| 1 | `25d09dce` | 88 | 88 | ninguno |

- **Código (88), para llegar a 100:** el paso de 0 a 1 placa se llamaba siempre «Editar placa», también al convertir un grupo o importar un 3MF (corregido en `ad25930e`); una nota inválida en el 3MF descartaba todo `kura_scene.json` (corregido en `678f52c2`); una sola función que limpie la nota en `.kura`, 3MF y edición, que recorte por caracteres y no deje que una nota vacía obligue a v8; el cuadro pisa un cambio hecho por otra vía con el cuadro abierto; comentario del estado de tres valores, contador anunciado y `docs/PLACAS_NOTAS_V8.md` vencido (actualizado).
- **Funcional (88), para llegar a 100:** en el 3MF, una nota inválida dejaba 0 placas de 2 y recentraba la escena (corregido en `678f52c2`, con prueba de 2 placas y posiciones); el Kurra anterior abre un v8 como «dañado» (se sabía desde el diseño); un recorrido de Deshacer después de reabrir el `.kura`.
- El endurecimiento no se reevaluó: cubre los dos hallazgos que compartían los evaluadores, tiene pruebas propias y se repitieron sobre él las suites completas y los 143 recorridos de placas. Lo demás quedó en el anexo.

**Criterios medidos:** 1, sin notas, mismos bytes y versión interior que `main` en 13 archivos (desarrollador) y en 6 proyectos v3 a v7 (evaluador). 2, nota en la escena, solo en Deshacer o solo en Rehacer: v8, vuelve idéntica y al guardar da los mismos bytes; también desde el borrador (`projectPlates`, recorrido nuevo); 500 «ñ», 250 emojis, saltos de línea, `<`, `&` y `\0`. 3, v1 a v7 abren igual que en `main`. 4, versión 9, 16 y 65535 con y sin sobre: «necesita una versión compatible»; lo dañado sigue «dañado» (`innerVersion`, `plateNoteFiles.store`). 5, crear, editar, borrar y renombrar con nota: un paso de Deshacer cada uno, Escape ninguno, posiciones sin cambio (navegador a 1024 px y recorrido nuevo). 6, el 3MF de escena devuelve las placas y sus notas; con y sin nota solo cambia `Metadata/kura_scene.json`. 7, en `.kura`, nota número, objeto, lista, `null`, booleana o de 501 caracteres: `invalid`, escena e historial intactos, 500 justos abren; en 3MF, 600 caracteres se recortan a 500 y una nota que no es texto se descarta sola, con las 2 placas y las posiciones intactas. 8, `description` solo en la placa con nota, resto de la respuesta idéntico, con la app y sin ella; sin herramienta para editarla. 9, 4 claves nuevas en los 6 idiomas; suites y recorridos en verde.

**Comprobaciones de la sesión de lote sobre `ad25930e`:** `npx tsc -b` correcto; vitest completo, 797 archivos y 6 032 pruebas (1 omitida); `npm run mcp:test`, 66 archivos y 358 pruebas; `npm run build` correcto. Recorridos con Vite propio en el 5212: `placas-notas` y los 11 de placas (`centro-mensajes-pie`, `placas-1024`, `placas-armado`, `placas-cama`, `placas-usab`, `placas-vista`, `qa25c-placas`, `qa25e-placas-ux`, `qa26-mensajes-placas`, `rediseno-barras`, `usab-n26b`), 143 de 143 en 28 min.

**Agentes:**

| Agente | Modelo | Duración | Tokens | Resultado |
|---|---|---|---|---|
| `dev-motor` | Opus | 32,4 min (tope 60) | 204 122 | 6 commits |
| `eval-codigo` | Opus | 2,9 min | 124 979 | 88 |
| `eval-funcional` | Opus | 8,2 min | 123 995 | 88 |
| `dev-motor`, endurecimiento (mismo agente) | Opus | 12,5 min (tope 30) | 237 707 | 2 commits |
| Sesión de lote | Opus 5.5, esfuerzo alto | 20:48 a 22:35 | semana de 16 % a 17 % | |

## 18-dic-2026 · Correcciones del motor del lote 7: pareja que enrosca y exportar por MCP con la app conectada (consulta 46, adelantadas del lote 7 del plan de cierre), carril funcional (cerrado en la primera vuelta; código 87, funcional 90)

Rama `fix/correcciones-motor-lote-7`, desde `main` `9e8ab3a2`, en la copia `.claude/worktrees/correcciones-motor`. Coordinó una sesión de lote en Opus 5.5 con esfuerzo `high` (regla 13). Diseño y 10 criterios aprobados por el autor el 18-dic: `docs/diseno/CORRECCIONES_MOTOR_LOTE_7.md`. Sin QA ni usabilidad (carril funcional; el recorrido nuevo es del panel básico).

| Ronda | Commit evaluado | Código | Funcional | Bloqueos |
|---|---|---|---|---|
| 1 | `62794b37` | 87 (diálogo 88, exportar 86) | 90 (diálogo 95, exportar 86) | ninguno |

- **Código (87), para llegar a 100:** con la pareja marcada desde «tuerca», la vista previa mostraba una tuerca con el largo del perno (arreglado después de la nota); ids repetidos: con la app se rechazaban y sin ella exportaban una vez (arreglado); el STL en texto viajaba por el puente (arreglado); `binary` descartado sin aviso en la descarga del navegador y leído sin efecto en `export_3mf`; un re-export muerto en `headlessExport.ts` y una carpeta temporal sin borrar en la prueba (arreglados); el recorrido nuevo busca textos en español y usa `as any`; falta una prueba MCP de lo que viaja por el puente (agregada).
- **Funcional (90), para llegar a 100:** con la app, `binary: false` de 262 144 triángulos generaba un mensaje de 83,8 MB, el puente cerraba con 1009 y la app quedaba desconectada (sin la app, 62,8 MB en 1,7 s; arreglado); ids repetidos distintos en los dos caminos (arreglado); los errores nuevos dicen «se esperaba» con la explicación en inglés; el diálogo conserva su estado entre aperturas, así que un largo escrito deja de seguir al diámetro hasta recargar (ya en `main`); el recorrido e2e cubre solo M8 desde tuerca.

**Criterios (medidos por `eval-funcional` sobre `62794b37`):** 1: 12 de 12 casos en navegador (M3, M8 y M64, desde tuerca y agujero, en las dos parejas): el campo pasa de 2,4 / 6,4 / 51,2 a 7,5 / 20 / 160 y el perno creado mide eso, cerrado. 2: presets y diámetro escrito (10 → 25, 33 → 82,5). 3: al desmarcar vuelve a la tuerca (26,4 con d = 33; 9,6 en M12); un 7 escrito se conserva al marcar, cambiar de pareja, de diámetro y al desmarcar. 4: `create_thread_pair` por el bus, `kura_create_thread_pair` sin la app y `create_thread` con el mismo hash de vértices, volumen y caja que `main`; rosca sola desde el diálogo, igual. 5: tres cubos y un cilindro girado, dos ids: 24 triángulos, misma caja y mismos bytes con y sin la app (STL 1 284 B, 3MF 1 898 B). 6: id inexistente, error y ningún archivo; solo oculto, negativo y referencia, «nada que exportar»; lista vacía, la escena; con `plateId`, solo los pedidos de esa placa; con `onlySelected`, error. 7: el 3MF con ids no lleva `kura_scene.json`; sin ids ni placa, byte a byte el de `main`, con y sin placas. 8: STL en texto con la app igual al de sin la app (136 triángulos y 98 304, 23,6 MB); con 262 144 fallaba por el tope del puente (arreglado después). 9: selección, objetos, poses, historial y placas iguales; en navegador, sin bytes y con ids, error y ninguna descarga. 10: `docs/MCP.md` y descripciones coinciden; suites en verde.

**Después de la nota, sin reevaluar** (decisión de la sesión de lote, en `DECISIONES.md`): `07254d06` (`kura_export_stl` con la app pide siempre el binario y transcribe el texto en el servidor; prueba `liveExportStlAscii`), `15a030ce` (ids repetidos cuentan una vez con y sin la app; la prueba borra su carpeta temporal) y `ab9af776` (con la pareja marcada la vista previa muestra el perno con cabeza, como `create_thread_pair`). Suites repetidas sobre el resultado.

**Comprobaciones de la sesión de lote sobre `ab9af776` con los registros:** `npx tsc -b` sin errores; `npm test` 799 archivos y 6 061 pruebas (1 omitida); `npm run mcp:test` 67 y 359; `npm run build` correcto; recorridos `pareja-enrosca`, `tapa-roscada`, `roscas-largo-inicial`, `gen-ui-detalles`, `qa16-reverificacion`, `qa23-arrastrar-asistentes`, `qa25e-exportar-placas` y `flujo-principal`, 43 de 47 en la primera corrida, con servidor propio en el 5212. Las 4 que fallaron no son del lote: `tapa-roscada` a 1024 px se pasó de 60 s con el equipo cargado y pasa 3 de 3 al repetirla; `qa23` falla cada vez en una prueba distinta (erase, fuera de la cama y modelo pesado; al repetir, measure, 23 de 24) porque `aPixel` (`e2e/qa12-helpers.ts`) lee `window.__r3f` antes de que exista, y sobre `main` `9e8ab3a2` falla igual (measure, 23 de 24). En la primera corrida de `mcp:test`, hecha a la par con el evaluador, `headlessWarnings` se pasó de 5 s; sola y en la suite repetida pasa (archivo que el lote no toca).

**Agentes:**

| Agente | Modelo | Duración | Tokens | Resultado |
|---|---|---|---|---|
| `dev-motor` (1.er intento) | Opus | 2,0 min | 111 505 | Sin cambios: la herramienta no le dejó escribir en la copia de la sesión; dejó el análisis |
| `dev-motor` | Opus | 39,7 min (tope 60) | 204 474 | 5 commits |
| `dev-motor` (correcciones tras la nota, mismo agente) | Opus | 13,6 min (tope 40) | 232 937 | 3 commits |
| `eval-codigo` | Opus | 6,3 min | 127 628 | 87 |
| `eval-funcional` | Opus | 57,4 min | 216 933 | 90 |

## 18-dic-2026 · Entrada de Foco (lote 6 del plan de cierre), solo evaluación, sin corregir ni unir (código 80, funcional 90)

Interfaz Foco de Codex, rama `codex/foco-08` en `3a63163e`, evaluada sobre la rama local `eval/foco-08`: `main` `03bbc1df` más el merge `--no-ff` (`869a8638`, sin choques). No se sube ni se une a `main`. El autor aprobó la evaluación el 18-dic («Sí, lánzala»). No hubo desarrollo ni rondas de corrección: lo que falla vuelve a Codex por medio del autor, que decide el 20-dic si Foco entra. Coordinó una sesión de lote (Opus 5.5) de 16:44 a 18:45. Informe completo con evidencia y las respuestas a las cuatro preguntas del autor: `.eval-tmp/foco-eval/INFORME.md` (fuera de git).

| Commit evaluado | Código | Funcional | Bloqueos |
|---|---|---|---|
| `869a8638` (QA agregó `33335b73`, solo un recorrido nuevo) | 80 | 90: cambio de diseño 95, una pieza 92, varias piezas 86, placas 92, recientes 90 | ninguno |

- **Código (80), para llegar a 100:** las ramas de Foco están repartidas en 32 archivos compartidos con Clásico (`TransformSection`, `InspectorMulti`, `ContextPanel`, `PrecisionNumberInput`, `TopBar`), y `App.tsx` decide leyendo el DOM. El núcleo transaccional de IndexedDB (`recentStorage`) no tiene prueba real. Hay cambios de Clásico sin anotar: N, Mayús+N, O, Ctrl+S/N/O tragados con un modal abierto, preferencia ilegible tomada como «apagada» y escala espejada por MCP. `setObjectTransforms` no tiene prueba. Los topes «6» y «256 MiB» están escritos a mano en los textos. `FocoTransform.tsx` es poco cohesivo. Los prefijos de las claves no son uniformes. Con la preferencia apagada se abre IndexedDB igual. Bien: cabeceras, `BRAND`, i18n en tuplas de 6, sin dependencias nuevas y sin secretos.
- **Funcional (90), para llegar a 100:** un grupo solo gira en Z. Con una pieza bloqueada en la selección, todo queda desactivado sin aviso. La escala relativa es ambigua: 150 multiplica por 2,5. No hay avance visible al reimportar un reciente pesado. `?foco=` no se ve en pantalla como modo forzado.
- **QA** (Sonnet, 1024 × 768, comparado con `main` compilado): sin bloqueos. Un fallo mayor en Clásico: el menú Historial ya no se cierra con Tab y el foco queda en `BODY`. Hay tres menores: O oculta el panel Escena en Clásico; a 1024 px el selector de idioma pasa a «Más» por el botón «Foco»; la base IndexedDB vacía se crea aunque la preferencia esté apagada. La parte «romper Foco» quedó sin terminar por el tope.

**Comprobaciones de la sesión de lote sobre `869a8638`:** `npm test` 813 archivos y 6 150 pruebas; `npm run mcp:test` 67 y 359; `npm run build` correcto. Recorridos con Vite propio en el 5189:

- Los 6 `foco-*` y los 6 recorridos que la rama editó: 22 de 22. Ninguno de los editados se debilita; `qa18`, `simplificar-titulo-fijo` y `tapa-roscada` se fortalecen.
- 19 de Clásico elegidos por impacto: 111 de 112. `ux10-arrastrar:80` falló por el inestable conocido de carga y pasó 18 de 18 al repetirlo.
- Pausa más larga al importar en Clásico, método del lote 3, `main` y rama en la misma sesión: no sube (100 000: 128 → 128 ms; 30 × 30 000: 109 → 95; 900 000: 193 → 156; Phoenix: 138 → 140; pelusa: 275 → 195).

**Agentes:**

| Agente | Modelo | Duración | Tokens | Resultado |
|---|---|---|---|---|
| `eval-codigo` | Opus | 5,3 min (tope 30) | 153 143 | 80 |
| `eval-funcional` | Opus | 26,9 min (tope 30) | 163 723 | 90 |
| `qa` | Sonnet | 32,1 min (tope 30; paró en el tope) | 156 830 | 4 fallos (1 mayor), sin bloqueos; recorrido `e2e/qa-foco-clasico.spec.ts` en `eval/foco-08` |
| Sesión de lote | Opus 5.5 | 16:44 a 18:45 | semana de 21 % a 22 % | |

## 19-dic-2026 · QA en la interfaz Clásica de las funciones que nunca lo tuvieron (parte adelantada del lote 7), solo QA, sin corregir

Encargo del orquestador para la noche del 18-dic, sobre `main` `20fa82c3`. No se cambió nada en `src/`, `mcp-server/` ni `src-tauri/`. Los recorridos quedan en la rama local `qa/lote-7-clasico` (ocho `e2e/qa26-*.spec.ts` nuevos y sus ayudantes), sin unir ni subir. Inventario, informe y evidencia en `.eval-tmp/lote-7-qa/`.

**Cobertura:** 79 funciones en el inventario, 45 sin QA total o parcial; 29 probadas y 16 sin probar. **Bloqueos duros: ninguno.** Siete defectos nuevos, todos reproducidos por la sesión de lote y marcados como `test.fail` en su recorrido:

| Área | Mayores | Menores |
|---|---|---|
| Proyecto | — | — |
| Importar y exportar | Con placas en el proyecto, importar más de 400 000 triángulos deja sin placa todas las piezas menos las de la última tanda | — |
| Formas y asistentes | — | — |
| Dividir y uniones | Pieza hueca y girada: 8 contactos de cara y solo 4 uniones; las instrucciones dan partes por sueltas | La clavija cuadrada deja 0,42 mm de holgura con 0,5 pedidos |
| Editar la malla | — | — |
| Placas | Duplicar en Armado y volver a Imprimir deja la copia encima del original; «Distribuir en cama» pone piezas encima de una bloqueada | La nota por MCP puede cortar un emoji en el límite de 500 |
| Pintura, color y Medir | — | Volumen real: tres partes que se cruzan, dos con una cara en común, muestran la suma sin nota |

**Comprobaciones:** los nueve `qa26-*` juntos, 127 de 127 en 42,6 min, más los dos casos de `llaveros`, en verde por separado; `npm test` 799 archivos y 6 062 pruebas; `npm run build` correcto. `npm run mcp:test` no se corrió.

**Corrección propuesta, sin lanzar:** A, placas e importación (2 puntos); B, uniones que faltan al dividir (2 a 3); C, holgura de la clavija y volumen con caras en común (1 a 1,5); D, OBJ con Z arriba y piezas ocultas (1 a 1,5). La holgura de C y todo D esperan al autor (consultas 47 y 48).

**Agentes:**

| Agente | Modelo | Duración | Tokens | Recorrido |
|---|---|---|---|---|
| `qa` Proyecto | Sonnet | 35,6 min | 190 334 | `qa26-proyecto` |
| `qa` Importar y exportar | Sonnet | 33,4 + 19,4 min | 202 920 | `qa26-importar-exportar`, `qa26-laminador-3mf` |
| `qa` Formas y asistentes | Sonnet | 35,1 min | 166 604 | `qa26-formas` |
| `qa` Dividir y uniones | Sonnet | 35,4 min | 194 220 | `qa26-dividir` |
| `qa` Editar la malla | Sonnet | 35,7 min | 150 073 | `qa26-editar-malla` |
| `qa` Placas | Sonnet | 24,9 min | 168 474 | `qa26-placas` |
| `qa` Patrón, color y Medir | Sonnet | 34,7 min | 172 073 | `qa26-patron-color-medir` |
| Sesión de lote | Opus 5.5 | 21:20 a 03:25 | semana de 23 % a 25 % | |

## 19-dic-2026 · Entrada de Foco, segunda vuelta de evaluación (lote 6 del plan de cierre), sin corregir ni unir (código 85, funcional 91)

Codex corrigió durante la noche y dejó `codex/foco-08` en `b9f8e04d`. Se evaluó sobre la rama local `eval/foco-08-r2`: `main` `d571b384` más el merge `--no-ff` (`82575335`, sin choques). No se sube ni se une a `main`; el autor decide el 20-dic si Foco entra. Evaluadores nuevos y a ciegas. Coordinó una sesión de lote (Opus 5.5). Informe completo: `.eval-tmp/foco-eval/INFORME_R2.md` (fuera de git). La rama `eval/foco-08` de la primera vuelta se borró.

| Commit evaluado | Código | Funcional | Bloqueos |
|---|---|---|---|
| `82575335` (QA agregó `dc5a55d9`, solo recorridos nuevos) | 85 (antes 80) | 91 (antes 90): cambio de diseño 96, una pieza 92, varias piezas 93, placas 95, recientes 83 | ninguno |

- **Código (85), para llegar a 100:** quitar un reciente puede no borrarlo del disco si coincide con un borrado de otra pestaña; importar en Clásico tapa en Foco las copias guardadas; en escritorio se copia el archivo antes de mirar la preferencia; hay cuatro criterios distintos de «Foco activo» y siguen las ramas de Foco en `InspectorMulti`, `GroupTransformCard` y `TransformSection`; dos motores de arrastre numérico; código muerto en el historial. Bien: transacciones de IndexedDB, pruebas reales de cuota y de dos pestañas, ningún recorrido existente se debilita.
- **Funcional (91), para llegar a 100:** importar otra vez el mismo archivo agrega otra fila en Recientes y saca a los demás; dos archivos con igual nombre solo se distinguen por la hora; Ctrl+Z no deshace tras usar las flechas con el foco en el campo.
- **Las 12 correcciones de la primera vuelta:** 6 corregidas (Tab en Historial, idioma en la barra, IndexedDB con prueba real, escala relativa explicada, pruebas de transformaciones y la parte de QA que faltaba); 4 a medias (la escala espejada por MCP sigue sin explicarse, ramas de Foco en lo compartido, giro de grupo solo en Z, copia retenida y prefijos de claves); 2 sin corregir (avance al reimportar y aviso del modo forzado por `?foco=`).
- **QA** (Sonnet, 1024 × 768): sin bloqueos ni fallos mayores. De los 4 fallos anteriores, 3 corregidos y el de N y O quedó como decisión del autor. Nuevos, menores: Mover de grupo descarta `1e6` sin decir el límite y `--3` se toma como 3.
- **Clásico, cambio no pedido:** para dejar el idioma a la vista a 1024 px, pasan a «Más» el botón de tema (español, alemán y francés) y la píldora MCP (alemán).

**Comprobaciones de la sesión de lote sobre `82575335`:** `npm test` 814 archivos y 6 169 pruebas; `npm run mcp:test` 67 y 359; `npm run build` correcto. El delta de corrección no toca `src/engine`, `src/project`, `mcp-server` ni `src-tauri`. Recorridos con Vite propio en el 5189:

- Foco: los seis `foco-*` de antes, 11 de 11; `foco-almacen`, 4 de 4; `qa-foco-clasico`, 3 de 3, y la versión original con el caso de Tab ya sin `test.fail`, 2 de 2.
- Clásico: los nueve recorridos pedidos y `qa20-barras`, en verde. `pulido-grupo-gizmo` falló una vez por el inestable conocido de carga y pasó 4 de 4 al repetirlo. `qa21-ajustes` quedó parcial por tiempo: 18 casos corridos, todos en verde.
- QA nuevo: `qa-foco-r2b`, `r2e`, `r2f` y `r2g`, 16 de 16.

**Agentes:**

| Agente | Modelo | Duración | Tokens | Resultado |
|---|---|---|---|---|
| `eval-codigo` | Opus | 6,1 min (tope 30) | 264 917 | 85 |
| `eval-funcional` | Opus | 26,8 min (tope 30) | 194 849 | 91 |
| `qa` | Sonnet | 22,6 min (tope 30) | 133 917 | sin bloqueos ni fallos mayores; `dc5a55d9` en `eval/foco-08-r2` |
| Sesión de lote | Opus 5.5 | 03:25 a 05:07 | semana de 25 % a 26 % | |

## 19-dic-2026 · Correcciones de placas e importación del QA de Clásico, lote A (código 86, funcional 92; unido a `main`)

Diseño aprobado por el autor el 19-dic: `docs/diseno/CORRECCIONES_QA_CLASICO.md`, lote A, 10 criterios. Carril funcional. Rama `fix/qa-clasico-placas-importar` (`089099c5`), unida con `--no-ff`. La app no dejó abrir una sesión de lote (el autor estaba por Remote Control), así que coordinó el orquestador (Fable 5.2) con agentes en Opus, como está acordado para ese caso. Evaluadores a ciegas, una sola vuelta.

| Commit evaluado | Código | Funcional | Bloqueos |
|---|---|---|---|
| `46654b79` | 86 | 92: importar pesado sobre placas 95, duplicar en Armado 90, Distribuir con bloqueada 93, nota de placa 88 | ninguno |

- **Qué se corrigió:** lo importado por tandas conserva la placa que recibió al entrar (`keepStagedPlates`); la copia hecha en Armado recibe su propia pose de impresión (`separateCopiedPrintPoses`); «Distribuir en cama» cuenta las bloqueadas de la placa como espacio ocupado y avisa lo que no cabe, también cuando no cabe ninguna (`arrangeAroundObstacles.ts`); la nota de placa se corta entre caracteres completos (`clipPlateNote`).
- **Funcional, ronda 2 (93):** los 9 puntos, de punta a punta en la app a 1024×768, en Clásico y en Foco.
  - El caso de flecha y Escape en «Pared mínima» revierte el texto y `aria-valuenow`, y «Validar» usa 0,8.
  - Los cuatro campos de Simplificar con teclado funcionan.
  - El cubo con Enter queda en la fila del árbol (Clásico) y en el visor (Foco).
  - Bus y MCP dan 0,05; el panel, la Ocarina −18,7 %.
  - Para llegar a 100: en Foco, dejar el foco en la pieza creada; decidir si «Imagen a 3D» olvida lo elegido al cerrarse; que el clic en «Crear cubo» no deje el foco en el cuerpo de la página (anterior al lote).
- **Código (86), para llegar a 100:** la copia en Armado se reconoce por una coincidencia implícita de malla y pose dentro del `set` del store, y usa la cama de la placa de la primera copia; `keepStagedPlates` depende de que el definitivo conserve el id del provisorio; el aviso de cama sin espacio quedó escrito dos veces; el recorte de nombres de placa sigue partiendo caracteres en 6 lugares; cuatro pruebas flojas (un título que prometía más de lo que comprobaba, una comparación contra la misma función, una que no exigía varias tandas y una ruta absoluta).
- **Funcional (92), para llegar a 100:** probar cancelar a mitad de tandas; Patrón en Armado no pasa por la separación de copias; «Distribuir» con obstáculos no empaqueta compacto y el aviso no dice cuántas piezas quedaron fuera; ninguna herramienta MCP escribe la nota de placa.
- **Después de la nota, sin reevaluar** (`df13420b`, `1b55fab6`, `089099c5`): las cuatro pruebas flojas corregidas, prueba de la alternativa sin `Intl.Segmenter`, el invariante de `keepStagedPlates` escrito, `kura_align_objects` sin la app ahora devuelve `fitsBed` (prueba `headlessArrangeLocked` y nota en `docs/MCP.md`) y la entrada del `CHANGELOG`. Lo demás quedó en `docs/ANEXO_DESPUES_DEL_24.md`.
- **Patrón en Armado:** el desarrollador informó primero que las copias de Patrón también se separaban; el evaluador midió que no. Una sonda en la rama y en `main` dio lo mismo en las dos: quedan sin pose de impresión propia. No es una regresión; queda en el anexo.
- **Excepción a los archivos reservados a Foco:** una línea en `src/store/slices/selectionSlice.ts`, dentro de `alignSelectedObjects`. `git merge-tree` con `codex/foco-08` (`b9f8e04d`) sigue en código 0.

**Comprobaciones sobre la punta final (`089099c5`), corridas por el desarrollador con carga reducida y verificadas por el orquestador en los registros:** `npx vitest run --maxWorkers=6` 804 archivos y 6 079 pruebas; `npm run mcp:test` 68 y 362; `npm run build` correcto. Recorridos con Vite propio en el 5189: `qa26-placas`, `qa26-importar-exportar` y `flujo-principal` 35 de 35 (los cuatro `test.fail` de estos defectos pasan como `test`); sobre `84141f5b`, además, `placas-armado`, `qa25c-placas`, `placas-notas`, `ux-escena-colocacion` y `ux-escena-importar`, 68 de 68. Pausa más larga al importar, mediana de 3 con la compilación de producción: 900 000 triángulos de 190 a 184 ms; pelusa de 266 a 264 ms. `llaveros.3mf` real (2 534 840 triángulos) sobre placas, en navegador: 95 piezas, 0 sin placa, un paso de deshacer y ninguna fuera al exportar.

**Caída del equipo:** a las 06:11 el equipo se detuvo con una pantalla azul (`0x101`) mientras el desarrollador corría recorridos; se reinició a las 12:00. No se perdió nada: los cuatro arreglos ya estaban en commits y `git fsck` pasó completo. Desde ahí las pruebas se corrieron de a una, con `--maxWorkers=6` y en prioridad baja.

**Agentes:**

| Agente | Modelo | Duración | Tokens | Resultado |
|---|---|---|---|---|
| `dev-motor` | Opus | unos 110 min en tres pasadas (05:32 a 06:11, cortado por la caída; 12:40 a 13:53) | 302 725 | 10 commits |
| `eval-codigo` | Opus | 3,5 min (tope 30) | 121 622 | 86 |
| `eval-funcional` | Opus | 7,6 min (tope 35) | 150 729 | 92 |
| Coordinación | Fable 5.2 (orquestador) | 05:30 a 14:10, con la caída en medio | semana de 27 % a 29 % | |

## 19-dic-2026 · Uniones que faltaban al dividir, lote B de correcciones del QA de Clásico (código 87, funcional 91; unido a `main`)

Diseño aprobado por el autor el 19-dic: `docs/diseno/CORRECCIONES_QA_CLASICO.md`, lote B, 7 criterios. Carril funcional. Rama del agente (`e3233054`, 2 commits), unida con `--no-ff` en `0f4af49e`. Como en el lote A, la app no dejó abrir una sesión de lote (el autor estaba por Remote Control) y coordinó el orquestador (Fable 5.2) con agentes en Opus. Evaluadores a ciegas, una sola vuelta, sobre la punta final.

| Commit evaluado | Código | Funcional | Bloqueos |
|---|---|---|---|
| `e3233054` | 87 | 91 | ninguno |

- **Causa, confirmada por la sonda en 2 minutos:** cuando una celda deja un trozo chico, `buildBodies` lo funde con la pieza vecina y esa pieza pasa a ocupar también la celda del trozo; las uniones se buscaban solo desde la celda propia de cada pieza, en la ejecución y en el conteo del plan. No hubo que rediseñar las uniones.
- **Qué se corrigió:** la pieza guarda las celdas que absorbió (`SplitBody.extraCells`, interno, no toca el `.kura`); las parejas de unión salen de un solo módulo (`splitJointPairs.ts`) que usan la ejecución y el plan, así que ambos cuentan lo mismo; la cara de unión se recorta a las celdas donde las dos piezas se tocan. En la caja medida (90 × 40 × 40 mm, pared de 2,2 mm, giro de 0,35 rad, cama de 50 mm) hay 8 uniones para 8 contactos (antes 4) y un solo conjunto.
- **Fuera de `src/engine/split/`:** en el inspector, la nota de firmeza de una unión ya no repite la misma frase (`SplitJointStrengthNotes.tsx`). La repetición daba claves de React duplicadas y rompía `qa26-dividir`; solo aparecía ahora que una unión puede tener dos tramos del mismo ancho.
- **Código (87), para llegar a 100:** recortar la cara de unión por celda y no con una caja de mínimo a máximo (si las celdas de contacto forman una L cubre celdas que la pareja no ocupa); pruebas unitarias de `jointPairs` con cuerpos sintéticos (absorción en cadena, pareja repetida por plano, celdas no contiguas, orden sin fusiones) y de `faceClipBox` con rango; un caso de plano inclinado con fragmento fundido; `try/finally` en el conteo de `splitOccupancy`; avisos tipados en la prueba, sin conversiones forzadas.
- **Funcional (91):** 25 casos con Manifold real, comparados contra una copia del motor de `main`; el evaluador midió los contactos por su cuenta. En los 11 casos con fragmentos fundidos la rama registra todos los contactos y arma un solo conjunto, donde `main` perdía entre 1 y 8 uniones (en un marco con agujero dejaba 8 conjuntos y 7 líneas «aparte»). En los 5 casos sin fragmentos fundidos el resultado es idéntico a `main`. La vista previa cuenta lo mismo que la ejecución en los 25; mallas cerradas y sin choques. Para llegar a 100: en una caja maciza girada 0,4 rad en X y 0,35 en Z, una unión que ya existía pasó de «para pegar» a tarugo (no choca, pero falta una prueba que fije cuándo puede cambiar una unión antigua); probar fragmentos fundidos con planos inclinados y con imanes; un recorrido en navegador del panel.
- **Lo que queda anotado** en `docs/ANEXO_DESPUES_DEL_24.md`, grupo «Dividir mejor».
- **Cruces con Foco:** el lote no toca ninguno de los archivos reservados; `git merge-tree` con `codex/foco-08` (`b9f8e04d`) en código 0.

**Comprobaciones sobre la punta final (`e3233054`):** corridas por el orquestador, en prioridad baja, `npx vitest run --maxWorkers=6` con los modelos reales: 806 archivos y 6 084 pruebas en verde, 1 saltada; `npm run build` correcto. Corridas por el desarrollador: `npm run mcp:test` 68 archivos y 362 pruebas (sobre `325dfef8`; el commit siguiente no toca nada que use el servidor MCP); recorridos con Vite propio en el 5189: `qa26-dividir` 13 de 14 en la primera corrida y, tras el arreglo de la nota de firmeza, en verde el caso que fallaba y el del defecto (su `test.fail` pasa como `test`; queda el de la clavija cuadrada, consulta 48), `flujo-principal`, `dividir-hueco`, `dividir-pintura`, `dividir-muchos-cortes`, `qa25h-firmeza`, `pulido7-dividir-pegar`, `ux7-dividir` y `dividir-astillas`. Ningún snapshot cambió. Rendimiento, `main` y rama alternados dos veces: saitama de 172,5 a 176,9 s (+2,5 %), busto de 35,6 a 34,7 s, unión de cáscaras, `buildBodies` de 8 celdas y esfera de 500 mil triángulos sin cambio; el criterio era no subir más de 10 %.

**Agentes:**

| Agente | Modelo | Duración | Tokens | Resultado |
|---|---|---|---|---|
| `dev-motor` | Opus | 66 min (13:57 a 15:02; estimado 60, tope 100) | 230 902 | 2 commits |
| `eval-codigo` | Opus | 1,9 min (tope 20) | 98 632 | 87 |
| `eval-funcional` | Opus | 5,7 min (tope 30) | 122 430 | 91 |
| Coordinación | Fable 5.2 (orquestador) | 13:55 a 15:20 | semana de 29 % a 31 % | |

## 19-dic-2026 · QA de la interfaz Clásica, segunda parte (lote 7): las 16 funciones que faltaban, solo QA, sin corregir

Sobre `main` `e33b1502`. No se cambió nada en `src/`, `mcp-server/` ni `src-tauri/`. Recorridos nuevos: `e2e/qa27-dividir-avanzado.spec.ts`, `qa27-preparar-malla.spec.ts` y `qa27-herramientas.spec.ts`. Informe completo, con pasos y medidas: `.eval-tmp/lote-7-qa2/INFORME.md` (fuera de git).

**Cobertura:** 16 de 16 funciones ejercitadas.

- **Probadas (14):** cortes a mano, por partes, por zonas, Comprobar encaje, Vista de corte, Simplificar «Por tolerancia», segmentación, Detallar, imprimibilidad, motor sin memoria, Cortador desde imagen, campos con expresiones, Módulos y asistente de IA (sin claves).
- **Parciales (2):** drenaje (falta pieza escalada, importada, orificio mayor que la pieza y ahuecar dos veces) y paleta de pintura (falta hex inválido, quitar todos y límite).

**Bloqueos duros: ninguno.** Cuatro defectos, todos reproducidos por la sesión de lote y marcados como `test.fail`:

| Gravedad | Defecto | Medida | Archivo probable |
|---|---|---|---|
| Mayor | El orificio de drenaje sale por una esquina con los valores por defecto y corta las paredes | Cubo de 40: dos caras laterales en 1 582,4 mm² en vez de 1 600 | `src/engine/hollow.ts:163` |
| Mayor | En una pieza girada 180° el orificio queda arriba | Cara de abajo entera (1 600 mm²), la de arriba con el orificio (1 568,4) | `src/engine/hollow.ts` |
| Mayor | Imprimibilidad dice «Excede cama» en una pieza centrada en otra placa | Cubo de 20 en cama de 256: 75/100 | `src/store/slices/geometrySlice.ts`, `src/engine/printability.ts` |
| Menor | Encaje aconseja mover una pieza encerrada, lo que quita holgura del otro lado | Cavidad con 0,2 mm por lado: «sepáralas 0,05 mm hacia +Z» | `src/engine/fitCheck/runFitCheck.ts:75-126` |

`mcp-server/src/headlessPrintability.ts` parece tener el mismo defecto de las placas: leído, no probado.

**Comprobaciones:** 59 casos (4 son `test.fail`). Los tres archivos juntos: 57 en verde, 1 en rojo y 1 sin correr, en 20,6 min. El rojo era un caso mal planteado de la propia prueba; corregido, `qa27-preparar-malla` completo dio 20 de 20 en 5,0 min. La corrida conjunta no se repitió. No se corrió `npm test`, `npm run build` ni `npm run mcp:test`, porque no se tocó código.

**Corrección propuesta, sin lanzar:** lote E, drenaje, imprimibilidad por placa y consejo de encaje (1,5 a 2 puntos). Esperan decisión del autor (0,5 a 1 punto): alto por defecto del Cortador (4,4 mm), tolerancia por defecto de Simplificar (0,01 mm, casi nunca reduce) y si el porcentaje de segmentación cuenta triángulos o tamaño.

**Agentes:**

| Agente | Modelo | Duración | Tokens | Recorrido |
|---|---|---|---|---|
| `qa` Dividir avanzado | Sonnet | 42,2 min (tope 28) | 172 441 | `qa27-dividir-avanzado` |
| `qa` Preparar malla | Sonnet | 34,3 min (tope 28) | 157 188 | `qa27-preparar-malla` |
| `qa` Herramientas | Sonnet | 39,4 min en dos ventanas | 151 034 | `qa27-herramientas` |
| Sesión de lote | Opus 5.5 | 16:10 a 19:35 (presupuesto 90 min) | semana de 31 % a 32 % | completó los casos que faltaron |

## 19-dic-2026 · Drenaje, imprimibilidad por placa y consejo de encaje, lote E de correcciones del QA de Clásico (código 86, funcional 92; unido a `main`)

Diseño y 9 criterios aprobados por el autor el 19-dic: `docs/diseno/CORRECCIONES_QA_CLASICO.md`, lote E. Carril funcional. Rama `fix/qa-clasico-lote-e` (`cf9b40ec`, 5 commits), unida con `--no-ff`. Coordinó una sesión de lote en Opus 5.5 la noche del 19 al 20. Evaluadores a ciegas, una sola vuelta, sobre la punta final; después de la nota no se tocó código.

| Commit evaluado | Código | Funcional | Bloqueos |
|---|---|---|---|
| `cf9b40ec` | 86 | 92 (drenaje 86, imprimibilidad 93, por MCP 96, encaje 94) | ninguno |

**Los 9 criterios.** 1, 2, 3, 5 y 7 los midió la sesión de lote con una sonda propia, aparte de las pruebas del desarrollador.

| # | Medición |
|---|---|
| 1 | Cubo de 40, pared 2,2, radio 4: las cuatro laterales en 1 600,00 mm²; quita 109,33 mm³ de 110,58 (−1,1 %); centrado (−4 a 4 en los dos ejes), malla cerrada |
| 2 | Giros de 90° y −90° en X, 180° en X y 90° en Z: solo pierde área la cara de la cama (49,69 mm²). A 30° en X: vertical, centrado en la arista más baja |
| 3 | Esfera por el polo, 57,30 mm³ de 56,55, sin correrse ni flotar; dos huecos, dos orificios; un solo paso de Deshacer. También con escala no uniforme y espejada |
| 4 | App, MCP sin la app y recetas dan mallas idénticas bit a bit, en Imprimir (0° y 180°) y en Armado (`hollowDrainParity`) |
| 5 | Placa 2: 100/100 sin avisos. Cama propia de 80: 100/100 con sus medidas; corrida fuera de su cama, «Excede cama» (75). Sin placas y en la primera, el informe es idéntico al de antes |
| 6 | **El MCP sí tenía el defecto:** la prueba previa falló en 3 de 3. Corregido con la misma función que usa la app (`src/store/printabilityTarget.ts`); `docs/MCP.md` al día |
| 7 | Cavidad y eje con 0,2 mm por lado: solo agrandar el hueco. Pared abierta y pieza descentrada con espacio siguen ofreciendo separar. Contacto y choque, igual que antes |
| 8 | Los cuatro `test.fail` de `e2e/qa27-*` pasan como `test` |
| 9 | Suites y build en verde (abajo); `CHANGELOG.md` al día |

- **Casos que el lote cuidó:** en Armado se usa la pose de impresión para el drenaje y para la imprimibilidad; una parte de Dividir dentro de su placa virtual se mide en ella (antes también daba un «Excede cama» falso).
- **Funcional, ronda 2 (93):** los 9 puntos, de punta a punta en la app a 1024×768, en Clásico y en Foco.
  - El caso de flecha y Escape en «Pared mínima» revierte el texto y `aria-valuenow`, y «Validar» usa 0,8.
  - Los cuatro campos de Simplificar con teclado funcionan.
  - El cubo con Enter queda en la fila del árbol (Clásico) y en el visor (Foco).
  - Bus y MCP dan 0,05; el panel, la Ocarina −18,7 %.
  - Para llegar a 100: en Foco, dejar el foco en la pieza creada; decidir si «Imagen a 3D» olvida lo elegido al cerrarse; que el clic en «Crear cubo» no deje el foco en el cuerpo de la página (anterior al lote).
- **Código (86), para llegar a 100:** el consejo con las piezas tocándose sigue dando una dirección arbitraria (anterior al lote; el criterio 7 pedía no cambiarlo); avisar si el orificio no cabe en el piso del hueco o atraviesa otro material; usar en el mensaje la distancia según la inclinación; hacer obligatoria la pose de impresión al ahuecar; unificar el radio por defecto y la tolerancia del borde de la cama; probar la posición en el piso en L y la cama a medida del proyecto; extraer el bloque de drenaje de `hollowMeshDetailed`.
- **Funcional (92):** sin regresiones frente a `6dc9b10e`. Lo más importante que queda es anterior: si bajo el hueco hay una pata o un cuello macizo más angosto que el orificio, el taladro lo corta o lo elimina sin avisar (un hongo con tallo de 4 mm y radio 4 pasa de 45 a 15 mm de alto). Además: el informe de imprimibilidad visible no se invalida al cambiar la cama o el perfil, y «sepáralas» se queda corto con paredes inclinadas (deja 0,165 a 0,235 de 0,25 mm).
- **Lo que queda anotado** en `docs/ANEXO_DESPUES_DEL_24.md`, grupo «Pulir lo que existe».
- **Cruces con Foco:** el lote no toca `HollowPanel.tsx`, `PrintCheckPanel.tsx` ni los archivos reservados; `git merge-tree` con `codex/foco-08` (`74db1ff5`) en código 0.

**Comprobaciones sobre la punta final (`cf9b40ec`),** de a una y en prioridad baja: `npx vitest run --maxWorkers=6` 810 archivos y 6 130 pruebas, 1 saltada; `npm run mcp:test` 69 y 365; `npm run build` correcto. Recorridos con Vite propio en el 5212: 114 de 114 en 30,3 min (`qa27-*`, `encaje-*`, `qa20-encaje-pesado`, `qa20-ver-encaje`, `qa19-ahuecar-volumen`, `qa14-hueco-y-reparar`, `dividir-hueco`, `motor-memoria`, `placas-armado` y `flujo-principal`). No se probó el servidor MCP conectado a la app abierta.

**Agentes:**

| Agente | Modelo | Duración | Tokens | Resultado |
|---|---|---|---|---|
| `dev-motor` | Opus | 30,5 min (estimado 50, tope 90) | 128 408 | 5 commits |
| `eval-codigo` | Opus | 7,3 min (tope 30) | 188 816 | 86 |
| `eval-funcional` | Opus | 12,0 min (tope 35) | 187 377 | 92 |
| Sesión de lote | Opus 5.5 | 20:50 a 22:25 (tope 4 h) | semana de 34 % a 35 % | |

## 19-dic-2026 · Volumen de partes que se cruzan y comparten una cara, lote G de correcciones del QA de Clásico (código 86, funcional 88; unido a `main`)

Siete criterios escritos por el orquestador, sin aprobación del autor uno por uno: `docs/diseno/CORRECCIONES_QA_CLASICO.md`, lote G. Carril funcional. Rama `fix/qa-clasico-lote-g`, unida con `--no-ff`. Coordinó una sesión de lote en Opus 5.5 la noche del 19 al 20.

**Causa:** al importar un STL, dos partes con una cara exacta en común quedan con los mismos vértices y aristas de cuatro caras. La malla deja de ser «cerrada» y el cálculo de la unión se saltaba en dos puertas (el filtro de `realVolume.ts` y `mayHaveCrossingParts`), sin aviso. Ahora las partes se separan por aristas antes de comprobar el cruce (`partsByEdges.ts`, `closedParts.ts`).

| Ronda | Commit evaluado | Código | Funcional | Bloqueos |
|---|---|---|---|---|
| 1 | `a3b625bb` | 84 | 91 | ninguno |
| 2, tras la corrección, evaluadores nuevos | `1a46ee96` | 86 | 88 | ninguno |

Después de la última nota (`2d5fbb01`) solo cambiaron pruebas, un comentario y el documento de diseño: dos pruebas para dos cambios que sobrevivían en `realVolumeRequest.ts`, comprobadas rompiendo el código, y el comentario que afirmaba de más sobre el reparto por orden.

**Los 7 criterios.** 1, 2 y 3 los midió la sesión de lote con una sonda propia de 20 casos, contra un volumen por celdas calculado sin Manifold.

| # | Medición |
|---|---|
| 1 | Tres cubos con cara común: 128 000,00 mm³, también lejos del origen y con decimales. En Medir: «volumen 128.000 mm³», con la línea «sumadas por separado darían 192.000 mm³» |
| 2 | Con la unión forzada a fallar sale `failed` y con el tope forzado sale `limit`: la suma marcada como aproximada en los 8 casos con cruce. Pruebas en el motor, el store y el componente |
| 3 | Sin cara común 144 000; los dos cubos del lote 5, 1 640; tocarse por cara, arista o punto, filas de 4 y rejilla de 8: la suma, sin nota y sin pedir cálculo. Malla abierta, igual que antes |
| 4 | `measure_object` y `kura_measure_object` sin la app dan 128 000 (`realVolume.store`, `realVolumeTools`); un evaluador lo midió además con la app |
| 5 | El `test.fail` de `e2e/qa26-patron-color-medir.spec.ts` pasa como `test` |
| 6 | `splitShellUnion.perf` en verde con los mismos tiempos (2 esferas de 1,9 M, 4,3 s). Pausas con 2 M de triángulos: peor pausa 14 ms (lote 5: 16; tope 50), Worker 23,2 s (lote 5: 34,8). Medido sobre `a3b625bb` |
| 7 | Suites y build en verde (abajo); `CHANGELOG.md` al día |

- **Ronda de corrección:** un punto en común sobre 10 000 triángulos daba la suma (ahora, hasta 100 000, decide el Worker); un error pasajero de Manifold quedaba recordado; una unión mayor que la suma se tomaba por «sin cruce»; el tope contaba triángulos y no contenía el tiempo (ahora estima ms); cuatro cambios en el código que ninguna prueba detectaba; comentarios y copias de más.
- **Tope nuevo, pedido por la sesión de lote:** `censup`, de `pack_fidget_NG.3mf` (2,36 M de triángulos), ocupaba el motor 55 s solo por mirar la pieza. Con `WELDED_CHECK_LIMIT` sale «podrían cruzarse» en 1,4 s. Rige solo para mallas soldadas.
- **Funcional, ronda 2 (93):** los 9 puntos, de punta a punta en la app a 1024×768, en Clásico y en Foco.
  - El caso de flecha y Escape en «Pared mínima» revierte el texto y `aria-valuenow`, y «Validar» usa 0,8.
  - Los cuatro campos de Simplificar con teclado funcionan.
  - El cubo con Enter queda en la fila del árbol (Clásico) y en el visor (Foco).
  - Bus y MCP dan 0,05; el panel, la Ocarina −18,7 %.
  - Para llegar a 100: en Foco, dejar el foco en la pieza creada; decidir si «Imagen a 3D» olvida lo elegido al cerrarse; que el clic en «Crear cubo» no deje el foco en el cuerpo de la página (anterior al lote).
- **Código (86), para llegar a 100:** comprobar el reparto por orden contra el ángulo (puede dar un número malo sin aviso con láminas no planas intercaladas: 10 de 199 órdenes); no decir «se cruzan» cuando falla el Worker con una pieza de una parte o abierta; separar medida y costo en `closedParts.ts` y unificar el recorrido con `meshBodies.ts`.
- **Funcional (88):** 400 modelos de cajas al azar, ninguno con un número malo sin aviso (en `main`, 184). Lo que más pesa es anterior: huecos que se superponen dan un volumen mayor, mostrado como exacto (64 000 en vez de 37 000 con dos cubos ahuecados encimados; en `main`, 74 000 sin aviso si están soldados). Además, el punto en común sobre 100 000 triángulos (límite declarado).
- **Lo que queda anotado** en `docs/ANEXO_DESPUES_DEL_24.md`, grupo «Pulir lo que existe», y los límites en `docs/diseno/VOLUMEN_REAL_INSPECTOR.md`.
- **Cruces con Foco:** no toca archivos reservados; `git merge-tree` con `codex/foco-08` en código 0.

**Comprobaciones sobre `2d5fbb01`,** de a una y en prioridad baja: `npx vitest run --maxWorkers=6` 812 archivos y 6 171 pruebas, 1 saltada (una falló en la corrida por un archivo temporal de la sesión sin cabecera; borrado, las 66 de `src/__tests__` pasan); `npm run mcp:test` 69 y 366; `npm run build` correcto. Recorridos con Vite propio en el 5212: `qa26-patron-color-medir`, `volumen-real`, `ux6-medir`, `reparar-cascaras-cruzadas` y `flujo-principal`, en verde; `qa12-medir` falló 2 de 3 en la primera corrida por la carrera conocida de `aPixel` (`window.__r3f`, ya anotada en el anexo) y pasó 9 de 9 al repetirlo. `qa12-capacidad`, `reales-ui-avisos-medir` y `qa19-ahuecar-volumen` pasaron sobre `a3b625bb`. No se probó `npm run test:perf` completo.

**Agentes:**

| Agente | Modelo | Duración | Tokens | Resultado |
|---|---|---|---|---|
| `dev-motor` | Opus | 34,6 min en tres tandas (24,0, 3,2 y 7,4; tope 55 la primera) | 310 580 | 4 commits |
| `eval-codigo`, ronda 1 | Opus | 11,4 min (tope 25) | 167 576 | 84 |
| `eval-funcional`, ronda 1 | Opus | 15,5 min (tope 30) | 170 212 | 91 |
| `eval-codigo`, ronda 2 | Opus | 15,2 min (tope 20) | 169 003 | 86 |
| `eval-funcional`, ronda 2 | Opus | 9,3 min (tope 20) | 153 008 | 88 |
| Sesión de lote | Opus 5.5 | 22:25 a 00:20 (estimado 1 h 15 min, tope 2 h 30 min) | semana de 36 % a 37 % | |

## 20-dic-2026 · Entrada de Foco, tercera vuelta de evaluación (lote 6 del plan de cierre), sin corregir ni unir (código 85, funcional 91)

Codex dejó `codex/foco-08` en `74db1ff5` el 19-dic a las 20:47 (verificación de las tres esferas, identidad y borrado de modelos recientes, aislamiento de Clásico, escala reflejada en la guía de MCP). Se evaluó sobre la rama local `eval/foco-08-r3`: `main` `5ef93c5b` más el merge `--no-ff` (`5c33f983`, sin choques) y los recorridos de QA de la segunda vuelta (`5178b0c8`). No se sube ni se une a `main`; el autor decide si Foco entra. Evaluadores nuevos y a ciegas. Coordinó una sesión de lote (Opus 5.5), de 00:35 a 02:44. Informe completo: `.eval-tmp/foco-eval/INFORME_R3.md` (fuera de git).

**Bloqueos duros:** ninguno.

| Evaluador | Primera | Segunda | Tercera |
|---|---|---|---|
| `eval-codigo` | 80 | 85 | **85** |
| `eval-funcional` | 90 | 91 | **91** |

Por promesa, en la tercera: (a) cambio de diseño 94, (b) una pieza 92, (c) varias piezas 86, (d) placas 94, (e) recientes 89.

- **Código (85):** núcleo y persistencia cuidados. Lo bajan cinco definiciones de «Foco activo», las ramas de Foco en el inspector compartido y dos defectos menores. Sus dos primeros hallazgos (pruebas que solo registran y un archivo local sin `skip`) son de los recorridos `qa-foco-r2*` de nuestra QA, no de la rama de Codex; la nota no se recalculó.
- **Funcional (91):** las cinco promesas se cumplen. «Varias piezas» baja de 93 a 86 sin que Codex tocara esa parte: el evaluador nuevo encontró que el grupo ignora la unidad elegida (con pulgadas, escribir 1 mueve 1 mm) y que el aviso de pieza bloqueada no dice cuál es. «Recientes» sube de 83 a 89 porque los dos fallos de la segunda vuelta están corregidos (la misma importación ya no duplica la fila; importar en Clásico ya no tapa las copias de Foco).
- **Las 12 correcciones:** 7 corregidas, 3 a medias (ramas de Foco en lo compartido, giro de grupo solo en Z y aviso sin nombre de pieza, copia retenida y prefijos de claves) y 2 sin corregir (avance al reimportar un reciente pesado, aviso del modo forzado por `?foco=`), estas dos dejadas fuera por Codex a propósito.
- **Clásico con Foco unido:** nada roto de los lotes A, B, E y G; sus 101 recorridos `qa26-*` y `qa27-*` pasan. Un cambio menor no pedido: en una pieza con escala negativa, «Restablecer» suma un paso de Deshacer sin cambiar nada.
- **Tres esferas importadas por tandas:** bien en Clásico y en Foco, también cambiando de placa a mitad de la importación.

**Comprobaciones sobre `5178b0c8`,** de a una: `npx vitest run --maxWorkers=6` 6 285 pasan y 1 falla, causada por una sonda temporal de la sesión sin cabecera (quitada, ese archivo pasa 7 de 7; la suite completa no se repitió); `npm run mcp:test` 366; `npm run build` correcto. Recorridos con Vite propio en el 5189 y un solo proceso: 233 de 233, con `qa21-ajustes` completo. Sin probar: `test:perf`, el ejecutable de Windows (su última validación es de `3a63163e`), el tope de 256 MiB con archivos reales y un 3MF de Foco en un laminador.

**Agentes:**

| Agente | Modelo | Duración | Tokens | Resultado |
|---|---|---|---|---|
| `eval-codigo` | Opus | 6,5 min (tope 35) | 315 790 | 85 |
| `eval-funcional` | Opus | 29,1 min (tope 35) | 210 188 | 91 |
| Sesión de lote | Opus 5.5 | 129 min (estimado 105, tope 180) | semana de 38 % a 39 % | |

## 20-dic-2026 · QA de teclado y foco en Clásico a 1024 px (lote 7 del plan de cierre), sin corregir

Carril de interfaz, solo recorridos e informe. Un agente `qa` recorrió con solo teclado el diseño Clásico a 1024 × 768 sobre `main` `5ef93c5b`. Coordinó el orquestador (Fable) desde su conversación. Informe completo: `.eval-tmp/lote-7-qa3/INFORME.md` (fuera de git). Recorridos nuevos en `main`: `e2e/qa28-teclado-orden.spec.ts`, `qa28-teclado-paneles.spec.ts`, `qa28-teclado-menus.spec.ts`, `qa28-teclado-herramientas.spec.ts` y `qa28-helpers.ts`.

**Bloqueos y fallos mayores:** ninguno. **Cuatro defectos menores confirmados**, cada uno como `test.fail`, y uno sin confirmar:

- **QA28-1:** en Ahuecar, Dividir, Comprobar imprimibilidad, Patrón y Proyectar texto, con el foco en un campo numérico el primer Escape revierte el valor y deja el foco en el cuerpo de la página; el segundo cierra el panel.
- **QA28-2:** en la escena vacía, Enter en «Crear cubo de ejemplo» deja el foco en el cuerpo de la página.
- **QA28-3:** el botón «Colapsar inspector derecho» tapa el centro del separador «Ancho del panel».
- **QA28-4:** en Simplificar, con el foco en «Arista objetivo (mm)», Escape no hace nada.
- **QA28-5, sin confirmar:** al QA, Escape no le cerró el Historial con varias acciones tras cambiar de idioma; al repetir, el caso pasó las dos veces. Queda como `fixme` hasta aislar la condición.

**Lo que sí funciona:** orden de Tab con saltos primero y sin trampas, foco visible medible, barra de herramientas como una sola parada; ocho paneles se abren y operan con teclado y caben a 1024 px; menús de la barra con Enter, Espacio, flechas y Escape; Exportar, Ajustes, Acerca de y puente MCP retienen el foco y lo devuelven.

**Sin cubrir:** colocar una medida en Medir y ejecutar el corte de Cortar por teclado; los botones Aplicar solo se alcanzan, no se pulsan; en Proyectar texto los campos numéricos no tienen nombre accesible (visto una vez, sin prueba); el indicador de foco del árbol de escena.

**Comprobación del orquestador:** los cuatro archivos dos veces seguidas con Vite propio en el 5189 y un solo proceso: mismo resultado las dos (83 pasan; el caso de Historial pasó cuando se esperaba que fallara y cortó los 11 de diálogos). Tras dejarlo como `fixme`, el archivo de menús da 24 de 24 y 1 saltado. Reglas del repositorio: 66 de 66.

| Agente | Modelo | Duración | Tokens | Resultado |
|---|---|---|---|---|
| `qa` | Sonnet | 95,6 min (estimado 35, tope 70: lo pasó por las corridas lentas de paneles) | 239 188 | 4 defectos menores, 1 sin confirmar |

## 20-dic-2026 · Foco unido a `main` como opción

**Decisión del autor** («Sí, como opción»). Se unió `codex/foco-08` `74db1ff5`, el mismo commit de la tercera vuelta (código 85, funcional 91, sin bloqueos), sobre `main` `c1d60e8e`, sin cambios al código de Codex y sin evaluación nueva: entre la tercera vuelta y la unión `main` solo sumó documentos y los recorridos `e2e/qa28-*`.

**Comprobación del orquestador sobre la unión** (copia de trabajo propia, `npm ci` propio, carga reducida): `npm test` 6 286 pasan y 2 saltadas (826 archivos); `npm run mcp:test` 366; `npm run build` bien; recorridos `e2e/foco-*`, `e2e/qa-foco-clasico.spec.ts` y los cuatro `e2e/qa28-*` con Vite propio en el 5189 y un solo proceso: 116 pasan y 1 saltado (el `fixme` de Historial). Los `test.fail` de teclado siguen fallando como se espera con Foco unido: los defectos de Clásico no cambian.

**Sin probar:** el ejecutable de Windows con Foco, el tope de 256 MiB de modelos recientes con archivos reales y un 3MF de Foco en un laminador. Sin agentes: lo hizo el orquestador (Fable).

## 20-dic-2026 · Teclado en Clásico y dos valores iniciales, lote H de correcciones del QA de Clásico (código 86, funcional 93; unido a `main`)

Criterios 1 a 9 de `docs/diseno/CORRECCIONES_QA_CLASICO.md`, lote H, aprobados por el autor el 20-dic. Carril de interfaz. Rama `fix/lote-h-teclado-clasico`, desde `main` `701132ec`. La coordinó una sesión de lote en Opus 5.5 con esfuerzo alto: de 16:35 a 19:30 llegó a su tope de 3 h con la ronda 1 evaluada y se detuvo sin unir. El orquestador le dio una ronda 2 (estimado 45 min, tope 90) de 19:24 a 20:30, y se unió con `--no-ff`.

| Ronda | Commit evaluado | Código | Funcional | Bloqueos |
|---|---|---|---|---|
| 1 | `cffc95c5` (código) y `c538bfe4` (funcional) | 86 | 82 | ninguno |
| 2, funcional con evaluador nuevo | `b0483761` | 86 (vale el de la ronda 1: en la ronda 2 solo cambiaron documentos) | 93 | ninguno |

- **Funcional (82):**
  - Escape de dos tiempos en 6 paneles y 17 campos: el foco nunca cae al cuerpo de la página.
  - Valen además el cubo con Enter, el separador, el Historial y el Cortador desde imagen.
  - **Defecto:** en «Pared mínima» (Comprobar imprimibilidad, un campo `commitOnBlur`), si se cambia el valor con ↑ y luego se pulsa Escape, el campo muestra el valor anterior pero se queda con el cambiado.
    - Corregido después de la nota (`PrecisionNumberInput`, con una prueba), sin reevaluar.
  - **Discrepancia en Simplificar, resuelta:** el evaluador midió sin reducción a 0,05 mm Fénix, Frieren y Tinker. La sesión había medido −27,8 % en Fénix y −22,8 % en Frieren (Tinker no reduce en las dos mediciones).
    - El panel de la app dio lo mismo que la sesión: Ocarina −18,7 %, Fénix −27,8 % y Frieren −22,8 %. Sonda: `.eval-tmp/lote-h/panel-tol/`.
    - El evaluador leía el STL con un lector propio que suelda por coordenada exacta, y esa malla es otra.
    - El valor se mantiene; el origen de cada número quedó en `DECISIONES.md`.
  - Quedaron sin cubrir en navegador los campos de tolerancia y cantidad de Simplificar, y el cubo con Enter en Foco. La sesión lo comprobó en Foco con una sonda: el foco va al visor.
- **Funcional, ronda 2 (93):** los 9 puntos, de punta a punta en la app a 1024×768, en Clásico y en Foco.
  - El caso de flecha y Escape en «Pared mínima» revierte el texto y `aria-valuenow`, y «Validar» usa 0,8.
  - Los cuatro campos de Simplificar con teclado funcionan.
  - El cubo con Enter queda en la fila del árbol (Clásico) y en el visor (Foco).
  - Bus y MCP dan 0,05; el panel, la Ocarina −18,7 %.
  - Para llegar a 100: en Foco, dejar el foco en la pieza creada; decidir si «Imagen a 3D» olvida lo elegido al cerrarse; que el clic en «Crear cubo» no deje el foco en el cuerpo de la página (anterior al lote).
- **Código (86), para llegar a 100:**
  - La aserción del e2e de paneles seguía a `input:focus`. Corregido antes de la nota funcional: ahora sigue al mismo campo.
  - Los valores de la litofanía y el relieve siguen fuera de `OPERATION_DEFAULTS`.
  - Al tooltip le falta distinguir un control que conserva el foco.
  - Falta una prueba de «el valor propio no cuenta como elegido».
  - Lo menor quedó en `docs/ANEXO_DESPUES_DEL_24.md`.
- **Comprobaciones:**
  - Sobre `cffc95c5`: `npm test` con `--maxWorkers=4`: 829 archivos y 6 301 pruebas en verde (2 saltadas). `npm run mcp:test`: 366. `npm run build` bien.
  - Los cuatro `e2e/qa28-*`, dos veces seguidas: 90 de 90 en las dos.
  - `e2e/foco-*`, `qa-foco-clasico`, `qa25b`/`qa25h-simplificar`, `qa26-dividir`, `qa26-formas`, `qa26-patron-color-medir`, `qa27-dividir-avanzado`, `qa27-herramientas` y `qa27-preparar-malla`, todos en verde.
  - Sobre `c538bfe4`: `qa28-paneles` 42 de 42.
  - Sobre `b0483761`, el commit unido:
    - `npm test` con `--maxWorkers=4`: 6 302 pruebas en verde (2 saltadas).
    - `npm run mcp:test`: 366. `npm run build`: bien.
    - Una corrida de los cuatro `qa28-*`, `qa27-preparar-malla` (Comprobar imprimibilidad y Simplificar), `qa25b`/`qa25h-simplificar`, `qa-simplificar-usabilidad` y `simplificar-tope-volumen`: 131 de 131.

| Agente | Modelo | Duración | Tokens | Resultado |
|---|---|---|---|---|
| `dev-ui` | Sonnet | 37,9 min | 196 879 | 6 commits (criterios 1 a 8) |
| `eval-codigo`, ronda 1 | Opus | 4,9 min (tope 30) | 135 193 | 86 |
| `eval-funcional`, ronda 1 | Opus | 43,5 min (tope 40; esperó 20 min a que se liberara el equipo) | 193 249 | 82 |
| `eval-funcional`, ronda 2 | Opus | 44,1 min (tope 45; esperó unos 30 min a que se liberara el equipo) | 180 012 | 93 |
| Sesión de lote | Opus 5.5 | 16:35 a 19:30 (estimado 90 min, tope 3 h) y ronda 2 de 19:24 a 20:30 (estimado 45 min, tope 90) | | criterio 9, arreglo de `commitOnBlur` y sonda del panel, hechos por la sesión |

## 20-dic-2026 · OBJ con Z arriba, clavija cuadrada y porcentaje de la segmentación, lote I de correcciones del QA de Clásico (código 85, funcional 88; unido a `main`)

Criterios 1 a 8 de `docs/diseno/CORRECCIONES_QA_CLASICO.md`, lote I, aprobados por el autor el 20-dic (consultas 47 y 48 y la tercera duda del QA). Carril funcional. Rama `fix/lote-i-obj-clavija-segmentacion`, desde `main` `ae0e8f1d`. La coordinó una sesión de lote en Opus 5.5 con esfuerzo alto, de 20:22 a 22:05 (estimado 2 h, tope 3 h).

| Ronda | Commit evaluado | Código | Funcional | Bloqueos |
|---|---|---|---|---|
| 1 | `8d9bb357` | 86 | 92 | ninguno |
| 2, evaluadores nuevos, solo la segmentación | `9208be19` | 85 | 88 | ninguno |

- **Funcional, ronda 1 (92):** los seis puntos medidos con el propio producto (importadores y exportadores de Kurra, corte, Dividir, detección, bus y MCP sin app).
  - **OBJ:** caja del OBJ igual a la del STL de la misma escena (diferencia máxima 3,5e-6 mm), `vn` convertidas, ida y vuelta con 3 piezas, volúmenes y colores iguales y posición conservada con «original». Los OBJ `Y-up` de `main`, sin cabecera, de Blender y con la cabecera en la segunda línea se leen bit a bit como en `main`.
  - **Clavija:** distancia mínima entre macho y hembra 0,2000 / 0,3000 / 0,5000 para 0,2 / 0,3 / 0,5 mm (antes 0,169 / 0,254 / 0,424), sin solape y con las mitades cerradas. La cilíndrica, la cola de milano y el macho de la clavija, idénticos a `main`.
  - **Segmentación:** dos cubos de 20 y 10 mm, 88,89 / 11,11 en el motor, el bus y MCP; igual tras subdividir. Pidió para llegar a 100 que una cavidad cerrada no cuente como material (salía 80 / 10 / 10 en vez de 87,5 / 12,5).
- **Código, ronda 1 (86):** OBJ 92 y clavija 90, bien probados. Segmentación 78: el valor absoluto del volumen contaba como material la cáscara de una cavidad interior (sonda: caja de 20 con hueco de 18 daba 57,84 / 42,16), una prueba envuelta en un `if` podía no comprobar nada y un comentario de tipo quedó corrido. Todo se corrigió en la ronda 1 (`9208be19`), junto con la prueba de la distribución de clavijas, BOM y CRLF en el OBJ y la liberación de los sólidos de prueba.
- **Funcional, ronda 2 (88):** cavidades descontadas en 11 casos reales (cavidades múltiples y anidadas, Vaciar del producto, toro con esfera hueca en su agujero, pared de 0,1 mm), por área si alguna parte es abierta, suma 100,000, sin cambios tras subdividir y tras el Refinar del producto, cifras idénticas en el bus y en MCP, y el resto de la detección (regiones, nombres, colores, colorear y separar) igual a `main` en 26 mallas. Para llegar a 100: una pieza hueca que la detección parte en varias regiones pasa a área y la pared de la cavidad cuenta (regla del diseño); un cuerpo con todas las normales invertidas cae a área; `minRegionPercent` sigue en triángulos; el panel no muestra la base; detectar tarda un 30 % más en mallas grandes.
- **Código, ronda 2 (85):** módulo chico y puro, misma función en la app y en MCP, pruebas que fallarían si se vuelve a contar triángulos. Para llegar a 100: una región con un triángulo invertido sale por volumen con cifra equivocada y sin aviso; ninguna prueba hace que el rayo de paridad decida; bordes y tolerancias absolutas en el rayo; faltan pruebas de las vueltas a área y del camino del bus; un comentario dice «suman 100» sin la excepción de área 0. Lo que no se corrigió quedó en `docs/ANEXO_DESPUES_DEL_24.md`.
- **Comprobaciones:**
  - Sobre `8d9bb357`: `npm test` con `--maxWorkers=4`: 832 archivos y 6 327 pruebas en verde (2 saltadas). `npm run mcp:test` y `npm run build`: bien.
  - Sobre `9208be19`, servidor propio en 5189 y `--workers=1`: `qa26-importar-exportar`, `import-export` (se salta, faltan sus fixtures, como antes), `qa25e-exportar-placas`, `qa26-dividir` (con la clavija que era `test.fail`), `instrucciones-armado`, `qa27-dividir-avanzado`, `corte-mitad`, `dividir-partes`, `ux7-dividir` y `qa27-preparar-malla` (88,89 / 11,11 en el panel): 85 de 86 en verde, 1 saltada. Los siete `e2e/foco-*` y `qa-foco-clasico`: 22 de 22.
  - Sobre `9208be19`, el commit unido: `npm test` con `--maxWorkers=4`: 832 archivos y 6 335 pruebas en verde (2 saltadas). `npm run mcp:test`: 70 archivos y 367 pruebas. `npm run build`: bien.
- **Muestra para el laminador:** `.eval-tmp/lote-i/muestra-z-arriba.obj` (con su `.mtl`) y `muestra-z-arriba.stl`, la misma pieza (base 40×5×20 con una torre); las dos cajas son x −20..20, y −10..10, z 0..35.

| Agente | Modelo | Duración | Tokens | Resultado |
|---|---|---|---|---|
| `dev-motor`, primer intento | Opus | 2,1 min | 107 181 | sin cambios: no podía escribir en la copia hecha a mano con `git worktree add` (el harness la toma como de otra sesión); se relanzó con copia propia |
| `dev-motor` | Opus | 16,3 min (tope 120) | 201 528 | 3 commits (OBJ, clavija, segmentación) |
| `dev-motor`, ronda 1 | Opus | 5,6 min (tope 60) | 227 472 | 1 commit (cavidades y pruebas) |
| `eval-codigo`, ronda 1 | Opus | 3,7 min (tope 30) | 117 065 | 86 |
| `eval-funcional`, ronda 1 | Opus | 8,5 min (tope 40) | 162 035 | 92 |
| `eval-codigo`, ronda 2 | Opus | 3,5 min (tope 30) | 109 199 | 85 |
| `eval-funcional`, ronda 2 | Opus | 6,9 min (tope 40) | 140 136 | 88 |
| Sesión de lote | Opus 5.5 | 20:22 a 22:05 (estimado 2 h, tope 3 h) | | análisis de impacto, documentos (`docs/MCP.md`, guía de exportar), recorridos y registros |

## 21-dic-2026 · Evaluación global de usabilidad (lote 7 del plan de cierre), solo evaluación, sin corregir

Cierre de versión según «Dos carriles»: `eval-usabilidad` con dos evaluadores sobre la misma versión, `main` `3a343697` (código de `f8c6510c`). Siete alcances, dos evaluadores Opus independientes y a ciegas por alcance (A y B), lanzados de a pareja; nunca más de dos a la vez. Cada uno con un solo Chromium sin ventana, a 1024×768 y 1440×900, claro y oscuro, en español, contra un servidor compartido en 5189 (reiniciado antes de las parejas 4 y 7). La coordinó una sesión en Opus 5.5 con esfuerzo alto, de 00:30 a 04:15 (estimado 3 h, tope 5 h), aprobada por el autor la noche del 21-dic. Informes completos en `.eval-tmp/eval-global/alcance-<n>-<a|b>.md` (fuera de git). Hallazgos ordenados para decidir en [diseno/CORRECCIONES_EVAL_GLOBAL.md](diseno/CORRECCIONES_EVAL_GLOBAL.md), **propuesta sin aprobar por el autor**.

**Bloqueos duros: ninguno confirmado.** Ningún evaluador perdió datos y todos los recorridos principales se completaron, salvo operaciones que no terminaron en más de 2 minutos sin progreso, que quedan como casi bloqueos por medir en un navegador con ventana (el sin ventana dibuja por software):
- **Ahuecar en mallas medianas** (4A, 7B): `obj_1_tinker.obj.stl` (183 k triángulos, pared 2 mm) seguía a los 153 s; `Spiral+Phoenix+12cm+STL.stl` (253 k) seguía a los 124 s, en el recorrido principal de Foco. Barra sin avance ni estimación, solo Cancelar. En el cubo, 1,9 s.
- **Detectar sub-partes** (4B): `obj_1_tinker.obj.stl`, a los 190 s seguía sin progreso; cancelado.
- **Convertir en placas tras importar `llaveros.3mf`** (6A, 6B): 95 piezas y 2,5 M de triángulos; el botón no respondió en 8 s y las capturas pasaron de 30 s.
- **Otras esperas largas con poca señal de avance:** Dividir de 104 s a 3 min (5A, 5B, 7A) y Reparar 71 s con la interfaz trabada en el lote de 95 piezas (4B). 4B vio terminar Ahuecar en Phoenix en unos 16 s con drenaje: hay que medir con y sin drenaje. Todo en G-01 a G-07 del documento de correcciones.

| Alcance | A | B |
|---|---|---|
| 1. Importar, exportar y proyecto | 82 | 84 |
| 2. Formas y generadores | 76 | 77 |
| 3. Roscas, asistentes y agregados | 82 | 81 |
| 4. Editar la malla y color | 77 | 74 |
| 5. Dividir y preparar para imprimir | 73 | 74 |
| 6. Placas e interfaz Clásica | 81 | 81 |
| 7. Disposición Foco (opcional) | 83 | 74 |

Por funcionalidad (A / B; NE = no evaluable):

| Alcance | Funcionalidad | A | B |
|---|---|---|---|
| 1 | Importar | 84 | 84 |
| 1 | Aviso de unidades dudosas | 78 | 80 |
| 1 | Exportar | 85 | 82 |
| 1 | 3MF para el laminador | 80 | 82 |
| 1 | Guardar y abrir `.kura` | 80 | 83 |
| 1 | Autoguardado y recuperación | 82 | 88 |
| 1 | Datos del proyecto | 84 | 84 |
| 1 | Deshacer e historial | 85 | 86 |
| 2 | Primitivas y texto 3D | 80 | 80 |
| 2 | Booleanas y negativos | 74 | 86 |
| 2 | Texto y SVG sobre una superficie | 68 | 68 |
| 2 | Litofanías y cortadores desde imagen | 72 | 64 |
| 2 | Moldes | 79 | 82 |
| 2 | Medir | 77 | 82 |
| 2 | Volumen real de partes que se cruzan | 82 | 80 |
| 3 | Roscas ISO | 80 | 80 |
| 3 | Pareja que enrosca | 76 | 77 |
| 3 | Recipiente con tapa roscada | 84 | 86 |
| 3 | Acople de tubería | 82 | 83 |
| 3 | Asistentes | 83 | 85 |
| 3 | Agregados | 87 | 83 |
| 3 | Colocar agregados sin ratón | 84 | 74 |
| 4 | Ahuecado | 70 | 72 |
| 4 | Suavizar | 86 | 75 |
| 4 | Simplificar | 85 | 88 |
| 4 | Reparar malla | 72 | 70 |
| 4 | Alinear y distribuir | 68 | 66 |
| 4 | Patrón | 86 | 80 |
| 4 | Segmentación estructural | 60 | 48 |
| 4 | Pintura 3D por caras | 82 | 77 |
| 4 | Separar por colores | 84 | 80 |
| 4 | Paleta de colores | 80 | 72 |
| 5 | Dividir para imprimir | 77 | 74 |
| 5 | Cortes por las partes de la figura | 58 | NE |
| 5 | Instrucciones de armado | 82 | 75 |
| 5 | Corte por plano con conectores | 79 | 76 |
| 5 | Uniones con imanes | 82 | 70 |
| 5 | Comprobar encaje | 82 | 68 |
| 5 | Orientar para imprimir | 70 | 78 |
| 5 | Análisis de imprimibilidad | 60 | 72 |
| 5 | Ajustar a la impresora | 83 | 80 |
| 6 | Placas | 80 | 84 |
| 6 | Barra flotante y arrastrar para mover | 80 (arrastrar NE) | 82 |
| 6 | Grupos y panel Escena | 82 | 85 |
| 6 | Campos con expresiones | 80 | 80 |
| 6 | Teclado y paleta de comandos | 83 | 78 |
| 6 | Idiomas, temas y modo compacto | 84 | 80 |
| 6 | Módulos | 80 | 78 |
| 6 | Vista de corte | 84 | 82 |
| 7 | Activar Foco desde Clásico | 78 | 80 |
| 7 | Recorrido principal en Foco | 82 | 68 |
| 7 | Paneles y menús de Foco | 77 | 74 |
| 7 | Teclado y foco en Foco | 84 | 72 |
| 7 | Volver a Clásico sin perder nada | 92 | 88 |

- **Con 85 o más en los dos:** solo Deshacer e historial (85 / 86), Simplificar (85 / 88) y Volver a Clásico (92 / 88). El resto queda bajo 85 en al menos uno.
- **Diferencias de más de 10 puntos entre A y B:** Booleanas (74 / 86), Suavizar (86 / 75), Segmentación (60 / 48), Uniones con imanes (82 / 70), Comprobar encaje (82 / 68), Imprimibilidad (60 / 72), Recorrido principal en Foco (82 / 68) y Teclado en Foco (84 / 72). El porqué de cada una está en el documento de correcciones; no se lanzó un tercer evaluador.
- **Lo que se repite en casi todos los alcances:** el foco se escapa de los diálogos o cae en BODY al cerrarlos; avisos que tapan diálogos y paneles; esperas largas sin progreso legible; textos y nombres que no cuadran entre paneles; decimales con punto y fechas en tres formatos; capas que se tapan a 1024 px.
- **Sin evaluar o parcial:** cortes por las partes de la figura en 5B (es un módulo experimental apagado por defecto, y la guía no lo dice); arrastrar para mover con ratón (6A); la restauración con «Recuperar» y el tema oscuro en 1A; la apertura en un laminador real; el selector nativo de guardar (sin ventana se cancela solo y se probó la vía de descarga). Detalle por alcance en el documento de correcciones.

| Agente | Modelo | Duración | Tokens | Resultado |
|---|---|---|---|---|
| `eval-usabilidad` 1A | Opus | 32 min  00:36 a 01:11 (tope 35) | 170 868 | global 82; 60 herramientas |
| `eval-usabilidad` 1B | Opus | 22 min  00:36 a 01:02 (tope 35) | 170 217 | global 84; 49 herramientas |
| `eval-usabilidad` 2A | Opus | 19 min  01:10 a 01:28 (tope 35) | 201 858 | global 76; 107 herramientas |
| `eval-usabilidad` 2B | Opus | 23 min  01:10 a 01:33 (tope 35) | 164 449 | global 77; 57 herramientas |
| `eval-usabilidad` 3A | Opus | 21 min  01:33 a 01:54 (tope 35) | 148 038 | global 82; 43 herramientas |
| `eval-usabilidad` 3B | Opus | 18 min  01:33 a 01:51 (tope 35) | 158 188 | global 81; 45 herramientas |
| `eval-usabilidad` 4A | Opus | 25 min  01:58 a 02:23 (tope 35) | 147 765 | global 77; 43 herramientas |
| `eval-usabilidad` 4B | Opus | 30 min  01:58 a 02:28 (tope 35) | 210 936 | global 74; 121 herramientas |
| `eval-usabilidad` 5A | Opus | 26 min  02:25 a 02:53 (tope 35) | 152 833 | global 73; 52 herramientas |
| `eval-usabilidad` 5B | Opus | 27 min  02:25 a 02:52 (tope 35) | 155 519 | global 74; 43 herramientas |
| `eval-usabilidad` 6A | Opus | 26 min  02:53 a 03:19 (tope 35) | 171 363 | global 81; 44 herramientas |
| `eval-usabilidad` 6B | Opus | 27 min  02:53 a 03:20 (tope 35) | 171 016 | global 81; 44 herramientas |
| `eval-usabilidad` 7A | Opus | 32 min  03:21 a 03:53 (tope 35) | 181 202 | global 83; 85 herramientas |
| `eval-usabilidad` 7B | Opus | 21 min  03:21 a 03:43 (tope 35) | 159 668 | global 74; 42 herramientas |
| `general-purpose`, consolidación de hallazgos | Opus | 9 min (tope 35) | 244 996 | `docs/diseno/CORRECCIONES_EVAL_GLOBAL.md` |
| Sesión coordinadora | Opus 5.5 | 00:30 a 04:15 (estimado 3 h, tope 5 h) | unos 270 000 de contexto | 14 informes guardados, un servidor, registros; cuota semanal de 46 % a 50 % |
| `qa`, medición con ventana de G-01 a G-05 | Sonnet | 26 min  04:05 a 04:31 (estimado 30, tope 60) | 132 850 | lanzado por el orquestador (Fable); `.eval-tmp/eval-global/medicion/resultado.md` |

**Medición con ventana (04:05 a 04:31).** Los evaluadores corrieron en Chromium sin ventana, que dibuja por software. El orquestador hizo repetir los cinco casi bloqueos (G-01 a G-05) en un Chromium con ventana y GPU real: ninguno se confirma. Ahuecar termina en 4,5 a 26 s, Dividir en 2 a 7 s, Reparar en 3 s, Convertir en placas en 0,6 s y Detectar sub-partes en 54 s, sin trabar la interfaz. Queda en pie la falta de porcentaje o tiempo estimado en esas barras. Las notas de Ahuecado, Reparar, Dividir, Segmentación, Placas y del recorrido en Foco de 7B quedaron castigadas por esa espera; se dejan como llegaron. Tabla en `docs/diseno/CORRECCIONES_EVAL_GLOBAL.md`, sección 2.

## 21-dic-2026 · Foco 18: Recientes sin copia extra al importar en escritorio (tanda de Codex; código 86, funcional 90; unido a `main`)

Regla 4 de [Coexistencia de Clásico y Foco](diseno/COEXISTENCIA_CLASICO_FOCO.md). Rama `codex/foco-18-memoria` (`0925ba45`, sin tocar) integrada en la rama local `integra/foco-18` sobre `main` `b754bcf6`, en una copia de trabajo propia con `npm ci` propio. Toca `src/store/recentModelImports.ts`, `src/store/slices/ioSlice.ts`, la prueba nueva `src/store/recentModelNativeCapture.test.ts` y `e2e/foco-reinicio.spec.ts`. Promete: en escritorio, con Foco y Recientes desactivado, importar no copia los bytes del modelo (hasta 256 MiB por lote) antes de pasarlos al Worker; con Recientes activado se guarda como antes; si el puente nativo falla o no responde en 2 s se importa sin archivar; cancelar durante la consulta corta la espera. La coordinó una sesión en Opus 5.5 con esfuerzo alto, de 11:53 a 12:45 (estimado 1 h, tope 2 h), sin rondas de corrección.

**Revisión propia del diff.** En Clásico no se crea la captura (`snapshots` sigue indefinido) y el `throwIfAborted()` nuevo, que corre también ahí, no cambia nada: `cancellable()` de `modelImportBatch.ts` ya rechaza al abortar y el lote termina como cancelado, antes de `pushHistory`. En la web la decisión sigue siendo la preferencia local, con la misma semántica. No cambian el formato `.kura`, el esquema de almacenamiento de Recientes ni sus topes.

**Suites sobre la rama integrada:** `npm test` (`--maxWorkers=4`) 834 archivos, 6 343 pruebas en verde y 1 saltada; `npm run mcp:test` 70 archivos, 367 pruebas; `npm run build` en verde, con el control de 22 archivos de distribución. **Recorridos** con `--workers=1` contra un servidor propio en 5189: `e2e/foco-*` (7 archivos), `qa-foco-clasico`, `import-export`, `import-fluida` y `qa26-importar-exportar`: 33 pasaron y 1 se saltó (`import-export.spec.ts`, porque sus fixtures `.eval-tmp/qa-interfaz/fx` tampoco existen en el directorio principal; no es de esta tanda). Al unir, `main` se había movido a `d0ba3afa` (solo `docs/mensajes/` y cuatro líneas de la coexistencia); se puso la rama al día y, como el código era idéntico al probado, se repitieron solo las pruebas que leen el repositorio (`src/__tests__`, 11 archivos y 66 pruebas, en verde) en vez de las suites completas.

| Evaluador | Nota | Motivo |
|---|---|---|
| `eval-codigo` | 86 | Lógica asíncrona correcta: la consulta resuelve una sola vez y nunca rechaza, se limpian el temporizador y el aviso de cancelación, una respuesta tardía no tiene efecto, Clásico y la web quedan igual. La prueba nueva cubre los seis casos y fallaría sin el tope, la segunda consulta o la cancelación. Resta: un puente lento (más de 2 s) vacía la lista visible; no hay prueba de store de `importModelFiles` con Foco; falta el caso «sí inicial tardío»; el `2_000` sin nombre; el ajuste de `e2e/foco-reinicio` esquiva el ayudante `abrir()` en vez de corregirlo |
| `eval-funcional` | 90 | Las seis promesas se cumplen sobre el store real con Manifold y el puente simulado en su capa más baja (`__TAURI_INTERNALS__.invoke`), 12/12 casos de diagnóstico: apagado, 0 copias (también con un STL de 12,9 MB); encendido, una copia del tamaño exacto; puente colgado, importa en 2 s sin copia; «sí» a los 2,3 s, no guarda; apagado a mitad, no publica; cancelar durante la consulta deja escena y Deshacer iguales; Clásico y web sin cambios. `foco-reinicio` 5/5 y `foco-recientes` 5/5. Resta: el vaciado de la lista visible con un puente lento, lo propiamente nativo y la espera de hasta 2 s |

**Bloqueos duros: ninguno.** Hallazgo de los dos evaluadores, sin pérdida de datos: si el puente nativo tarda más de 2 s, `rememberModelImports` deja la lista visible de Recientes vacía y en estado `unavailable` durante la sesión, aunque las copias sigan guardadas en el disco; antes eso solo pasaba con un error del puente. Va como pedido a Codex.

**No evaluable aquí** (sin ejecutable de Windows): el puente real de Tauri y su latencia, la transferencia real del búfer al Worker en la webview, el ahorro real de memoria con lotes de 256 MiB y el ajuste nativo de Recientes desde la interfaz de escritorio.

Unido a `main` en `5930b2eb` (sobre `d0ba3afa`) y subido. La rama `integra/foco-18` y la copia de trabajo se borraron; `codex/foco-18-memoria` y su worktree quedan intactos.

| Agente | Modelo | Duración | Tokens | Resultado |
|---|---|---|---|---|
| `eval-codigo` | Opus | 3 min  12:26 a 12:28 (tope 30) | 104 031 | 86; 17 herramientas |
| `eval-funcional` | Opus | 14 min  12:26 a 12:39 (tope 30) | 123 177 | 90; 35 herramientas |
| Sesión de la tanda | Opus 5.5, esfuerzo alto | 11:53 a 12:45 (estimado 1 h, tope 2 h) | unos 165 000 de contexto | revisión, suites, recorridos, unión y registros; cuota semanal de 50 % a 51 % |

## 22-dic-2026 · Lote M: avisos, contraste y textos parejos, más F-02 de Foco (código 80, funcional 72 tras 2 rondas; **unido por excepción** el 22-dic)

Criterios 1 a 7 del «Lote M» de [Correcciones de usabilidad](diseno/CORRECCIONES_USABILIDAD_LOTES.md) y las cinco entradas F-02 de paleta y Atajos, carril de interfaz sobre código compartido. Rama `fix/lote-m-avisos-textos` (`7e373bbc`, sobre `main` `95709291`), que no llegó a 85 en `eval-codigo` tras las dos rondas de corrección (regla 6; no hay tercera ronda) y se unió después por excepción del autor (ver «Unión de los lotes J y M»). La tabla de nombres del criterio 7 quedó en el documento de diseño de la rama.

**Suites de la rama final:** `npx tsc -b` limpio; `npm test` (`--maxWorkers=4`) 848 archivos, 6 433 pruebas en verde (la única falla de la corrida, una tecla «Shift+N» → «Mayús+N» por el cruce de dos tandas, se corrigió en `7e373bbc`); `npm run mcp:test` 367; `npm run build` en verde. Recorridos con `--workers=1` (QA y ronda 2): `qa29-avisos-textos` y `qa22-ajustes` 66/66, `avisos-visor` 10/10; en la primera pasada del QA `qa28-teclado-*`, `qa-foco-clasico` y `foco-*` pasaron (140 de 141, la falla era `qa22` 10b, corregida). Sin volver a correr tras la ronda 2: `qa28-*`, `foco-*`, `qa-foco-clasico`, y `centro-mensajes` y `qa25-centro-mensajes`, actualizados a la regla de dos avisos a la vista sin correrlos.

| Evaluador | Ronda | Nota | Motivo |
|---|---|---|---|
| `eval-codigo` | 0 | 74 | «Deshacer» automático por una ventana de 250 ms; el resumen del aviso en el store rompía el veto de avisos cerrados; pruebas de contraste que no calculaban contraste; nombres por lote |
| `eval-codigo` | 1 | 80 | «Deshacer» atado al último paso y no al de la operación (Centrar en la cama deshacía otra cosa); origen de la selección por heurística en el `set`; aviso insertado a mano en el diálogo; esperas fijas en e2e |
| `eval-funcional` | 1 | 72 | Un aviso de advertencia que no caduca tapaba el panel de Vista de corte y ocultaba los avisos de resultado siguientes; barra de booleanas tapada por la columna Herramientas en Clásico a 1024 px; sin «Deshacer» en Duplicar e Importar; la paleta no respetaba el apagado del menú. Cumplían: «Ver detalle», «Deshecho/Rehecho», contraste (5,46 a 7,64:1), formatos de número y fecha, F8 ida y vuelta |
| `eval-codigo` | 2 | 80 | `jumpToHistory` sin `selectionByUser`; el comentario del invariante de selección no coincide con el código; «Deshacer» de Recalcular revierte solo la última pieza; paso «del turno» con `setTimeout(0)`; la paleta reconoce acciones por rótulo traducido; Suavizar detecta el deshacer por `past.length`; motivos de apagado solo en `title` en dos diálogos |

Tras la ronda 2 no se repitió `eval-funcional`: el código ya no podía llegar a 85 y la rama quedaba sin unir de todos modos. **Bloqueos duros: ninguno.**

| Agente | Modelo | Duración | Tokens | Resultado |
|---|---|---|---|---|
| `dev-ui` tanda a (avisos, criterios 1, 2, 5) | Sonnet | 19 min + 14 min (00:48 a 01:22) | 240 244 | dos entregas; capturas en `.eval-tmp/lote-m/dev-a/` |
| `dev-ui` tanda b (criterios 3, 4, 6, 7) | Sonnet | 32 min (01:24 a 01:56) | 290 322 | cuatro commits |
| `dev-ui` F-02 | Sonnet | 20 min (01:24 a 01:44) | 147 017 | cinco entradas; chocó con la prueba de paridad de Foco |
| `qa` | Sonnet | 84 min (02:12 a 03:35, tope 80) | 168 755 | `qa29-avisos-textos` (37 pruebas); rechazó con 3 fallos y 2 textos |
| `eval-codigo` (0) | Opus | 3 min | 139 587 | 74 |
| `dev-motor` ronda 1 | Opus | 37 min (02:16 a 02:56) | 308 042 | 8 puntos |
| `dev-ui` ronda 1b (fallos del QA) | Sonnet | 55 min (03:37 a 04:30, tope 45) | 203 596 | 5 fallos; cortado por tope |
| `eval-codigo` (1) | Opus | 4 min | 186 493 | 80 |
| `eval-funcional` (1) | Opus | 16 min (04:26 a 04:42) | 186 718 | 72 |
| `dev-motor` ronda 2a (avisos, deshacer, selección) | Opus | 40 min (04:46 a 05:26) | 250 513 | 7 puntos |
| `dev-ui` ronda 2b (visor, paleta, textos, e2e) | Sonnet | 64 min (04:46 a 05:48, tope 60) | 175 236 | 6 puntos |
| `eval-codigo` (2) | Opus | 4 min | 170 404 | 80 |
| Sesión del lote | Opus 5.5, esfuerzo alto | 00:47 a 06:20 (estimado 3 h, tope 4 h; pasado por la ronda 2, ver abajo) | unos 320 000 de contexto | cuota semanal de 58 % a 60 % |

La ronda 2 pasado el tope de 4 h fue decisión del orquestador (tope nuevo a las 06:20, corte de cuota de 62 %). El texto neutro de F-02 también.

## 21 y 22-dic-2026 · Lote J: avance y cancelar en toda operación larga (código 82, funcional 74 en la ronda 3; **unido por excepción**)

Criterios 1 a 9 del «Lote J» de [Correcciones de usabilidad](diseno/CORRECCIONES_USABILIDAD_LOTES.md), donde están el inventario, el estado tras cada ronda y lo pendiente. Rama `fix/lote-j-avance-cancelar` (`5e3c2415`). Tuvo tres rondas; la tercera la aprobó el autor el 21-dic como excepción al tope de dos.

| Evaluador | Ronda | Nota | Motivo |
|---|---|---|---|
| `eval-codigo` | 1 | 85, y 86 tras la corrección del QA | sin bloqueos |
| `eval-funcional` | 1 | 66, **bloqueo duro** | Cancelar de Exportar no se completaba: el cuadro quedaba bajo el diálogo, que tomaba el Esc, y se descargaba igual. Corregido en la ronda 2 |
| `eval-codigo` | 2 | 84 | rastreo de exportaciones compartido con el bus, un solo análisis en `backgroundProgress`, ciclo de imports de `cancelPrompt` |
| `eval-funcional` | 2 | 84 | la comprobación de conectores del Corte traba la interfaz 2,4 s; el foco tras Ahuecar iba a «Volver» |
| `eval-codigo` | 3 | 82 | Esc de captura de `ExportDialog` activo durante toda la exportación; un análisis nuevo le quita el cuadro a una exportación en curso; estado de módulo; `test.skip` por tiempo en qa29 |
| `eval-funcional` | 3 | 74, bloqueo duro probable | Corte por plano con el busto Anubis: más de 4 min sin habilitar «Ejecutar Corte». El orquestador midió después que ya pasa en `main` sin el lote: es un defecto anterior y no cuenta como bloqueo del lote |

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| `dev-motor`, ronda 1 (desarrollo + corrección) | Opus | 47 + 20 min | 289 mil + 362 mil |
| `dev-ui`, ronda 1 (desarrollo + corrección) | Sonnet | 23 + 58 min | 150 mil + 184 mil |
| `qa`, ronda 1 | Sonnet | 51 min | 176 mil |
| `eval-codigo`, ronda 1 (dos pasadas) | Opus | 5 + 4 min | 159 mil + 149 mil |
| `eval-funcional`, ronda 1 | Opus | 40 min | 171 mil |
| `dev-ui`, ronda 2 (dos tandas) | Sonnet | 25 + 56 min | 225 mil + 249 mil |
| `qa`, ronda 2 | Sonnet | 40 min | 143 mil |
| `eval-codigo` y `eval-funcional`, ronda 2 | Opus | 5 y 30 min | 162 mil y 177 mil |
| `dev-motor`, ronda 3 | Opus | 43 min | 300 mil |
| `qa`, ronda 3 | Sonnet | 26 min | 122 mil |
| `eval-codigo` y `eval-funcional`, ronda 3 | Opus | 5 y 38 min | 176 mil y 181 mil |
| Tres sesiones de lote | Opus 5.5, esfuerzo alto | ronda 1: 4 h 17 min; ronda 2: 17:12 a 19:55; ronda 3: 21:50 a 00:50 | |

## 22-dic-2026 · Unión de los lotes J y M por excepción (sin evaluación nueva)

El autor aprobó unir los dos lotes bajo el mínimo de 85, con la condición de verificar las suites sobre la unión («Sí, únelos», 22-dic, 12:00). Rama `integra/lotes-j-m`: `main` `fba53220` más `fix/lote-j-avance-cancelar` (`5e3c2415`) y `fix/lote-m-avisos-textos` (`7e373bbc`), cada una con `--no-ff`. Tres conflictos, los tres de avisos y estado del store: rige la regla de avisos de M (el nuevo siempre se ve, a lo más dos a la vista) y «Operación cancelada» conserva de J que sale aunque se haya cerrado antes.

**Suites sobre la unión:** `npx tsc -b` limpio; `npm test` (`--maxWorkers=4`) 863 archivos y 6 565 pruebas pasan, 1 archivo y 2 pruebas saltados; `npm run mcp:test` 70 archivos, 367 pruebas; `npm run build` en verde; `cargo check` en verde. **Recorridos** con ventana, `--workers=1` y servidor propio en 5189: completos, con dos fallas que también ocurren en `main`.

| Recorridos | Resultado |
|---|---|
| Avisos, Mensajes y Foco (antes de correr la pila de avisos) | 103 pasan; 12 fallas de pruebas viejas o mal medidas, corregidas y repetidas en verde |
| `qa29-avance-cancelar`, `simplificar-reloj-cancelar` (antes) | 40 pasan, 10 omitidas (la operación termina antes de poder observarla) |
| Guardar, importar y exportar (antes) | 30 pasan, 2 omitidas, 2 fallas de pruebas viejas, corregidas y repetidas en verde |
| `qa22-ajustes` y `flujo-principal` | 34 de 35; falla `qa22-ajustes:692`, intermitente |
| `qa29-avisos-textos` y `foco-recientes` | 42 de 42 |
| `centro-mensajes`, `ux8-avisos-barra`, `ux3-forma-avisos`, `qa25d-barra-flotante`, `qa26-importar-exportar`, `qa25b` y `qa25h-simplificar`, `guardar-grande` | 50 de 50 |
| `gen-ui-avisos`, `ux7-avisos`, `rediseno-barras`, `qa-interfaz-2`, `ux3-edicion-*`, `qa9-creacion-worker`, `defectos-n26`, `repartir-*` | 28 pasan, 5 omitidas (`qa-interfaz-2`, sin sus archivos de prueba), 5 fallas: 4 de `qa9` eran pruebas viejas (corregidas; `qa9` y `bordes-primitivas` repetidas, 6 de 6) y `repartir-separar-partes:53` |
| `qa25a-suavizar`, `qa16-reverificacion`, `qa18-unidades`, `qa19-ahuecar-volumen`, `reparar-*`, `qa26-placas` | 38 de 38 |
| `encaje-ui`, `ajustar-impresora-recorrido`, `qa28-teclado-*` | 95 de 95 |

**Dos fallas que no vienen de los lotes** (contrastadas con `main` `85c44a52` en el mismo servidor, sin corregir, en el anexo): `repartir-separar-partes:53` falla siempre (2 de 2 en la unión, 1 de 1 en `main`): a 1024×700 la casilla «Mantener juntas las partes de cada pieza» queda bajo el borde de la lista del panel. `qa22-ajustes:692` es intermitente (2 de 3 en la unión, 1 de 3 en `main`): el temporizador de 180 ms de `MenuKit.tsx`.

**Sin correr:** los recorridos de modelos pesados con textos que cambió M (Dividir, Detallar y otros); `qa-simplificar-meshopt-tiempos` e `import-export` se corrigieron sin correrlos.

**Verificación del orquestador antes de subir (22-dic, 15:30 a 18:00), sobre la unión en `main` local `55157b4d`:** corrió con ventana y `--workers=1` los 27 recorridos que esa lista dejaba sin correr (201 pruebas: 190 pasan, 4 omitidas, 7 en rojo) y un agente `qa` (Sonnet, 35 min, 188 mil tokens) repitió y clasificó cada una. Ninguna es un defecto de la unión. Una era expectativa vieja por el lote M y se corrigió (`qa27-preparar-malla:456`: el icono de Operaciones y el botón del panel se llaman igual, «Revisar si se puede imprimir»; las 4 de imprimibilidad pasan). Las demás ya fallaban o son intermitentes: `dividir-zonas:27` y `detallar:26` buscan el botón de tema en la barra y a 1024 px está dentro de «Más» desde el 18-dic (`70192185`); `qa23-arrastrar-asistentes:74` (dos vistas) tiene una carrera con la transición de cámara de 380 ms; `qa23-arrastrar-asistentes:417` (arrastre con modelo pesado) falla 3 de 3 también en `85c44a52`, medido en una copia aparte (7,2 a 7,7 s de arrastre contra 1,2 a 1,4 s de órbita, igual que en la unión); `qa25d-suavizar-orientar:171` y `dividir-zonas:185` fallaron una vez y después pasaron. `import-export` se omite sola porque faltan sus archivos de prueba y el generador `.eval-tmp/qa-interfaz/gen.mjs`: sigue sin cobertura. Todo quedó en `docs/ANEXO_DESPUES_DEL_24.md`.

**Arreglos de integración:** los nombres de M en `qa29-avance-cancelar`; la regla de dos avisos, la pregunta de Cancelar y los avisos resumidos en ocho recorridos; el «Deshacer» del aviso, que duplicaba el de la barra, en cuatro; la medición de botones recortados en `qa29-avisos-textos`. Además, por decisión del orquestador, un defecto del lote M: dos avisos tapaban botones de la barra flotante a 1280×720 (`qa22-ajustes:458`); ahora la pila de avisos se corre (`src/components/useToastBarRoom.ts`) y la barra no se mueve.

Coordinó una sesión en Opus 5.6 (`claude-opus-5-6`), esfuerzo alto, sin agentes, de 12:00 a 15:30 (estimado 1,5 h, tope 3 h, ampliado por el orquestador hasta las 15:30); cuota semanal de 61 % a 61 %.

## 22-dic-2026 · Lote K: foco del teclado en diálogos y paneles (código 86, funcional 93 tras 3 rondas; cerrado y unido el 23-dic)

Rama `fix/lote-k-foco-dialogos` desde `33dbed09`. Un núcleo compartido por Clásico y Foco (`src/components/shell/`: encierro de Tab, escalera de retorno, guarda única, reintento y anillo) y el recorrido `e2e/qa29-foco-dialogos.spec.ts`, que corre en las dos disposiciones.

| Evaluador | Ronda | Nota | Motivo |
|---|---|---|---|
| `eval-codigo` | 1 (sobre `70adfb8d`) | 84 | Esc borraba las notas del proyecto; dos reintentos de foco que podían chocar; pruebas sin montar el diálogo de verdad |
| `eval-codigo` | 2 (sobre `52aba2c8`) | 87 | Sin bloqueos. Pedía el retorno con ratón desde un menú contextual (corregido después), la cascada del anillo y unificar bucles de espera (en el anexo) |
| `eval-funcional` | 1 (sobre `3b611aec`) | 78 | Sin bloqueos. Enter en un campo numérico dejaba el foco en la página en casi todos los paneles; en Suavizar el campo quedaba fuera de la vista |
| `eval-funcional` | 2 (sobre `46e5f2ee`) | 82 | Sin bloqueos. «Duplicar» desde la barra flotante deja a veces el foco en la página (4 de 13 con teclado real, en las dos disposiciones; nunca en el primer duplicado); con Ajustes, Exportar, Acerca de o Atajos abiertos, el aviso queda debajo del diálogo y su «Deshacer» no se alcanza con ratón; Suavizar pasa un instante por la página al aplicar |

| `eval-codigo` | 3 (sobre `e6c63eb3`) | 86 | Sin bloqueos. El retorno depende del evento `close` del diálogo; el ayudante del anillo se usa a medias; el anillo depende del orden de importación; quedan una opción sin uso y un comentario invertido (en el anexo) |
| `eval-funcional` | 3 (sobre `e6c63eb3`) | 93 | Sin bloqueos en lo prometido; el foco nunca quedó en la página. El anillo del cuerpo de Atajos se ve cortado a los lados. No probó Detalles de la placa, Cama, Imán, Torreta, Paso de cable ni Ojal |

**Tercera ronda**, autorizada por el autor el 22-dic y acotada a tres fallos. `f93b6d0a`: «Duplicar» desde la barra flotante conserva el foco (la barra se ocultaba un instante y la guarda no lo contaba como pérdida); el aviso con «Deshacer» entra en el diálogo abierto y se alcanza con ratón; en Orientar, tras «Aplicar», el foco queda en «Actual». `e6c63eb3` es la unión de `main` con el lote L (en conflicto, solo registros). **Las dos notas finales son sobre `e6c63eb3`; después solo cambian documentos.**

**Suites sobre `e6c63eb3`:** `npm test` (`--maxWorkers=4`) 879 archivos y 6 856 pruebas pasan, 1 archivo y 2 pruebas omitidos; `npm run mcp:test` 71 archivos, 372 pruebas; `npm run build` en verde. **Recorridos** en 5189, con `--workers=1`: `qa29-foco-dialogos` Clásico 76 de 76 y Foco 75 en verde y 1 omitida, `qa25d-suavizar-orientar` 4 de 4, `qa29-avisos-textos` 37, `ux7-avisos` , `qa26-proyecto` 7 y 1 omitida. `qa21-ajustes` 40, `qa22-ajustes` 29, `centro-mensajes-usab` 28 y `qa26-mensajes-placas` 14. Aparte, 30 duplicados con teclado real (15 por disposición) sin perder el foco, y el cuadro de «quita los parámetros» del lote L encierra el foco y lo devuelve.

**`qa29-avance-cancelar`, en rojo también en `main`:** en Reparar, Corte por plano y Suavizar la operación termina antes de que la prueba lea el cuadro de avance (5 fallas; se cortó en la 11 de 48). No depende del lote: las cinco repetidas en `main` (`18d9244b`) fallan igual, y el cuadro de Reparar dura 1,9 s en `main` y 2,0 s en la rama. Falta corregir la prueba.

**Caída de la pestaña del navegador, sin resolver:** Chromium cae de vez en cuando en sesiones largas (4 veces en las sondas de la sesión, siempre en Foco, y 4 al evaluador, una al arrancar sin tocar nada). El volcado muestra un fallo dentro de Chromium al empezar o terminar un hilo, con la memoria normal, y el lote no toca hilos ni workers. No se comprobó si pasa en `main`. Los recorridos no la mostraron.

**Commits posteriores a la nota 87 de código (`52aba2c8`), sin evaluación de código nueva:**

- `a75ef064`: cerrar un diálogo abierto con ratón desde un menú devuelve el foco a quien abrió el menú (`useFocusGuard.ts`), con prueba unitaria y fila en qa29. Su cambio en `toastFocus.ts` lo retira el commit siguiente.
- `3b611aec`: `focusTarget` solo agrega `tabindex` al contenedor del visor (`focusReturn.ts`); antes se lo ponía a cualquier contenedor y rompía una prueba de Simplificar.
- `b2026046`: Enter en `PrecisionNumberInput` confirma sin soltar el foco (en el inspector pasa al visor); Ctrl+Z y Ctrl+Y pasan a la escena con el valor recién confirmado (`keyboardShortcuts.ts`, `dispatchShortcut.ts`); el nombre de grupo también pasa el foco al visor.
- `46e5f2ee`: en Suavizar, el campo confirmado con Enter recupera el foco y queda a la vista al llegar el resultado (`SmoothPanel.tsx`); qa29 prueba Enter en cada panel y diálogo.

**Commits posteriores a la segunda nota funcional (`46e5f2ee`):** `d57dd923` y los siguientes, solo registros; `f946e08f`, solo la prueba qa29.

**Suites sobre `46e5f2ee`** (después solo cambiaron registros y una prueba e2e): `npm test` (`--maxWorkers=4`) 867 archivos y 6 605 pruebas pasan, 1 archivo y 2 pruebas saltados; `npm run mcp:test` 70 archivos, 367 pruebas; `npm run build` en verde. **Recorridos** en 5189, `--workers=1`: `qa28-teclado-herramientas` 8, `-orden` 16, `-menus` 25 y `-paneles` 42, todos en verde; `qa29-foco-dialogos` en Clásico 71 de 71 y en Foco 69 en verde, 1 omitida y 1 falla de la propia prueba (buscaba la posición fuera del inspector completo), corregida en `f946e08f` y repetida en verde. En verde también `foco-inspector`, `-grupo`, `-pieza`, `-espejar`, `-reinicio`, `-almacen` y `-recientes`, `ux4-rango`, `qa25a-suavizar`, `ux6-unidades`, `ajustar-impresora-recorrido`, `qa25a-orientar` (1 omitida) y `qa-foco-clasico`.

**Una falla de la segunda ronda, corregida en la tercera:** `qa25d-suavizar-orientar:118`, 3 de 3. Tras «Aplicar» en Orientar el foco queda en el título del panel y no en la opción «Actual»; no se pierde, pero no es el destino previsto. **Sin terminar:** `qa21-ajustes`, 31 de 40 en verde al llegar al tope. **Sin correr con el código final:** `qa26-proyecto`, `qa29-avisos-textos`, `qa29-avance-cancelar`, `qa22-ajustes`, `ux7-avisos`, `ux6-temas`, `qa20-ver-encaje`, `rediseno-3a-ajustes`, `qa11-grupos`, `modulos-registro`, `ux-escena-*` y los demás `qa25d-*`.

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| `dev-ui`, anillo | Sonnet | 17 min | 226 mil |
| `dev-ui`, núcleo | Sonnet | 84 min | 316 mil |
| `qa` | Sonnet | 50 min | 240 mil |
| `eval-codigo`, rondas 1 y 2 | Opus | 5 y 5 min | 190 mil y 207 mil |
| `eval-funcional`, ronda 1 | Opus | 23 min | 174 mil |
| `eval-funcional`, ronda 2 | Opus | 27 min | 156 mil |
| `eval-codigo`, ronda 3 | Opus | 6 min | 212 mil |
| `eval-funcional`, ronda 3 | Opus | 24 min | 155 mil |

Coordinó una sesión en Opus 5.6 (`claude-opus-5-6`), esfuerzo alto, desde las 17:42 (tope ampliado por el orquestador a las 22:00 y después a las 23:15). Las correcciones de las tres rondas las hizo la propia sesión. La tercera corrió desde las 03:57 del 23-dic, con tope a las 06:00 ampliado por el orquestador a las 06:45.

## 23-dic-2026 · Lote L: motor chico (código 87, funcional 92; cerrado y unido)

Criterios 1 a 5 del «Lote L» de [Correcciones de usabilidad](diseno/CORRECCIONES_USABILIDAD_LOTES.md), donde está el análisis de impacto. Carril funcional. Rama `fix/lote-l-motor-chico`; código definitivo `6a84c505`, sobre `main` `a4f0d50b`.

**Suites sobre `6a84c505`:** `npm test` (`--maxWorkers=4`) 875 archivos, 6 812 pruebas en verde y 2 omitidas; `npm run mcp:test` 372; `npm run build` y `tsc -b` limpios. Rust no se tocó. Recorridos en 5189, con ventana y `--workers=1`: `qa29-motor-chico` 10/10, `gen-ui-imagen-svg`, `gen-ui-molde`, `gen-ui-colocacion`, `ux3-edicion-resta`, `iman-alojamiento`, `paso-cable`, `colgar-muro`, `qa25b-torreta-atributos` y `torreta`, `qa24-iman` (01 a 10) y `qa29-avisos-textos` en verde; `qa29-avance-cancelar` 15 en verde y 10 omitidos por la propia prueba (la operación termina antes de mostrar el cuadro), con «Importar» intermitente (2 de 10, la importación termina antes del segundo Esc; el lote no toca ese camino). Sobre `72dbbbdc`, antes de las correcciones, también `qa8` a `qa11`, `qa16`, `referencia-flujo`, `ux7-negativo`, `ux8`, `rediseno-3b`, `avisos-visor`, `torreta` y `ux6-unidades`.

**Sin correr o a medias:** `qa22-ajustes` (10 de 78), el resto de `qa24-iman`, `qa12-capacidad` y `ux7-negativo` sobre el definitivo, y las capturas de `e2e/docs/`. `qa15-generadores` (`:45` y `:65`) ya fallaba en `main` por rótulos que no existen.

| Evaluador | Commit | Nota | Motivo |
|---|---|---|---|
| `eval-codigo` (1) | `72dbbbdc` | 86 | la marca «sin preguntar» del bus era global y alcanzaba lo que el usuario hiciera mientras tanto; lectura del DOM por cuadro |
| `eval-codigo` (2) | `369d20e6` | 88 | reglas únicas para la app y el MCP; faltan pruebas de la vista sin preguntas y hay reglas repetidas |
| `eval-funcional` (1) | `369d20e6` | 84 | la resta se anunciaba por cajas y terminaba en «Resta completada» sin quitar nada; un PNG transparente con la figura pegada al borde no daba figura |
| `eval-codigo` (3) | `8576f9db` | 87 | falso «no toca» con cuerpos encimados en una pieza combinada (corregido en `e38d27a6`); caché sin índices (corregida); trabajo repetido en el render |
| `eval-funcional` (2) | `6a84c505` | 92 | por función 82, 96, 94, 97 y 94; con transparencia los trazos finos salen más gruesos que sobre blanco, y un marco a sangre falla |

**Bloqueos duros: ninguno.** Commits posteriores a la última nota de código: `e38d27a6` (el hallazgo de cuerpos encimados y la caché, con sus pruebas) y `6a84c505` (dos esperas de `qa29-motor-chico`); la nota funcional ya los incluye. Después solo hay documentos.

| Agente | Modelo | Duración | Tokens | Resultado |
|---|---|---|---|---|
| `dev-motor` | Opus | 44 min | 360 000 | criterios 1, 2, 4 y el lado store del 5 |
| `dev-ui` | Sonnet | 57 min | 292 000 | criterio 3, textos y recorrido |
| `eval-codigo` (1) | Opus | 6 min | 211 000 | 86 |
| `dev-motor` ronda 1 | Opus | 17 min | 217 000 | vista propia del store por comando |
| `eval-codigo` (2) | Opus | 5 min | 253 000 | 88 |
| `eval-funcional` (1) | Opus | 22 min | 215 398 | 84 |
| `dev-motor` ronda 2 | Opus | 20 min | 355 442 | contacto real, transparencia, aviso condicional |
| `eval-codigo` (3) | Opus | 6 min | 222 335 | 87 |
| `eval-funcional` (2) | Opus | 23 min (tope 25) | 202 944 | 92 |
| Sesión del lote | Opus 5.6, esfuerzo alto | 23:12 a 03:50 (estimado 2,5 h, tope 4 h; ampliado por el orquestador hasta las 04:10) | unos 300 000 de contexto | cuota semanal de 64 % a 66 % |

## 23-dic-2026 · Lote N: Corte por plano con modelos pesados (código 88, funcional 90; cerrado y unido)

Criterios 1 a 7 de [Corte por plano con modelos pesados](diseno/CORTE_PLANO_MODELOS_PESADOS.md), donde están la causa y las medidas. Carril funcional. Rama `fix/lote-n-corte-pesado`; código definitivo `0ecf8689`, sobre `main` `f809e646`.

**Causa:** el busto (325 650 triángulos) trae la malla abierta; el motor la rechazaba en medio segundo y el panel se quedaba en «Calculando…» sin mostrar el error. Reparado, la comprobación de conectores tardaba de 10 a 16 s en el hilo de la interfaz.

**Suites sobre `0ecf8689`:** `npm test` (`--maxWorkers=4`) 881 archivos, 6 897 pruebas en verde y 2 omitidas; `npm run mcp:test` 372; `npm run build` limpio. `test:perf` de `planeCutHeavy` y `connectorLayoutIndex` 4 de 4, sobre `6c602c07` (la ronda posterior no toca el motor). Rust no se tocó.

**Recorridos** en 5189, con ventana y `--workers=1`:
- Sobre `0ecf8689`: `qa29-corte-pesado` 3 de 3, `corte-mitad` 8 y los 8 casos de Corte y de foco de `qa29-avance-cancelar`.
- Sobre `6c602c07`, antes de la ronda: `qa22-ajustes` 29, `qa26-dividir` 14, `qa27-preparar-malla` 20, `qa28-teclado-herramientas` 8, `qa29-motor-chico` 10, `qa6-ui` 7 y 2 omitidas, `qa10-separar-colores` 3, `ux4-nombres` 2, y `qa29-avance-cancelar` 37, 10 omitidas por la propia prueba y 1 falla. `qa-interfaz-2` se omitió entero: faltan sus archivos de muestra.
- `qa29-foco-dialogos` 150 de 151 y 1 omitida, con el servidor entregando todavía dos archivos previos a la ronda (`useCutConnectorCheck.ts` y `connectorCheckSlice.ts`). La falla, «Proyecto sin selección: Esc vuelve al botón» en Clásico, no se repitió en 8 corridas sueltas ni en Clásico completo (76 de 76): intermitente.
- Falla corregida de paso en `qa29-avance-cancelar` («R2 foco»): la prueba pulsaba Cancelar y nunca respondía la pregunta. Las 5 fallas que tenía `main` en esa prueba no salieron en esta corrida.

| Evaluador | Commit | Nota | Motivo |
|---|---|---|---|
| `eval-codigo` | `6c602c07` | 88 | Cancelar la comprobación reiniciaba otro análisis en curso y, al escribir tras cancelar, no volvían los máximos (corregidos los dos en `0ecf8689`); quedan duplicación y tres funciones que solo usan las pruebas |
| `eval-funcional` | `0ecf8689` | 90 | cumple las seis promesas; la cantidad máxima mostrada (8) no se puede escribir (el campo llega a 4), el aviso de zonas sin conector se pierde y el máximo de Ø a veces queda bajo el recomendado |

**Bloqueos duros: ninguno.** La nota de código es anterior a la ronda, que solo corrige dos de sus hallazgos, con pruebas. La evaluación funcional empezó con el servidor entregando los dos archivos viejos; el evaluador lo detectó y repitió con el código actual los casos que dependen de ellos.

| Agente | Modelo | Duración | Tokens | Resultado |
|---|---|---|---|---|
| `dev-motor` | Opus | 21 min | 348 030 | los tres puntos del arreglo y sus pruebas |
| `eval-codigo` | Opus | 6 min | 166 441 | 88 |
| `eval-funcional` | Opus | 17 min | 198 489 | 90 |
| Sesión del lote | Opus 5.6, esfuerzo alto | 23:32 a 23:42, 03:57 a 04:23 y 07:05 a 09:20 (fase B: estimada 2 h, tope 3,5 h) | sin medir | diagnóstico, ronda de corrección, recorridos y registros |

## 23-dic-2026 · Lote 8: entrega (guías, capturas, README, notas de versión e instalador)

Documentación: no cambia el comportamiento de la app y no lleva evaluadores (plan del 24-dic). Rama `docs/lote-8-entrega` sobre `main` `e3b1abde`. Encargo del orquestador; revisa un agente `qa`.

**Qué dejó:** seis guías nuevas (Clásico y Foco, Avance y cancelar, Revisar si se puede imprimir, Vista de corte, Texto, textura y piezas, y Módulos) y veinte puestas al día con los rótulos de `src/i18n/`; recorridos nuevos en `e2e/docs/`; todas las capturas regeneradas desde la app, salvo `exportar-04-laminador.png` (su recorrido se omite sin el 3MF de ejemplo, `KURA_SLICER_SAMPLE`; se miró y coincide con el diálogo); README, `docs/MCP.md` (77 herramientas) y «[Sin publicar]» del CHANGELOG como notas para quien usa la app, con el detalle por lote en `docs/historico/`.

**Capturas:** 41 recorridos en verde y 1 omitido en la primera corrida; los nuevos necesitaron ajustes del propio recorrido y terminaron en verde. Cada imagen se miró. `npm run docs:enlaces`: 35 documentos, 0 enlaces rotos, 0 imágenes sin usar.

**Suites, con el código de `e3b1abde` (el lote no toca `src/`):** `npm test` (`--maxWorkers=4`) 881 archivos, 6 897 pruebas en verde y 2 omitidas; `npm run mcp:test` 372; `npm run build` limpio.

**`qa`, dos encargos, los dos RECHAZADO en la primera pasada por textos que no coincidían con la app.** Guías nuevas: 9 fallos, 3 mayores (un aviso que no existe al terminar antes de responder «¿Cancelar?», Modelos recientes que solo guarda lo importado en Foco, y Detallar, que respeta las caras planas). Guías cambiadas, README y CHANGELOG: 9 fallos, 3 mayores (el pie de una imagen, el texto del corte con malla abierta y un ejemplo de aviso). Los 18 se corrigieron contra el código o la app; no hubo segunda pasada del `qa`. Defectos de la app vistos al documentar, sin corregir, en el [anexo](ANEXO_DESPUES_DEL_24.md).

**Sobre el commit de unión `1994757e`** (CI y CodeQL en verde): `qa29-corte-pesado` 3 de 3 y `qa29-foco-dialogos` 151 de 151, con ventana y `--workers=1`; no salió la falla intermitente de «Proyecto sin selección».

**Instalador de Windows**, compilado con `npm run tauri:build` sobre `1994757e` en unos 3 minutos, sin firma, sin publicar y sin instalar. La web empaquetada es la de ese commit (los 49 archivos de `dist/` están en el ejecutable y son idénticos a los de una compilación aparte; incluye Foco). En `src-tauri/target/release/bundle/`, que no se sube al repositorio y reemplaza al del 10-dic:

| Archivo | Tamaño | SHA-256 |
|---|---|---|
| `nsis/Kurra Studio_0.5.0_x64-setup.exe` | 15 518 327 bytes (14,8 MiB) | `77a52ed63e4e02e3de89765598d89d49c22190b367382b30ed2a8096c4867aa2` |
| `msi/Kurra Studio_0.5.0_x64_en-US.msi` | 17 285 120 bytes (16,5 MiB) | `105b02b30b7f3eeeae00847bfb3950b6e758dd4d73ccf30956ab23a33c3adf0e` |

**Propuesta de versión, por decidir por el autor:** 0.6.0. Hay funciones nuevas (Foco, Avance y Cancelar, notas por placa, módulos experimentales), y un proyecto `.kura` con notas de placa se guarda en formato 8, que la 0.5.0 del 21-nov no abre. Los proyectos anteriores se siguen abriendo. Hoy el número sigue en 0.5.0 y no hay versiones publicadas en GitHub.

**Sin comprobar por el `qa`:** la tecla F8 en Mac, el aviso de motor sin memoria, «Cortar igual» de Dividir por zonas, Avance y Cancelar del corte con un modelo pesado, las partes de una pieza en Exportar y abrir los archivos en laminadores.

| Agente | Modelo | Duración | Tokens | Resultado |
|---|---|---|---|---|
| `qa` (guías nuevas) | Sonnet | 35 min (tope 45) | 260 430 | 9 fallos de texto |
| `qa` (guías cambiadas, README y CHANGELOG) | Sonnet | 30 min (tope 50) | 264 391 | 9 fallos de texto |
| Sesión del lote | Opus 5.6 (`claude-opus-5-6`), esfuerzo alto | 09:11 a 11:05 (tope 5 h) | sin medir | guías, recorridos, capturas, registros e instalador |

## 23-dic-2026 · Versión 0.6.0 e instalador nuevo

**Decisión del autor (23-dic, 12:20): la versión es 0.6.0.** Commit `d7b232f2` sobre `8025c053`: el número cambia en la app (`package.json`, `src/brand.ts`, `index.html` y `app.docTitle` en los 6 idiomas), el servidor MCP, Tauri (`Cargo.toml`, `Cargo.lock`, `tauri.conf.json`), el README y el CHANGELOG, que pasa de «[Sin publicar]» a «[0.6.0] — 2026-12-23». Cambio mecánico, hecho por el orquestador, sin evaluadores. Suites completas con cuatro trabajadores: 6 899 de 6 899 y 372 de 372 del servidor MCP.

**Compilación.** `npm run tauri:build` falló dos veces y `cargo build --release -j 1` una: `rustc` 1.96.0 termina con `STATUS_ACCESS_VIOLATION` al optimizar el crate `kura3d`, siempre en el mismo punto; `cargo check` pasa y el código Rust no cambió desde el instalador de las 10:55, salvo el número. No se encontró la causa. Compila con el crate propio en una sola unidad de código, que es como se hizo este instalador:

```
npm run tauri:build -- -- --config "profile.release.package.kura3d.codegen-units=1"
```

**Instalador de Windows 0.6.0**, compilado a las 12:56 sobre `d7b232f2` en 4 minutos, sin firma, sin publicar y sin instalar. En `src-tauri/target/release/bundle/`, junto a los 0.5.0 de las 10:55, que quedan superados:

| Archivo | Tamaño | SHA-256 |
|---|---|---|
| `nsis/Kurra Studio_0.6.0_x64-setup.exe` | 15 477 525 bytes (14,8 MiB) | `78169a5f2dd1d1172e3f68880853c621242f05e6ddb85d1268553fddb60e72d1` |
| `msi/Kurra Studio_0.6.0_x64_en-US.msi` | 17 432 576 bytes (16,6 MiB) | `bbaedee7dbdcc986282e0e845b20e3180b1574b168da76b4f379667e5bf16281` |

Comprobado: el ejecutable `kura3d.exe` abre una ventana que responde, cierra bien y declara la versión 0.6.0. Nada más se probó en la app de escritorio; la prueba del instalador es del autor. No trae Foco 19 a 22.

**Segunda pasada de `qa` sobre las guías del lote 8** (11:00 a 11:25): las 18 correcciones coinciden con la app; dos textos más corregidos en `8025c053` (la tecla X no apaga la Vista de corte con el foco en un control del panel; el botón Cortar está en la barra de herramientas). Sin comprobar en esa pasada: la mayoría de las capturas, los pasos a 1024 px salvo Foco y los casos raros.

| Agente | Modelo | Duración | Tokens | Resultado |
|---|---|---|---|---|
| `qa` (segunda pasada de guías) | Sonnet | 22 min | 200 mil | 18 correcciones confirmadas, 2 fallos nuevos |
| Orquestador | Fable | 12:20 a 13:00 | sin medir | cambio de versión, suites, diagnóstico del fallo de `rustc` e instalador |

## 23-dic-2026 · Foco 19 a 22 (Codex), primera evaluación: no se une

Entrega de Codex en `codex/foco-19-22-integracion` `97e8e345` sobre `8025c053` (Recientes, teclado, cambio de disposición y rótulos de Foco). Evaluada a ciegas en una copia propia, a pedido del autor, mientras se compilaba el instalador. **Código 83 y funcional 84: bajo el mínimo de 85 en las dos, sin bloqueos duros.** Vuelve a Codex para una ronda de corrección (`CLAUDE-012` y `CLAUDE-013`); no está en `main` ni en el instalador 0.6.0.

| Funcionalidad | Código | Funcional |
|---|---|---|
| Modelos recientes | 89 | 90 |
| Teclado | 76 | 74 |
| Cambio Clásico ↔ Foco | 87 | 88 |
| Rótulos | 80 | 91 |
| **Global** | **83** | **84** |

**Dos defectos, vistos por los dos evaluadores** (el de código leyendo, el funcional en Chromium): (A) con Proyecto abierto en Clásico, seleccionar otra pieza y pasar a Foco deja el inspector completo abierto, la ficha oculta y Esc sin efecto (`useFocoWorkspace.ts:119` lee el pin sin `isProjectPinned`); (B) dentro de un grupo, Esc en el buscador no cierra la lista ni sale del grupo (`useFocoPanelKeys.ts:35`). Los dos tienen salida con ratón u otra tecla.

**Además:** F8 no responde desde un campo; homónimos de Recientes sin dato que los distinga; Importar, Proyecto y Exportar sin texto a 1024 px con Rótulos activo; rótulos reconstruidos con CSS en vez de corregir `TopBar.tsx`; iconos sin fuente única; `hydrateRecentModels` sin el plazo de 2 s. **Lo que funciona:** O y Esc, retorno del foco, Proyecto con 0 a 3 piezas en las dos disposiciones, anuncio del modo, selección e historial al cambiar, iconos y teclas M, R y S; Clásico no se rompió.

**Sin comprobar:** el evaluador de código no corrió pruebas (la copia aún no tenía dependencias); puente nativo; lector de pantalla; Recientes con `llaveros.3mf`. Dos «Target crashed» de Chromium en corridas que cortó el propio evaluador funcional. Evidencia en `.eval-tmp/eval-funcional-foco-19-22/`.

| Agente | Modelo | Duración | Tokens | Resultado |
|---|---|---|---|---|
| `eval-codigo` | Opus | 17 min (tope 30) | 200 099 | 83 |
| `eval-funcional` | Opus | 20 min (tope 40) | 190 952 | 84 |
| Orquestador | Fable | 12:30 a 13:25 | sin medir | copia de evaluación, encargos, mensajes a Codex y registros |


## 23-dic-2026 · Lote O: siete defectos chicos (código 86, funcional 88; cerrado y unido)

Encargo del orquestador con los defectos anotados en el [anexo](ANEXO_DESPUES_DEL_24.md) por los lotes N y 8 y por la versión 0.6.0. Carril funcional. Rama `fix/lote-o-defectos` sobre `main` `4f1a0238`; código definitivo `4f5bf87f`.

**Qué corrige:** (1) la vista de corte que abre Ahuecar obedece orientación, posición e «Invertir lado», y al salir o apagarla vuelve el plano que había; (2) el Corte por plano deja pedir hasta 8 conectores, el tope del motor; (3) las zonas de la cara de corte sin conector se dicen antes de cortar y el aviso queda a la vista junto a «Corte completado» (fénix por Y: 8 de 9); (4) los avisos al restar nombran el botón tal como se ve («Aplicar 1 resta»); (5) el resumen de Patrón distingue una pieza de varias; (6) tras reparar se va el aviso que lo pedía, y el rótulo es siempre «Ver detalle»; (7) `codegen-units = 1` para `kura3d` en release.

**Causa del 6:** el aviso que quedaba no era el flotante, sino el del panel (`OperationFailureAlert`), que solo se limpiaba al cerrarlo. La segunda evaluación encontró otro con modelos reales: el de orientación mezclada salía suelto, sin pieza ni botón, y nada lo retiraba; ahora queda ligado a su pieza y ofrece «Reparar malla».

**Suites sobre `4f5bf87f`:** `npm test` (`--maxWorkers=4`) 887 archivos, 6 942 pruebas en verde y 2 omitidas; `npm run mcp:test` 372; `npm run build` limpio; `docs:enlaces` 35 documentos, 0 rotos. Tras unir, en la carpeta principal: `cargo build --release --offline --locked` sin `--config` termina bien en 3 min 14 s, y `cargo check` también.

**Recorridos en navegador:** 179 sobre `e8d05f93` (178 pasan; `qa29-corte-pesado` excede su umbral de tiempo igual que en `main`, ver el anexo), 34 de 34 sobre `21ea5172` y, sobre `4f5bf87f`, los que tocan los avisos al importar, reparar, restar y Patrón: 38 de 38 con ventana, más los de imán, colgar, paso de cable, patrones y centro de mensajes. Dos fallaron una vez y pasaron al repetirlos: `paso-cable` (sin ventana; 2 de 2 con ventana) y «el foco vuelve al visor» de `centro-mensajes-usab` a 1280 px en oscuro. No se buscó la causa.

| Evaluación (a ciegas, Opus) | Código | Nota | Bloqueos | Qué encontró |
|---|---|---|---|---|
| `eval-codigo` 1 | `9dce329a` | 87 | No | 6 hallazgos, corregidos en `e8d05f93` |
| `eval-funcional` 1 | `e8d05f93` | 82 | No | Los avisos al colocar desde el panel no nombraban el botón (45 en esa función); máximo de conectores engañoso; textos. Corregido en `21ea5172` (ronda 1) |
| `eval-codigo` 2 | `21ea5172` | 86 | No | Con varias piezas seleccionadas el aviso mandaba a «Aplicar 0 restas»; apagar la vista de corte por comando perdía el resto del cambio; faltaban pruebas en Molde y Proyectar |
| `eval-funcional` 2 | `21ea5172` | 88 | No | Por función 92, 95, 92, 97, 90 y 72: tras reparar una malla real con orientación mezclada quedaba su aviso; espejo de varias piezas en singular |

Los hallazgos de la segunda pasada que incumplían un criterio se corrigieron en `4f5bf87f`, con pruebas y un recorrido con el modelo real; ese último commit **no se volvió a evaluar**, porque las dos notas ya pasaban el mínimo. El resto quedó en el anexo.

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| `eval-codigo` 1 | Opus | 3 min | 160 mil |
| `eval-funcional` 1 | Opus | 12 min | 235 mil |
| `eval-codigo` 2 | Opus | 5 min | 187 mil |
| `eval-funcional` 2 | Opus | 18 min | 206 mil |

La sesión del lote (Opus 5.6, `claude-opus-5-6`, esfuerzo alto) programó y coordinó, sin agentes de desarrollo: 13:47 a 17:10.


## 23-dic-2026 · Lote P: ocho detalles chicos (código 88, funcional 87; cerrado y unido)

Encargo del orquestador, aprobado por el autor, con lo que dejaron anotado los lotes 8 y O y la versión 0.6.0. Carril funcional. Rama `fix/lote-p-detalles` sobre `main` `2a6ec137`; código definitivo `a9324feb`.

**Qué corrige:** (1) el consejo de Cortar nombra «Vista de corte»; (2) Patrón explica por qué no se puede aplicar un total sin copias o un valor fuera de rango; (3) no se ofrece «Aplicar 0 restas», y el botón y los avisos siguen la misma regla en el visor, Módulos, la selección múltiple, el resumen del proyecto, el menú Acciones, la paleta y el atajo; (4) deshacer una reparación devuelve el motivo y su salida al panel que la pedía; (5) el Corte por plano dice cuántas zonas quedan sin conector porque no alcanza la cantidad; (6) al salir de la vista que abre Ahuecar la cámara vuelve a donde estaba, y con la cama vacía la vista se cierra sola; (7) el título de la ventana lee `BRAND.version` y las cabeceras no llevan número; (8) capturas de las guías con la 0.6.

**Suites sobre `a9324feb`:** `npm test` (`--maxWorkers=4`) 889 archivos, 6 982 pruebas en verde y 2 omitidas; `npm run mcp:test` 372; `npm run build` limpio; `docs:enlaces` 35 documentos, 0 rotos.

**Recorridos en navegador** (con ventana, sobre `86237caf`): 141, entre ellos el nuevo `e2e/qa31-detalles-chicos.spec.ts`; 139 pasan y 2 de torreta fallaron una vez por leer la cámara antes de que el visor estuviera montado, y pasan al repetirlos. **`qa29-corte-pesado`, malla abierta, no pasa su umbral de 3 000 ms:** 3 340 ms con el equipo libre y 5 142 ms con otra sesión probando a la vez. Es el umbral sin holgura ya anotado en el [anexo](ANEXO_DESPUES_DEL_24.md); no se cambió. El resto de ese recorrido pasa en una copia temporal con el límite en 15 s. No se midió `main` en la misma sesión.

| Evaluación (a ciegas, Opus) | Código | Nota | Bloqueos | Qué encontró |
|---|---|---|---|---|
| `eval-codigo` | `cd552a28` | 88 | No | 96, 95, 80, 86, 93 y 89 por punto: la regla de las restas no llegaba al resumen del proyecto ni a los avisos con la pieza bloqueada; Detallar perdía el motivo si no se aceptaba la reparación. Corregido en `253a013d` |
| `eval-funcional` | `9b4b9e44` | 87 | No | 97, 74, 95, 83, 94 y 97 por función: Patrón circular con total 1 anunciaba piezas que no se crean; Dividir para imprimir seguía bloqueado tras reparar la malla. Corregido en `86237caf` |

Las correcciones posteriores a cada nota llevan pruebas y recorrido, pero **no se volvieron a evaluar**: las dos notas ya pasaban el mínimo. No se comprobó en navegador la reparación en Molde y Proyectar (solo con pruebas de componente).

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| `eval-codigo` | Opus | 4 min | 199 mil |
| `eval-funcional` | Opus | 19 min | 239 mil |

La sesión del lote (Opus 5.6, `claude-opus-5-6`, esfuerzo alto) programó y coordinó, sin agentes de desarrollo: 18:54 a 21:24.

## 23-dic-2026 · Instalador 0.6.0 recompilado con los lotes O y P

Pedido por el autor a las 18:55 («Sí, parte el P», sobre la pregunta de partir el lote P y recompilar al cerrarlo). Compilado por el orquestador a las 21:31 sobre `02af46a6` (unión del lote P; incluye el lote O), con `npm run tauri:build` **sin** `--config`: el `codegen-units = 1` que fijó el lote O en `src-tauri/Cargo.toml` basta. Unos 4 minutos. Sin firma, sin publicar y sin instalar. Reemplaza a los 0.6.0 de las 12:56; los 0.5.0 de las 10:55 siguen al lado, superados. **No trae Foco 19 a 22**, que está en su segunda evaluación.

| Archivo | Tamaño | SHA-256 |
|---|---|---|
| `nsis/Kurra Studio_0.6.0_x64-setup.exe` | 15 479 368 bytes (14,8 MiB) | `d2e0ced1bc0a959b909cc3c384001be23c021c68a17f4a23c6135bf5e195d75b` |
| `msi/Kurra Studio_0.6.0_x64_en-US.msi` | 17 453 056 bytes (16,6 MiB) | `b0baeb9a2e60d0366c0eaf2862f83b388edf157882e2bac5618ba61108aea82f` |

**Comprobado:** `src-tauri/target/release/kura3d.exe` (versión de producto 0.6.0) abre, muestra la ventana «Kurra Studio — Estudio de Modelado 3D», responde y cierra con código 0. **Sin comprobar:** instalar, abrir un proyecto, cambiar a Foco, guardar y exportar en el escritorio; eso es la prueba del autor. El CI del commit de unión seguía corriendo a las 21:32; CodeQL en verde.

## 23-dic-2026 · Foco 19 a 22 (Codex), segunda evaluación: código 86, funcional 90; unido

Segunda entrega de Codex en `codex/foco-19-22-integracion` `3e46acd2` sobre `05ca5b09` (`CODEX-009`, 19:53). Evaluada a ciegas por dos evaluadores nuevos en la copia propia `.claude/worktrees/eval-foco-19-22`: código contra `05ca5b09` (unas 1 500 líneas en 34 archivos de `src` y `e2e`) y funcional en Chromium con Playwright a 1280 y 1024 px. **Código 86 y funcional 90, sin bloqueos duros: sobre el mínimo en las dos.** Unido a `main` en `945a8f71`.

| Funcionalidad | Código | Funcional |
|---|---|---|
| Modelos recientes | 90 | 93 |
| Teclado | 83 | 86 |
| Cambio Clásico ↔ Foco | 86 | 93 |
| Rótulos | 86 | 89 |
| **Global** | **86** | **90** |

**Los dos defectos de la primera ronda, corregidos y comprobados en el navegador:** (A) Proyecto abierto en Clásico con una pieza, elegir otra y pasar a Foco muestra la ficha de la segunda, con Deshacer intacto; (B) dentro de un grupo, Esc en el buscador cierra la lista y el grupo sigue activo, y otro Esc sale. Además: F8 responde desde el buscador y desde un campo numérico (válido: un solo paso de Deshacer; inválido: no se aplica y avisa), homónimos de Recientes numerados con tamaño y hora, foco a la fila vecina al quitar, y los cinco rótulos de la barra en 4 anchos por 6 idiomas. Clásico sin roturas, con y sin Rótulos. El evaluador de código corrió las pruebas del área (14 archivos, 174 pruebas, en verde) y `tsc -b`.

**Defecto que queda, visto por los dos evaluadores:** dentro de un grupo, con la lista abierta **con clic** en su botón (el foco queda en el botón, no en el buscador), Esc sale del grupo antes de cerrar la lista; desde el contador, el segundo Esc ya no la cierra. No pierde nada. Causa señalada: `takesEscape` en `src/components/foco/useFocoPanelKeys.ts` solo exceptúa el árbol. Lo demás que pidieron va en «Foco 19 a 22, lo que quedó fuera» del anexo y en `CLAUDE-015`.

**Unión y comprobaciones del orquestador.** La unión se armó primero en la copia de evaluación (`git merge --no-ff` sobre `35fd5c51`, sin conflictos; un solo archivo tocado por los dos lados, `ShortcutsModal.tsx`, unido solo) y pasó a `main` por avance directo después de: `npx vitest run --maxWorkers=4` **7 007 de 7 007** (2 omitidas, 892 archivos), `npm run mcp:test` **372 de 372**, `npm run build` limpio, y en Chromium con un trabajador: los 10 `e2e/foco-*` más `qa30-defectos-chicos` y `qa31-detalles-chicos` (**46 de 46**, 1 omitida: `llaveros.3mf`), `qa28-teclado-*` (**91 de 91**) y `qa29-foco-dialogos` (**151**, 1 omitida). Capturas de Foco 03 a 07 regeneradas con `e2e/docs/capturas-foco.spec.ts` y guía `docs/guia/foco.md` corregida (F8 desde campos, homónimos de Recientes).

**Sin comprobar:** los 98 recorridos que usan `e2e/ux-escena-helpers.ts` no se corrieron completos sobre la unión (Codex informó 232 casos sobre su rama, antes del lote P; el lote P, 141 sobre `main`); puente nativo y Recientes en el ejecutable de Windows; lector de pantalla; tema oscuro; la demora de 23,6 s al abrir Recientes con `llaveros.3mf` que informó Codex. La primera pasada de `mcp:test` en la copia falló por faltarle las dependencias de `mcp-server`, no por el código; se repitió tras `npm ci`.

| Agente | Modelo | Duración | Tokens | Resultado |
|---|---|---|---|---|
| `eval-codigo` | Opus | 4 min (tope 30) | 192 189 | 86 |
| `eval-funcional` | Opus | 17 min (tope 40) | 203 555 | 90 |
| Orquestador | Fable | 21:25 a 23:00 | sin medir | copia de evaluación, encargos, unión, suites, capturas, guía, mensajes a Codex y registros |

## 23-dic-2026 · Instalador 0.6.0 con todo (lotes O y P y Foco 19 a 22)

Compilado por el orquestador a las 22:51 sobre `945a8f71` (unión de Foco 19 a 22; incluye los lotes O y P), con `npm run tauri:build` sin `--config`, en unos 5 minutos. El autor había dicho el 23-dic que pediría recompilar con todo cuando Codex terminara, y aprobó recompilar al cierre del lote P; esta compilación se hizo al entrar Foco, sin esperar un pedido nuevo. Sin firma, sin publicar y sin instalar. **Reemplaza al de las 21:31** (lotes O y P, sin Foco 19 a 22); los 0.5.0 de las 10:55 siguen al lado, superados.

| Archivo | Tamaño | SHA-256 |
|---|---|---|
| `nsis/Kurra Studio_0.6.0_x64-setup.exe` | 15 518 566 bytes (14,8 MiB) | `64068393ae91b04a284229e718d5971606ed4fe7ce0c120775954949661407f5` |
| `msi/Kurra Studio_0.6.0_x64_en-US.msi` | 17 465 344 bytes (16,7 MiB) | `8d280193a1dc670e75f00358b363cb68325a103c1fb04d64affa334cd9560da3` |

**Comprobado:** `src-tauri/target/release/kura3d.exe` (versión de producto 0.6.0) abre, muestra su ventana, responde y cierra con código 0. **Sin comprobar:** instalar, abrir un proyecto anterior, Foco y Recientes en el escritorio (el puente nativo no existe en la web), guardar y exportar; es la prueba del autor. CI en verde sobre `02af46a6` (lote P); el de `945a8f71` seguía corriendo a las 22:53, con CodeQL en verde.

## 24-dic-2026 · Lote R: ocho detalles chicos (código 85, funcional 91; cerrado y unido)

Encargo del orquestador para la noche del 23 al 24, sin el autor, con lo que dejaron anotado los lotes L, N y P. Carril funcional. Rama `fix/lote-r-detalles` sobre `main` `174f8c64`; código definitivo `e026bd18`.

**Qué corrige:** (1) el Corte por plano ofrece «Reparar malla» también con «Sin conectores»; (2) deshacer una reparación devuelve el aviso que ofrecía reparar, sin duplicarlo, y rehacer lo quita; (3) si Reparar no logra cerrar la malla, el Corte por plano lo dice, explica qué hacer y no lo ofrece otra vez (reproducido con un triángulo suelto); (4) al escribir una medida mientras se buscan las recomendadas, o tras cancelar, una sola comprobación trae los máximos y revisa lo escrito; (5) el conector recomendado no pasa del máximo mostrado (reproducido con un anillo de 20/14/8 mm: recomendaba Ø3 con máximo Ø2,8); (6) Dividir junta las partes sueltas en un aviso con la cuenta (antes 80 avisos con 80 partes); (7) cada copia tiene nombre único; (8) el aviso de textura usa el nombre de la lista del inspector.

**Medición del punto 4** (busto Anubis reparado, eje Z, tarugo, mediana de 5): antes 7 857 ms en dos comprobaciones; después 6 601 ms en una. Es tiempo de cálculo en Node, sin contar la espera entre las dos.

**Suites sobre el código definitivo:** `npm test` (`--maxWorkers=4`) 898 archivos, 7 055 pruebas en verde y 2 omitidas; `npm run mcp:test` 372; `npm run build` limpio; `docs:enlaces` 35 documentos, 0 rotos; `npm run test:perf` del corte, en verde (antes de las correcciones de la evaluación, que no tocaron el motor).

**Recorridos en navegador** (con ventana), en dos tandas sobre el código definitivo: 180 casos (177 pasan, 1 omitido por el equipo) y 321 (312 pasan, 8 omitidos), entre ellos el nuevo `e2e/qa32-detalles-chicos.spec.ts`, los `e2e/foco-*` y `qa29-foco-dialogos`. De los 3 que fallaron: `qa30-defectos-chicos` 6.1 buscaba el motivo en el lugar de antes (actualizado, pasa); uno de `centro-mensajes` perdió el foco de la ventana y pasó al repetirlo; y **`qa29-avance-cancelar`, «Importar», falla siempre en esta sesión, también con el código de `main`** (3 de 3): no es del lote, ver el [anexo](ANEXO_DESPUES_DEL_24.md). `qa29-corte-pesado` pasa completo con su umbral de 3 000 ms.

| Evaluación (a ciegas, Opus) | Código | Nota | Bloqueos | Qué encontró |
|---|---|---|---|---|
| `eval-codigo` | `ffefed05` | 85 | No | 85, 84, 76, 93, 91, 92, 89 y 94 por punto: una prueba nueva intermitente; «no se pudo cerrar» quedaba anotado también tras un comando con límites propios; mallas retenidas fuera del presupuesto del historial; dos vías para saber que la malla está abierta. Corregido en `627f883a` |
| `eval-funcional` | `627f883a` | 91 | No | 95, 91, 92, 84, 86, 95, 96 y 97 por función: las medidas que no se escriben quedan sin ajustar mientras se buscan las recomendadas; un campo con el foco no muestra la recomendada. Al [anexo](ANEXO_DESPUES_DEL_24.md) |

Lo corregido tras la nota de código lleva pruebas y lo vio `eval-funcional`, pero **no se volvió a evaluar como código**. Tras la nota funcional solo cambió la concordancia del aviso de textura en francés.

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| `eval-codigo` | Opus | 6 min | 200 mil |
| `eval-funcional` | Opus | 16 min | 195 mil |

La sesión del lote (Opus 5.6, `claude-opus-5-6`, esfuerzo alto) programó y coordinó, sin agentes de desarrollo: 23:47 a 2:10.

## 24-dic-2026 · Instalador 0.6.0 con el lote R

Compilado por el orquestador a las 2:13 sobre `25a0b0ce` (unión del lote R; incluye los lotes O y P y Foco 19 a 22), con `npm run tauri:build` sin `--config`, en unos 4 minutos. Estaba previsto en la cola de la noche («al cerrar el R, recompilar»). Sin firma, sin publicar y sin instalar. **Reemplaza al de las 22:51 del 23-dic**; los 0.5.0 de las 10:55 siguen al lado, superados.

| Archivo | Tamaño | SHA-256 |
|---|---|---|
| `nsis/Kurra Studio_0.6.0_x64-setup.exe` | 15 533 076 bytes (14,8 MiB) | `4622778b9515e2dd41c07c493e5eace00bbe4a6b7b48dd322bbb21a55eea8449` |
| `msi/Kurra Studio_0.6.0_x64_en-US.msi` | 17 477 632 bytes (16,7 MiB) | `71903598f0cd3d2107975a02bf7dacd81778a5ec9e25e28ab6da9763212d4f47` |

**Comprobado:** `src-tauri/target/release/kura3d.exe` (versión de producto 0.6.0) abre, muestra su ventana, responde y cierra con código 0. El cierre del lote R se revisó contra el repositorio: `main` = `origin/main` = `25a0b0ce`, rama y copia borradas, puerto 5189 libre, sesión archivada. **Sin comprobar:** instalar, abrir un proyecto anterior, Foco y Recientes en el escritorio, guardar y exportar; es la prueba del autor. CodeQL en verde sobre `25a0b0ce`; el CI seguía corriendo a las 2:20. La verificación completa de `main` (lote Q) parte después de esta compilación, sobre el mismo commit de código.

## 24-dic-2026 · Versión 0.6.0 publicada en GitHub (preliminar)

Aprobada por el autor el 24-dic («La publicación 06 en GitHub, sí, súbelo»). Hecha por el orquestador a las 9:24, tras cerrar el lote Q sin bloqueos duros.

- **Etiqueta:** `v0.6.0`, anotada, sobre `25a0b0ce` (el commit del que se compilaron los instaladores que probó el autor; desde ahí `main` solo sumó pruebas y documentos).
- **Versión:** [Kurra Studio 0.6.0](https://github.com/nicolasgroth/kurra3d/releases/tag/v0.6.0), marcada como **versión preliminar**, sin firmar. Notas: la sección «[0.6.0]» del `CHANGELOG.md`, más la tabla de descarga, el aviso de que no está firmada y cómo comprobar el SHA-256.
- **Archivos publicados (los de `instaladores/`, no los que compiló GitHub):**

| Archivo | Bytes | SHA-256 (el que informa GitHub) |
|---|---|---|
| `Kurra.Studio_0.6.0_x64-setup.exe` | 15 533 076 | `4622778b9515e2dd41c07c493e5eace00bbe4a6b7b48dd322bbb21a55eea8449` |
| `Kurra.Studio_0.6.0_x64_en-US.msi` | 17 477 632 | `71903598f0cd3d2107975a02bf7dacd81778a5ec9e25e28ab6da9763212d4f47` |

- **Flujo `release.yml`, primera corrida (9:07 a 9:22):** Windows compiló en 9 min y Linux (ubuntu-22.04) en 8 min, las dos bien; **macOS no llegó a correr**: GitHub no le asignó máquina en 15 minutos («The job was not acquired by Runner of type hosted») y canceló el trabajo, así que el flujo figura como fallido. No es una falla del código. El borrador traía `.exe` y `.msi` compilados en GitHub y `.deb`, `.rpm` y `.AppImage` de Linux: se quitaron los de Linux (nadie los ha probado, consulta 51) y los de Windows se reemplazaron por los probados.
- **Comprobado:** la versión no es borrador y es preliminar; los dos archivos tienen el tamaño y el SHA-256 de `instaladores/SHA256SUMS.txt`; la etiqueta remota apunta a `25a0b0ce`; publicar no disparó otra corrida.
- **Sin comprobar:** descargar e instalar desde la página de GitHub (el aviso de Windows al bajar un instalador sin firma no se ha visto); que los instaladores de Linux abran; que macOS compile.

## 24-dic-2026 · Verificación final de `main` (lote Q)

Commit verificado: `1ba617e9` (el código es el de `25a0b0ce`, unión del lote R). Sin evaluadores y sin tocar el producto. Evidencia en `.eval-tmp/lote-q/`. Se hizo en dos partes: de 2:14 a 7:14 quedaron sin correr 45 de los 237 archivos de recorridos; se completaron de 7:15 a 9:10 sobre `97ca0d34` (mismo código del producto). **Los 237 archivos corrieron, sin bloqueos duros.**

| Suite | Resultado |
|---|---|
| `npx vitest run --maxWorkers=4` | 899 archivos, 7 057 pruebas en verde |
| `npm run mcp:test` | 71 archivos, 372 en verde |
| `npm run build` y `cargo check` | correctos |
| `npm run test:perf`, con el equipo libre | 52 de los 53 archivos terminaron: 47 en verde, 3 con una falla y 2 omitidos. **Las 3 fallas pasan a solas;** ver abajo. `simplifyMeshopt` no alcanzó a terminar en 38 min y se cortó |

**Recorridos en navegador:** 1 477 casos (237 archivos): 1 390 en verde a la primera, 53 fallas y 34 omitidos. De las 53 fallas, 43 pasaron al repetirse o al correr la prueba corregida. La tanda 1 (387 casos) corrió sin ventana y el resto con ventana, como los lotes anteriores: sin ventana el dibujo por software ocupa el procesador (91 % contra 22 %).

| Clase | Casos | Cuáles |
|---|---|---|
| (a) Defecto del producto | 4 | `qa25d-agregados:118` (imán, torreta, paso de cable y ojal), 2 de 2. En el [anexo](ANEXO_DESPUES_DEL_24.md) |
| (b) Prueba vieja, corregida y en verde | 16 | `qa15-generadores:45` y `:65` (nombres del lote M y pregunta por los parámetros), `qa25c-placas:360` y `qa25e-placas-arrastre` (2) (la barra «Vistas de la cámara» del lote K), `qa25j-datos` (2) (rótulo «Descripción» repetido), `dividir-zonas:27` y `detallar:26` (el tema está en «Más» a 1024 px), `qa27-herramientas:155`, `qa12-medir:30`, `ux-cierre-rosca-error:15` (2), `ux-texto-menu:15` y `ux10-arrastrar:81` y `:140` (causas abajo) |
| (b) Prueba vieja probable, sin corregir | 1 | `rediseno-panel-contexto:151`, 2 de 2: espera rótulos en la barra de vista a 1280 px y la barra los oculta para caber |
| (c) Intermitente, pasa al repetir | 27 | Ver abajo |
| (d) Ya conocida | 5 | `qa29-avance-cancelar:232`, «Importar» (falla 4 de 5; se probó quitar el puntero del botón y no sirvió), `qa23-arrastrar-asistentes:74` (2) y `:417` (2 de 2: 6,0 y 7,8 s), `repartir-separar-partes:53` (2 de 2: la casilla queda bajo el borde a 1024×700, ya en el anexo) |

**Rendimiento.** La suite reparte los archivos en varios procesos a la vez, así que se estorban entre sí. No se cambió ningún umbral.

| Prueba | Tope | En la suite | A solas |
|---|---|---|---|
| `detail` (300 mil triángulos) | 5 s | 5,4 s en la madrugada; 4,5 s en la mañana, pasa | 2,5 s, pasa |
| `meshRepairOpenModel` (toro de 399 500) | 4 s | 4,8 s (20 % sobre el tope) | pasa |
| `splitShellUnion` (2 esferas, 3,8 millones) | 10 s | 14,4 s (44 % sobre el tope) | 9,0 s, pasa con poco margen |
| `surfaceNormalDense` (cada consulta) | 3 ms | 3,34 ms (11 % sobre el tope) | pasa, 2 de 2 |

**Las dos fallas que estaban sin aclarar son de la prueba, no del producto** (reproducidas a mano, con capturas en `.eval-tmp/lote-q/manual/`):

- **«Comprobar encaje» en Acciones:** está en Analizar y abre su panel con dos piezas (con una sola sale apagado y con el motivo). La prueba leía el submenú anterior, que sigue a la vista 180 ms al cambiar de grupo. La misma lectura falla en `81af648a`, `cffc95c5` y `6896bd5b~1`: ningún commit cambió el comportamiento, depende de la velocidad del equipo.
- **Diagonal del cubo en Medir:** sale bien (69,28 mm) si el aviso «Creado: Cubo 1» ya se fue. El aviso cae sobre esa esquina y dura 9 s en vez de 6 desde `0cc6b944` (lote M, 22-dic), porque ahora trae «Deshacer».

**Las otras corregidas en la segunda parte:** el rango del Paso de rosca pasó a 0,2–16 a propósito en `f88d445c` (lote M); el clic derecho caía sobre la pantalla de carga; y arrastrar o hacer clic en una pieza recién creada caía con la cámara todavía encuadrando. Con la carga terminada y la cámara quieta, los tres funcionan.

**Intermitentes (una falla y después en verde):** `qa31:257`, `qa29-avance-cancelar:548` (2, solo sin ventana), `qa22-ajustes:212` y `:668`, `reales-ui-avisos-medir:35`, `rediseno-panel-contexto:102`, `ux6-medir:96`, `ux6-vista-barra:82`, `ux7-encuadre:113`, `ux8-avisos-barra:69`, `qa16:84`, `qa24-iman` (5), `qa25g-marca:38` (5) y `qa25h-repartir:77` (2) (estas dos se repitieron sin ventana), `qa27-herramientas:139`, `ux10-arrastrar:68` y `ux3-forma-encuadre:51`. Varias acusaban «el visor no está montado»: se abrió la app 45 veces (25 en desarrollo y 20 en el build de producción) y el visor arrancó siempre, la peor en 3,5 s; apunta a las pruebas.

**Omitidos (34):** 18 por operaciones que terminan antes de poder observarlas (`qa29-avance-cancelar`), `import-export` y `qa-interfaz-2` por falta de archivos de muestra, `rediseno-capturas` y `volumen-real-pausas` (solo a pedido) y casos sueltos.

**Pruebas corregidas:** ramas `test/lote-q-recorridos` y `test/lote-q-pendientes`, solo `e2e/`, sin tocar umbrales ni valores de geometría. No se tocó nada de Codex.

La sesión (Opus 5.6, `claude-opus-5-6`, esfuerzo alto) corrió todo sin agentes, de 2:14 a 7:14 y de 7:15 a 9:10.

## 24-dic-2026 · Lote S: defectos reales y versión 0.6.1 (código 86, funcional 92; cerrado y unido)

Encargo del orquestador con lo que dejaron anotado los lotes R y Q. Carril funcional. Rama `fix/lote-s-defectos` sobre `main` `2bf50762`; código definitivo `677d5d14`.

**Qué corrige:** (1) en el Corte por plano cada medida del conector se prellena por separado y lo escrito se respeta; (2) un campo con el foco muestra la recomendada que llega, y Escape vuelve a ella; (3) con la pieza elegida bloqueada un agregado ya no se crea en otra (confirmado en navegador con el código anterior: caía en la otra pieza); (4) una reparación que no cerró la malla no se vuelve a ofrecer en ningún aviso ni panel; (5) Espejo y Patrón dan nombres únicos en la app, por comando y por MCP, y Dividir nombra la parte suelta como en la escena; (6) los motivos del motor salen traducidos; (7) el cuerpo del aviso deja pasar el clic al visor; (8) título desde la versión, `npm run instalador` y número 0.6.1 en los archivos. **No se compiló el instalador ni se publicó nada.**

**Suites sobre el código definitivo:** `npx vitest run --maxWorkers=4` 900 archivos, 7 108 pruebas en verde y 2 omitidas; `npm run mcp:test` 72 archivos, 376; `npm run build` correcto, con «Kurra Studio v0.6.1» en `dist/index.html`; `docs:enlaces` 35 documentos, 0 rotos; `cargo check` correcto.

**Recorridos en navegador** (con ventana): primera tanda 213 casos, 212 pasan; segunda, sobre la primera corrección, 445 casos, 440 pasan y 2 omitidos (entre ellos los `foco-*` y `qa29-foco-dialogos`, porque los avisos también se ven en Foco); tercera, sobre las correcciones siguientes, 97 casos, 96 pasan; y `qa33`, `centro-mensajes` y `qa25-centro-mensajes` sobre el código definitivo, 22 de 22. Nuevo: `e2e/qa33-defectos-reales.spec.ts`, 6 casos. Fallas:

- `qa32-detalles-chicos` 3.1 encontraba tres veces el texto que buscaba, porque ahora también lo dicen el aviso y el inspector. Mira el panel; pasa.
- `centro-mensajes-usab:43` falla **también con el código de `main`** (2 de 4 variantes): carrera del foco al cerrar un aviso, en el [anexo](ANEXO_DESPUES_DEL_24.md).
- `capturas-dividir-manual` y `capturas-dividir-partes` son generadores de guías que corrieron sin sus módulos encendidos (el patrón de archivos los incluyó); tienen su propia configuración.

**Pruebas adaptadas a propósito:** `centro-mensajes` y `ux3-forma-avisos` llevan el cursor al aviso con el ratón en vez de `hover`; `qa12-medir` ya no espera a que el aviso se vaya; `qa32` 3.1. Sin tocar umbrales ni valores de geometría.

| Evaluación (a ciegas, Opus) | Código | Nota | Bloqueos | Qué encontró |
|---|---|---|---|---|
| `eval-codigo`, ronda 1 | `4e46f300` | 84 | No | El aviso no se enteraba de una reparación pedida desde Corte; el fallo de una pieza se atribuía a la seleccionada; el comando y el aviso decían cosas distintas. Corregido en `78390dc0` |
| `eval-codigo`, ronda 2 (otro evaluador) | `6e44befc` | 86 | No | 80, 90, 85, 86, 91, 88 y 90 por punto: Escape después de Enter perdía la medida confirmada; aviso incoherente con varias piezas abiertas; `freeName` repetida. Corregido en `d6bcdef5` |
| `eval-funcional` | `d6bcdef5` | 92 | No | 94, 96, 84, 95, 93, 96 y 99 por punto: tras reparar desde el aviso, Mensajes decía «Ya se aplicó». Corregido en `677d5d14` |

Lo corregido después de cada nota lleva pruebas, pero **`d6bcdef5` no se volvió a evaluar como código ni `677d5d14` como función**. No se midió en pantalla el chino en nombres y motivos, ni el hindi en motivos.

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| `eval-codigo`, ronda 1 | Opus | 5 min | 208 mil |
| `eval-codigo`, ronda 2 | Opus | 5 min | 227 mil |
| `eval-funcional` | Opus | 33 min | 252 mil |

La sesión del lote (Opus 5.6, `claude-opus-5-6`, esfuerzo alto) programó y coordinó, sin agentes de desarrollo: 9:10 a 12:05.

## 24-dic-2026 · Instalador 0.6.1 (compilado, sin publicar)

Compilado por el orquestador a las 12:09 con `npm run instalador` (el guion nuevo del lote S) sobre `dee6dc99`, con el lote S dentro. Sin firmar. **No está publicado en GitHub** ni tiene etiqueta: espera la respuesta del autor a la consulta 52.

| Archivo (en `instaladores/`) | Bytes | SHA-256 |
|---|---|---|
| `Kurra Studio_0.6.1_x64-setup.exe` | 15 530 640 | `55a41ffe8a63683f375efe819cf5114e37f895e0ef9b90f32ebaac1cc86595e2` |
| `Kurra Studio_0.6.1_x64_en-US.msi` | 17 489 920 | `daccd83ab3ef4edd3e2deb26d3c067dadd7cd06062f2447d4076c22e3264d5e4` |

- **Comprobado:** la compilación terminó con código 0 en unos 4 minutos; `npm run instalador` copió los dos archivos a `instaladores/`, escribió `SHA256SUMS.txt` (verificado con `sha256sum -c`) y quitó de ahí los 0.6.0; `kura3d.exe` (versión de producto 0.6.1) abrió con el título «Kurra Studio — Estudio de Modelado 3D», respondió a los 12 s y cerró con código 0.
- **Sin comprobar:** instalar con el `.exe` o el `.msi` (no se instala la app en el equipo del autor) y usar la app instalada.
- Los dos instaladores 0.6.0 publicados quedaron guardados en `instaladores/publicada-0.6.0/`, copiados antes de compilar porque el guion borra los de otras versiones.
- **Lectura del orquestador sobre el cierre del lote S:** verificado contra el repositorio a las 12:04 (`main` = `origin/main` = `dee6dc99`, sin copia ni rama, 5189 libre) y sesión archivada. Las notas (código 86 sobre `6e44befc`, funcional 92 sobre `d6bcdef5`) son de su sesión; lo corregido después de cada nota no se reevaluó.

## 24-dic-2026 · Lote U: ocho detalles y versión 0.6.2 (código 89, funcional 92; cerrado y unido)

Encargo del orquestador con lo que dejaron anotado los lotes O a S. Carril funcional. Rama `fix/lote-u-detalles` sobre `main` `6a1f0dfb`; producto definitivo `4e8b3f1d` (después, solo pruebas: `a921a2f0` y `cca9bbcb`).

**Qué corrige:** (1) la tecla C deja la misma herramienta y el mismo consejo que el botón Cortar; (2) borrar la pieza que se mira con «Ver interior» cierra la vista y devuelve la cámara, aunque queden otras; (3) los máximos del Corte por plano son los de los otros valores escritos, se recalculan y nunca se acepta uno mayor que el mostrado; (4) en Silueta y Cortador la casilla que invierte queda apagada, con su motivo, si la imagen tiene fondo transparente; (5) un doble clic en un botón que abre un cuadro ya no lo cierra; (6) Suavizar no pregunta por los parámetros si la pieza no va a cambiar; (7) arrastrar con el botón derecho no abre el menú contextual; (8) Dividir pregunta una sola vez, y nada si la pieza ya cabe.

**Tiempo del Corte al escribir una medida** (se puede cortar / llegan los máximos): tubo con dos contornos de 1 024 puntos, 0,5 s / 1,3 a 2,3 s; busto reparado de 325 mil triángulos, 1,2 a 1,3 s / 1,7 a 3,9 s (medido con otras pruebas corriendo a la vez). La primera versión hacía esperar los máximos para cortar. Queda en `planeCutHeavy.perf.test.ts`.

**Suites:** vitest en tres partes, `--maxWorkers=4`: 903 archivos; 7 160 pruebas en verde, 2 omitidas y 1 falla, `progressPhaseLabels`, cuya búsqueda no reconocía la forma nueva de tomar la barra; corregida y repetida sola (21 en verde), sin repetir la suite entera. `npm run mcp:test` 72 archivos, 376; `npm run build` correcto, con «Kurra Studio v0.6.2» en `dist/index.html`; `docs:enlaces` 35 documentos, 0 rotos; `cargo check` correcto.

**Recorridos en navegador** (con ventana, `--workers=1`):

- `qa35-detalles-chicos` (nuevo, un caso por punto y dos para Dividir): 9 de 9 sobre el producto definitivo.
- Corte, Dividir y zonas (80 casos, sobre `042f846c`): 80 pasan.
- Medir, agregados, menús, vista y paneles (161, sobre `042f846c`): 151 pasan y 10 fallan. De esos, `qa24-iman` 02, 03, 04 y 08 y `qa27-herramientas:141` **fallan igual con el código de `main`**; `rediseno-panel-contexto:151` ya estaba anotado como falla conocida; `qa22-ajustes:212`, `qa24-iman` 10 y `rediseno-panel-contexto:102` pasaron al repetirlos. `ux6-vista-barra:82` hacía clic derecho sobre la portada de carga: se comprobó mirando qué elemento recibe el clic, y ahora espera a que se vaya.
- Foco (`foco-*` y `qa29-foco-dialogos`, 183, sobre `a921a2f0`): 183 pasan. Se corrieron porque el doble clic y los diálogos también valen ahí.
- Motor, Suavizar, Simplificar, Dividir y paneles (177, sobre `a921a2f0`): 166 pasan, 10 omitidos y 1 falla conocida (`qa29-avance-cancelar` «Importar»).
- **Sin correr:** `qa23`, `placas-vista` y el resto de los `qa25` y `qa26` (placas, importar, repartir, marca, formas, proyecto y mensajes).

**Pruebas adaptadas a propósito:** `cutConnectorSections` y `cutConnectorSuggest` (los máximos ya no van en la sugerencia), `PlaneCutConnectorCheck`, `PlaneCutModal`, `planeCutReason`, `smoothMesh` (el aviso de superficie ya lisa), `qa30` (rótulo de los máximos), `ux6-vista-barra:82` y `progressPhaseLabels`. Sin tocar umbrales ni valores de geometría.

| Evaluación (a ciegas, Opus) | Código | Nota | Bloqueos | Qué encontró |
|---|---|---|---|---|
| `eval-codigo`, ronda 1 | commit de la versión 0.6.2 | 84 | No | 92, 93, 77, 93, 78, 82, 93 y 85 por punto: calcular los máximos hacía esperar a «Cortar»; los diálogos nativos se cerraban igual con el doble clic; motivo falso en Suavizar. Corregido en `042f846c` |
| `eval-codigo`, ronda 2 (otro evaluador) | `042f846c` | 89 | No | 83, 95, 85, 94, 90, 87, 95 y 90 por punto: con una cavidad se aceptaba una profundidad mayor que la mostrada; los máximos quedaban en blanco tras un corte fallido; «ya es lisa» tras frenar por daño. Corregido en `4e8b3f1d` |
| `eval-funcional` | `a921a2f0` | 92 | No | 96, 91, 89, 98, 90, 96, 94 y 90 por punto: motivo genérico con varias medidas pasadas a la vez; cuadros chicos del pie sin cubrir en el doble clic. Al [anexo](ANEXO_DESPUES_DEL_24.md) |

**`4e8b3f1d` no se volvió a evaluar como código**, aunque lleva pruebas y es lo que probó `eval-funcional`. No se comprobó: el menú del clic derecho en Linux y macOS, ni Dividir por zonas con un caso natural de piezas abiertas (el recorrido lo fuerza).

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| `eval-codigo`, ronda 1 | Opus | 10 min | 221 mil |
| `eval-codigo`, ronda 2 | Opus | 10 min | 216 mil |
| `eval-funcional` | Opus | 36 min | 214 mil |

La sesión del lote (Opus 5.6, `claude-opus-5-6`, esfuerzo alto) programó y coordinó, sin agentes de desarrollo: 12:45 a 16:35.

## 24-dic-2026 · Instalador 0.6.2 (compilado, sin publicar)

Compilado por el orquestador a las 16:34 con `npm run instalador` sobre `049332eb`, con el lote U dentro y sin el lote T (el eje del OBJ). Sin firmar. **No está publicado en GitHub** ni tiene etiqueta: espera la respuesta del autor a la consulta 52.

| Archivo (en `instaladores/`) | Bytes | SHA-256 |
|---|---|---|
| `Kurra Studio_0.6.2_x64-setup.exe` | 15 580 634 | `053b5e5977f283ae8a61f87869d3b56e02c64e0c13d0893907c391568c5d28c8` |
| `Kurra Studio_0.6.2_x64_en-US.msi` | 17 518 592 | `f3ba261252531ba73fb9527312b25fd45076372bae1080a67fce418ff3a0afd1` |

- **Comprobado:** la compilación terminó con código 0 en unos 5 minutos; los dos archivos y `SHA256SUMS.txt` están en `instaladores/` (verificado con `sha256sum -c`); `kura3d.exe` (versión de producto 0.6.2) abrió con el título «Kurra Studio — Estudio de Modelado 3D», respondió a los 12 s y cerró con código 0.
- **Sin comprobar:** instalar con el `.exe` o el `.msi` (no se instala la app en el equipo del autor) y usar la app instalada.
- Los 0.6.1 quedaron en `instaladores/anterior-0.6.1/` y los 0.6.0 publicados siguen en `instaladores/publicada-0.6.0/`, las dos carpetas con sus sumas verificadas.
- **Lectura del orquestador sobre el cierre del lote U:** `main` = `origin/main` = `049332eb` y el puerto 5189 libre, comprobado a las 16:29; CodeQL en verde sobre ese commit y la corrida de CI todavía en curso a las 16:36. Las notas (código 89 sobre `042f846c`, funcional 92 sobre `a921a2f0`) son de su sesión; `4e8b3f1d` no se reevaluó como código. **La limpieza no se hizo:** un control de seguridad rechazó el comando que borraba la copia `.claude/worktrees/lote-u`, la rama `fix/lote-u-detalles` y la carpeta temporal de la sesión (un `rm -rf` con variable). No se repitió de otra forma ni lo hizo el orquestador; queda como tarea del autor en `CONSULTAS_PROYECTO.md` y la sesión del lote sigue abierta por eso.

## 24-dic-2026 · Lote T: eje hacia arriba al exportar OBJ (código 89, funcional 87; cerrado y unido)

Encargo del orquestador por el pedido del autor del 24-dic: poder elegir cómo sale el eje al exportar OBJ. Carril funcional. Rama `feat/lote-t-obj-eje`, al día con `main` `6b87b3ba`; producto definitivo `fb6f02d1`.

**Qué hace:** (1) con OBJ, el diálogo ofrece **Eje hacia arriba**: Z (por defecto, el mismo archivo de antes) o Y; se recuerda en el equipo y vale para varias piezas y para un archivo por placa. (2) `export_obj` y `kura_export_obj` nuevos, con `upAxis`; el MCP pasa a 78 herramientas. (3) Al importar un OBJ que no dice su eje, el resumen dice que se leyó con Y y cómo enderezarlo; la importación no cambia.

**Suites** (sobre `fb6f02d1`): `npx vitest run` 905 archivos y 1 omitido, 7 197 pruebas en verde y 2 omitidas; `npm run mcp:test` 73 archivos, 398; `npm run build` correcto; `docs:enlaces` 35 documentos, 0 rotos; `cargo check` correcto.

**Recorridos en navegador** (con ventana, `--workers=1`, aprobados por el autor en la sesión):

- `qa34-obj-eje` (nuevo): 2 de 2; repetido sobre el producto definitivo junto con `ux-escena-importar` y `qa26-importar-exportar`, 15 de 15.
- Exportar, importar, idiomas, diálogos en Foco y recorrido principal (186, sobre `a5a6a4f9`): 182 pasan y 4 omitidos.
- Foco, teclado, avisos, reparto e imanes (314, casi todo sobre `edec1a1b`): 296 pasan, 4 omitidos, 7 fallan y 7 no corrieron por ir en serie tras una falla (`qa28-teclado-herramientas`; corridos después, pasan). **Ninguna falla es del lote:** `qa24-iman` 02, 03, 04 y 08 y `repartir-separar-partes:53` ya estaban anotadas. Las otras dos se contrastaron con el código de `049332eb` en el mismo puerto. `qa24-iman` 10 falla igual (2 de 2). `qa28-teclado-herramientas:36` falló más con el lote (9 de 27) que con `main` (2 de 26), así que se buscó la causa: una sonda da el mismo resultado con los dos códigos, y 5 de 5 con el panel ya asentado. Es un defecto de `main` que el recorrido ve o no según el momento; al [anexo](ANEXO_DESPUES_DEL_24.md).
- `import-export`, `ux7-avisos` y `qa25e-idiomas` repetidos sobre `fb6f02d1`: sin fallas.
- **Sin repetir** sobre `fb6f02d1`: el resto de los dos grupos grandes. Después de ellos solo cambiaron el nombre del `.mtl`, el texto del aviso y el servidor MCP.

**Pruebas:** nuevas `objUpAxis`, `ExportDialogObjAxis`, `exportObj.store`, `exportObjTool` y `qa34`; ampliada `exportNaming`. No hubo que cambiar recorridos existentes ni umbrales.

| Evaluación (a ciegas, Opus) | Código | Nota | Bloqueos | Qué encontró |
|---|---|---|---|---|
| `eval-codigo`, primera | `1595dc98` | 90 | No | 96, 93, 85 y 93 por punto: el `.mtl` podía pisar el de otro OBJ y el par no se escribía junto. Corregido en `bc4e2aea` |
| `eval-codigo`, segunda (otro evaluador) | `a5a6a4f9` | 89 | No | 95, 94, 84 y 92 por punto: con la app conectada, `pieza.stl.obj` no se exportaba nunca; una búsqueda lenta podía detener el servidor MCP. Corregido en `edec1a1b` |
| `eval-funcional` | `0d71df53` | 87 | No | 94, 94, 86 y **77** por punto: el aviso al importar se cortaba a 1024 px y no servía con varias piezas; el `.mtl` de un vecino todavía se pisaba si lo nombraba con carpeta, comillas o varios en una línea. Corregido en `fb6f02d1` |

**Lo corregido en `edec1a1b` y `fb6f02d1` no se volvió a evaluar como código, y el aviso no se volvió a puntuar**; los tres arreglos tienen pruebas. No se comprobó: abrir un OBJ con Y en un programa de modelado real, ni girar varias piezas arrastrando el manipulador (se probó la misma operación sin el arrastre).

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| `eval-codigo`, primera | Opus | 3 min | 165 mil |
| `eval-codigo`, segunda | Opus | 5 min | 171 mil |
| `eval-funcional` | Opus | 14 min | 203 mil |

La sesión del lote (Opus 5.6, `claude-opus-5-6`, esfuerzo alto) programó y coordinó, sin agentes de desarrollo: 12:10 a 13:25 y, tras esperar al lote U, 16:36 a 18:35.

## 24-dic-2026 · Lote W: cinco defectos del motor (código 83, funcional 80; sin unir)

Encargo del orquestador, de noche y sin el autor. Carril funcional. Rama `fix/lote-w-motor` desde `b6cdf9c4`; último código `03bab4b4`. **No se unió a `main`:** las dos notas quedaron bajo 85 con las 2 rondas de corrección usadas.

**Qué hace:** (1) el orificio de drenaje se corre o se omite si cortaría una parte maciza o el pie de una pata hueca, no perfora lo que haya más abajo separado por aire, y avisa con el radio que cabe; (2) cada parte hueca encimada recibe su propio hueco (37 000 mm³ en vez de 64 000); (3) dos piezas que solo se tocan en una arista o un punto «se tocan sin encajar»; (4) Reparar cuenta solo las caras de la malla original; (5) la holgura de roscas llega a 1,5 mm también en el diálogo.

**Suites** (sobre `03bab4b4`): `npx vitest run` 912 archivos y 1 omitido, 7 288 pruebas en verde y 2 omitidas (en la corrida falló `repoRules` por cuatro sondas temporales del evaluador sin cabecera; repetida a solas, pasa); `npm run mcp:test` 74 archivos, 401; `npm run build` correcto; `docs:enlaces` 35 documentos, 0 rotos. Rendimiento, de a un archivo: 10 archivos del área dentro de su tope; `realVolumeFile` se omite sin su modelo.

**Recorridos en navegador** (42 archivos del área, con ventana, `--workers=1`): 343 pasan, 2 omitidos y 3 fallan. `qa27-herramientas:141` ya estaba anotada. `ux6-medir:96`, intermitente conocida, pasa 3 de 3 al repetirla. `qa22-ajustes:212` falló 4 de 4 con el servidor que llevaba una hora abierto; con el servidor recién iniciado pasa 4 de 4 en la rama y 4 de 4 con el código de `b6cdf9c4`. El nuevo `qa36-motor-avisos` pasa 6 de 6.

**Comparación con `main`:** 62 combinaciones de forma, giro y radio en Ahuecar: 50 idénticas y 12 distintas, todas por no cortar algo o no perder la punta.

| Evaluación (a ciegas, Opus, evaluador distinto cada vez) | Código | Nota | Bloqueos | Qué encontró |
|---|---|---|---|---|
| `eval-codigo`, primera | `242a339d` y documentos | 79 | No | 68, 87, 81, 89 y 94 por punto: patas cortas o angostas se perdían; una cara inclinada 0,8° dejaba de salir «Justo» |
| `eval-codigo`, segunda | `7f219fe1` | 82 | No | 77, 81, 85, 93 y 96: pie de pata hueca y travesaños cortados; un hueco asignado a una parte de la que se salía |
| `eval-codigo`, tercera | `03bab4b4` | 83 | No | 77, 86, 82, 95 y 97: no busca en todo el piso del hueco; apoyos chicos separados salen «sin encajar»; reparto de huecos sin tope |
| `eval-funcional` | `03bab4b4` | 80 | Ver nota | 70, 94, 91, 95 y 93: una columna hueca queda separada de su base, sin aviso y con los valores por defecto |

El evaluador funcional llama bloqueo a la columna separada. No es pérdida de datos ni un recorrido que no se complete, y sale igual en `main` (comprobado: misma sección, 101,8 mm² a 3,1 mm). Mientras evaluaba vio en `git diff` el anexo con una nota de código anterior; dice que ya tenía casi todas las mediciones y que no la usó.

Lo que falta para retomarla está en el [anexo](ANEXO_DESPUES_DEL_24.md), y la decisión en la consulta 54.

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| `eval-codigo`, primera | Opus | 6 min | 204 mil |
| `eval-codigo`, segunda | Opus | 9 min | 190 mil |
| `eval-codigo`, tercera | Opus | 12 min | 189 mil |
| `eval-funcional` | Opus | 14 min | 207 mil |

La sesión del lote (Opus 5.6, `claude-opus-5-6`, esfuerzo alto) programó y coordinó, sin agentes de desarrollo: 18:27 a 21:00.

## 25-dic-2026 · Lote V: recorridos intermitentes estabilizados (cerrado y unido)

Encargo del orquestador, de noche y sin el autor. Solo pruebas: no se tocó el producto, ni umbrales, ni valores esperados. Rama `test/lote-v-recorridos-estables` desde `566b6029`. Sin evaluadores.

**Las tres causas comunes, todas de las pruebas:**

1. **El enlace con el visor.** Los ayudantes buscaban el módulo del visor en la lista de recursos del navegador, que guarda 250; la carga pide unos 1 700. El módulo caía entre los puestos 102 y 196 (seis cargas medidas) y, si pasaba de 250, salía «el visor no está montado». Ahora se lee la dirección del propio código servido.
2. **La pantalla de carga** sigue encima alrededor de 1,2 s después de «Manifold WASM Listo» y recibía los clics y Escape.
3. **La cámara en movimiento:** el encuadre animado de la pieza nueva pisaba la cámara que ponía la prueba.

El arreglo está en `e2e/visor-helpers.ts` (`sinPortada`, `enlazarVisor`, `camaraQuieta` y `ponerCamara`), y `enlazarStores` ya espera la pantalla de carga, así que llega a casi todos los recorridos. Aparte: `qa25h-repartir:77` leía el botón sin esperar; `qa22-ajustes:212` deja pasar 10 cuadros tras F2 (motivo en el [anexo](ANEXO_DESPUES_DEL_24.md)); «Importar» de `qa29-avance-cancelar` usa un modelo de 1,2 millones de triángulos, porque el anterior terminaba antes de poder verlo, y se omite con motivo si falta; y el `testIgnore` del proyecto `chromium` vuelve a excluir `e2e/docs/`.

**Repeticiones** (con ventana, `--workers=1`, `--trace=off`). Son la suma de dos corridas con el código definitivo, de 3 y 7 vueltas, más la corrida general; **no una sola de `--repeat-each=10`**, porque la primera pasó su tope de tiempo. Ninguna falló:

| Recorrido | Vueltas en verde |
|---|---|
| `qa24-iman` entero | 10 de 10 |
| `qa25g-marca:38`, `qa25h-repartir:77`, `qa16:84`, `qa22-ajustes:212`, `qa27-herramientas:141`, `ux8-avisos-barra:69`, `qa29-avance-cancelar` «Importar» | 10 o más |
| `ux10-arrastrar`, `rediseno-panel-contexto:102`, `ux6-medir`, `ux7-encuadre:113`, `ux3-forma-encuadre:51`, `qa31:257`, `reales-ui-avisos-medir:35`, `ux6-vista-barra`, `qa27-herramientas:157`, `qa22-ajustes:668`, `qa29-avance-cancelar:548` | 9 o 10, más la corrida general |
| `qa23-arrastrar-asistentes:74` | 10 o más por cada una de las tres vistas |

Antes de corregir, `qa23-arrastrar-asistentes:74` fallaba 2 de 3.

**Corrida general:** 136 de los 240 archivos, más `qa24-iman` aparte, en ocho tandas: 1 002 verdes, 3 fallas y 16 omitidas. Entraron todos los recorridos modificados y los que importan directamente los ayudantes modificados. Los otros 103 quedaron para una segunda vuelta la misma noche (abajo).

| Clase | Casos | Cuáles |
|---|---|---|
| (a) Defecto del producto | 0 | — |
| (b) Prueba vieja | 1 | `rediseno-panel-contexto:151`, rótulos a 1280 px: no se cambió, es la consulta 55 |
| (c) Intermitente | 1 | `qa29-avance-cancelar` «Exportar» con botón: la segunda exportación terminó antes de contestar «¿Cancelar?». Se pasó al modelo de 1,2 millones de triángulos: 20 de 20 (10 con botón y 10 con Esc). Con el modelo anterior, al repetirla 10 veces, 9 se omitieron por rápidas y 1 falló |
| (d) Ya conocida | 1 | `qa23-arrastrar-asistentes:417`, arrastre de un modelo pesado: 6,2 s con un tope de 4,2 |

**Siguen fallando o pueden fallar, por el producto:** `centro-mensajes-usab:43` (foco al cerrar un aviso), `qa28-teclado-herramientas:36` (campo tapado a 1024 px), `qa23-arrastrar-asistentes:417` y `repartir-separar-partes:53`. En estas corridas el primero y el segundo pasaron, y los otros dos fallaron. Están en el [anexo](ANEXO_DESPUES_DEL_24.md).

**Rendimiento, solo diagnóstico:** `simplifyMeshopt` no se cuelga, es larga (unos 75 min). `splitShellUnion`: el tiempo crece en proporción a los triángulos y se va en separar las partes (26 %), comprobar que se cruzan (30 %) y unirlas (49 %). Detalle en el anexo.

**Suites:** `npx vitest run --maxWorkers=4` 905 archivos y 1 omitido, 7 197 pruebas en verde y 2 omitidas; `npm run build` correcto. No se corrió `npm run mcp:test`: no cambió nada del servidor MCP.

**Segunda vuelta, los 103 archivos restantes** (sobre `main` `8633df6a`, de 1:36 a 2:42, con el servidor reiniciado entre tandas): 463 casos, 450 verdes, 1 falla y 12 omitidas.

| Tanda | Archivos | Verdes | Fallas | Omitidas |
|---|---|---|---|---|
| 9: placas, Simplificar, `qa10` a `qa14` | 14 | 133 | 0 | 5 |
| 10: `qa15` a `qa21`, `rediseno-*`, `ux-*` | 33 | 131 | 0 | 6 |
| 11: avisos, encaje, `gen-ui-*`, importar | 22 | 107 | 0 | 1 |
| 12: `reales-ui-*`, reparar, repartir, `foco-*` | 34 | 79 | 1 | 0 |

- **La falla ya estaba anotada:** `repartir-separar-partes:53`, la casilla queda bajo el borde a 1024×700. Es del producto y no se corrigió.
- **Ninguna falla nueva**, ni intermitente ni en `foco-*`. No hubo que corregir pruebas ni abrir otra rama.
- **Omitidas:** 6 por falta de los archivos de muestra de `.eval-tmp/qa-interfaz/fx` (`qa-interfaz-2` e `import-export`), 4 de `rediseno-capturas`, que corre solo a pedido, y 2 de `qa6-ui` que no aplican a los cortes verticales.

**Entre las dos vueltas corrieron los 240 archivos:** 1 452 verdes, 4 fallas (tres ya anotadas y una corregida) y 28 omitidas, más `qa24-iman`.

**Límite de este registro:** las cifras de repeticiones salen de sumar corridas.

Sin agentes. La sesión (Opus 5.6, `claude-opus-5-6`, esfuerzo alto) trabajó de 21:00 a 1:35 y de 1:36 a 2:45.

## 25-dic-2026 · Lote W, tercera ronda (código 87, funcional 84; sin unir)

Autorizada por el autor (consulta 54), acotada a cuatro arreglos y última. Rama `fix/lote-w-motor`; último código `04a2aa7d`, y `cd3b05f4` solo cambia un recorrido. **No se unió a `main`:** la nota funcional quedó un punto bajo 85. No se corrigió nada después de las notas.

**Qué cambió:** (1) el orificio de drenaje mide la sección que queda a todo su largo (`drainSections.ts`); (2) si abajo no cabe, busca en todo el piso del hueco y dice a qué altura quedó; (3) Comprobar encaje mide el contacto por zona separada; (4) el reparto de huecos tiene tope de trabajo (62 huecos con 96 800 triángulos por parte: de 11,5 a 0,66 s).

**Suites** (sobre `04a2aa7d`): `npm test` 912 archivos y 1 omitido, 7 310 pruebas en verde y 2 omitidas; `npm run mcp:test` 74 archivos, 401; `npm run build` y `docs:enlaces` correctos. Rendimiento del área: 9 archivos en verde y 3 omitidos.

**Recorridos en navegador** (42 archivos del área, con ventana, `--workers=1`, sobre `cd3b05f4`): 347 pasan, 2 omitidos, ninguna falla. Antes de esa corrida falló «hongo en punta» de `qa36-motor-avisos`: su texto esperado se había cambiado en esta ronda por el de «más arriba» y la pieza queda sin orificio, así que volvió al anterior. Se agregó uno con una losa sobre columnas huecas.

**Comparación con `main` en Ahuecar:** 82 combinaciones, 62 idénticas y 20 distintas por no cortar o acortar algo. Esa comparación no incluía bases delgadas con columna, que es donde falla.

| Evaluación (a ciegas, evaluadores nuevos) | Nota | Bloqueos | Por punto (drenaje, volumen, encaje, Reparar, roscas) |
|---|---|---|---|
| `eval-codigo` | 87 | No | 86, 88, 84, 87 y 96 |
| `eval-funcional` | 84 | No | 70, 92, 95, 90 y 96 |

**Lo que bajó la nota funcional, ambos del lote:** una copa de base 5 mm queda sin orificio en 34 s, y `main` lo hace en 5,9 s (medido también por la sesión); y el radio que ofrece el aviso puede no resolver el caso (medido por el evaluador). Detalle en el [anexo](ANEXO_DESPUES_DEL_24.md).

**Límite:** `eval-codigo` corrió a la vez que los recorridos, así que sus tiempos pueden salir altos.

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| `eval-codigo` | Opus | 7 min | 198 mil |
| `eval-funcional` | Opus | 27 min | 202 mil |

La sesión del lote (Opus 5.6, `claude-opus-5-6`, esfuerzo alto) programó y coordinó, sin agentes de desarrollo: 2:55 a 5:20.

## 25-dic-2026 · Lote X: defectos que mostraron los recorridos y versión 0.6.3 (código 88, funcional 93; unido)

Encargo del orquestador, sin el autor. Carril funcional. Rama `fix/lote-x-recorridos` desde `f1bc76cf`; último código evaluado `ca1e1cee`. Después solo cambiaron el número de versión, documentos y dos pruebas.

**Qué hace:** (1 y 2) un cuerpo de panel que se desplaza mantiene a la vista el control con foco cuando cambia el contenido, el pie o la ventana (`useKeepFocusVisible.ts`, común a los paneles de operación y de acción); (3) la guarda del foco espera tiempo y cuadros de dibujo, contados desde la caída (`focusSettle.ts`); (4) deshacer Ahuecar cierra la vista de interior; (5) «Enderezar» en el aviso de un OBJ sin eje (`straightenImport.ts`), y aviso con el giro a mano como módulo, al reemplazar y fuera de Imprimir; (6) aviso del `.mtl` que faltó; (7) los seis recorridos que se omitían arman sus muestras; (8) versión 0.6.3, sin etiqueta y sin compilar.

**Punto 6, «también en el resultado del comando»:** no hay comando ni herramienta MCP que importe OBJ. El aviso es del motor y pasa por el mismo camino que los demás hacia la respuesta del bus, así que saldría si se agrega uno; no hay prueba de eso.

**Suites** (sobre `ca1e1cee`): `npx vitest run --maxWorkers=4` 908 archivos y 1 omitido, 7 233 pruebas en verde y 2 omitidas; `npm run mcp:test` 73 archivos, 398; `npm run build` y `docs:enlaces` correctos. Con la 0.6.3 se repitieron MCP, build, `docs:enlaces`, `cargo check` y las pruebas de versión y reglas del repositorio.

**Recorridos en navegador** (con ventana, `--workers=1`, sobre `ca1e1cee`): 466 pasan, 1 falla y 2 omitidos. Los seis del punto 7 ya corren y no mostraron defectos del producto. `qa28-teclado-herramientas:36`, 5 de 5; `qa37` prueba además con 0, 200 y 1500 ms antes de tabular.

- **La falla** (`qa28-teclado-menus:86`) y otra suelta de la primera vuelta (`qa28-teclado-herramientas:109`) son de las pruebas: leían el foco antes de que el submenú lo tomara. La segunda falla igual con el código de `main` (2 veces en unas 25 repeticiones); la primera no alcanzó a correr con ese código. Ahora esperan el foco: 15 de 15 al repetirlas, hasta que las cortó el tope de tiempo.

| Evaluación (a ciegas, Opus, evaluador distinto cada vez) | Código | Nota | Bloqueos | Por punto y qué encontró |
|---|---|---|---|---|
| `eval-codigo`, primera | `277ffa2e` | 84 | No | 86, 82, 91, 80, 82 y 86: el aviso manual se recortaba en 5 de 6 idiomas; acusaba un `.mtl` que sí venía; la espera del foco se contaba desde otro cambio |
| `eval-codigo`, segunda | `d5d62f5d` | 86 | No | 88, 93, 85, 86, 79 y 88: «Enderezar» rechazado quedaba como ya aplicado; aviso falso con colores por vértice |
| `eval-funcional`, primera | `d5d62f5d` | 87 | No | 96, 93, 96, 92, 76 y 89: con un modelo real y varias advertencias, «Enderezar» no quedaba a la vista |
| `eval-codigo`, tercera | `ca1e1cee` | 88 | No | 88, 94, 91, 84, 87 y 90 |
| `eval-funcional`, segunda | `ca1e1cee` | 93 | No | 96, 94, 97, 92, 93 y 90 |

La primera evaluación funcional corrió después de la primera ronda de corrección. Las dos rondas permitidas se usaron; lo que encontraron las últimas evaluaciones no se corrigió y está en el [anexo](ANEXO_DESPUES_DEL_24.md).

**Pruebas revisadas y actualizadas:** `qa34-obj-eje`, `qa28-teclado-herramientas`, `qa28-teclado-menus`, `qa-interfaz-2`, `import-export`, `e2e/docs/helpers.ts`, `exportObj.store`, `modelImportSession`, `sectionViewCut` e `importOrientationStore`; nuevas `qa37-recorridos-1024`, `keepFocusVisible`, `focusSettle` y `straightenImport.store`. Revisadas sin cambios: los recorridos de Foco, avisos, Repartir, importación y encuadre.

**Límite:** las capturas de las guías no se regeneraron: ninguna muestra el aviso del OBJ, y la ayuda que ahora comparten (`e2e/docs/helpers.ts`) no se probó corriéndolas.

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| `eval-codigo`, primera | Opus | 7 min | 191 mil |
| `eval-codigo`, segunda | Opus | 4 min | 187 mil |
| `eval-funcional`, primera | Opus | 28 min | 235 mil |
| `eval-codigo`, tercera | Opus | 4 min | 172 mil |
| `eval-funcional`, segunda | Opus | 28 min | 216 mil |

La sesión del lote (Opus 5.6, `claude-opus-5-6`, esfuerzo alto) programó y coordinó, sin agentes de desarrollo: 5:16 a 9:15.

## 25-dic-2026 · Instalador 0.6.3 (compilado, sin publicar)

Compilado por el orquestador a las 9:14 con `npm run instalador` sobre `ab5e0fa8`, con los lotes T, V y X dentro. Sin firmar. **No está publicado en GitHub** ni tiene etiqueta: espera la respuesta del autor a la consulta 52.

| Archivo (en `instaladores/`) | Bytes | SHA-256 |
|---|---|---|
| `Kurra Studio_0.6.3_x64-setup.exe` | 15 597 556 | `ebf0cf9ddd307c6c55f173ee77e03e644bffeb777ec8ae8f70dc91e723be481c` |
| `Kurra Studio_0.6.3_x64_en-US.msi` | 17 539 072 | `b09c0b7d246b6a77e6caad012b977dabe5dcd1d3adae733ea305bcd45c448aaa` |

- **Comprobado:** la compilación terminó con código 0 en unos 5 minutos; los dos archivos y `SHA256SUMS.txt` están en `instaladores/` (verificado con `sha256sum -c`); `kura3d.exe` abrió con el título «Kurra Studio — Estudio de Modelado 3D», respondió a los 12 s y cerró con código 0.
- **Sin comprobar:** instalar con el `.exe` o el `.msi` (no se instala la app en el equipo del autor) y usar la app instalada.
- Los 0.6.2 quedaron en `instaladores/anterior-0.6.2/` (sumas verificadas antes de compilar); siguen `anterior-0.6.1/` y `publicada-0.6.0/`.
- **Lectura del orquestador sobre el cierre del lote X:** `main` = `origin/main` = `ab5e0fa8`, sin copia ni rama del lote, el puerto 5189 libre y ninguna etiqueta nueva, comprobado a las 9:09; CI y CodeQL sobre ese commit seguían en curso a las 9:15 (resultado en la sección siguiente). Las notas (código 88, funcional 93) son de su sesión. El lote Y no partió: el X cerró después de las 7:30.

## 25-dic-2026 · Después del lote X: CI, recorrido principal y capturas (solo pruebas)

Hecho por el orquestador, sin agentes ni evaluadores (solo cambia una prueba).

- **CI de `ab5e0fa8`:** CodeQL en verde; en CI falló un paso, el recorrido principal sobre la compilación de producción (`flujo-principal:395`, proyecto multicolor), con el cuadro «Descartar borrador» abierto tapando el botón «Proyecto». Las 11 corridas anteriores de `main` habían pasado. El reintento del mismo paso pasó en verde.
- **Causa, de la prueba y no del producto:** al recargar, el recorrido apretaba «Descartar» en el aviso del borrador solo si ya estaba a la vista, y nunca respondía el cuadro de confirmación que ese botón abre. Pasaba cuando el aviso salía después de mirar. Reproducido en local sobre la compilación de producción, sin ventana: 1 falla en 6; con el servidor de desarrollo y ventana, 3 de 3 en verde.
- **Arreglo:** `recargarYReabrir` en `e2e/flujo-principal.spec.ts` espera el aviso hasta 5 s y confirma el cuadro, igual que `descartarBorrador` de `e2e/qa26-helpers.ts`. Con el arreglo, el archivo entero 4 veces sobre producción y sin ventana: 24 de 24.
- **No se sabe** si el lote X cambió el momento en que sale el aviso; la prueba tenía la carrera desde antes.
- **Capturas de las guías** (pendiente que dejó el lote X): `npm run docs:capturas` sobre `ab5e0fa8`, 55 pasan y 1 omitida en 18 min, así que la ayuda compartida `e2e/docs/helpers.ts` funciona. Las imágenes regeneradas no se guardaron: las guías siguen como «guía pendiente» del carril funcional.

## 25-dic-2026 · Lote W2: cuatro defectos del motor, sin el orificio de drenaje (código 88, funcional 90; unido)

Pedido por el autor (consulta 56). Carril funcional. Rama `fix/lote-w2-motor` desde `8ad96e83`. Trae de `fix/lote-w-motor` cuatro de sus cinco arreglos; el orificio de drenaje queda como en `main`.

**Qué hace:** (1) cada hueco se resta a la parte que lo encierra, y si no se puede decidir el volumen se marca aproximado (`cavityAssignment.ts`); (2) dos piezas que solo se tocan en una arista o un punto no salen «Justo», con el contacto medido por zona separada; (3) Reparar cuenta solo las caras que traía la malla; (4) el diálogo de roscas acepta hasta 1,5 mm de holgura, como el motor.

**El drenaje no cambió:** los archivos del orificio, el panel de Ahuecar, el servidor MCP y su guía salen sin diferencias con `main`. De los 126 archivos de los que depende `hollow.ts` cambiaron 4: tres de textos y `engineErrors.ts`, que suma el código `CAVITIES_CROSSED`. Se comprobó así y no comparando piezas antes y después con esta rama; `eval-funcional` ahuecó un cubo y dio el volumen exacto.

**Ronda 1** (tras la primera evaluación de código): un hueco que cambiaba de parte no se veía al repartir los siguientes y el volumen podía salir mal sin aviso (358 400 en vez de 356 800 mm³ en el caso del evaluador; también pasaba en la rama del lote W); los sólidos temporales se liberan aunque una operación falle; y el aviso concuerda con 1 y con varios. La segunda ronda no se usó.

**Suites** (sobre el código final): `npx vitest run --maxWorkers=4` 912 archivos y 1 omitido, 7 296 pruebas en verde y 2 omitidas; `npm run mcp:test` 73 archivos, 398; `npm run build` y `docs:enlaces` correctos. Rendimiento, de a un archivo: 8 en verde y 2 omitidos porque faltan sus modelos (`realVolumeFile`, `zonesCut`); tras la ronda 1 se repitieron `cavityAssignment` y `splitShellUnion`.

**Recorridos en navegador** (con ventana, `--workers=1`): 42 nombres de archivo del área antes de la ronda 1, 233 pasan, 1 omitido y ninguna falla. Con el código final se repitieron los de volumen, Dividir, encaje, `qa36` y `flujo-principal`: 49 pasan, 1 omitido y ninguna falla.

| Evaluación (a ciegas, Opus, evaluador distinto cada vez) | Código | Nota | Bloqueos | Por punto (volumen, encaje, Reparar, roscas) |
|---|---|---|---|---|
| `eval-codigo`, primera | antes de la ronda 1 | 89 | No | 78, 90, 93 y 96 |
| `eval-codigo`, segunda | final | 88 | No | 87, 88, 82 y 95 |
| `eval-funcional` | final | 90 | No | 94, 86, 95 y 84 |

Lo que encontraron y no se corrigió está en el [anexo](ANEXO_DESPUES_DEL_24.md). Lo principal: una rosca chica con mucha holgura sale inservible sin aviso, y ahora también se llega desde el diálogo.

**Límites:** `eval-funcional` dice que conocía los umbrales, porque `CLAUDE.md` se carga solo; usó Dividir y Ahuecar por comando y el corte por zonas solo por el motor.

**Pruebas revisadas y actualizadas:** nuevas `cavityAssignment` (con su prueba de rendimiento), `fitCheckEdgeContact`, `repairOwnFaces`, `ThreadClearanceRange` y `e2e/qa36-motor-avisos`; actualizadas `fitCheckCutJoint`, `fitCheckPanel`, `realVolumeThreshold`, `zonesCavity`, `zonesCrossedShells`, `repairSummaryText` y `ux6Plurals`. Revisados sin cambios: los recorridos de volumen, Dividir, encaje, Reparar, roscas y Ahuecar.

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| `eval-codigo`, primera | Opus | 8 min | 188 mil |
| `eval-codigo`, segunda | Opus | 4 min | 183 mil |
| `eval-funcional` | Opus | 22 min | 246 mil |

La sesión del lote (Opus 5.6, `claude-opus-5-6`, esfuerzo alto) programó y coordinó, sin agentes de desarrollo, desde las 13:19.

## 25-dic-2026 · Lote Y: avisos equivocados del motor, segunda tanda (código 93, funcional 88; unido)

Aprobado por el autor. Carril funcional. Rama `fix/lote-y-avisos` desde `81daca70`. No cambia ningún algoritmo de geometría: solo qué se informa y cuándo.

**Qué hace:** (1) si no se pudo comprobar si las partes se cruzan, el volumen sale aproximado y lo dice, sin afirmar un cruce; con huecos cruzados habla de los huecos; (2) `PARTS_OVERLAP` en la unidad elegida, y en mm³ por comando y MCP; (3) el informe de imprimibilidad nombra su cama y, si cambia, queda desactualizado con botón para volver a revisar; (4) `FIT_ALTERNATIVE_UNAVAILABLE` nombra la alternativa y el motivo como los ve el usuario; (5) exportar por MCP sin contenido es un error que no toca el disco, y dos OBJ a la vez no comparten el `.mtl`; (6) base y relieve de Imagen a 3D en `OPERATION_DEFAULTS.imageRelief`; (7) un rechazo de «Crear cubo de ejemplo» se avisa.

**Decidido en el lote:** en 3, marcar y ofrecer el botón en vez de recalcular solo. En 6 manda el valor del diálogo (1,2 y 3,2 mm): el motor sin parámetros pasa de 2,4 a 3,2 de relieve en la litofanía y de 2 + 2 a 1,2 + 3,2 en la silueta; el usuario ve lo mismo. No existe comando ni herramienta MCP de imagen a 3D: la prueba compara el diálogo con el motor.

**Correcciones tras evaluar código** (no por nota, que ya era 90): el informe se perdía sin aviso si otra placa recolocaba la de la pieza mientras se analizaba; más tipos, comentarios y pruebas. El mismo evaluador revisó ese commit y subió su nota de 90 a 93; no fue un evaluador nuevo.

**Suites** (sobre el código final): `npx vitest run` en dos partes, 914 archivos y 1 omitido, 7 311 pruebas en verde y 2 omitidas; `npm run mcp:test` 73 archivos, 405; `npm run build`, `docs:enlaces`, `docs:mcp -- --comprobar` y `cargo check` correctos.

**Recorridos en navegador** (con ventana, `--workers=1`): nuevo `qa38-avisos-motor-2` (4 pasan, repetido con el código final); 13 archivos vecinos antes del último commit, 139 pasan, 1 omitido y ninguna falla.

| Evaluación (a ciegas, Opus) | Código | Nota | Bloqueos | Por punto (1 a 7) |
|---|---|---|---|---|
| `eval-codigo` | antes del último commit | 90 | No | 92, 92, 87, 92, 93, 90 y 84 |
| `eval-codigo`, mismo evaluador | final | 93 | No | 95, 95, 92, 94, 93, 94 y 90 |
| `eval-funcional` | final | 88 | No | 95, 70, 89, 88, 95, 97 y 95 |

**Lo principal que encontró `eval-funcional`** (anterior al lote, sin corregir): con la app conectada, el servidor MCP descarta los avisos y el código de error de todas las herramientas, porque el esquema de la respuesta del puente no los declara. `PARTS_OVERLAP` sale en la app y por comando, pero no llega al agente. Está primero en el [anexo](ANEXO_DESPUES_DEL_24.md).

**Pruebas revisadas y actualizadas:** nuevas `starterCubeRejected`, `imageTo3DDefaults` y `e2e/qa38-avisos-motor-2`; actualizadas `realVolume.store`, `realVolumeFatal`, `realVolumeStat`, `cavityAssignment`, `partsOverlapWarning`, `printabilityPlates` (app y MCP), `fitToBedOperation`, `fitToBedTool`, `ImageTo3DDefaults`, `exportObjTool` y `splitZonesCutWarnings`. Revisados sin cambios: los recorridos de volumen, Preparar malla, placas con cama propia, Ajustar a la impresora, Ajustes y las capturas de la guía.

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| `eval-codigo` (dos pasadas) | Opus | 5 y 2 min | 208 mil |
| `eval-funcional` | Opus | 13 min | 271 mil |

La sesión del lote (Opus 5.6, `claude-opus-5-6`, esfuerzo alto) programó y coordinó, sin agentes de desarrollo, desde las 16:32.

## 25-dic-2026 · Lote Y2: avisos que no llegaban por MCP, y restos del lote Y (código 89, funcional 87; unido)

Decidido por el orquestador dentro del pedido del autor de cerrar todas las correcciones. Carril funcional. Rama `fix/lote-y2-mcp` desde `14ff2fad`. No cambia ningún algoritmo de geometría.

**Qué hace:** (1) con la app conectada, los avisos y el código de un error pasan por el puente, validados y con topes, y un comando que no hizo nada responde el motivo que muestra la app; (2) el informe de imprimibilidad no desaparece al deshacer un cambio de cama ni al agregar una placa; (3) «Estudio 3D Libre» no mide contra 400 mm; (4) un error sin motivo se lee en los 6 idiomas; (5) exportar por MCP comprueba el formato y los triángulos antes de escribir; (6) pedir `split` en Ajustar a la impresora dice con qué herramienta se hace. Lo decidido, en `DECISIONES.md`.

**Precisión sobre el encargo:** `PARTS_OVERLAP` sale al separar, no al medir; medir lo informa en `crossingParts` y `volumeNote`. Así se probó.

**Ronda de corrección (una):** el funcional quedó en 84. Las booleanas sin contacto, separar por color sin pintura y agrupar una sola pieza llegaban como «No se pudo completar», y un OBJ cortado o un 3MF dañado reemplazaba al bueno. Se corrigió y se repitieron las dos evaluaciones con evaluadores nuevos. El 3MF dañado por dentro sigue pasando en parte: está en el [anexo](ANEXO_DESPUES_DEL_24.md).

**Suites** (sobre `19959a16`; después solo cambiaron comentarios y documentos): `npx vitest run` en dos partes, 7 324 pruebas en verde y 2 omitidas, más `repoRules`, que falló por un archivo temporal de la sesión y pasó al quitarlo; `npm run mcp:test` 74 archivos, 425; `npm run build`, `docs:enlaces` y `docs:mcp -- --comprobar` correctos. `cargo check` se corrió antes de la ronda; el lote no toca Rust.

**Recorridos en navegador** (con ventana, `--workers=1`): `qa38-avisos-motor-2` ampliado, 5 pasan, repetido tras la ronda; 6 archivos vecinos antes de la ronda, sin fallas (la primera corrida la cortó su propio tope y se repitió la parte que faltaba).

| Evaluación (a ciegas, Opus) | Código | Nota | Bloqueos | Por punto (1 a 6) |
|---|---|---|---|---|
| `eval-codigo` | antes de la ronda | 90 | No | 90, 93, 91, 85, 92 y 87 |
| `eval-funcional` | antes de la ronda | 84 | No | 72, 95, 93, 93, 80 y 95 |
| `eval-codigo`, nuevo | final | 89 | No | 85, 93, 93, 92, 86 y 94 |
| `eval-funcional`, nuevo | final | 87 | No | 84, 95, 97, 98, 76 y 97 |

**Pruebas revisadas y actualizadas:** nueva `liveBridgeResponse` (la app real por el WebSocket del puente); actualizadas `mcpSessionTestUtils`, `realVolumeTools`, `exportObjTool`, `fitToBedTool`, `printabilityPlates` (app y MCP), `fitToBedOperation`, `engineErrors`, `starterCubeRejected`, `commandBus`, `splitModule` y `e2e/qa38-avisos-motor-2`. Revisados sin cambios: Ajustar a la impresora (dos), placas con cama propia, Ajustes, Preparar malla y avisos de la barra.

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| `eval-codigo` | Opus | 7 min | 178 mil |
| `eval-funcional` | Opus | 16 min | 223 mil |
| `eval-codigo`, nuevo | Opus | 6 min | 207 mil |
| `eval-funcional`, nuevo | Opus | 20 min | 240 mil |

La sesión del lote (Opus 5.6, `claude-opus-5-6`, esfuerzo alto) programó y coordinó, sin agentes de desarrollo, desde las 17:32.

## 25-dic-2026 · Lote Drenaje: el orificio de drenaje de Ahuecar (código 88, funcional 87; unido)

Decidido por el orquestador dentro del pedido del autor de cerrar todas las correcciones. Carril funcional. Rama `fix/lote-drenaje` desde `64c20a34`; trae de `fix/lote-w-motor` solo el orificio. Volumen, encaje, Reparar y roscas no cambian.

**Qué hace:** (1) no corta patas, columnas, barras, tallos ni cuellos: se corre, sube o no se hace, y lo avisa; (2) las bases delgadas bajo un tallo o una columna quedan con su orificio; (3) el radio que ofrece está comprobado; (4) dice qué porcentaje le queda a una parte que pierde sección; (5) todo hueco cerrado y toda zona que no se vacía se avisa en el panel, los comandos y MCP; (6) la búsqueda tiene tope y libera lo que descarta, también si algo falla. Lo decidido, en `DECISIONES.md`.

**Rondas de corrección (dos).** Primera: memoria sin liberar ante una excepción, «ningún radio sirve» en falso, zonas de otras patas sin aviso y porcentaje errado en barras acostadas. Segunda: en piezas largas y angostas no encontraba lugar aunque lo había, falsa alarma en copas inclinadas, un radio ofrecido que vaciaba menos y canales de menos de 1 mm sin aviso.

**Comparación con `main`** (antes y después sobre las mismas piezas: copas, trofeos, columnas y mesas con bases delgadas, más las formas y giros del lote W): toda diferencia es «no corta» o «acorta menos», cada radio ofrecido se repitió y cumplió, y ninguna pieza con un orificio correcto en `main` quedó sin él. El hongo de tallo de 4 mm queda en 45 mm de alto (antes 15) y el de punta en 45 (antes 13,4).

| Pieza (pared 2,2, radio 4) | `main` | Rama |
|---|---|---|
| Copa base 5, tallo r4 | 5,4 s | 3,9 s |
| Trofeo del evaluador del lote W | 7,8 s | 4,4 s |
| Tres trofeos de la sesión del lote W | 7,6, 6,0 y 2,6 s | 5,3, 4,5 y 3,0 s |
| Losa sobre columnas huecas, base 2,5 | 2,1 s | 2,9 s |
| Mesa de patas macizas de 3,9 | 1,0 s | 1,1 s |
| Hongo de tallo de 4 mm | 0,95 s | 1,07 s |

Sobre el doble que `main` quedan solo piezas rápidas que no son casos fijos: cubos y placas (3 a 9 ms → 8 a 56 ms) y conos apoyados en su punta (0,23 a 0,42 s → 0,46 a 1,03 s), que ahora se corren para no perder la punta.

**Suites** (código final): `npx vitest run` 918 archivos, 7.440 pruebas en verde y 2 omitidas. En la corrida anterior, con otra carga a la vez, se cayó el proceso de `engineMemoryFailure`, que agota memoria a propósito; pasó 5 de 5 solo y la suite entera se repitió limpia. `npm run mcp:test` 75 archivos, 428; `npm run build`, `docs:enlaces` y `docs:mcp -- --comprobar` correctos. `cargo check` se corrió antes de las rondas; el lote no toca Rust.

**Recorridos en navegador** (con ventana, `--workers=1`): `qa36-motor-avisos`, 8 de 8 sobre el código final. Antes de las rondas, 10 archivos vecinos: 67 de 68, y el que cayó por el navegador (`dividir-hueco`) pasó 3 de 3 al repetirlo.

| Evaluación (a ciegas, Opus) | Código | Nota | Bloqueos |
|---|---|---|---|
| `eval-codigo` | inicial | 82 | No |
| `eval-funcional` | inicial | 79 | No |
| `eval-codigo`, nuevo | tras la ronda 1 | 82 | No |
| `eval-funcional`, nuevo | tras la ronda 1 | 86 | No |
| `eval-codigo`, nuevo | tras la ronda 2 | 88 | No |
| `eval-funcional`, nuevo | tras la ronda 2 | 87 | No |

**Pruebas revisadas y actualizadas:** nuevas `hollowDrainClear`, `hollowDrainOffer`, `hollowDrainNote` (panel y store), `hollowDrainTool` (MCP) y la medición de tiempo del orificio (`test:perf`); actualizadas `liveBridgeResponse` y `e2e/qa36-motor-avisos`. Tres pruebas usaban un cono que no era la figura que decían; se corrigieron.

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| `eval-codigo`, inicial | Opus | 7,5 min | 173 mil |
| `eval-funcional`, inicial | Opus | 21 min | 173 mil |
| `eval-codigo`, ronda 1 | Opus | 6,5 min | 177 mil |
| `eval-funcional`, ronda 1 | Opus | 17 min | 177 mil |
| `eval-codigo`, final | Opus | 6,5 min | 158 mil |
| `eval-funcional`, final | Opus | 10,5 min | 152 mil |

La sesión del lote (Opus 5.6, `claude-opus-5-6`, esfuerzo alto) programó y coordinó, sin agentes de desarrollo, desde las 19:02.

## 26-dic-2026 · Lote 3 de correcciones: restos de los lotes X y W2 (código 90, funcional 90; unido)

Lote n.º 3 de `PLAN_CORRECCIONES.md`, dentro del pedido del autor de cerrar primero todas las correcciones. Carril funcional. Rama `fix/lote-3-restos` desde `fbdd5ba8`.

**Qué hace:** (1) «Enderezar» no toca lo que ya se giró a mano y dice cuando no queda nada; (2) el aviso de materiales de un OBJ lee todas las líneas `mtllib` y distingue «una parte» de «todos los colores»; (3) una rosca con demasiada holgura se crea con aviso (`THREAD_LOW_GRIP`) en la app, los comandos y MCP, y la pareja ya no responde que enrosca; (4) las cuentas de Reparar dicen lo que son y el resumen queda a la vista junto con la advertencia de agujero grande; (5) la guía de Comprobar encaje explica «Justo». Lo decidido, en `DECISIONES.md`.

**Ronda de corrección (una).** Las dos notas iniciales ya pasaban; se usó para tres mensajes imprecisos que traía el propio lote: con una sola pieza de un OBJ girada decía «nada que enderezar»; una cara suelta se contaba dos veces por MCP; y al reparar varias piezas quedaba a la vista solo la última advertencia. **Después de la reevaluación** se corrigió una frase de la guía que era falsa (dos cilindros por defecto lado a lado salen «Bien», no «Justo»), medida en 8 casos; ese cambio de texto no se volvió a evaluar.

**La malla reparada y la rosca no cambian:** comparadas con `fbdd5ba8`, 315 mil mallas al azar de la sesión y unas 9 mil de los evaluadores salen idénticas, y 23 tuercas también. Las 622 cuentas de caras sobrantes que estaban infladas quedaron corregidas.

**Suites** (código final): `npx vitest run` 920 archivos, 7.490 pruebas en verde y 2 omitidas; `npm run mcp:test` 75 archivos, 429; `npm run build`, `docs:enlaces`, `docs:mcp -- --comprobar` y `cargo check` correctos.

**Recorridos en navegador** (con ventana, `--workers=1`): `qa34-obj-eje`, `qa36-motor-avisos` y `qa37-recorridos-1024`, 23 de 23 antes de la ronda; los 8 que toca la ronda se repitieron después, 8 de 8.

| Evaluación (a ciegas, Opus) | Código | Nota | Bloqueos |
|---|---|---|---|
| `eval-codigo` | inicial | 90 | No |
| `eval-funcional` | inicial | 87 | No |
| `eval-codigo`, nuevo | tras la ronda 1 | 90 | No |
| `eval-funcional`, nuevo | tras la ronda 1 | 90 | No |

El primer `eval-codigo` avisó que, al buscar la decisión del límite, vio notas antiguas de otros lotes de roscas; no las usó. Al segundo se le acotaron las carpetas.

**Pruebas revisadas y actualizadas:** nuevas `threadGrip` y `repairNotices.store`; ampliadas `straightenImport.store`, `modelImportSession`, `screwFitCommands`, `mcpScrewFit`, `repairOwnFaces`, `repairSummaryText`, `meshRepair` y `meshRepairScale`; y los recorridos `qa36` (rosca con holgura excesiva, resumen de Reparar) y `qa37` (dos OBJ con uno ya girado, dos líneas `mtllib`).

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| `eval-codigo`, inicial | Opus | 4 min | 178 mil |
| `eval-funcional`, inicial | Opus | 12,5 min | 214 mil |
| `eval-codigo`, final | Opus | 5 min | 177 mil |
| `eval-funcional`, final | Opus | 10 min | 224 mil |

La sesión del lote (Opus 5.6, `claude-opus-5-6`, esfuerzo alto) programó y coordinó, sin agentes de desarrollo, desde las 23:32 del 25-dic.

## 26-dic-2026 · Lote 3b: respuestas equivocadas por MCP y comandos (código 90, funcional 87; unido en la tercera ronda)

Lote n.º 3b de `PLAN_CORRECCIONES.md`. Carril funcional. Rama `fix/lote-3b-mcp` desde `61758feb`. Tras las dos rondas de la regla quedó en 89 y 84, un punto bajo el mínimo, y no se unió. **El autor aprobó una tercera ronda acotada** (consulta 58, 26-dic, 08:00) y ahí pasó: 90 y 87, sin bloqueos duros.

**Qué hace:** (1) `kura_transform_object` aplica todo lo que declara en un paso de deshacer, y en las 78 herramientas un argumento no declarado se rechaza; (2) el motivo de un comando es el suyo, no el de otro aviso; (3) `ungroup` bloqueado responde `locked`; (4) pintar un punto que no toca la pieza se rechaza; (5) un STL, 3MF u OBJ dañado no reemplaza al bueno; (6) los rechazos traen el mismo código con la app y sin ella; (7) exportar con un negativo sin aplicar avisa `EXPORT_NEGATIVE_NOT_APPLIED`. Lo decidido, en `DECISIONES.md`.

**Qué bajó la nota funcional en la segunda ronda** (la función 5, paridad con la app y sin ella, sacó 70; las otras cinco, entre 88 y 95):

1. **`kura_plane_cut` sin la app no respeta el lugar.** Un cubo de 20 mm en [30, 10, 0] cortado en X con `keptHalfPlacement: 'inPlace'` queda en X 34..40 con la app y en −3..3 sin ella; y al conservar las dos mitades de un corte en Z, la de arriba queda flotando en Z 10..20. **Ya estaba en `main`:** ese código no lo cambió el lote. Está en `planeCut` de `mcp-server/src/headlessEngine.ts`, que manda a `spread` la mitad que ya apoya en la cama. `keptHalfParity.test.ts` solo prueba el corte en Z con una mitad.
2. **Un agujero roscado con `targetId`, sin la app, sobre una pieza escalada o inclinada** queda a otra altura (con escala Z 2, 20 mm sobre la tapa) y responde éxito. **Es de este lote:** en `main` ese `targetId` se ignora sin la app. Sin escala ni inclinación coincide.
3. Menor: los nombres por defecto de una unión y de un SVG difieren entre los dos modos.

**Rondas de corrección (dos, el tope).** Primera: argumentos estrictos, opciones que la app no leía, cancelaciones, exportaciones simultáneas y nombres de archivo. Segunda: colocación por defecto, medidas que la primitiva no usa, `targetId`, códigos de orientar, rol y proyectar, y la revisión completa del 3MF y del par OBJ y MTL.

| Evaluación (a ciegas, Opus) | Código | Nota | Por punto | Bloqueos |
|---|---|---|---|---|
| `eval-codigo` | inicial | 90 | 94, 88, 95, 90, 89, 91 | No |
| `eval-funcional` | inicial | 77 | 66, 92, 96, 82, 78, 88 | No |
| `eval-codigo`, nuevo | tras la ronda 1 | 89 | 91, 92, 84, 86, 91, 92 | No |
| `eval-funcional`, nuevo | tras la ronda 1 | 80 | 95, 89, 97, 76, 64, 95 | No |
| `eval-codigo`, nuevo | tras la ronda 2 | 89 | 91, 84, 95, 89, 92, 93 | No |
| `eval-funcional`, nuevo | tras la ronda 2 | 84 | 93, 88, 95, 90, 70, 94 | No |
| `eval-codigo`, nuevo | tras la ronda 3 | 90 | 85, 93, 95, 93, 88, 94 | No |
| `eval-funcional`, nuevo | tras la ronda 3 | 87 | 95, 93, 96, 88, 74, 94 | No |

**Tercera ronda** (10:01 a 10:50, sobre `main` en `8eadd759`):

1. **Corte por plano.** La app y el modo sin ella tenían reglas distintas; ahora las dos usan `placeCutParts` (`src/core/scene/keptHalf.ts`). `keptHalfParity` compara las cajas con la app y sin ella en los 3 ejes, con una mitad y con las dos, y en cada `keptHalfPlacement`; cada caso con la cama libre, con otra pieza al lado y con la pieza girada y escalada.
2. **Agujero con `targetId`.** La altura salía de `stats`, que la app guarda sin escala ni giro y el modo sin interfaz con ellos. Ahora sale de la malla colocada. **Cambia también la app, solo en piezas inclinadas:** ahí el agujero podía quedar sin abrir la cara (cubo de 30 girado 30°) o en el aire (una barra acostada); ahora baja desde la superficie. Con la pieza derecha queda donde quedaba.
3. **OBJ dañado sin la app y pincel del comando:** ya estaban corregidos en `2c679774`. Se agregó una prueba para cada uno.
4. **Nombres de una booleana y de un SVG:** iguales en los dos modos.

**Lo que encontró la última evaluación:** `kura_mirror_object` con `ids` y sin `plane` refleja la pieza seleccionada y no la pedida. Ya estaba en `main` y se deshace con un paso; va primero en el anexo. También, la misma pieza dos veces en una lista se rechaza con la app y se acepta sin ella.

**Suites, tercera ronda** (código final): `npx vitest run` 7.570 en verde y 2 omitidas; `npm run mcp:test` 724; `npm run build`, `docs:enlaces`, `docs:mcp -- --comprobar` y `cargo check` correctos. Tras unir `main` y antes de programar: 7.570 y 676. Recorridos: `qa39-respuestas-comandos` (con uno nuevo de corte y agujero), `ux-escena-colocacion`, `ux4-nombres`, `ux7-encuadre`, `pareja-enrosca` y `qa25c-placas`, 41 de 41.

**Suites, segunda ronda:** `npx vitest run` 922 archivos, 7.523 pruebas en verde y 2 omitidas; `npm run mcp:test` 81 archivos, 674; `npm run build`, `docs:enlaces` y `docs:mcp -- --comprobar` correctos. `cargo check` correcto sobre `8d22bde4`; después no se tocó Rust.

**Recorridos en navegador** (con ventana, `--workers=1`): tras la ronda 2, `qa39-respuestas-comandos` (nuevo), `import-export`, `gen-ui-molde`, `roscas-largo-inicial` y `qa36-motor-avisos`, 17 de 17; y `dividir-pintura`, `qa26-dividir`, `qa26-patron-color-medir` y `dividir-zonas`, 32 de 32. Antes, sobre `8d22bde4`, otros 11 recorridos: 77 en verde y 1 omitido.

**Códigos de los rechazos sin la app (inventario del punto 6):**

| Dónde | Rechazo | Código |
|---|---|---|
| `headlessEngine.ts` | ids repetidos, listas vacías, material desconocido, `spacingMm` distinto, medida que la primitiva no usa | `invalid-params` |
| | objeto, grupo, perfil de impresora o región que no existe | `not-found` |
| | pieza bloqueada | `locked` |
| | objetivo usado como herramienta; plano que no corta; sin subestructuras; no paramétrico; referencia; negativo donde va un sólido; separar por color sin pintar o de un solo color; pincelada que no toca | `precondition` |
| | booleana sin contacto (antes, éxito sin objeto) | `BOOLEAN_NO_EFFECT` |
| | proyectar sin SVG o sin texto | `PROJECTION_EMPTY_SVG`, `PROJECTION_EMPTY_TEXT` |
| | molde sin piezas | `failed` |
| `headlessExport.ts`, `exportContent.ts` | nada que exportar | `precondition` |
| | contenido incompleto o dañado, de la app o propio | `failed` |
| `exportPaths.ts` | ruta o nombre no permitido | `invalid-params` |
| `modules/splitTools.ts` | `magnetWidthMm` | `invalid-params` |
| Grupos y otras herramientas que piden la app | sin la app | `precondition` |
| `toolDispatch.ts`, `bridge.ts` | solo lectura | `read-only` |
| | demasiadas llamadas a la vez | `busy` |
| | sin conexión, tiempo agotado, cierre o imprevisto | `failed` |

Excepción: lo que rechaza el esquema de la herramienta responde `MCP error -32602`, sin código propio, igual con la app y sin ella.

**Pruebas revisadas y actualizadas:** nuevas `askedParams`, `errorCodesParity`, `exportDamaged`, `paintMissed`, `transformParity`, `exportNegative`, `commandRefusal.store` y el recorrido `qa39-respuestas-comandos`; ampliada `exportObjTool`, cuyos archivos de ejemplo ahora son OBJ y MTL válidos. `dividir-pintura` y `qa26-dividir` pintaban por comando con el tamaño de pincel del panel; ahora el comando pinta siempre con 5 mm y `dividir-pintura` usa el pincel de la app. En la tercera ronda: ampliadas `keptHalfParity`, `askedParams`, `exportDamaged` y `paintMissed`; y `headlessUserAxes`, que esperaba la mitad de arriba flotando.

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| `eval-codigo`, inicial | Opus | 5,5 min | 257 mil |
| `eval-funcional`, inicial | Opus | 9,5 min | 259 mil |
| `eval-codigo`, tras la ronda 1 | Opus | 4,5 min | 266 mil |
| `eval-funcional`, tras la ronda 1 | Opus | 10 min | 292 mil |
| `eval-codigo`, tras la ronda 2 | Opus | 5 min | 303 mil |
| `eval-funcional`, tras la ronda 2 | Opus | 7,5 min | 214 mil |
| `eval-codigo`, tras la ronda 3 | Opus | 4,5 min | 289 mil |
| `eval-funcional`, tras la ronda 3 | Opus | 7,5 min | 213 mil |

La sesión del lote (Opus 5.6, `claude-opus-5-6`, esfuerzo alto) programó y coordinó, sin agentes de desarrollo, desde las 00:57 del 26-dic.

## 26-dic-2026 · Lote 3c de correcciones: restos del orificio de drenaje (código 86, funcional 88; unido)

Dentro del pedido del autor de cerrar primero todas las correcciones. Carril funcional. Rama `fix/lote-3c-drenaje` desde `6fef8187`.

**Qué hace:** (1) lo que queda detrás de un paso de menos de 0,8 mm de espesor cuenta como no vaciado y el aviso dice cuánto; en una base delgada, el orificio va donde llega a lo que hay arriba; (2) un hueco con arreglo ofrece un radio aunque otro no lo tenga, sin exigir a los demás más de lo que ya cumplen, y no se ofrece uno con el que la pieza se vacía menos; dos orificios en la misma parte suman lo que quitan; (3) si lo que pierde sección es el piso, el aviso lo dice (`reason: "floor"` por MCP); (4) las astillas que deja la perforación se botan. Lo decidido, en `DECISIONES.md`.

**Medido contra `main`** (misma máquina, corridas intercaladas, código inicial del lote):

| Pieza | `main` | Rama | Veces |
|---|---|---|---|
| Copa r28, pared 2,3 | 3,60 s | 4,16 s | 1,15 |
| La misma, girada 25° | 3,76 s | 4,12 s | 1,09 |
| La misma, escala 1,5 en X | 2,36 s | 2,48 s | 1,05 |
| Trofeo de placa 5 mm y columna de 40,5 | 4,05 s | 5,53 s | 1,36 |
| Hongo unido a caja con pies (dos huecos) | 2,03 s | 1,91 s | 0,94 |

Después de las rondas, los seis casos de `hollowDrain.perf.test.ts` siguen bajo su tope (1,5 veces `main`, dicho en veces lo que tarda ahuecar sin orificio). Con tres huecos difíciles sí es más lento que `main`: 4,2 contra 1,8 veces ahuecar sin orificio, medido por un evaluador antes de la segunda ronda.

| Caso | `main` | Rama |
|---|---|---|
| Copa girada 25°, sin vaciar (reales: 36.711 mm³) | avisa 70 | avisa 36.760 |
| Hongo y caja con pies, radio 4 | un aviso ofrece 1,5 y el otro nada | los dos ofrecen 1,5 y con él quedan hechos |
| Caja de 60×60 con radio 25 | «una pata, una columna…» | «buena parte del piso» |
| Copa derecha con escala 1,5 en X | 1 cuerpo y 3 astillas | 1 cuerpo |

**Ronda 1.** El primer `eval-codigo` dio 77: el volumen salía hasta 24 % bajo en huecos de 3 a 8 mm de alto, dos largueros unidos se avisaban como piso y un orificio cargaba con lo que otro quitó a una parte que no toca. El primer `eval-funcional` (88) encontró una pieza con un aviso falso de 690 mm³: `offset` de Manifold devolvía vacía una sección. Todo corregido, cada uno con su prueba.

**Ronda 2.** Las notas ya pasaban (88 y 86); se usó para una regresión de la ronda 1: si el primer radio que cabía vaciaba menos, no se seguía buscando. También un objeto que se liberaba dos veces si Manifold fallaba.

**Lo que encontró la última evaluación y no se corrigió** (sin rondas; está en el anexo con su geometría): una pieza de dos huecos en que uno sale sin radio aunque el del otro aviso resuelve los dos, y dos cosas que el evaluador atribuye a `main` por lectura, sin ejecutarlo: el radio ofrecido a veces no vacía nada habiendo otro mejor, y con el orificio «más arriba» no se nombra lo que queda sobre él detrás de un paso angosto.

**Suites** (código final): `npx vitest run` 922 archivos, 7.537 en verde y 2 omitidas; `npm run mcp:test` 75 archivos, 431 en verde; `npm run build`, `npm run test:perf` del ahuecado, `docs:enlaces`, `docs:mcp -- --comprobar` y `cargo check` correctos.

**Recorridos en navegador** (con ventana, `--workers=1`): antes de la evaluación, `qa36-motor-avisos` 12 de 12, `foco-rotulos` 2 de 2 y otros siete archivos que ahuecan, 60 de 60. Sobre el código final, `qa36-motor-avisos`, `dividir-hueco` y `ux7-encuadre`: 18 de 18.

| Evaluación (a ciegas, Opus) | Código | Nota | Bloqueos |
|---|---|---|---|
| `eval-codigo` | inicial | 77 | No |
| `eval-funcional` | inicial | 88 | No |
| `eval-codigo`, nuevo | tras la ronda 1 | 88 | No |
| `eval-funcional`, nuevo | tras la ronda 1 | 86 | No |
| `eval-codigo`, nuevo | tras la ronda 2 | 86 | No |
| `eval-funcional`, nuevo | tras la ronda 2 | 88 | No |

**Pruebas revisadas y actualizadas:** nuevas `drainPassage` y `hollowDrainMany`; ampliadas `hollowDrain.perf`, `hollowDrainTool` y `liveBridgeResponse` (mismo aviso con la app y sin ella), y el recorrido `qa36` (copa inclinada y piso). **Cambian dos valores esperados del lote Drenaje**, en `hollowDrainClear` y `hollowDrainOffer`: la mesa de patas huecas de 5 mm ya no ofrece radio, porque el canal de sus patas mide menos de 0,8 mm (criterio 1.2).

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| `eval-codigo`, inicial | Opus | 7 min | 162 mil |
| `eval-funcional`, inicial | Opus | 19,5 min | 218 mil |
| `eval-codigo`, ronda 1 | Opus | 10 min | 163 mil |
| `eval-funcional`, ronda 1 | Opus | 14,5 min | 173 mil |
| `eval-codigo`, final | Opus | 5,5 min | 163 mil |
| `eval-funcional`, final | Opus | 10 min | 150 mil |

La sesión del lote (Opus 5.6, `claude-opus-5-6`, esfuerzo alto) programó y coordinó, sin agentes de desarrollo, desde las 04:06.

## 26-dic-2026 · Lote 3d de correcciones: roscas, restos que son fallas (código 87, funcional 91; unido en la tercera ronda)

Dentro del pedido del autor de cerrar primero todas las correcciones. Carril funcional. Rama `fix/lote-3d-roscas` desde `5eb5e041`. Tras las dos rondas de la regla quedó en 80 y 76 y no se unió. **El autor aprobó una tercera ronda acotada** a Comprobar enroscado (consulta 59, 26-dic, 10:15) y ahí pasó: 87 y 91, sin bloqueos duros.

**Qué hace:** (1) Comprobar enroscado mide el agarre en la malla (`src/engine/screwGrip.ts`) o compara las medidas de las roscas, y dice cuál de las dos; si no puede, responde `unchecked`; (2) una pareja que no agarra deja un solo aviso, con Deshacer; (3) la holgura por defecto agarra en pasos de 0,25 mm o menos y el diálogo avisa los pasos muy finos; (4) `THREAD_LOW_GRIP` sale de `createThread` y llega a las recetas.

| Caso, M8 con 1 mm de holgura | `main` | Rama |
|---|---|---|
| Agujero ya restado de un bloque | enrosca | no enrosca (`loose`) |
| Tuerca escalada 1,2 en X | enrosca | no enrosca (`loose`) |
| Tuerca como macho y perno como hembra | enrosca | invertidos (`swapped`) |
| Tuerca a 60 mm | enrosca | no enrosca, por las medidas (`loose`, `threads`) |

| Evaluación (a ciegas, Opus) | Código | Nota | Bloqueos |
|---|---|---|---|
| `eval-codigo` | inicial | 85 | No |
| `eval-funcional` | inicial | 76 | No |
| `eval-codigo`, nuevo | tras la ronda 1 | 86 | No |
| `eval-funcional`, nuevo | tras la ronda 1 | 89 | No |
| `eval-codigo`, nuevo | tras la ronda 2 | 80 | No |
| `eval-funcional`, nuevo | tras la ronda 2 | 76 | No |
| `eval-codigo`, nuevo | tras la ronda 3 | 87 | No |
| `eval-funcional`, nuevo | tras la ronda 3 | 91 (por función: 90, 95, 88, 95) | No |

**Ronda 1.** Una tuerca apoyada en la cabeza del perno salía como choque (ya pasaba en `main`), una tapa de una vuelta salía «no enrosca» (del lote) y las recetas no avisaban con la app abierta. Corregido, cada uno con su prueba.

**Ronda 2.** Las dos notas ya pasaban (86 y 89). Se usó igual porque quedaba un «Enrosca» falso: un agujero que no agarra, corrido 0,1 a 0,4 mm. Eso quedó corregido. En la misma ronda se agregó una tolerancia para la tuerca apoyada con millonésimas de mm dentro de la cabeza, y esa tolerancia introdujo una falla peor: en una placa de 100 mm con rosca M3 deja pasar un cruce real. **El código de la ronda 1 (`731da421`) es el que obtuvo 86 y 89.**

**Lo que encontró la evaluación funcional de la ronda 2**, por gravedad: «Enrosca» falso con una tuerca junto a una pared (6 posiciones por vuelta calzan con la simetría del hexágono; por lectura, igual en `main`) e «invertidas» falso con el perno dentro de una caja (del lote; está también en el código de la ronda 1). Por punto: Comprobar enroscado 70, aviso único 95, pasos finos 88 y `THREAD_LOW_GRIP` 95.

**Ronda 3** (10:53 a 11:58, sobre `main` en `0cab2075`, con el lote 3b adentro). Regla: «Enrosca» solo cuando se comprobó; si no, `unchecked` con su motivo (`reason`: `apart`, `hole`, `axis`, `path` o `uneven`).

| Punto | Antes | Ahora |
|---|---|---|
| Placa de 100 mm con rosca M3 y avance equivocado, o corrida medio paso | `ok` y `loose` | choque; la tolerancia vale solo en las puntas de la hembra (0,0001 mm) y no depende de su tamaño |
| Tuerca junto a un poste a 6,6 mm | `ok` | choque; 7 posiciones por vuelta o más, que no calzan con un cuadrado ni un hexágono, y `path` si algo del macho queda donde gira la hembra |
| Perno dentro de una caja | `swapped` | `ok`; se lee solo la cara del macho frente a la hembra |
| Agujero con ranura, holgura 0,85, corrido 0,3 mm | `ok` | `loose`; las direcciones de la ranura quedan fuera de la cuenta |
| Las dos piezas asimétricas, o inclinadas | choque | `unchecked`, `axis` |

**Lo que encontró la última evaluación:** la última fracción de la vuelta no se prueba, así que un collar a 1,1 mm sobre la tuerca pasa por `ok` (por lectura, igual en `main`); y una tuerca buena corrida 0,1 mm sale «Sin holgura suficiente», con el consejo de subir la holgura. Van al anexo: el encargo pide unir lo evaluado, sin otra corrección después. El evaluador de código nota además que el lote agregó en su primera ronda el parámetro opcional `language` a `kura_check_screw_fit`; está documentado y la tercera ronda no agrega ninguno.

**Suites, ronda 3** (código final): `npx vitest run` 7.649 en verde y 2 omitidas; `npm run mcp:test` 727; `npm run build`, `docs:enlaces`, `docs:mcp -- --comprobar` y `cargo check` correctos. Tras unir `main` y antes de programar: 7.636 y 726. Recorridos `qa36-motor-avisos`, `tapa-roscada` y `pareja-enrosca`: 18 de 18. No se corrió `test:perf`.

**Suites, ronda 2:** `npx vitest run` 7.603 en verde y 2 omitidas; `npm run mcp:test` 433 en verde; `npm run build`, `docs:enlaces`, `docs:mcp -- --comprobar` y `cargo check` correctos. `npm run test:perf` completa se detuvo a los 13 minutos, con `splitShellUnion` en rojo; ese archivo no lo toca el lote y el anexo ya anota que supera su tope en la corrida completa. No se comparó contra `main`.

**Recorridos en navegador** (con ventana, `--workers=1`): 52 en verde y 1 omitido tras la ronda 1 (`qa36-motor-avisos`, `pareja-enrosca`, `tapa-roscada`, `acople-tuberia`, `qa26-formas`); 27 de 27 sobre el código final (los cuatro primeros más `roscas-largo-inicial`, `gen-ui-avisos` y `foco-rotulos`).

**Pruebas revisadas y actualizadas:** nuevas `screwGrip` y `runThreadWarnings`, con piezas compartidas en `screwFitCases`; ampliadas `threadGrip`, `screwFitCommands`, `recipeCommands`, `ThreadPairAndScrewFit` y `mcpScrewFit` (misma respuesta con la app y sin ella); y en `qa36`, el aviso único (antes esperaba dos), el paso fino y el agujero ya restado. Sin cambios y en verde: `threadPairFit`, `threadsEngagement`, `ThreadPairLength`, `runTapaRoscada` y `runAcopleTuberia`. En la ronda 3: ampliadas `screwGrip`, `screwFitCommands` y `mcpScrewFit` (una pareja por motivo, igual con la app y sin ella), y `qa36` espera el motivo.

| Agente | Modelo | Duración | Tokens |
|---|---|---|---|
| `eval-codigo`, inicial | Opus | 7 min | 180 mil |
| `eval-funcional`, inicial | Opus | 10,5 min | 207 mil |
| `eval-codigo`, ronda 1 | Opus | 10 min | 164 mil |
| `eval-funcional`, ronda 1 | Opus | 12 min | 197 mil |
| `eval-codigo`, ronda 2 | Opus | 5,5 min | 162 mil |
| `eval-funcional`, ronda 2 | Opus | 12 min | 178 mil |
| `eval-codigo`, ronda 3 | Opus | 8,5 min | 182 mil |
| `eval-funcional`, ronda 3 | Opus | 13 min | 190 mil |

La sesión del lote (Opus 5.6, `claude-opus-5-6`, esfuerzo alto) programó y coordinó, sin agentes de desarrollo, desde las 07:30.
