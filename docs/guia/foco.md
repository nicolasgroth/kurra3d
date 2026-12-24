# Clásico y Foco

Kurra Studio tiene dos disposiciones de pantalla. **Clásico** es la de siempre: panel *Escena* a la izquierda, herramientas junto al visor e inspector a la derecha. **Foco** deja más espacio al modelo: guarda los paneles laterales y pone lo que más se usa en un panel chico, **Edición rápida**. Las capturas de las demás guías están tomadas en Clásico.

## Cambiar de disposición

Cualquiera de estas tres formas sirve, en los dos sentidos:

- El botón **Foco** de la barra superior. Dentro de Foco, el mismo botón dice **Clásico**.
- La tecla **F8** (en algunos Mac, con **Fn**). También responde desde el buscador de piezas y desde un campo numérico: un valor válido se aplica antes de cambiar, y uno incompleto no se aplica y te lo avisa. No actúa mientras escribes un nombre ni con un diálogo abierto.
- **Ctrl+K** y escribe *Cambiar de disposición*.

![El botón Foco en la barra superior](img/foco-01-boton.png)

La elección se recuerda en tu equipo. No se guarda en el proyecto y no es un paso de **Deshacer**.

## Qué cambia y qué no

![La escena en Clásico](img/foco-02-clasico.png)

![La misma escena en Foco, con la misma pieza elegida](img/foco-03-foco.png)

| Cambia | No cambia |
|---|---|
| Dónde están los paneles y cuánto espacio tiene el visor | Las piezas, las placas, la selección y el historial |
| Las propiedades de la pieza parten resumidas en **Edición rápida** | Las operaciones y sus resultados |
| La lista de piezas parte guardada y se abre con **O** | Los archivos que guardas y exportas |
| Las vistas se llaman **Edición**, **Armado** y **Placas** (en Clásico, *Libre*, *Armado* e *Imprimir*) | Los atajos de teclado |

## Edición rápida

Al elegir una pieza aparece el panel **Edición rápida** con sus campos principales.

1. Elige **Mover** (**M**), **Rotar** (**R**) o **Escalar** (**S**).
2. Escribe el valor de cada eje, usa los botones de paso o arrastra sobre el campo hacia arriba o abajo. Al arrastrar, **Mayús** multiplica el paso por 10 y **Alt** lo divide por 10.
3. Con **Aplicar automáticamente** encendido, cada cambio se aplica al confirmar el campo (**Enter**, o al salir de él). Apagado, los cambios quedan pendientes hasta que pulses **Aplicar**.
4. Con **Mover**, **Plano** (*Plano de arrastre*) decide sobre qué plano se mueve la pieza al arrastrarla en el visor: **Auto** (según la cámara), **XY**, **XZ** o **YZ**.

![El panel Edición rápida con la pieza en modo Mover](img/foco-04-edicion-rapida.png)

Con varias piezas elegidas, el panel ofrece **Grupo y transformación**, unir, restar o intersectar y **Alinear y distribuir**.

## Recorrer las piezas

- **N** pasa a la pieza siguiente y **Mayús+N** a la anterior; el contador dice, por ejemplo, «Pieza 1 / 3». Estas teclas también funcionan en Clásico.
- **O** muestra u oculta la lista de piezas; **F3** busca en ella.
- **F2** renombra la pieza.

![La lista de piezas abierta en Foco](img/foco-05-lista.png)

## Ver todas las propiedades

Pulsa **Inspector completo** en la barra superior para abrir el mismo inspector de Clásico, con todas las secciones y operaciones. Con **Mover**, **Rotar** o **Escalar** activos muestra solo ese grupo; pasa a **Seleccionar** para ver el resto. Púlsalo de nuevo para guardarlo. Las operaciones con opciones (Cortar, Ahuecar, Simplificar…) abren su panel solas.

![El inspector completo abierto dentro de Foco](img/foco-06-inspector.png)

## Placas en Foco

Elige **Placas** para trabajar sobre las camas de impresión. Sin ninguna pieza elegida, el panel muestra la ficha de la placa activa. Lo demás funciona igual que en la guía [Placas](placas.md).

![La vista Placas en Foco con la ficha de la placa activa](img/foco-07-placas.png)

## Modelos recientes

En Foco, la flecha junto a **Importar** lista los **Modelos recientes**: los que importaste estando en Foco, para volver a traerlos con un clic. Son copias guardadas solo en tu equipo; desde ahí mismo puedes quitar una fila o borrar la lista, y en *Ajustes* apagar el guardado. Si dos archivos se llaman igual, la lista los numera («1/2» es el importado más recientemente) y muestra su tamaño y la hora.

## Problemas frecuentes

- **F8 no hace nada:** termina de escribir el nombre o cierra el diálogo abierto. En un Mac prueba **Fn+F8**.
- **No encuentro una operación en Foco:** está en **Acciones**, en **Ctrl+K** o en **Inspector completo**, igual que en Clásico.
- **Cambié un valor y la pieza no se movió:** **Aplicar automáticamente** está apagado; pulsa **Aplicar**.
- **Quiero volver a lo de antes:** pulsa **Clásico** o **F8**.

Anterior: [Primeros pasos](primeros-pasos.md) · Siguiente: [Importar y reparar](importar-y-reparar.md) · [Índice](README.md)
