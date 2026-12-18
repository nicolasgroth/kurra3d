# Notas de placa · Revisión del motor

16 de diciembre de 2026 · Rama `codex/placas-notas-v8` desde `27d9a36e`. Revisado y unido a `main` el 17-dic con cuatro correcciones; el diseño vigente y sus criterios están en [diseno/NOTAS_DE_PLACA_V8.md](diseno/NOTAS_DE_PLACA_V8.md). La entrega de interfaz `codex/foco-05` funciona independientemente de este lote.

## Alcance

Se extrajo el trabajo previo de Foco 03. Incluye edición de nombre y descripción, acceso por teclado, vista completa de la nota, historial, persistencia y pruebas. La rama contiene los archivos de placas y sus dependencias. Permite revisar el cambio desde Clásico sin instalar Foco.

- **Proyecto**. Al guardar una descripción en la escena, el pasado o el futuro, Kurra usa la imagen interna v8 dentro del contenedor comprimido v6. Los lectores anteriores pueden rechazar esa imagen. Una nota borrada puede seguir en Deshacer.
- **3MF**. La escena completa en un único archivo puede conservar notas con metadatos de Kurra. Para restaurarlas se importa en una escena vacía sin placas, fuera del modo de referencia. Comprobar qué ocurre si un laminador reescribe el archivo, se exporta una selección o se divide por placas.
- **STL**. El archivo transporta geometría. La aplicación no escribe en él datos de placas.

## Verificación local de la rama separada

TypeScript sin errores. Vitest aprobó 460 pruebas en 56 archivos de proyecto, placas, historial asociado, 3MF y ayuda. También pasó la prueba independiente de vista completa de la nota y Escape. En las pruebas existentes de organización por placas aparecieron advertencias de React sobre actualizaciones fuera de `act`. La rama no se ha unido a main.

```powershell
node node_modules/typescript/bin/tsc --noEmit --pretty false
node node_modules/vitest/vitest.mjs run --maxWorkers=2 --no-cache src/project/ src/store/__tests__/plate src/components/__tests__/plate src/core/scene/plate src/engine/io/kuraSceneMeta kuraSceneRestore plateExportFlow escTooltipPanel.test
```

## Para la revisión

1. Comparar con `git diff 27d9a36e...codex/placas-notas-v8`. Cotejar códec, esquema, migración, perfiles de exportación e historial con los cambios posteriores de motor.
2. Comprobar apertura de un proyecto antiguo y recuperación de la nota tras guardar, cerrar, reabrir y deshacer.
3. Revisar la compatibilidad de la nueva imagen antes de decidir si entra en la versión. El ejemplo de Foco 05 se creó con el códec original de main y no contiene notas.
