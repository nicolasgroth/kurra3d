# Reparar: conservar las partes chicas y no depender de las unidades del archivo

Estado: **implementado y unido a `main` el 14-dic-2026** (lote `fix/reparar-partes-chicas-escala`, `7e15ea1a`; código 88, funcional 86; ver «Precisiones al implementar» al final). Antes: **arreglo aprobado por el autor el 13-dic-2026** (consulta 43, opción A, «Si, arregla ambas»). **Diseño aprobado por el autor el 13-dic, cerca de las 23:35** («Dale con todo eso y trabaja durante toda la noche para que no tengas problemas. Mañana a la mañana conversamos y veamos qué tal avanzaste. ¿Te parece?», en respuesta a «¿Apruebas el diseño para que parta el desarrollo, lo prefieres sin el botón, o quieres cambiar algo?»): se hace completo, con el botón del inspector y el cambio del valor por defecto de `kura_repair_mesh`. Carril funcional. Rama: `fix/reparar-partes-chicas-escala`.

## El problema

Medido el 13-dic, solo en el motor (detalle en `docs/EVALUACIONES.md`, «Diagnóstico: ¿Reparar quita partes chicas legítimas?»):

1. **Reparar borra partes cerradas y válidas por ser chicas.** Quita toda parte suelta cuyo lado mayor mida menos del 1 % del lado mayor del modelo. En un letrero de 200 mm borra 60 puntos en relieve de 1,5 mm; en una placa de 225 cubos de 2 mm las marca todas, la salida queda vacía y falla con un mensaje que no explica la causa. En 162 piezas reales no borró nada legítimo.
2. **Reparar usa tolerancias fijas sobre las unidades del archivo.** Suelda a 0,001 y descarta lo que tenga menos de 0,001 de volumen, mida lo que mida el modelo. El ajuste de unidades de la app solo cambia la escala del objeto, no la malla. En los dos modelos del autor que vienen en metros (cerca de 1 unidad) Reparar funde unos 100 000 vértices y deja 11 y 13 % menos de triángulos; además borraría cualquier parte suelta de hasta un 10 % del tamaño del modelo.

## Cómo está hoy (leído en el código)

- `src/engine/repair/meshRepair.ts`, `finishShells`: con más de una parte, quita la que tiene menos de 4 triángulos, la de volumen menor que `max(0,001; 1e-9 × lado³)`, y la «diminuta» (lado mayor bajo el 1 % del lado mayor **de todo el modelo**) si está abierta o si `removeTinyShells` está encendida, que es el valor por defecto.
- Tolerancias fijas: `DEFAULT_REPAIR_WELD_MM = 1e-3` (soldadura), `SPLIT_NUDGE_MM = 2e-3` (lo que se corre un vértice al separar dos partes que se tocan) y el piso de volumen de 0,001.
- `src/engine/repair/meshDiagnose.ts` cuenta los «cuerpos sueltos diminutos» con otro corte (2 %), también contra todo el modelo. No los trata como defecto: la malla puede salir «limpia» y Reparar igual la cambia.
- La app no muestra la opción `removeTinyShells`; solo se puede cambiar por comando y por `kura_repair_mesh`. El inspector muestra «N cuerpos sueltos diminutos» sin ninguna acción propia.
- La misma reparación, con las opciones por defecto, la usan Dividir (`split/splitMeshClean.ts`), Dividir por color y Dividir por zonas (`zones/zonePieceRepair.ts`).

## Qué se propone

1. **Una sola regla de «parte diminuta», la misma para el diagnóstico y para Reparar:** una parte es diminuta si su lado mayor mide menos del 1 % del lado mayor **de la parte más grande** (no de la caja de todo el modelo). Así una placa de puras piezas chicas no tiene ninguna diminuta, y lo que el inspector cuenta es exactamente lo que se quitaría.
2. **Por defecto, Reparar no quita partes cerradas que tienen volumen,** midan lo que midan. Sigue quitando los restos que no se pueden imprimir: partes de menos de 4 triángulos, partes sin volumen y partes diminutas que quedaron abiertas.
3. **Quitar las diminutas cerradas pasa a ser una decisión de la persona.** En el inspector, junto a «N cuerpos sueltos diminutos», un botón que las quita (es Reparar con la opción encendida; avisa cuántas quitó y se deshace). Por comando y por MCP, `removeTinyShells: true`; su valor por defecto pasa de encendido a apagado.
4. **Tolerancias según el tamaño del modelo.** Soldadura: `min(0,001; 1e-5 × lado mayor del modelo)`. Corrimiento al separar partes que se tocan: 2 veces la soldadura. Piso de volumen: `1e-9 × (lado mayor de la parte más grande)³`, sin el piso fijo. Si la persona pasa `weldMm`, se respeta tal cual. De 100 mm hacia arriba la soldadura queda igual que hoy.
5. **Nunca se borra todo.** La parte más grande nunca es diminuta. Si después de quitar restos no queda ninguna parte, Reparar falla con un error propio que lo dice y el modelo queda intacto.

Medido antes de proponer el factor de la soldadura (16 piezas reales, `.eval-tmp/diagnostico-astillas/resultados-diseno-soldadura.txt`): con la soldadura propuesta todas siguen cerrando. La pelusa pasa de 111 307 vértices fundidos a 63 y de 196 partes quitadas a 3; `busto_personal_fernando.stl`, de 97 685 a 0 y de 8 a 0. En los modelos en milímetros de menos de 100 mm funde algo menos que hoy (en una pieza de `DAFFY.3mf` de 46 mm, 1 538 vértices en vez de 2 588) y de 100 mm hacia arriba no cambia nada.

## Criterios de aceptación (fijos)

1. **Escala.** Una malla densa (unos 200 000 triángulos, con aristas de milésimas de su tamaño) de lado 1 se repara igual que la misma malla multiplicada por 1 000: mismos triángulos de salida y mismas cuentas del informe (vértices fundidos, degenerados, agujeros cerrados, partes quitadas).
2. Una malla densa, cerrada y sin defectos de lado 1 sale de Reparar sin cambios: `changed: false`, 0 vértices fundidos y 0 triángulos quitados.
3. En un modelo de lado 1 con una parte suelta cerrada de 0,09, Reparar la conserva, con y sin la opción.
4. Letrero de 200 mm con 60 puntos cerrados de 1,5 mm: Reparar por defecto no cambia nada (`changed: false`, 61 partes).
5. El mismo letrero con `removeTinyShells: true` pierde exactamente los 60 puntos y el informe dice 60. El diagnóstico previo dice 60 diminutos: su cuenta es siempre igual a lo que quitaría la opción.
6. Placa de 225 cubos de 2 mm repartidos en 226 mm, y placa de 19 881 cubos de 2 mm: Reparar no quita nada ni falla, con y sin la opción, y el diagnóstico dice 0 diminutos.
7. Cubo de 100 mm con un hueco interior de 0,8 mm: por defecto el hueco se conserva y sigue siendo hueco; con la opción se quita.
8. Los restos se siguen quitando por defecto: una parte diminuta abierta que no se puede cerrar, una de menos de 4 triángulos y una sin volumen. Las pruebas actuales de Reparar pasan sin relajar ninguna aserción; si alguna depende de que se quiten diminutas cerradas, se cambia para pedirlo con la opción y se informa.
9. Si no queda ninguna parte, Reparar falla con un código de error propio, con texto en los 6 idiomas, y la malla no cambia.
10. Un modelo de 100 mm o más se repara con la soldadura de 0,001 mm, como hoy; una prueba lo fija.
11. **App.** Junto a «N cuerpos sueltos diminutos» hay un botón que los quita; el aviso dice cuántos quitó y Deshacer los devuelve. Textos en los 6 idiomas, prueba de componente y un recorrido en navegador a 1024 px con el letrero.
12. **MCP y comando.** `removeTinyShells` sin indicar no quita partes cerradas; con `true` sí. `docs/MCP.md` y la descripción de la herramienta al día (también la de `weldMm`); prueba en `mcp-server`.
13. Dividir, Dividir por color y Dividir por zonas siguen usando las opciones por defecto, ahora conservadoras, y sus pruebas pasan.

Comprobación del orquestador fuera del repositorio (los modelos son de terceros y no se copian): la pelusa y `busto_personal_fernando.stl` conservan más del 99,9 % de sus triángulos, y en las 162 piezas reales ninguna pierde una parte cerrada con volumen.

## Decisiones del orquestador que el autor puede corregir

El autor las vio resumidas el 13-dic y respondió «Dale con todo eso»: quedan como están.

- **El botón del inspector.** Sin él, quitar los restos cerrados quedaría solo por comando y MCP. Alternativa: no agregarlo en este lote.
- **El diagnóstico baja su corte de 2 % a 1 %** para que cuente lo mismo que se quitaría.
- **`kura_repair_mesh` cambia su valor por defecto** (deja de quitar diminutas cerradas). Se anota en el `CHANGELOG.md` como cambio de comportamiento.
- **Las tolerancias se miden contra el tamaño del modelo y no contra la escala del objeto en la escena.** Es más simple, vale igual por MCP y arregla el caso aunque la persona repare antes de ajustar las unidades.

## Fuera del lote

- Los tamaños de agujero que muestra el inspector y la opción `maxHoleMm` siguen en unidades del archivo.
- El tiempo de Reparar en mallas de 2 millones de triángulos y su barra de progreso.
- Los demás pendientes de la consulta 39.
- Guía y capturas: el tablero anota «guía pendiente» (carril funcional).

## Riesgos y lo que no se sabe

- En modelos de menos de 100 mm la soldadura queda más fina que hoy: dos vértices que hoy se funden por estar a menos de 0,001 mm podrían no fundirse. En las 16 piezas reales medidas todas siguieron cerrando; no está probado para todo modelo.
- Los restos cerrados (burbujas, motas sueltas con volumen) dejan de quitarse solos: quedan a la vista en el inspector hasta que la persona use el botón.
- No se midió cuánto cambian las piezas de Dividir que pasan por la reparación.

## Precisiones al implementar (14-dic)

- La soldadura automática tiene un piso de `1e-6`: `max(1e-6, min(1e-3, 1e-5 × L))`.
- El área bajo la cual una cara cuenta como degenerada también sigue el tamaño del modelo: `min(1e-10, 1e-4 × soldadura²)`, la misma en el diagnóstico y en Reparar. Con el valor fijo, los dos modelos en metros quedaban «no limpios» después de reparar.
- «Sin volumen» es un volumen menor que `1e-9 × (lado mayor de la parte más grande)³`, el de un cubo de la milésima parte de ese lado: con una parte de 1 000 mm, un cubo cerrado suelto de 0,5 mm se quita y uno de 2 mm se queda. En una parte abierta ese volumen se mide respecto del centro de la propia parte, para que no dependa de dónde está.
- El informe separa las diminutas cerradas que quitó la opción (`removedTinyShells`) del total de partes quitadas.
- Agregado en el lote, fuera del diseño original: las partes cerradas que se tocan (cara con cara, por una arista o por un vértice) conservan todas sus caras. Las caras alrededor de una arista con más de dos caras se emparejan por cuerpo (`src/engine/repair/edgeFanPairs.ts`); si el resultado no queda cerrado y limpio, Reparar repara también sin emparejar y se queda con el mejor (`src/engine/repair/repairChoice.ts`). Cada cara en contacto retrocede el corrimiento (2 veces la soldadura): en cubos de 2 mm eso es entre 0,02 % y 0,24 % del volumen.
- Aviso `REPAIR_VOLUME_CHANGED` cuando Reparar cambia en más de 1 % el volumen de una malla que ya era un sólido cerrado y bien orientado.
- Los riesgos anotados arriba se midieron con 162 piezas reales: todas siguen cerrando y ninguna queda peor que antes del lote. Lo que apareció al medir y no se tocó está en la consulta 44.
