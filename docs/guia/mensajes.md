# Mensajes

Kurra Studio te habla con **mensajes**: confirma lo que hizo, te advierte de algo que conviene revisar o te dice que una operación falló. Todos pasan por el mismo lugar, el **centro de mensajes**, para que ninguno tape tu trabajo ni se pierda.

## Lo que ves en pantalla

Cuando pasa algo, aparece un mensaje sobre el visor. Hay **dos a la vista como máximo**: el nuevo y, si queda uno que todavía te pide algo (un error, una advertencia o un botón que aún sirve), también ese. Los demás quedan en el histórico.

![Tras importar una malla abierta: la advertencia con el botón Reparar malla](img/mensajes-01-emergente.png)

Cuánto dura a la vista depende de qué es:

- **Información** (por ejemplo «Deshecho: …»): se guarda sola en el histórico a los 6 segundos. Si dejas el cursor encima, espera.
- **Advertencias y errores:** se quedan hasta que los cierras con **Cerrar**. Todo aviso que te pide revisar o hacer algo («repárala antes de imprimir», «revisa que la forma sea la esperada», «la pieza quedó junto a la cama») es una advertencia.
- **Mensajes con un botón** (como **Reparar malla**, **Convertir en placas** o **Simplificar…**): no se cierran solos mientras el botón sirva.
- **Mensajes con Deshacer:** quedan 9 segundos a la vista.

Un mensaje no estorba al visor: si haces clic sobre su texto, el clic llega a la pieza que está detrás (por ejemplo, para marcar un punto con **Medir**). Solo sus botones reciben el clic.

Cerrar un mensaje no lo borra: sigue en el histórico de su tipo. Con un diálogo abierto, el error aparece dentro del diálogo.

## Deshacer desde el mensaje

Cuando una operación cambia tu pieza, el mensaje del resultado trae **Deshacer**. Púlsalo y la pieza vuelve a como estaba; el mensaje se retira y otro confirma «Deshecho: …» con el nombre del paso. Con **Ctrl+Z** pasa lo mismo.

![Tras ahuecar un cubo: el mensaje con su botón Deshacer](img/mensajes-04-deshacer.png)

## Ver detalle

Un mensaje largo sale resumido, con el botón **Ver detalle**. Púlsalo para leer el texto completo en el panel de mensajes.

![Un mensaje resumido con el botón Ver detalle](img/mensajes-05-ver-detalle.png)

## Los iconos del pie del visor

Abajo a la derecha del visor, junto al rótulo **Cama:**, aparecen hasta tres iconos con un número: **errores**, **advertencias** e **información**. Cada número dice cuántos mensajes de ese tipo hay guardados. Si no hay mensajes de un tipo, su icono no se muestra.

![Los iconos con contador junto al rótulo de la cama](img/mensajes-02-iconos.png)

## Ver el histórico

1. Pulsa uno de los iconos (o llega a él con **Tab** y pulsa **Enter**).
2. Se abre un panel con los mensajes de ese tipo, del más nuevo al más antiguo.
3. Si un mensaje traía un botón y todavía sirve, lo tienes ahí mismo: puedes **Reparar malla** o **Deshacer** desde el panel.
4. El botón de quitar de cada fila (**Quitar este mensaje**) saca uno; **Vaciar** saca todos los de ese tipo.
5. **Esc** cierra el panel y el foco vuelve al icono. Si encima hay un diálogo o la paleta de comandos, **Esc** cierra primero eso.

![El panel de Advertencias con el mensaje de la malla abierta, su botón Reparar malla y Vaciar](img/mensajes-03-panel.png)

Solo hay un panel abierto a la vez: al abrir el de otro tipo, el anterior se cierra.

## Qué se va solo

- Los mensajes que hablan de una pieza se quitan al **borrar la pieza** o al **reparar su malla**: ya no aplican.
- El botón **Deshacer** de un mensaje vale hasta el siguiente cambio que hagas; después el mensaje queda en el histórico, con el botón apagado.
- El histórico es de la sesión: no se guarda en el proyecto y parte vacío al recargar la página, al crear un proyecto nuevo o al abrir otro. Guarda hasta 50 mensajes.

## Problemas frecuentes

- **«Vi pasar un mensaje y no alcancé a leerlo»:** está en el histórico; abre el icono de información.
- **«No veo ningún icono»:** no hay mensajes guardados todavía, o los vaciaste.
- **«El botón del mensaje ya no está»:** la acción dejó de servir (la pieza cambió o se borró). Búscala en el menú **Acciones** o en la paleta (**Ctrl+K**).

Anterior: [Placas](placas.md) · Siguiente: [Avance y cancelar](avance-y-cancelar.md) · [Índice](README.md)
