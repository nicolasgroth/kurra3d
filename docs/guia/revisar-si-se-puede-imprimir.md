# Revisar si se puede imprimir

Antes de llevar una pieza al laminador, esta revisión busca lo que suele arruinar una impresión: mallas abiertas, paredes delgadas, voladizos, piezas que flotan o que no caben en la cama. **No cambia la pieza**: solo informa.

## Revisar una pieza

1. Selecciona la pieza y elige **Acciones › Analizar › Revisar si se puede imprimir**. También está en el resumen de la pieza y en **Ctrl+K**.
2. En **Pared mínima** escribe el grosor más chico que tu impresora saca bien.
3. Pulsa **Revisar si se puede imprimir**.

![El informe de una pieza con voladizo](img/revisar-01-informe.png)

## Leer el informe

- **Puntuación**, de 0 a 100. Es una guía rápida; lo importante son los avisos.
- **Voladizos:** qué parte de la superficie cuelga con más de 45°.
- **Cama:** si la pieza está apoyada, flota o se sale del volumen de impresión.
- **Medida contra la cama:** el nombre y las medidas de la cama que se usó, quepa o no la pieza. Es la de su placa si tiene cama propia; si no, la de la impresora elegida. Con **Estudio 3D Libre** no hay límites de cama: no se revisa si la pieza cabe.
- **Peso est.** y **Filamento:** un cálculo aproximado. **¿Cómo se calcula?** dice con qué material, relleno y perímetros se hizo.
- **Avisos**, con lo que encontró: malla abierta, pared más delgada que la mínima, hueco cerrado por dentro, normales al revés. Si hay algo que se arregla con un botón, sale ahí mismo: **Reparar malla**, o **Apoyar en la cama** si la pieza está hundida bajo la cama. Si flota, usa **Acciones › Posición y tipo › Apoyar en la cama** (**L**).

Si no hay nada que corregir, dice «Sin advertencias críticas».

## Ver los voladizos en la pieza

Si la revisión encuentra voladizos, las caras que cuelgan quedan marcadas en el visor. Gira la vista para mirarlas desde abajo, con **Sin cama** (**B**) si la cama estorba. **Ocultar voladizos** quita las marcas y **Resaltar voladizos (>45°)** las devuelve.

![Los voladizos resaltados, vistos desde abajo](img/revisar-02-voladizos.png)

Para reducirlos, prueba [Orientar para imprimir](orientar-para-imprimir.md) o divide la pieza.

## Problemas frecuentes

- **El informe desapareció:** la pieza cambió (la moviste, la giraste o la editaste) y el resultado ya no valía. Vuelve a revisar; si deshaces ese cambio, el informe vuelve.
- **Dice que la cama cambió:** elegiste otra impresora u otra cama para la placa después de revisar. Los datos que ves son de la cama anterior; pulsa **Volver a revisar**.
- **La pared mínima no se midió:** la malla está abierta. Repárala primero ([Importar y reparar](importar-y-reparar.md)).
- **El peso no coincide con el del laminador:** es una estimación; el laminador conoce tus ajustes reales.

Anterior: [Ajustar a la impresora](ajustar-a-la-impresora.md) · Siguiente: [Vista de corte](vista-de-corte.md) · [Índice](README.md)
