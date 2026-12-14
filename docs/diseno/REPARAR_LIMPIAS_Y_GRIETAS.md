# Reparar: no tocar las mallas limpias y coser las grietas

Estado: **lote cerrado y unido el 14-dic-2026 en `4726d80a`** (código 86, funcional 91; ver «Precisiones al implementar» al final). Diseño aprobado por el autor: «Sí, completo» (14-dic, cerca de las 08:55), a la pregunta «¿Apruebas el diseño completo (lo que recomiendo, entre 4 y 6 puntos), prefieres solo los puntos 1 y 2 (cerca de 2), o quieres cambiar algo?». Nace de la consulta 44 (el autor respondió «Lote corto» el 14-dic-2026). Carril funcional, rama `fix/reparar-limpias-y-grietas`. Antes de escribirla se midió la causa de cada falla con los modelos reales (solo medición; detalle en `docs/EVALUACIONES.md`, 14-dic).

## El problema

Al cerrar el lote de las partes chicas quedaron tres fallas medidas en 162 piezas reales. Ninguna impide imprimir (las 162 quedan cerradas), pero Reparar hace cosas que no debería:

1. Cambia mallas que el diagnóstico ya da por limpias: 18 de 77, y 2 terminan «no limpias».
2. Deja caras degeneradas o duplicadas en 12 piezas.
3. En 2 piezas de `DAFFY.3mf` no termina de arreglarse: el diagnóstico de la salida todavía cuenta partes diminutas y aristas con más de dos caras.

## La causa (medida)

- **La soldadura de Reparar es más gruesa que la del diagnóstico.** Reparar funde todos los vértices a menos de `autoWeldMm` (hasta 0,001 mm); el diagnóstico mira a 0,000001 mm. En 10 de las 18 piezas limpias eso colapsa aristas muy cortas pero válidas: justo después de soldar, una pieza de `DAFFY.3mf` ya tiene 1 220 triángulos colapsados y 2 368 aristas con más de dos caras, y lo que sigue no la deja como estaba. Con soldadura fina esas 10 piezas salen sin cambio.
- **El diagnóstico dice «limpia» con defectos que Reparar sí corrige.** Las otras 8 tienen vértices pellizcados (dos zonas de la superficie que se tocan en un solo punto), y 4 de ellas además de 1 a 5 aristas con más de dos caras: `clean` no exige que ese contador esté en cero. Manifold acepta las 18 tal como vienen.
- **Reparar tapa agujeros que no tienen área.** Las caras degeneradas que quedan son todas tapas de agujeros, ninguna es un triángulo original. Son grietas en T (un borde recto con vértices intermedios frente a una arista larga): la tapa solo puede tener área cero, la pasada siguiente la quita por degenerada, el agujero se reabre y se vuelve a tapar igual. El bucle termina en una pasada que tapó sin limpiar. Con más pasadas el resultado es idéntico.
- **La falla 3 es consecuencia de las dos anteriores** en una de las dos piezas. La otra (`DAFFY.3mf`, pieza 0) viene rota de origen, con 19 110 aristas con más de dos caras, y necesita además otra corrección que queda fuera de este lote.

## Qué se propone

1. **Una malla limpia no se toca.** Si la malla está cerrada, el diagnóstico la da por limpia y Manifold la acepta tal cual, Reparar la devuelve idéntica e informa que no hubo cambios. Con «Quitar diminutos» solo se quitan esas partes; el resto queda idéntico.
2. **«Limpia» exige cero aristas con más de dos caras.** El contador y su texto ya existen en el inspector y en `kura_diagnose_mesh`; solo cambia que esas mallas dejan de figurar como limpias, y Reparar las arregla como hoy.
3. **Soldadura fina por dentro, gruesa solo en los bordes abiertos.** Todos los vértices se funden si coinciden a 0,000001 mm, igual que en el diagnóstico. La soldadura según el tamaño del modelo se aplica solo a los vértices que están en un borde abierto, que es donde sirve: cerrar grietas.
4. **Las grietas en T se cosen, no se tapan.** Un agujero sin área se cierra dividiendo la arista larga en los vértices intermedios, sin crear triángulos de área cero. Y el bucle de pasadas no termina en una que cerró agujeros sin revisar lo que dejó.

## Criterios de aceptación (fijos)

1. Una malla cerrada, limpia según el diagnóstico y aceptada por Manifold sale de Reparar con los mismos vértices e índices y `changed: false`, en el motor, en la app y por `kura_repair_mesh`. Si Manifold no la acepta, Reparar sigue el camino completo, como hoy.
2. Con `removeTinyShells: true` sobre una malla limpia solo desaparecen las partes diminutas; los demás triángulos quedan idénticos.
3. `clean` es falso cuando hay al menos una arista con más de dos caras. El inspector y `kura_diagnose_mesh` lo reflejan con el texto que ya existe.
4. Un vértice que no está en un borde abierto solo se funde con otro si coinciden a 0,000001 mm. Prueba: una malla con una arista válida de 0,0001 mm y un agujero aparte conserva esa arista al reparar.
5. Una grieta de 0,0005 mm entre dos bordes abiertos se sigue cerrando por soldadura, sin tapa.
6. Una grieta en T (cubo con una cara subdividida frente a una arista entera) queda cerrada, limpia, sin caras degeneradas y con el mismo volumen.
7. En las 162 piezas reales, ninguna de las que el diagnóstico da por limpias cambia al reparar.
8. En las 162 piezas reales, las que quedan con caras degeneradas o duplicadas después de reparar bajan de 12 a 1 como máximo (`DAFFY.3mf`, pieza 0).
9. Ninguna de las 162 deja de cerrar, ninguna que hoy queda limpia deja de quedarlo, y el volumen de una pieza cerrada no cambia más de una millonésima. Los dos modelos en metros del autor quedan como hoy (uno intacto; el otro conserva 99,99 % y queda limpio).
10. Reparar por segunda vez la salida de Reparar no cambia nada en toda pieza que quedó limpia.
11. El tiempo total de reparar las 162 no sube más de 10 % sobre los 444 s de hoy, y las pruebas de rendimiento de Reparar siguen pasando.
12. Siguen pasando todas las pruebas de los lotes anteriores de Reparar (partes chicas, partes que se tocan, partes cruzadas, huecos, muchas partes) y los recorridos en navegador de Reparar.

## Decisiones del orquestador que el autor puede corregir

- **Los vértices pellizcados no pasan a contarse como defecto.** Una malla limpia que los tiene se deja como está, porque Manifold la acepta. La alternativa es contarlos en el diagnóstico y que Reparar los siga separando: más trabajo (contador, texto en 6 idiomas, MCP) y no se sabe de ningún laminador que los rechace.
- **La pieza rota de origen queda fuera.** Dejarla sin caras degeneradas pide medir la degeneración en las coordenadas de salida y limpiar otra vez al final; se anota para después.
- **No se sube el corrimiento que separa las partes que se tocan.** Con el punto 1 y el punto 3 una segunda reparación ya no debería deshacerlo; si la medición muestra lo contrario, se revisa dentro del lote.

## Fuera del lote

- El aviso de cambio de volumen que salta tras «Quitar diminutos» cuando eran muchas partes, y que dice «mm³» con archivos en metros.
- Una prueba de rendimiento de la doble reparación de las mallas con partes que se tocan.
- La limpieza de código que pidió el último evaluador del lote anterior (parámetros que solo usan las pruebas en la firma pública de la reparación).

## Riesgos y lo que no se sabe

- No se implementó nada: no está medido que las 162 piezas sigan cerrando con estos cambios. Por eso los criterios 7 a 11 se miden con ellas antes de evaluar.
- El punto 3 cambia cómo se sueldan todas las mallas que no están limpias. Una grieta entre vértices que no están en un borde abierto (no debería existir, pero no se midió) dejaría de cerrarse por soldadura.
- Coser grietas en T es código nuevo en el cierre de agujeros, la parte más delicada de Reparar. En el lote anterior cada arreglo de esta zona destapó un caso nuevo.
- No se sabe si algún laminador rechaza los vértices pellizcados.
- Costo estimado: entre 4 y 6 puntos de la semana (desarrollo, dos evaluadores y una posible ronda de corrección). Solo los puntos 1 y 2: cerca de 2.

## Precisiones al implementar (14-dic)

Lo que cambió respecto de la propuesta, medido en las 162 piezas reales:

- **Respaldo de soldadura gruesa (desvío del punto 3).** Si la soldadura fina no deja el resultado perfecto, Reparar repara también soldando todos los vértices con la tolerancia según el tamaño y elige el mejor (en empate, el de soldadura fina). Sin el respaldo, 5 piezas de `Starwars_AT-AT.3mf` que quedaban limpias dejaban de serlo: tienen partes cerradas casi en contacto, con vértices interiores a entre 1e-6 y 1e-3 mm. Corre en 7 de las 162 piezas y gana la gruesa en 6. No corre cuando lo único imperfecto son agujeros mayores que `maxHoleMm`. No hay prueba armada donde gane la gruesa (consulta 45).
- **Bordes abiertos por distancia real.** La soldadura según el tamaño funde los vértices de borde que están a menos de la tolerancia, caigan donde caigan (antes, por grilla, dependía de la posición). La fusión es en cadena.
- **Restos en una malla limpia.** Una malla limpia igual pierde sus partes sin volumen o de menos de 4 triángulos; el resto queda idéntico. Lo exigen las pruebas del lote anterior. En las piezas reales no ocurrió.
- **Soldadura pedida a mano.** Con `weldMm` explícito, una malla limpia sigue el camino completo.
- **Grietas más cortas que la tolerancia.** También se cosen: la tolerancia mide cuánto se aparta un vértice de la recta, no el largo de la grieta. Era la causa de la cara degenerada que quedaba en `Starwars_AT-AT.3mf`, pieza 6.
- **Aviso de agujero grande.** Sale solo de los agujeros tapados triangulando (`cappedHoleSizesMm` en el informe), no de las grietas cosidas o soldadas.
- **Criterios.** Los 12 se cumplen en lo medido: 73 piezas llegan limpias con la definición nueva (4 de las 77 anteriores tienen aristas con más de dos caras) y ninguna cambia; con caras degeneradas o duplicadas queda 1 (`DAFFY.3mf`, pieza 0: 30 y 4); ninguna deja de cerrar; mayor cambio de volumen en cerradas 1,28e-7; reparar dos veces no cambia ninguna de las 161 limpias; 370 s contra 444 s.
