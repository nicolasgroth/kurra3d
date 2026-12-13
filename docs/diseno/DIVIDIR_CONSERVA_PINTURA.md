# Dividir conserva la pintura por cara

Estado: **aprobado por el autor el 13-dic-2026** («Si, parte no más», a la pregunta «¿Apruebas el diseño tal como está y parto el lote, o quieres cambiarle algo?»). Escrito por el orquestador el 13-dic, con las dos decisiones de producto que el autor tomó ese día (consulta 39). Los 13 criterios quedan fijos.

## El problema

Si pintas caras de un modelo y después lo divides, todas las piezas salen lisas, con el color base del objeto: se pierde todo lo pintado. Pasa por cama, con cortes a mano y por zonas, en la app y por MCP, y la app no avisa. La forma de las piezas está bien; lo que se pierde es el trabajo de pintar. Siempre fue así: Dividir nunca llevó la cuenta del color.

Comprobado el 12-dic con un diagnóstico de solo lectura (`main` en `265b7289`), con una esfera de radio 30 mm que tiene una mitad pintada:

| Camino | Piezas | Resultado |
|---|---|---|
| Por cama de 40 mm | 8 | todas con el color base, sin pintura |
| Un corte a mano | 2 | igual |
| Por zonas (pesa de dos esferas) | 3 | igual |

## Cómo está hoy (leído en el código)

- El sólido que se corta se arma sin colores: `splitSourceSolid` (`src/engine/split/splitShellUnion.ts:203`).
- Al terminar, las piezas se leen sin colores: `manifoldToMeshData(m)` en `splitFinish.ts:53`, `splitAssembly.ts:117`, `splitComplete.ts:150` y `splitConnectorRoom.ts:41`.
- La escena recibe cada pieza con el color base y sin pintura (`src/core/operations/splitOperations.ts:150`); Dividir por zonas usa esa misma función.
- Dividir por zonas ya usa los grupos de triángulos de Manifold, pero uno por zona, para medir superficies (`src/engine/zones/zoneSolid.ts`), no por color.
- El cierre de piezas (`splitMeshClean.ts:59`) reconstruye el sólido sin colores.
- La caché de cortes (`splitCutCache.ts`) no mira la pintura: su clave lleva la geometría y el color base.
- Si las partes del modelo se cruzan y el modelo está pintado, no se unen y sale el aviso `SPLIT_SHELLS_NOT_UNITED` con motivo `paint` (lote del 12-dic).
- El resto del producto ya conserva la pintura con un mismo patrón: un registro que asocia cada color a un grupo de triángulos de Manifold (`createColorRegistry`, `src/engine/manifoldKernel.ts`). Lo usan las booleanas, cortar con un plano, separar cuerpos, ahuecar, refinar, detallar y simplificar. Esto se leyó en el código; no se ejecutó en el diagnóstico.

## Decisiones del autor (13-dic)

Respondió «Si, suena bien» a la pregunta «¿Voy con esas dos recomendaciones y escribo el diseño corto, o prefieres otra cosa?»:

1. **Tapas de corte y conectores:** quedan del color base de la pieza. Una tapa puede cruzar varios colores pintados y no hay uno «correcto».
2. **Modelos pintados cuyas partes se cruzan:** pasan a unirse antes de cortar, como los demás, siempre que una prueba muestre que la unión conserva la pintura.

## Qué se propone

Un lote de motor, sin librerías nuevas: usar en Dividir el mismo registro de colores que ya usa el resto del producto. En este orden: reproducir, llevar el color a través del corte, cuidar los pasos que reconstruyen mallas, Dividir por zonas, y al final la unión de partes pintadas que se cruzan.

### Criterios de aceptación

No se cambian durante el lote: si uno resulta imposible o contradictorio, el lote se detiene e informa.

Definiciones. **Color base:** el `color` del objeto. **Pintado:** el objeto tiene al menos una cara de un color distinto del base. **Cara original:** triángulo de una pieza que viene de la superficie del modelo. **Cara nueva:** tapa de corte o cara de un conector (espiga, alojamiento, tarugo, imán, rótulo grabado).

#### A. Diagnóstico primero

1. Antes de cambiar nada, pruebas que fallan reproducen la pérdida con modelos generados (sin modelos reales), en los tres caminos: esfera de radio 30 mm con una mitad pintada, por cama de 40 × 40 × 40 mm y con un corte a mano; y una pesa de dos esferas unidas con una de ellas pintada, por zonas. **Si no se reproduce, el lote se detiene e informa.**

#### B. La pintura llega a las piezas

2. Las caras originales conservan su color. En los casos del criterio 1, con el color base y dos colores pintados: ninguna cara original queda de un color que el modelo no tenía en ese lugar (se comprueba con la geometría del caso, dejando fuera los triángulos que cruzan el borde entre colores), y la superficie de cada color, sumada sobre las caras originales de todas las piezas, coincide con la del modelo con 0,5 % de tolerancia.
3. Las caras nuevas quedan del color base: las tapas de corte y todas las caras de los conectores, con cada tipo de conector que existe hoy. Los tarugos sueltos salen del color base y sin pintura. Una prueba usa un color base distinto de los colores pintados, para que no pase por casualidad. Cada pieza conserva `color` igual al color base y lleva `faceColors` solo si tiene más de un color.
4. Rige para los tres caminos (por cama, con cortes a mano y por zonas), en la app y por MCP (`kura_split_for_bed` y `kura_split_by_zones`), que comparten motor: con el caso del criterio 1 dan piezas pintadas igual que la app. En Dividir por zonas, la superficie medida por zona da lo mismo que hoy. `docs/MCP.md` se regenera si cambia algo de lo que describe.
5. Ningún paso despinta una pieza. Los pasos que reconstruyen la malla (cierre y reparación de piezas, espacio para conectores, ensamble) llevan el color por triángulo de origen o, si no lo hay, lo toman de la cara original más cercana. Una prueba fuerza el camino de cierre o reparación con un modelo pintado. No queda ningún camino que entregue una pieza sin su pintura.

#### C. Partes que se cruzan

6. Un modelo pintado cuyas partes se cruzan se une antes de cortar, como los demás, y sale el aviso de «se unió». Con el caso del lote del 12-dic (dos esferas solapadas, cada una de un color, y una con un trazo pintado): cada cara exterior de las piezas lleva el color de la parte de la que viene, y la suma de los volúmenes de las piezas coincide con el volumen real (tolerancia relativa 1e-6). El motivo `paint` del aviso de «no se unió» deja de existir: se retira del código, de los textos en los 6 idiomas y de las pruebas. Los motivos `limit` y `failed` no cambian. **Si la prueba de los colores no pasa, la unión de modelos pintados queda como hoy (no se une y avisa) y el lote lo informa**: es lo que dice la decisión 2 del autor.

#### D. No empeora lo demás

7. La forma de las piezas no cambia. Modelo sin pintar: el resultado es idéntico al de `main` (mismas piezas, mismas mallas, mismos volúmenes y avisos, ninguna pieza con `faceColors`) y las pruebas de Dividir que ya existen pasan sin cambiar valores. Modelo pintado: mismo número de piezas que el mismo modelo sin pintar y el volumen de cada pieza igual con 0,01 % de tolerancia; el número de triángulos puede cambiar, porque los bordes entre colores se conservan. Comprobar encaje sobre esas piezas da los mismos choques y los mismos «Justo».
8. Caché de cortes: después de dividir, cambiar la pintura y volver a dividir entrega piezas con la pintura nueva; nunca se reutiliza un corte hecho con otra pintura. Reutilizar en la ejecución el corte del plan sigue funcionando con modelos pintados.
9. Tiempo: `splitBodies.perf.test.ts` pasa sin tocar su tope. Medido antes y después en la misma sesión y con el equipo libre, dividir un modelo sin pintar no tarda más de 5 % más que en `main`. Con pintura (el caso del criterio 1 y un modelo generado de unos 500 mil triángulos con una mitad pintada), dividir no tarda más de 30 % más que el mismo modelo sin pintar; se anotan los tiempos.
10. Deshacer, rehacer y guardar: tras dividir un modelo pintado, deshacer devuelve el modelo con su pintura y rehacer devuelve las piezas con la suya. Guardar el proyecto y reabrirlo conserva la pintura de las piezas.

#### E. Navegador, pruebas y registros

11. Un recorrido de navegador nuevo en `e2e/`, con un modelo generado: pintarlo o cargarlo ya pintado, dividirlo por cama y comprobar que las piezas conservan los colores en lo que el usuario ve o guarda (píxeles de la vista o archivo guardado), no en el estado interno. Pasa 3 veces seguidas. Siguen en verde `flujo-principal`, `dividir-astillas`, `dividir-hueco`, `dividir-zonas`, `dividir-manual`, `dividir-cascaras-cruzadas` y `dividir-muchos-cortes`.
12. Pruebas afectadas (regla 10 de `CLAUDE.md`): antes de programar, el análisis de impacto dice quién más usa `splitSourceSolid`, `uniteCrossedShells`, `isPainted`, `unionKey`, `cutKey`, `closeSplitMesh`, `buildZoneSolid` y la función que lleva las piezas a la escena, y busca en `e2e/`, en `__tests__`, en `mcp-server/` y en las pruebas de rendimiento lo que lee colores de piezas, el motivo `paint` o su texto, y lo que usa piezas divididas después (separar por color, Comprobar encaje, Repartir en placas, pintar una pieza). El informe lista qué se revisó y qué se actualizó.
13. Registros al cerrar: `CHANGELOG.md`, `docs/EVALUACIONES.md`, `docs/FUNCIONALIDADES.md`, `docs/TABLERO.md` («guía pendiente»), `docs/TRASPASO.md`, `README.md` y `docs/MCP.md` si cambia. Si una captura de `docs/guia/` muestra el texto del motivo `paint`, se regenera en este lote.

### Decisiones del orquestador (el autor puede corregirlas)

- Se usa el registro de colores que ya existe (un grupo de Manifold por color) y no una marca nueva por triángulo: es el patrón ya probado en el resto del producto y exige menos código nuevo. En Dividir por zonas, un grupo por cada par de zona y color.
- Una pieza lleva pintura por cara solo si tiene más de un color; si todas sus caras quedan del color base, sale lisa, como hoy.
- No se esperan textos nuevos de interfaz: se retira uno. Si el lote necesita un aviso nuevo, se detiene e informa.

### Fuera del lote

- Dar a las tapas el color de la cara vecina (la alternativa que el autor no eligió).
- Cortar con un plano, separar cuerpos, separar por color y Reparar: no se tocan.
- Exportar piezas a 3MF con sus colores: vive en la rama `feat/exportar-piezas-3mf`, que sigue sin unir. Cuando se una, hay que comprobar que toma la pintura de las piezas.
- La guía y sus capturas (carril de interfaz).
- Las fallas anotadas sin lote en `docs/CONSULTAS_PROYECTO.md`.

## Riesgos y lo que no se sabe

- Manifold conserva los bordes entre colores, así que las piezas pintadas pueden tener más triángulos y tardar más: por eso el criterio 9.
- No se sabe si la malla que se corta conserva el orden de triángulos de la malla pintada del objeto. Si no lo conserva, el color hay que llevarlo por triángulo de origen. Lo aclara el análisis de impacto.
- Que la unión de partes que se cruzan conserve la pintura se leyó en el código y no se ejecutó: por eso el criterio 6 tiene salida si no resulta.
- Que las otras operaciones conserven la pintura también es lectura de código. Este lote no las comprueba.

## Costo estimado

Un lote de motor: 1 a 1,5 horas de desarrollo, más las dos evaluaciones y las suites. Entre 4 y 6 puntos del límite semanal.

## Nota del cierre (13-dic-2026)

Lote cerrado y unido a `main` en `91df0aa5`, con código 87 y funcional 88 (detalle en `docs/EVALUACIONES.md`). En el criterio 6 quedó la unión: los modelos pintados cuyas partes se cruzan se unen y el motivo `paint` se retiró. Un ajuste a la letra del criterio 3: decía que una pieza lleva `faceColors` «solo si tiene más de un color», lo que chocaba con el criterio 2 cuando una pieza queda entera de un color pintado; se aplicó la regla «lleva `faceColors` si alguna cara no es del color base», que es la decisión del orquestador escrita más arriba.
