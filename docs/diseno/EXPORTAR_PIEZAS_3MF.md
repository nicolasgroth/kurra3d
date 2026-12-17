# Exportar a 3MF cada pieza como un solo objeto con sus partes

Estado: **implementado y unido a `main` el 17-dic-2026** (lote 1 del plan de cierre, con las bandejas centradas de `CENTRAR_BANDEJAS_3MF.md`; código 87, funcional 87). El autor probó las muestras en ElegooSlicer el 17-dic y no repite la prueba tras el arreglo. Aprobado por el autor el 11-dic-2026 (consulta 33, opción A, con un agregado suyo: una opción en el diálogo para exportar las partes sueltas). Escrito por el orquestador el 11-dic. Antes de unir el lote, el autor abre un archivo exportado en su laminador.

## El problema

Desde el 10-dic, al importar un 3MF las partes de un mismo objeto del archivo quedan unidas por un vínculo invisible (`pieceRef`) y Repartir las mueve juntas. Al exportar, ese vínculo se pierde: el laminador recibe cada parte como un objeto suelto. Con `llaveros.3mf` entran 60 piezas (35 de ellas con base y logo) y salen 95 objetos. En el laminador ya no se pueden mover, girar ni copiar como una pieza, y hay que volver a asignar el logo a su base a mano.

## Cómo está hoy (leído en el código)

- Hay un solo escritor de 3MF, `exportSceneTo3MF` (`src/engine/io/threeMfExport.ts`). Lo usan la app, el comando `export_3mf` y el servidor MCP.
- Escribe un `<object>` y un `<item>` de `<build>` por cada objeto de la escena. No escribe `<components>`.
- Para Bambu Studio y OrcaSlicer escribe `Metadata/model_settings.config` con una sola `<part>` por objeto.
- El color va por `<basematerials>`; la pintura por cara, por triángulo. El extrusor de cada objeto sale de su color base.
- El importador sí entiende las dos formas de «un objeto con varias partes»: `<components>` del estándar y las `<part>` de `model_settings.config` (`src/engine/io/threeMfImport.ts`, `threeMfPackage.ts`). De ahí nace el vínculo.

## Qué se propone

Al exportar, las partes visibles de una misma pieza que quedan en la misma placa salen como **un objeto con sus partes**:

1. Un `<object>` contenedor con `<components>`, uno por parte. Cada parte sigue siendo su propio `<object>` de malla, con su color y su pintura como hoy. El `<build>` lleva un solo `<item>` por pieza.
2. En `model_settings.config`, un `<object>` por pieza con una `<part>` por cada parte, cada una con su nombre y su extrusor. Es la forma en que Bambu Studio y OrcaSlicer guardan una pieza de varios colores.
3. Los objetos sin vínculo salen igual que hoy.
4. **Opción en el diálogo (agregado del autor, 11-dic).** En Exportar › 3MF, una casilla «Exportar cada pieza como un objeto con sus partes», marcada por defecto y visible solo si lo que se exporta tiene piezas de dos o más partes. Desmarcada, cada parte sale como un objeto suelto, igual que hoy. El comando `export_3mf` y la herramienta MCP reciben el mismo parámetro, con el mismo valor por defecto.

Con `llaveros.3mf`, el laminador recibiría 60 objetos; 35 de ellos, con dos partes.

### Reglas de borde

- Una pieza con una sola parte en lo que se exporta (las otras ocultas, fuera de la selección o en otra placa) sale como objeto suelto, igual que hoy.
- Las partes de una pieza repartidas en placas distintas salen sueltas, cada una en su placa: un objeto del laminador vive en una sola placa.
- «Un archivo por pieza» escribe un archivo por pieza vinculada, con sus partes adentro.
- Agregados (imanes, postes) y negativos no cambian: siguen como hoy.
- El 3MF de escena de la app (`kura_scene.json`) tiene que seguir recuperando los vínculos al reimportar. Hoy ese camino espera que cada parte sea un objeto de malla en la raíz; hay que comprobar que sigue sirviendo con el contenedor.

## Criterios de aceptación (fijos desde el 11-dic)

1. Un 3MF generado con 3 piezas de dos partes y 2 sueltas exporta 5 ítems de `<build>`, no 8; reimportarlo en la app devuelve los mismos vínculos, colores y posiciones (diferencia de 1e-6 mm o menos).
2. `model_settings.config` trae una `<part>` por parte, con el extrusor que corresponde a su color.
3. Las reglas de borde de arriba, cada una con su prueba.
4. La app, el comando `export_3mf` y MCP dan el mismo archivo para la misma escena.
5. `llaveros.3mf` (fuera de git): 60 objetos al exportar, 35 con dos partes.
6. Pruebas afectadas revisadas: `exportRoundTrip`, `threeMfSlicerPlates`, `threeMfSlicerProject`, `kuraSceneRoundTrip`, `pieceLink3mfRoundTrip.store` y los recorridos `qa18-ida-vuelta-3mf`, `qa25e-exportar-placas`, `repartir-partes-juntas` y `flujo-principal`.
7. Con la casilla desmarcada (o el parámetro en falso), el archivo exportado es byte a byte el de hoy. La casilla no aparece si no hay piezas de dos o más partes.

## Riesgos y lo que no se sabe

- **No está probado en un laminador real.** Un laminador puede rechazar un archivo por un detalle del formato (ya pasó: Elegoo y Orca descartaban el archivo con una línea de más). Antes de unir, el autor abre el archivo exportado en su laminador; esa prueba no la puede hacer un agente.
- PrusaSlicer usa su propio archivo de partes (`Slic3r_PE_model.config`), que la app no lee ni escribe. Con esta propuesta recibiría el objeto con componentes del estándar; cómo lo muestra no está verificado. Queda fuera de este lote.
- Tamaño estimado: un lote chico del carril funcional, parecido al de la casilla de Repartir (unos 2 puntos del límite semanal con sus dos evaluaciones).

## Respuesta del autor (consulta 33, 11-dic)

«Me parece bien lo de exportar con un objeto con sus partes, porque la idea es que sea estructurado eso. Pero el 3MF te permite tener múltiples objetos, esa es la gracia también que tiene. Y ahora dar la opción de que él pueda exportarlo de otro modo con el diálogo me parece igual válido.» De ahí sale el punto 4 de la propuesta y el criterio 7.
