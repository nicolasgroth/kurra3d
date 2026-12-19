# Correcciones del motor del lote 7: pareja que enrosca y exportar por MCP

Estado: **cerrado el 18-dic-2026** (código 87, funcional 90 en la primera vuelta, sin bloqueos; registro en `docs/EVALUACIONES.md`). Aprobado por el autor el 18-dic-2026 («Sí, apruebo»), con sus 10 criterios y la unión a `main` si saca 85 o más en código y en funcional, sin bloqueos y con todo en verde. Escrito por el orquestador el 18-dic-2026, a pedido del autor («Sí, escríbelo»), para avanzar en paralelo mientras Codex termina Foco. Son correcciones del lote 7 del [plan de cierre](../PLAN_CIERRE_24_DIC.md), adelantadas. Carril funcional. No agrega funciones.

## Qué se corrige

### A. El largo del perno al crear la pareja que enrosca (consulta 46)

En el diálogo de roscas, el campo de largo sigue al tipo elegido (perno, tuerca o agujero). Al marcar «Crear la pareja que enrosca» el selector de tipo se oculta, pero el largo sigue siendo el del último tipo. Si antes estaba en «tuerca», la pareja sale con un perno del alto de una tuerca: en M8, 6,4 mm en vez de 20.

Solo falla el diálogo (`src/components/dialogs/ThreadModal.tsx`). El comando `create_thread_pair` y la herramienta MCP ya usan el largo del perno (`threadDefaults(d, 'bolt')`).

**Regla:** con la pareja marcada, el campo de largo es el del perno (y del agujero). Mientras el usuario no lo haya editado, vale el largo por defecto del perno (`threadDefaults(d, 'bolt')`: 2,5·d redondeado y dentro del rango del motor) y sigue al diámetro. Al desmarcar la pareja vuelve al largo del tipo elegido. Un largo escrito por el usuario se conserva siempre, igual que hoy al cambiar de tipo.

### B. `kura_export_stl` y `kura_export_3mf` con la app conectada ignoran parámetros

Leído en el código, sin ejecutar:

1. **`objectIds`.** El MCP lo envía, pero `parseExport` (`src/core/bus/commandSchemas.ts`) no lo lee, y `scopedTargets` (`src/store/exportCommands.ts`) exporta la escena completa. Sin la app, sí se respeta. Ya pasaba antes del lote 1.
2. **`binary: false` en STL.** Con la app conectada el archivo sale siempre binario; sin la app sale en texto. Hallazgo nuevo de esta revisión.

En los dos casos la herramienta promete algo, hace otra cosa y no avisa.

**Regla:** el resultado es el mismo con la app conectada y sin ella.

- Con `objectIds`, se exportan solo esos objetos, en pose de impresión. De ellos, solo los sólidos visibles; ocultos, negativos y referencias no se exportan, como hoy.
- Un identificador que no existe es un error y no se escribe ningún archivo.
- Con `objectIds` y `plateId`, se exportan los objetos pedidos que están en esa placa.
- Con `objectIds`, el 3MF no es el de escena completa: no lleva `Metadata/kura_scene.json`.
- Una lista vacía equivale a no pasarla (así es sin la app).
- `objectIds` junto con `onlySelected` se rechaza con un error claro: son dos alcances distintos.
- El comando de la app sin bytes (la descarga del navegador) con `objectIds` responde un error claro en vez de descargar la escena completa. No se toca el flujo de descarga.
- Exportar por identificador no cambia la selección de la app.
- `binary: false` entrega el STL en texto también con la app conectada.

## Criterios de aceptación

1. **Pareja, largo por defecto.** Con el tipo en «tuerca» o «agujero» y el largo sin editar, al marcar la pareja el campo muestra el largo por defecto del perno, y el perno creado mide eso. Medido en M3, M8 y M64, en las dos parejas.
2. **Pareja, sigue al diámetro.** Con la pareja marcada y el largo sin editar, cambiar el diámetro actualiza el largo al valor por defecto del perno para el nuevo diámetro.
3. **Pareja, ida y vuelta.** Al desmarcar la pareja, el largo vuelve al valor por defecto del tipo elegido (en tuerca, su alto). Un largo escrito por el usuario se conserva al marcar y al desmarcar.
4. **Pareja, sin cambios fuera del diálogo.** `create_thread_pair` y `kura_create_thread_pair` entregan las mismas piezas que en `main`, y crear una sola rosca desde el diálogo también.
5. **`objectIds` con la app.** Con tres piezas y dos identificadores, el STL y el 3MF contienen solo esas dos piezas: mismos triángulos y la misma caja que el archivo que se obtiene sin la app.
6. **`objectIds`, casos borde.** Identificador inexistente: error y ningún archivo. Solo ocultos, negativos o referencias: error «nada que exportar». Lista vacía: escena completa. Con `plateId`: solo las pedidas de esa placa. Con `onlySelected`: error claro.
7. **3MF parcial.** Con `objectIds` el 3MF no lleva `kura_scene.json`. Sin `objectIds` ni `plateId`, el 3MF es byte a byte el de `main`.
8. **STL en texto.** `binary: false` con la app conectada escribe un STL en texto con los mismos triángulos que el binario, igual al que sale sin la app.
9. **Sin efectos laterales.** La selección, la escena y el historial quedan iguales después de exportar. Sin bytes y con `objectIds`, el comando responde el error y no descarga nada.
10. **Registros y suites.** `docs/MCP.md` y las descripciones de las dos herramientas dicen lo que hacen. `npm test`, `npm run mcp:test` y `npm run build` en verde, más los recorridos de roscas en navegador.

## Cruces con Foco

La rama `codex/foco-08` no toca `ThreadModal.tsx`, `ThreadPairOption.tsx`, `exportCommands.ts`, `commandSchemas.ts`, `exportTargets.ts` ni `mcp-server`. Para no crear cruces nuevos, este lote **no toca**:

- `src/store/modelIoActions.ts`, `modelImportBatch.ts`, `slices/ioSlice.ts`, `historyLabels.ts`, `keyboardShortcuts.ts`, `slices/selectionSlice.ts` ni `storeTypes.ts`;
- `src/components/PrecisionNumberInput.tsx`;
- `e2e/tapa-roscada.spec.ts` (el recorrido nuevo de la pareja va en un archivo propio);
- `src/i18n/locales/de.ts`, `fr.ts`, `hi.ts`, `zh.ts` ni `src/i18n/translations.ts`. No se prevén textos nuevos; si hiciera falta uno, va en un archivo de textos propio, en los 6 idiomas.

## Pruebas afectadas

- Pareja: `src/components/__tests__/ThreadPairAndScrewFit.test.tsx`, `src/engine/__tests__/threadPairDialogCases.ts`, `threadPairDialogLengths.perf.test.ts`, `threadDefaultsGeometry.test.ts`, `e2e/tapa-roscada.spec.ts` y `e2e/docs/capturas-tapa-roscada.spec.ts` (solo correrlos).
- Exportar: `src/store/__tests__/exportTargets.test.ts`, `piecesExport3mf.store.test.ts`, `plateExport.store.test.ts`, `trayCentering.store.test.ts`, `referenceExclusions.test.ts`, `mcpPlatesParity.test.ts`; `mcp-server/src/__tests__/mcp.test.ts`, `headlessEquivalence.test.ts`, `mcpExport3mfSlicerPlates.test.ts`, `plateTools.test.ts`, `security.test.ts`; y las recetas (`src/core/recipes/__tests__/`), porque una receta que hoy pasa `objectIds` o `ids` a exportar empezará a filtrar.

## Fuera de alcance

- Exportar por identificador desde la descarga del navegador.
- Cambiar qué piezas se consideran exportables.
- El rango del campo de holgura del diálogo de roscas (0 a 0,8 contra 0 a 1,5 del motor), que sigue anotado para después.

## Costo estimado

2 a 3 puntos de la semana, en una sesión de lote en Opus 5.5: un `dev-motor`, suites, `eval-codigo` y `eval-funcional`. Se une a `main` solo con 85 o más en ambos, sin bloqueos y con todo en verde.
