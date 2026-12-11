# Volumen de las piezas cuando el modelo se cruza consigo mismo

Estado: **aprobado por el autor el 11-dic-2026** (consulta 34, opción A, con el aviso como parte obligatoria). Escrito por el orquestador el 11-dic. Va último en la cola del 11-dic; sus criterios se fijan antes de lanzar el lote.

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

### Criterios de aceptación (borrador)

1. Los dos casos de la tabla informan el volumen real con 0,5 % de diferencia o menos, o traen el aviso.
2. Un modelo sin cruces se divide igual que hoy, en piezas y en tiempo (la prueba de rendimiento `splitBodies.perf.test.ts` pasa con su tope).
3. La unión previa tiene un tope de tiempo; pasado el tope, se sigue como hoy y sale el aviso.
4. La pintura y los colores de las piezas no cambian en un modelo pintado que se cruza consigo mismo.
5. Busto de Anubis y Saitama (los modelos reales de la consulta 27): mismos choques, «Justo» y uniones que hoy.

## Riesgos y lo que no se sabe

- El paso 2 puede salir caro en modelos de millones de triángulos; por eso el tope y el aviso.
- No se sabe por qué el lote de Dividir resolvió el solape celda por celda y no antes de cortar. Puede haber un motivo (costo, pintura) que el paso 1 tiene que sacar a la luz antes de programar el 2.
- Es un problema angosto: solo modelos que se cruzan consigo mismos, y solo afecta un número. Si el paso 2 se complica, el aviso solo ya deja al usuario informado.

## Respuesta del autor (consulta 34, 11-dic)

«Sí, haz un lote chico y contrólalo. Vamos viendo qué ocurre. Igual creo que es importante que esté el aviso, de todos modos, si llega a darse el caso.» Lectura del orquestador, que el autor puede corregir: el caso nunca queda en silencio. Si el modelo se cruza consigo mismo, la persona lo sabe, tanto si las cáscaras se unieron antes de cortar (aviso informativo) como si el volumen quedó aproximado.
