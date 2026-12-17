# Roscas con una sola regla y prueba de tinker al día

Estado: **aprobado por el autor el 16-dic-2026 y cerrado el 17-dic (código 88, funcional 92).** Lote 4 del [plan de cierre](../PLAN_CIERRE_24_DIC.md); consultas 41, 37 y 38, aprobadas en su opción A con el plan. Carril funcional, rama `fix/roscas-una-regla`.

## Qué se propone

1. **Una sola regla para el largo inicial de una rosca** (consulta 41): la del motor, `src/engine/threadDefaults.ts`. El diálogo la usa y `src/components/dialogs/threadLengthDefaults.ts` se borra.

   | Pieza | Hoy propone el diálogo | Pasa a proponer | Comandos y MCP |
   |---|---|---|---|
   | Agujero roscado M8 | 16 mm | 20 mm | 20 mm, sin cambio |
   | Tuerca M8 | 6,5 mm | 6,4 mm | 6,4 mm, sin cambio |
   | Tuerca M3 | 4 mm (mínimo del diálogo) | 2,4 mm | 2,4 mm, sin cambio |
   | Perno M8 | 20 mm | 20 mm | 20 mm, sin cambio |

2. **Prueba de tinker** (consulta 37): `simplifyRealModels.perf.test.ts` exige el mínimo vigente, tomado de `SIMPLIFY_SAFE_MIN_REDUCTION_REL`, y suma que si la versión segura pierde un túnel, la superficie se movió 0,2 mm o menos.
3. **Diagnóstico de Simplificar** (consulta 38): hecho el 16-dic, ver abajo.

## Criterios de aceptación (fijos al aprobarse)

1. Para todos los diámetros que ofrece el diálogo y los tres tipos, el largo inicial del diálogo es igual al de `threadDefaults` y al que aplica el comando sin largo. Una prueba los recorre.
2. Un largo escrito a mano no se pisa al cambiar de tipo o de diámetro.
3. Todo largo propuesto es aceptado por el campo del diálogo y genera una pieza cerrada.
4. Lo que entregan los comandos y MCP no cambia.
5. La prueba de tinker pasa con el mínimo tomado de la constante, y falla si se fuerza una versión segura por debajo de él.
6. Los recorridos de roscas que miran un largo se actualizan en el mismo lote.

## Diagnóstico de Simplificar (consulta 38)

**La app y MCP no simplifican distinto.** La misma esfera de 399 616 triángulos a 0,2 mm da 5 702 en un navegador real y 5 702 en el motor fuera de él, con la misma desviación. Centrar la malla o moverla cambia el resultado cerca de 1 %. La diferencia del 12-dic (7 692 contra 4 032) no se pudo reproducir y no quedó registro de esa corrida en la app.

**La desviación sí puede salir subestimada, en hilos finísimos.** Si un hilo une dos cuerpos y Simplificar lo elimina, la app informa un tercio del largo del hilo y lo real es la mitad. Medido: con 0,07 mm pedidos, el resultado se apartó 0,098 mm. Pasa con hilos de 0,0002 a 0,01 mm de ancho, que ninguna impresora hace, y la app ya avisa que el cuerpo se separó. Una placa de 0,1 mm y una aguja de 0,3 mm quedaron dentro de lo pedido. Es así desde el 25-nov. Causa: `simplifyDenseDeviation.ts` mide vértices, centroides y puntos por área, y nunca puntos sobre las aristas.

**Recomendación del orquestador:** dejarlo para después del 24. Arreglarlo haría más lenta toda verificación (entre 20 y 50 %, estimado sin medir) y cambiaría resultados de Simplificar, a cambio de casos que no se imprimen. Queda así con el diseño aprobado.

## Costo e impacto

- **Costo:** de 1 a 2 puntos de la semana, en vez de los 4 del plan, porque el diagnóstico ya está hecho. Lleva evaluación de código y funcional.
- **Archivos:** `ThreadModal.tsx`, `threadLengthDefaults.ts`, `threadDefaults.test.ts` y la prueba de tinker. Al 17-dic el único cruce con Codex es `e2e/tapa-roscada.spec.ts`, que no mira largos: el lote no lo edita.
- **Riesgo:** el campo del diálogo puede tener un mínimo propio mayor que 2,4 mm; lo cubre el criterio 3.
