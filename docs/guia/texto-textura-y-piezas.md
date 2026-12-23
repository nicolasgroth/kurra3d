# Texto, textura y piezas sobre un modelo

Cuatro formas de trabajar sobre una pieza que ya tienes, propia o importada: poner un texto o un dibujo en una cara, darle textura, sumarle o restarle una forma y quitarle material con un clic. Cada una es un solo paso de **Deshacer**, salvo restar una pieza, que son dos: agregarla y aplicar la resta.

Si la pieza todavía tiene parámetros (ancho, alto, radio…), la app avisa que la operación los quita: la forma queda igual, pero ya no podrás cambiarla escribiendo sus medidas. Con **… igual** sigues; con **… igual y no volver a preguntar** no lo repite en esa sesión.

## Texto o dibujo en una cara

1. Selecciona la pieza y elige **Acciones › Preparar para imprimir › Proyectar texto o SVG en la superficie…**.
2. En **Gráfico a proyectar** elige **Texto paramétrico** o **Código SVG vectorial**, y escribe o pega el contenido.
3. En **Tipo de integración** elige **Relieve positivo (+)** (sobresale), **Grabado negativo (−)** (se hunde) o **Incrustación Multicolor a ras (3MF)** (queda al nivel de la cara, en otro color).
4. En **Cara / Dirección objetivo** elige la cara, o **Envoltura Cilíndrica 360°** para rodear una pieza redonda.
5. Ajusta el **Ancho proyectado**, la **Profundidad / Relieve** y, si hace falta, el desplazamiento **U** (a lo ancho) y **V** (a lo alto).
6. Pulsa **Proyectar**.

![El diálogo Proyectar texto o SVG](img/superficie-01-proyectar.png)

![El texto en relieve sobre la caja](img/superficie-02-texto.png)

## Textura superficial

1. Selecciona la pieza y elige **Acciones › Malla › Textura superficial…**.
2. Elige el patrón: **Textura rugosa**, **Moleteado**, **Ondas sinoidales**, **Panal** o **Grilla técnica**.
3. Ajusta la **Profundidad** (de 0,1 a 2,5 mm) y la **Escala de patrón** (de 1 a 16 mm).
4. Pulsa **Aplicar textura**.

![Un mango con moleteado y el panel Textura superficial](img/superficie-03-textura.png)

La textura agrega triángulos. Si la pieza queda pesada, usa [Simplificar](importar-y-reparar.md#simplificar) después.

## Piezas: sumar o restar

Agrega una forma junto a la pieza elegida, como sólido o como negativo:

1. Selecciona la pieza y elige **Acciones › Preparar para imprimir › Piezas: sumar o restar…**.
2. Elige la forma y pulsa **Sumar pieza (+)** o **Restar pieza (−)**. Con **Importar STL/3MF (+)** o **(−)** usas un archivo tuyo.
3. Coloca la forma nueva donde la necesitas.
4. Si es un negativo, pulsa **Aplicar 1 resta**. Una línea dice de qué pieza se restará y avisa si no toca ninguna.

Una pieza sumada queda aparte, con su propio color y medidas. Para fundirlas, selecciona las dos y usa **Unir**.

![Un cilindro negativo recién agregado a la caja, con el botón Aplicar 1 resta](img/superficie-04-piezas.png)

Más sobre negativos en [Sólidos negativos y restas](solidos-negativos-y-restas.md).

## Esculpir

**Esculpir** quita una esfera de material donde haces clic.

1. Elige **Esculpir** en la barra de herramientas.
2. Ajusta el **Radio de tallado**.
3. Haz clic sobre la pieza. Cada clic es un paso de **Deshacer**.

![Un hueco esférico hecho con Esculpir](img/superficie-05-esculpir.png)

## Problemas frecuentes

- **El texto no aparece:** revisa la cara elegida y que el ancho quepa en ella.
- **La textura casi no se nota:** sube la **Profundidad**; bajo 0,3 mm muchas impresoras no la marcan.
- **Un botón sale apagado:** la pieza está bloqueada (candado) o hay otra operación en curso; el motivo sale debajo.

Anterior: [Sólidos negativos y restas](solidos-negativos-y-restas.md) · Siguiente: [Objetos de referencia](objetos-de-referencia.md) · [Índice](README.md)
