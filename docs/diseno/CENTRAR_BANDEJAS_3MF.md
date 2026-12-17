# Bandejas centradas al exportar a 3MF

Estado: **implementado y unido a `main` el 17-dic-2026** en el lote 1 (código 87, funcional 87; registro en `docs/EVALUACIONES.md`). Excepción aceptada por el autor al criterio 2: por el comando con bytes (MCP con la app conectada), el 3MF de escena completa agrega `Metadata/kura_scene.json` también con placas reales o una bandeja; lo que se imprime es idéntico («Sí, acepto y únelo», 17-dic). Aprobado por el autor el 17-dic-2026 («Sí, apruebo»), con sus 3 criterios y la unión del lote 1 a `main` si saca 85 o más en código y funcional, sin bloqueos y con todo en verde. Va dentro del lote 1 del [plan de cierre](../PLAN_CIERRE_24_DIC.md), rama `feat/exportar-piezas-3mf`, y parte cuando cierre el lote 3.

## El problema

El autor abrió las muestras con su perfil en ElegooSlicer el 17-dic: aparecen las dos bandejas, y los colores en la muestra por piezas, pero las piezas salen corridas hacia los lados y seis quedan sobre el borde de la cama.

La causa es nuestra y ya está en `main`. Al importar un 3MF con varias bandejas, `importPlacement.ts` pone cada una al lado de la otra sobre una sola cama. Si no se convierten en placas, la exportación de la escena usa los grupos raíz como bandejas (`scenePlates`, en `threeMfPlateAssign.ts` de la rama) y lleva cada pieza a su celda como si estuviera medida desde el centro de su propia cama. El corrimiento de la importación queda dentro del archivo.

Medido con `llaveros.3mf`, coordenadas dentro de la cama de 256 mm:

| Bandeja | Archivo original | Exportada hoy | Centrada (calculado) |
|---|---|---|---|
| 1, en X | 9,34 a 246,66 | −105,38 a 131,94 | 9,34 a 246,66 |
| 1, en Y | 9,23 a 246,77 | 9,23 a 246,77 | 9,23 a 246,77 |
| 2, en X | 15,78 a 240,22 | 136,94 a 361,38 | 15,78 a 240,22 |
| 2, en Y | 15,78 a 240,22 | 22,34 a 246,77 | 15,78 a 240,22 |

Con «Convertir en placas» antes de exportar, las dos bandejas ya salen bien (medido en `main`).

## Qué se propone

Cuando las bandejas del 3MF salen de los grupos raíz, cada una se centra en su cama según la caja de lo que imprime. Todo lo del grupo se mueve junto. El corrimiento se descuenta de los datos de escena del archivo, para que al abrirlo en Kurra Studio nada cambie de lugar.

## Criterios de aceptación (fijos)

1. Con `llaveros.3mf` importado y exportado sin convertir en placas, cada bandeja queda en la misma posición que en el archivo original (diferencia menor que 0,01 mm) y ninguna pieza sale de la cama. Vale con la casilla de piezas marcada y desmarcada.
2. Con placas reales o con una sola bandeja, el archivo exportado es byte a byte el de antes del cambio.
3. Al volver a abrir el 3MF en Kurra Studio, la escena queda igual que antes de exportar: posiciones, grupos, estado, y piezas ocultas y negativas.

## Fuera del lote

- **Torre de purga.** El laminador la agrega al usar dos colores y avisa si queda cerca de las piezas. El archivo original la trae apagada (`enable_prime_tower` en 0). Es un ajuste del laminador, fuera del alcance del producto.
- **Bandejas que no estaban centradas en su archivo.** Quedan centradas, igual que hoy al convertirlas en placas: la importación no guarda su posición dentro de la cama.

## Costo

Cerca de 1 punto de la semana, con evaluación nueva de código y funcional sobre la rama del lote 1.
