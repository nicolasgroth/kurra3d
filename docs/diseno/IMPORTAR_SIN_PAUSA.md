# Importar sin que la app se detenga

Estado: **aprobado por el autor el 17-dic-2026**, con sus 7 criterios. **Cerrado y unido a `main` el 17-dic** (código 88, funcional 87): el criterio 6 llegó a −44,6 % con la pelusa y a −28,5 % con 900 000 triángulos, diferencia que el autor aceptó; detalle en `docs/EVALUACIONES.md`. Lote 3 del [plan de cierre](../PLAN_CIERRE_24_DIC.md); consulta 42, aprobada en su opción A con el plan. Carril funcional, rama `fix/importar-sin-pausa`.

## El problema

Al importar un modelo grande, la pantalla se detiene un instante: 0,27 s con 900 mil triángulos y 0,48 s con la pelusa (2 millones). Medido el 13-dic en producción, con el equipo en reposo. Hay dos causas baratas de arreglar, que además pesan después, al mover o seleccionar piezas grandes.

1. **La caja de cada modelo se recalcula** recorriendo todos sus vértices varias veces por pantalla: hasta 153 ms con la pelusa.
2. **Los cuerpos de cada malla se cuentan en la pantalla**, para saber si se puede «Separar cuerpos»: hasta 124 ms. El Worker ya hizo esa misma cuenta al importar y el resultado se pierde.

## Qué se propone

1. **Guardar la caja de cada malla.** `src/utils/selectionBounds.ts` ya lo hace; esa caja guardada pasa a un módulo común y la usan también `worldBox` (`src/core/scene/overlap.ts`), `computeWorldBounds` (`viewportHelpers.ts`) y los demás lugares que hoy recorren los vértices. Con un modelo girado, `computeWorldBounds` necesita recorrerlos: se guarda el último resultado por giro y escala, y mover la pieza ya no lo repite.
2. **Reutilizar la cuenta de cuerpos del Worker.** Lo que contó al importar (`importAnalysis.ts`) se guarda para `cachedMeshBodies`. Además, la paleta de comandos calcula qué acciones están disponibles solo cuando está abierta.

Ningún número, aviso ni pieza cambia.

## Criterios de aceptación (fijos)

1. Las cajas son iguales a las de `main` (diferencia menor que 0,000001 mm) con piezas sin girar, giradas, escaladas, en espejo y vacías.
2. Importar, mover, girar, escalar, duplicar, deshacer y pintar nunca dejan una caja vieja: una prueba lo recorre y compara con el cálculo completo.
3. Los avisos de borde de cama y de piezas que se tocan son los mismos que en `main`.
4. Tras importar, «Separar cuerpos» se habilita o no igual que en `main`, sin contar cuerpos en la pantalla: una prueba comprueba que la cuenta no se llama.
5. Con la paleta cerrada no se calcula la disponibilidad de las acciones; abierta, muestra lo mismo que hoy.
6. Con el mismo método del 13-dic y las dos versiones medidas en la misma sesión, la pausa más larga baja al menos 30 % con la pelusa y con 900 mil triángulos, y no sube en los otros tres casos.
7. Suites completas, los recorridos de importar y de la paleta y `flujo-principal`, en verde.

## Fuera del lote

Repartir la importación por tiempo, el dibujo de la interfaz y el primer cuadro del visor. Con las dos causas resueltas, la pelusa quedaría cerca de 0,25 s (estimado sin medir).

## Costo e impacto

- **Costo:** de 1 a 3 puntos de la semana, con evaluación de código y funcional.
- **Archivos:** `selectionBounds.ts`, `overlap.ts`, `viewportHelpers.ts`, `importAnalysis.ts`, `meshBodies.ts`, `CommandPalette.tsx` y los que calculan cajas (`centerOnBed`, `freeSpot`, `keptHalf`, `patterns`, `modelIoActions`, `unitRescale`, `FloatingBarTracker`).
- **Codex:** al 17-dic `codex/foco-05` no cambia ninguno de esos archivos; se revisa de nuevo al partir.
- **Riesgo:** una caja vieja daría avisos falsos de borde de cama. Lo cubren los criterios 1 a 3.
