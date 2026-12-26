# Generadores

Kurra Studio crea formas a partir de un texto, un dibujo vectorial, una imagen o una norma de roscas, y moldes a partir de tu pieza. Todos están en el menú **Insertar** de la barra superior o en la paleta `Ctrl+K`. El molde está en **Acciones**, porque trabaja sobre una pieza.

## Texto 3D

1. Elige **Texto 3D** en **Agregar** (barra de herramientas) o **Insertar**. Se abre el panel *Texto 3D*: escribe el texto y el alto de letra y pulsa **Crear texto** (o **Enter**).
2. En el inspector, escribe tu texto en *Texto* y pulsa **Aplicar texto**. Con tildes y ñ funciona (fuente Roboto Bold).
3. Ajusta *Tamaño de letra*, *Alto* (el grosor), *Espaciado entre letras* y la *Alineación* (izquierda, centro, derecha). Admite varias líneas.

![Texto 3D con sus parámetros en el inspector](img/generadores-01-texto.png)

## SVG

1. Elige **Insertar › Importar SVG**. Puedes **Cargar archivo .SVG**, pegar el código o usar una plantilla rápida (*Estrella*, *Emblema Kura*, *Engranaje simple*).
2. Define el *Nombre*, la *Altura de extrusión*, el *Ancho objetivo* en mm y la *Calidad de curvas*.
3. Pulsa **Extruir SVG en 3D**.

![Diálogo Importar y Extruir SVG a 3D](img/generadores-02-svg.png)

## Imagen a 3D

1. Elige **Insertar › Imagen → 3D**, elige una imagen (PNG, JPG o WebP) o **Usar patrón de prueba**.
2. Escoge el **Modo de generación 3D**: *Relieve / Litofanía plana*, *Litofanía cilíndrica curva*, *Silueta 3D extruida* o *Cortador / Sello* (para galletas o arcilla).
3. Ajusta el tamaño físico, el espesor de base y la altura del relieve. Cada modo parte con valores que sirven tal cual: 1,2 mm de base y 3,2 mm de relieve en una litofanía; 2 y 12 mm en un cortador.
4. Pulsa **Generar Malla 3D**.

En *Silueta 3D extruida* y *Cortador / Sello*, la parte transparente de un PNG cuenta como fondo.

![Diálogo Imagen a 3D](img/generadores-03-imagen.png)

## Roscas ISO

1. Elige **Insertar › Rosca ISO (M3–M64)** y elige un **Preajuste métrico ISO** (por ejemplo **M8 (1,25)**: el número entre paréntesis es el paso).
2. Elige el **tipo de pieza**: *Perno (rosca exterior)*, *Tuerca hexagonal* o *Agujero roscado negativo (−)*.
3. Revisa el paso, la longitud roscada y la **holgura de impresión** (0,35 mm por defecto en M8, ajustada al paso). La longitud sigue al diámetro mientras no la escribas: 2,5 veces en el perno y el agujero, y 0,8 veces en la tuerca.
4. **Previsualizar** y **Crear Rosca ISO**. El agujero roscado negativo se resta de la pieza que lo contiene (ver [Sólidos negativos y restas](solidos-negativos-y-restas.md)).

![Generador de roscas métricas ISO](img/generadores-04-rosca.png)

Para que salgan las dos piezas que enroscan (perno + tuerca, o agujero roscado + perno) marca **Crear la pareja que enrosca**: se crean lado a lado con la holgura aplicada y un aviso dice la holgura mínima medida. Detalle en [Recipiente con tapa roscada](tapa-roscada.md#roscas-iso-que-enroscan-perno--tuerca).

## Molde

1. Selecciona la pieza a copiar y elige **Acciones › Preparar para imprimir › Generar molde…** (o pulsa **Mayús+M**).
2. Elige la **arquitectura del molde**: de 1 pieza (cavidad directa), de 2 mitades con llaves de registro, caja madre para silicona (velas o resina) o núcleo y cavidad (pieza hueca colada).
3. Ajusta el margen de pared, la holgura de las llaves, el eje de partición y si lleva canal o embudo de vertido.
4. **Previsualizar** y **Generar molde**. Las dos mitades quedan una junto a la otra, a 15 mm de tu pieza.

![Generador de moldes con el molde de 2 mitades](img/generadores-05-molde.png)

## Problemas frecuentes

- **El texto no cambia:** pulsa **Aplicar texto** tras escribir.
- **El SVG no carga:** revisa que el archivo sea un SVG válido; el aviso del diálogo dice qué falló.
- **Imagen a 3D sale con el relieve al revés:** prueba la opción *Modo Litofanía (oscuro = más grueso)*, y ajusta la altura de relieve.
- **Grabar dos veces el mismo texto en el mismo lugar de un cilindro** da un error claro; mueve el segundo grabado.
- **La tuerca no entra en el perno:** usa el mismo preajuste y la holgura por defecto.
- **Un aviso dice que la rosca casi no agarra:** la holgura es demasiada para ese diámetro y el perno se saldría solo. El aviso dice hasta cuánto puedes usar (0,7 mm en M8 y 0,27 mm en M3 con paso grueso; menos con paso fino). La holgura por defecto no da este aviso, salvo en pasos de 0,26 a 0,29 mm: ahí bájala a 0,1 mm. En las tuercas más chicas, con la holgura al máximo la rosca llega a atravesar la pared y la pieza sale perforada; el aviso también lo dice.
- **El diálogo dice «Paso muy fino para imprimir»:** pasa con pasos de menos de unos 0,4 mm. Con poca holgura las roscas se pegan al imprimir y con más ya no agarran: usa un paso mayor.
- **Quiero poner un texto sobre una pieza que ya tengo:** eso es [Proyectar texto o SVG](texto-textura-y-piezas.md#texto-o-dibujo-en-una-cara).

Anterior: [Colores y pintura](colores-y-pintura.md) · Siguiente: [Asistentes](asistentes.md) · [Índice](README.md)
