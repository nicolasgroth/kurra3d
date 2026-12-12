# Volumen de las piezas cuando el modelo se cruza consigo mismo

Estado: **aprobado por el autor el 11-dic-2026** (consulta 34, opción A, con el aviso como parte obligatoria). Escrito por el orquestador el 11-dic. **Criterios numerados fijados el 12-dic-2026**; el lote se lanza cuando el autor lo diga.

## El problema

Hay modelos formados por dos o más cáscaras cerradas que se atraviesan (por ejemplo, dos esferas metidas una en la otra sin estar unidas). Al dividir uno así, una pieza puede informar entre 1,7 % y 5,5 % más volumen del que tiene, sin ningún aviso. **La pieza se imprime bien**: lo que está mal es el número. Hoy ese número se ve en la información de la pieza y en el volumen de control de Dividir; el día que existan las estimaciones de material, saldrían infladas en la misma proporción.

Medido el 10-dic por el evaluador funcional del lote `fix/dividir-astillas` (la evidencia se borró con los temporales; los números están en `docs/EVALUACIONES.md`):

| Caso | Antes del lote | Después del lote |
|---|---|---|
| Dos esferas solapadas, cama de 40 mm | +28,8 % (44 piezas) | +4,04 % (27 piezas) |
| Esferas con barras finas, cama de 60 mm | +42,2 % (75 piezas) | +1,67 % sin conector; +5,55 % con espigas |

## Cómo está hoy (leído en el código)

- El volumen de cada pieza es el de su cuerpo (`src/engine/split/splitBodies.ts`).
- Después de cortar, `buildBodies` une los cuerpos **distintos** de una misma celda que se solapan (`mergeOverlappingInCells`, `splitOverlaps.ts`) y descuenta ese solape del «sólido real» (`solidVolumeOf`, `splitExecute.ts`).
- Lo que nadie revisa: un cuerpo que quedó como **uno solo** y se solapa consigo mismo. Su parte doble se cuenta dos veces y el control de volumen (tolerancia de 0,5 %) no lo ve, porque compara contra una cifra que tiene el mismo exceso.
- Que el exceso que queda venga de ese caso es lo que dijo el evaluador y lo que sugiere el código. **No está reproducido** después de borrar la evidencia.
- Ya existen dos herramientas que sirven: la detección de una malla que se cruza consigo misma por número de vueltas (`distanceSignCheck.ts`, la usa Ahuecar) y la unión de las cáscaras de un modelo (`hollow.ts`: separar en cáscaras y unirlas con Manifold).

## Qué se propone

Un lote chico, en este orden:

1. **Reproducir.** Una prueba con las dos esferas solapadas en cama de 40 mm que muestre el +4 % y diga en qué cuerpo queda. Sin esto no se toca nada más.
2. **Limpiar antes de cortar.** Si el modelo tiene dos o más cáscaras que se cruzan, unirlas antes de dividir (lo mismo que ya hace Ahuecar). El corte parte de un sólido sin dobles y el volumen de cada pieza sale exacto. La pintura por cara tiene que sobrevivir a esa unión.
3. **Si no se puede limpiar, avisar.** Si la unión falla, tarda demasiado en un modelo grande o no deja un sólido, la pieza queda como hoy y sale un aviso: «El volumen de esta pieza es aproximado: el modelo se cruza consigo mismo ahí.»

### Criterios de aceptación

Fijados por el orquestador el 12-dic-2026 sobre el borrador de cinco que aprobó el autor. No se cambian durante el lote: si uno resulta imposible o contradictorio, el lote se detiene e informa.

Definiciones. **Cáscara:** cada parte conexa y cerrada de la malla. **Se cruzan:** la unión de dos cáscaras tiene menos volumen que la suma de ambas (diferencia sobre `SPLIT_OVERLAP_EPS_MM3`). **Volumen real** de un modelo: el de la unión de sus cáscaras, calculado en la prueba con Manifold y sin usar el código del lote.

#### A. Diagnóstico primero

1. Antes de cambiar nada, pruebas que fallan reproducen el exceso con modelos generados (sin modelos reales): (a) dos esferas solapadas, cama de 40 × 40 × 40 mm; (b) dos esferas solapadas atravesadas por barras finas, cama de 60 × 60 × 60 mm, sin conector y con espigas. Se anota en el registro del lote cuánto exceso da hoy cada caso (referencia del 10-dic, con la geometría del evaluador: +4,04 %, +1,67 % y +5,55 %), en qué pieza queda y de dónde sale. **Si el exceso no se reproduce, o no viene de un cuerpo que se solapa consigo mismo, el lote se detiene e informa antes de programar nada más.** Se anota también por qué el lote de astillas resolvió el solape celda por celda y no antes de cortar, si el código o su historial lo dicen.

#### B. Unir antes de cortar

2. Cuando el modelo tiene dos o más cáscaras y al menos dos se cruzan, Dividir corta la unión de las cáscaras y no el modelo original. Con los casos del criterio 1 sin conector: ningún par de piezas se solapa más de 0,001 mm³; la suma de los volúmenes de las piezas más lo descartado coincide con el volumen real (tolerancia relativa 1e-6); no sale `SPLIT_PIECES_OVERLAP`; y el informe da como volumen sólido el real (`solidVolumeMm3`, y `volumes.solid` por MCP). Con espigas: la suma de las piezas difiere del volumen real en 0,5 % o menos, y el control `ASSEMBLY_VOLUME_MISMATCH` compara contra el volumen real.
3. Rige para todo lo que divide a través de `buildBodies`: por cama, por zonas y con cortes a mano. Cortar con un plano, separar por color y separar cuerpos quedan fuera; se anota qué hacen hoy con el caso (a).
4. Lo que no se cruza no cambia. Un modelo de una sola cáscara, uno de varias cáscaras que no se tocan y uno ahuecado (una cáscara con su cavidad) se dividen igual que hoy: mismas piezas, mismos volúmenes y mismos avisos, sin aviso nuevo. Las pruebas de Dividir que ya existen (`splitBodies`, `splitOverlaps`, `splitSliverOverlap`, hueco, zonas, cortes a mano) pasan sin cambiar valores. La unión por celdas que ya existe (`mergeOverlappingInCells`) no se quita.
5. Nunca se rellena una cavidad. Si el modelo tiene cavidades además de cáscaras que se cruzan (caso generado: dos esferas huecas solapadas), hay dos salidas válidas: la unión respeta las cavidades y una prueba lo demuestra contra el volumen real (cada cáscara exterior con sus cavidades restadas, y después la unión), o no se une y sale el aviso de «no se unió» del criterio 8. Se anota cuál quedó.
6. Pintura y color. En un modelo cuyas cáscaras se cruzan y que tiene colores por cara (caso generado: dos esferas solapadas, cada una de un color, y una con un trazo pintado), las caras exteriores de las piezas conservan su color: cada triángulo exterior lleva el color de la cáscara de la que viene. Si la unión no puede conservar la pintura, no se une y sale el aviso de «no se unió»; nunca se entrega una pieza despintada. Se anota cuál camino quedó.
7. Tope. La unión previa no corre sin límite. Una unión de Manifold no se interrumpe a la mitad, así que el tope se decide antes de empezar (triángulos y número de cáscaras), es una constante con nombre en `operationLimits.ts` y se fija midiendo: el lote anota cuánto tardan la detección y la unión con 2 cáscaras de 100 mil, 500 mil y 2 millones de triángulos en total, y con 50 cáscaras chicas, y pone el tope donde pasan de 10 s en este equipo. Sobre el tope no se une y sale el aviso de «no se unió»; una prueba fuerza ese camino con un tope inyectado. Si la unión falla o no deja un sólido cerrado, igual: Dividir sigue como hoy, con el aviso.

#### C. El aviso: el caso nunca queda en silencio

8. Dos avisos nuevos, cada uno con su código, por i18n con paridad en los 6 idiomas y a la vista donde ya salen los avisos de Dividir (informe del panel, resultado del comando y `warnings` por MCP):
   - **Se unió:** dice cuántas partes del modelo se cruzaban y que se unieron antes de dividir, por lo que el volumen de las piezas es el del sólido unido.
   - **No se unió:** dice que el modelo se cruza consigo mismo y que el volumen de las piezas puede salir mayor que el real. Sale cuando hay cruce y no se unió por cualquiera de los motivos de los criterios 5, 6 y 7. Si el tope impidió comprobar si había cruce, el texto dice que no se pudo comprobar.

   Una prueba recorre la tabla: cruce con unión, primer aviso; cruce sin unión, segundo; sin cruce, ninguno. Varias cáscaras que ni se tocan (sus cajas no se cruzan) nunca llevan aviso, aunque el modelo pase el tope.

#### D. No empeora lo demás

9. Tiempo sin cruces: `splitBodies.perf.test.ts` pasa sin tocar su tope. Medido antes y después en la misma sesión y con el equipo libre, Dividir un modelo sin cruces no tarda más de 15 % más (el caso de esa prueba y el busto de Anubis).
10. Modelos reales, reparados y divididos como en la consulta 27 (busto de Anubis con cama de 120 × 120 × 130; Saitama con cama de 50 × 50 × 60): se anota si cada uno tiene cáscaras que se cruzan, qué aviso sale y cuánto cambia el volumen informado. Comprobar encaje da lo mismo que da `main` antes del lote (referencia del 10-dic: busto con 16 piezas, 0 choques, 0 «Justo» y 60 uniones de corte; Saitama con 0 choques y los dos «Justo» de 0,064 y 0,102 mm). Si el número de piezas cambia porque el modelo se unió, se anota por qué; un choque nuevo o una unión de corte perdida es fallo. Las pruebas viven fuera de git o se saltan solas si el modelo no existe.

#### E. MCP, pruebas y registros

11. Servidor MCP: `kura_split_for_bed` y `kura_split_by_zones` dan el mismo resultado que la app con el caso (a) (comparten motor), con y sin interfaz, y devuelven los avisos nuevos. `docs/MCP.md` se regenera si cambia algo de lo que describe.
12. Un recorrido de navegador (`e2e/`, nuevo o ampliando `dividir-astillas.spec.ts`), con el caso (a) generado y sin leer el estado interno: importar, Dividir con cama de 40 mm, ver el aviso de «se unió» en el informe, abrir Comprobar encaje y ver 0 choques. Pasa 3 veces seguidas. `e2e/flujo-principal.spec.ts`, `dividir-astillas`, `dividir-hueco`, `dividir-zonas` y `dividir-manual` siguen en verde.
13. Pruebas afectadas (regla 10 de `CLAUDE.md`): antes de programar, el análisis de impacto dice quién más usa `buildBodies` (hoy `splitExecute.ts` y `splitOccupancy.ts`), `sourceVolume`, `solidVolumeMm3` y `ASSEMBLY_VOLUME_MISMATCH`, y busca en `e2e/`, en `__tests__`, en `mcp-server/` y en las pruebas de rendimiento lo que lee volúmenes, conteos de piezas y avisos de Dividir (también «Ajustar a la cama» y Comprobar encaje sobre piezas divididas). El informe lista cuáles se revisaron y cuáles se actualizaron.
14. Registros al cerrar: `CHANGELOG.md`, `docs/EVALUACIONES.md`, `docs/FUNCIONALIDADES.md`, `docs/TABLERO.md` («guía pendiente»), `docs/TRASPASO.md`, `README.md` si corresponde y `docs/MCP.md` si cambia. Si una captura de `docs/guia/` muestra un texto que cambió, se regenera en este lote.

### Decisiones del orquestador (el autor puede corregirlas)

- El aviso es por modelo y no por pieza: después de cortar no se puede saber barato cuál pieza quedó con el exceso.
- Con pintura o con cavidades, si la unión no las conserva, se prefiere no unir y avisar antes que cambiar lo que se imprime.
- Un modelo con demasiadas partes para comprobarlo recibe el aviso, salvo que sus partes ni se toquen.

### Fuera del lote

- Una sola cáscara que se cruza a sí misma (frecuente en bustos de terceros): unir cáscaras no la limpia, y detectarla exige el cálculo por número de vueltas que usa Ahuecar, que encarecería dividir cualquier modelo. Sigue sin aviso y queda anotada como pendiente.
- Cortar con un plano, separar por color y separar cuerpos.
- Las estimaciones de material.
- Pulir el panel: el aviso sale en el informe que ya existe.

## Riesgos y lo que no se sabe

- El paso 2 puede salir caro en modelos de millones de triángulos; por eso el tope y el aviso.
- No se sabe por qué el lote de Dividir resolvió el solape celda por celda y no antes de cortar. Puede haber un motivo (costo, pintura) que el paso 1 tiene que sacar a la luz antes de programar el 2.
- Es un problema angosto: solo modelos que se cruzan consigo mismos, y solo afecta un número. Si el paso 2 se complica, el aviso solo ya deja al usuario informado.

## Respuesta del autor (consulta 34, 11-dic)

«Sí, haz un lote chico y contrólalo. Vamos viendo qué ocurre. Igual creo que es importante que esté el aviso, de todos modos, si llega a darse el caso.» Lectura del orquestador, que el autor puede corregir: el caso nunca queda en silencio. Si el modelo se cruza consigo mismo, la persona lo sabe, tanto si las cáscaras se unieron antes de cortar (aviso informativo) como si el volumen quedó aproximado.
