# Cortar y ahuecar

Dos operaciones para preparar una pieza: partirla con un plano (con o sin conectores para volver a unirla) y vaciarla por dentro para gastar menos material.

## Cortar con un plano

1. Selecciona la pieza y pulsa **C** (o el botón **Cortar** de la barra de herramientas, junto al visor, o *Corte por plano + uniones* en el resumen del objeto, panel derecho). Se abre el panel *Cortar* y aparece el **plano naranja** en el visor. Para salir, **Volver** arriba a la izquierda del panel (o `Esc`).
2. Elige el **Eje del plano de corte**: *Z (horizontal)* corta en altura; X e Y cortan en vertical.
3. Mueve el plano: arrástralo en el visor, usa el deslizador o escribe el **Desplazamiento desde el centro (mm)**. Con el foco en el visor, las flechas ↑/↓ también lo mueven. Los puntos azules marcan dónde irán los conectores.
4. Elige el **Tipo de conector** (por ejemplo *Tarugo cilíndrico*) o *Sin conectores (corte limpio)*. Kurra Studio recomienda un diámetro según la sección; puedes editarlo, junto con la profundidad de encastre, la tolerancia de impresión y la cantidad (hasta 8). Si el plano corta varias zonas separadas y en alguna no cabe un conector, el panel lo dice antes de cortar: esas zonas quedan lisas, para pegar. También avisa si hay más zonas que conectores pedidos, y entonces basta con subir la cantidad.
5. En **Mitades a conservar** elige *Ambas mitades*, *Solo mitad positiva (+)* o *Solo mitad negativa (-)*.
6. Pulsa **Ejecutar Corte**. Las mitades se nombran con su eje: *mitad A (Z−)* y *mitad B (Z+)*.

Mientras cambias el plano o el conector, el panel comprueba si los conectores caben. Las medidas que no hayas escrito (diámetro, profundidad y cantidad) reciben la recomendada; las que escribiste se respetan. Bajo cada una aparece su máximo con los otros valores como están: si cambias uno, los máximos de los demás se recalculan. En un modelo pesado eso muestra su avance y se puede [cancelar](avance-y-cancelar.md); si lo cancelas, **Comprobar de nuevo** lo repite. También puedes cortar sin esperar: se revisa al cortar.

![Panel de corte: plano naranja, conectores y mitades a conservar](img/cortar-y-ahuecar-01-corte.png)

### Si la malla está abierta

Con una malla abierta, el panel dice que «La malla no es un sólido cerrado válido» y **Ejecutar Corte** queda apagado. Pulsa **Reparar malla** ahí mismo: al terminar, el corte se habilita. Si Reparar no logra cerrarla, el panel lo dice y no lo vuelve a ofrecer para esa malla: corrígela en un editor de mallas y vuelve a importarla. Con *Sin conectores* pasa lo mismo, aunque el panel puede enterarse recién al ejecutar el corte: el botón aparece entonces junto al motivo.

Si **Reparar malla** no logra cerrarla, el panel lo dice y la pieza queda como estaba. Corrígela en un editor de mallas y vuelve a importarla.

![El panel Cortar con una malla abierta y el botón Reparar malla](img/cortar-y-ahuecar-04-malla-abierta.png)

### Dónde deja Kurra Studio la mitad que conservas

Si conservas una sola mitad y quedaría flotando sobre la cama, el diálogo pregunta **¿Dónde dejar la mitad que conservas?**: *Dejarla donde está* (útil para unirla luego con otra pieza), *Apoyarla en la cama* (baja en Z sin cambiar X ni Y) o *Apoyarla en un lugar libre* (busca un hueco sin tocar otros objetos). Kurra Studio recuerda tu elección y avisa si la mitad se superpondría con otro objeto.

![Las dos mitades resultantes, con la selección de ambas](img/cortar-y-ahuecar-02-mitades.png)

## Ahuecar

1. Selecciona un sólido y elige **Acciones › Preparar para imprimir › Ahuecar…** (o **Ahuecar…** en el resumen del objeto del panel derecho, o *Ahuecar* en el menú del clic derecho). El panel derecho muestra solo las opciones de Ahuecar, con el foco en **Grosor de pared (mm)**; **Volver** o **Esc** regresan al resumen.
2. Elige el grosor (campo o deslizador, por defecto 2,2 mm). Si la pieza es muy grande para ese grosor, un aviso te dice cuál es el máximo.
3. Opcional: marca **Orificio de drenaje inferior** para poder sacar el material sobrante (resina o polvo). El orificio queda centrado en la zona más baja de cada hueco. Atraviesa solo la pared: si más abajo hay otra parte separada, como la base de una copa, no la toca. Si ahí cortaría una pata, una columna, un tallo, un cuello o la punta de la pieza, se corre al lado. Si al lado tampoco cabe, va más arriba, en el piso del hueco, y el panel dice a qué altura: lo que queda bajo el orificio no se vacía. Y si con ese radio no cabe en ninguna parte, la pieza queda ahuecada sin orificio. En los dos últimos casos, si con otro radio queda mejor, el panel te lo da ya comprobado: deshaz, escríbelo y ahueca de nuevo. Si ninguno sirve, desde 1 mm, también lo dice. Cuando el orificio se hace pero le quita sección a una pata o una columna, el panel dice qué porcentaje le queda; con un radio menor pierde menos. Si es tan ancho que se lleva buena parte del piso, también lo dice. Va un orificio por hueco: si el hueco baja por varias patas, solo se vacía la del orificio, y el panel dice cuántas zonas quedan sin vaciar y cuánta resina cabe en ellas. También cuenta lo que queda detrás de un paso de menos de 0,8 mm de espesor, por donde no salen la resina ni el polvo: el interior de un tallo delgado, o la rendija que queda en una base fina cuando inclinas la pieza. En un fondo curvo, como el de una esfera, el orificio se lleva la punta y la pieza queda un poco más baja, a lo más un espesor de pared.
4. **Ver interior** te deja mirar dentro de la pieza (la cámara la encuadra); **Ahuecar** la vacía. Si la pieza tiene parámetros (ancho, alto, radio…), la app avisa que ahuecarla los quita y te deja seguir o volver. Al terminar, la pieza queda abierta por la mitad para que veas el hueco; **X** apaga esa vista y la cámara vuelve a donde estaba, salvo que la hayas movido.

![Opciones de Ahuecar en el panel derecho](img/cortar-y-ahuecar-03-ahuecar.png)

## Problemas frecuentes

- **El corte no hace nada o falla:** comprueba que el plano pase por la pieza (el rango permitido aparece bajo el desplazamiento). Si **Ejecutar Corte** está apagado, el motivo sale junto al botón.
- **El conector no cabe:** reduce el diámetro o la cantidad, o usa *Sin conectores* y pega las mitades.
- **Tras ahuecar, comprueba el volumen:** mira el *Volumen* del inspector; si no bajó, deshaz con **Ctrl+Z** y revisa la pieza con *Reparar malla*. Con algunos modelos importados complejos el ahuecado aún se está afinando.
- **Quise cortar varias veces:** el panel hace un plano por vez; repite el corte sobre cada mitad, o usa [Dividir para imprimir](dividir-para-imprimir.md) para varios planos a la vez.

Anterior: [Vista de corte](vista-de-corte.md) · Siguiente: [Sólidos negativos y restas](solidos-negativos-y-restas.md) · [Índice](README.md)
