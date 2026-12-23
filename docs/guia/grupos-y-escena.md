# Grupos y escena

Cuando una creación tiene varias piezas (el cuerpo, la chimenea, la cúpula), conviene agruparlas para moverlas juntas y verlas ordenadas como capas en el panel **Escena**.

## Agrupar

1. Selecciona varias piezas: en la lista de Escena, `Ctrl`+clic suma una pieza y `Mayús`+clic elige un rango; **Ctrl+A** selecciona todas.
2. Pulsa **Ctrl+G** (o **Agrupar** en el inspector). Aparece el grupo, por ejemplo *Grupo 1*, con un campo para renombrarlo.
3. Mover, girar o escalar el grupo afecta a todas sus piezas: gira alrededor del centro de su caja y escala desde su base. El inspector muestra *Mover (mm)*, *Girar en Z (°)* y *Escala proporcional (%)* con su botón **Aplicar**.
4. Para dejar de agrupar: **Ctrl+Mayús+G** (o **Desagrupar**).

![Tres piezas agrupadas y el árbol de la pestaña Escena](img/grupos-y-escena-01-arbol.png)

## El panel Escena

La pestaña **Escena** del panel izquierdo lista todo como un árbol de capas, con el resumen de filamentos en uso y un buscador (**F3**).

- **Plegar** un grupo con su flecha; **ojo** para ocultarlo (lo oculto no se exporta); **candado** para bloquearlo.
- **F2** renombra el elemento seleccionado. Tras **Ctrl+G** queda seleccionado el grupo nuevo, así que F2 lo renombra a él.
- Las piezas de una división se ven como «A1a · nombre», con el mismo rótulo que el visor.
- **Arrastrar** una fila la mueve; los grupos pueden contener otros grupos.
- Con el teclado: ↑/↓ recorren; →/← despliegan, pliegan o suben un nivel; `Enter` selecciona; `Supr` elimina; `Alt+↑/↓` reordena; `Alt+→` mete la fila en el grupo de arriba y `Alt+←` la saca. El botón **?** bajo el árbol abre la ayuda con estos atajos.
- **Entrar a un grupo:** con el grupo seleccionado, `Enter`; `Esc` sale.

### Ocultar y volver a mostrar

- **Mayús+H** en el visor oculta lo seleccionado; al pulsarlo otra vez, lo vuelve a mostrar. Sin nada seleccionado, muestra todo lo oculto.
- Los nombres largos se recortan por el principio para que se vea el final, que es lo que suele distinguirlos; el nombre completo aparece al pasar el cursor.

## Alinear y distribuir

1. Selecciona dos o más piezas.
2. Elige **Acciones › Posición y tipo › Alinear y distribuir**, o usa los botones del inspector.
3. Elige el borde o el centro que quieres igualar: izquierda, centro o derecha en X; frente, centro o fondo en Y; abajo, centro o arriba en Z.

**Distribuir en cama (Auto)** acomoda las piezas sobre la cama sin que se toquen. Todo se deshace con **Ctrl+Z**.

## Combinar y separar

- **Combinar en un objeto** junta varias piezas en un solo objeto con varios cuerpos, sin fusionar su geometría (el volumen total es la suma). Se exporta como un solo archivo.
- **Separar piezas sueltas** hace lo contrario.
- Para fusionar de verdad dos piezas que se tocan, usa **Unir selección** (ver [Sólidos negativos y restas](solidos-negativos-y-restas.md)).

## Detectar las partes de un modelo

Si un modelo vino en una sola pieza, **Detectar estructuras** busca sus partes por los pliegues de la superficie.

1. Selecciona la pieza y elige **Acciones › Analizar › Detectar estructuras**.
2. Pulsa **Detectar sub-partes**. Si salen muy pocas, baja la **Sensibilidad de pliegues**; si salen demasiadas, súbela. Cada parte dice qué porcentaje del modelo ocupa: por volumen si todas son cuerpos cerrados y por superficie si alguna no lo es.
3. Con el resultado puedes **Colorear estructuras** (un color por parte), **Separar todas** (cada una queda como un objeto y reemplaza al original), o elegir una de la lista y **Extraer copia** o **Separar**.

![Las partes detectadas en un modelo, cada una con su color](img/estructuras-01-detectadas.png)

## Problemas frecuentes

- **Una pieza no se mueve:** puede estar bloqueada (candado) o ser parte de un grupo; entra al grupo con `Enter` o mueve el grupo entero.
- **No encuentro una pieza:** escribe en *Buscar objeto…* del panel Escena.
- **Oculté algo y no sale al exportar:** es lo esperado; vuelve a mostrarlo con el ojo.
- **Quiero exportar un grupo:** ver [Exportar](exportar.md); se puede como un archivo o uno por objeto.

Anterior: [Comprobar encaje](comprobar-encaje.md) · Siguiente: [Medir](medir.md) · [Índice](README.md)
