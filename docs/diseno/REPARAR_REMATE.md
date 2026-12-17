# Reparar: un informe que dice la verdad (remate)

Estado: **implementado y unido a `main` el 17-dic-2026** (código 86, funcional 90; registro en `docs/EVALUACIONES.md`). Aprobado por el autor el 16-dic-2026 («Sí, apruebo el diseño del lote 2, dale»). Lote 2 del [plan de cierre](../PLAN_CIERRE_24_DIC.md), nace de la consulta 45 (el autor aprobó la opción A con el plan). Carril funcional, rama `fix/reparar-remate`. Diseño anterior: [REPARAR_LIMPIAS_Y_GRIETAS.md](REPARAR_LIMPIAS_Y_GRIETAS.md).

## El problema, medido el 16-dic sobre `main`

1. **Informe falso: confirmado.** Un cubo de 100 mm con un cuadrado suelto de 60 mm queda bien reparado (el cuadrado se quita), pero el informe dice «1 agujero cerrado, 2 triángulos agregados» y avisa «Se cerró 1 agujero grande (60 mm)». No queda ninguna tapa.
2. **Avisos por MCP: no es un defecto.** La consulta 45 decía que `kura_repair_mesh` no entrega los avisos del motor sin la app abierta. Medido: sí los entrega, porque el despachador común los agrega a la respuesta (`mcp-server/src/toolDispatch.ts`). Solo falta una prueba que lo cuide.
3. **Código.** El reintento por Manifold vuelve a diagnosticar una malla ya diagnosticada. Faltan pruebas de los casos en que la costura se niega a coser y de uno donde gane la soldadura gruesa.

## Qué se propone

1. **Contar solo lo que queda.** Los agujeros cerrados, los triángulos agregados y las tapas que disparan el aviso se cuentan al final, sobre lo que sigue en la malla. Una tapa que se quitó después, con su parte o por degenerada, no cuenta.
2. **Reutilizar el diagnóstico** de la entrada en el reintento.
3. **Pruebas que faltan**, incluida la de los avisos por MCP.

La geometría que entrega Reparar no cambia en ningún caso.

## Criterios de aceptación (fijos)

1. Cubo de 100 mm con un cuadrado suelto de 60 mm: 0 agujeros cerrados, 0 triángulos agregados, 1 parte quitada y ningún aviso de agujero grande. Igual en el motor, en la app y por `kura_repair_mesh`.
2. Cubo de 100 mm sin una cara, con el mismo cuadrado suelto: 1 agujero cerrado, con un aviso que dice 100 mm y cuenta 1.
3. Una parte abierta que al taparse queda como pieza válida se conserva y su agujero sí cuenta.
4. En las 162 piezas reales de `.eval-tmp/modelos`, la malla de salida es idéntica a la de `main` (mismos vértices e índices). Solo pueden cambiar los conteos de agujeros y triángulos agregados y el aviso, y cada cambio se lista con su causa.
5. El reintento diagnostica la malla de entrada una sola vez, con una prueba que lo cuente.
6. Hay una prueba por cada motivo por el que la costura se niega a coser: el bucle no es recto, se dobla sobre sí, un triángulo tiene dos aristas en él, y fundir colapsaría un triángulo. En las cuatro la malla de trabajo no cambia.
7. Hay una prueba con una malla armada donde gana la soldadura gruesa. Si no se logra armar en 30 minutos, se dice y queda en el anexo.
8. `kura_repair_mesh` sin la app entrega el aviso de agujero grande una sola vez, con una prueba.
9. Reparar las 162 piezas no tarda más de 5 % sobre lo que tarda `main` en la misma sesión.
10. Siguen pasando las pruebas de Reparar de los lotes anteriores y sus recorridos en navegador.

## Fuera del lote

- Coser grietas más anchas que la tolerancia: cambia resultados y pide diseño.
- Las claves de texto en `weldByDistance`, `fillRound` y `stitchCrack`: son velocidad, no un defecto, y no hay una medición que lo pida.

## Impacto

- **Código:** `src/engine/repair/` (`meshRepair.ts`, `repairHoles.ts`, `repairShells.ts`, `index.ts`). No cambian textos ni formatos. No se cruza con la rama de Codex.
- **Quién lee los conteos:** `repairReport.ts` (MCP y comandos), `repairSlice.ts` (mensaje de la app) y `repairChoice.ts` (elige entre dos intentos, pero no mira los conteos de agujeros cerrados).
- **Pruebas que los miran:** `meshRepair`, `meshRepairClean`, `meshRepairCrack`, `meshRepairWeld`, `meshRepairScale`, `repairBus`, `repairSummaryText`, `headlessWarnings` y los recorridos `reparar-*`, `ux3-edicion-reparar`, `ux6-inspector-reparar` y `qa14-hueco-y-reparar`.

## Costo y riesgos

- **Costo:** de 3 a 5 puntos de la semana, con un desarrollador, dos evaluadores y hasta una ronda de corrección. Los lotes anteriores de Reparar costaron más de lo estimado; si llega a 6 se detiene y se avisa.
- **Riesgo:** el conteo tiene que seguir a cada tapa mientras los triángulos se reordenan. Si se hace mal, el informe pasa de contar de más a contar de menos. Por eso el criterio 2 y el 3.
