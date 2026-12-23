# Avance y cancelar

Ahuecar, dividir, simplificar o importar un modelo pesado puede tardar. Mientras Kurra Studio trabaja, un cuadro sobre el visor dice **qué está haciendo**, **en qué va** y te deja **cancelar**.

## El cuadro de avance

Aparece solo cuando la operación dura lo suficiente para notarla. Muestra:

- El **nombre** de la operación, por ejemplo «Ahuecar…».
- La **fase**: «Leyendo el archivo», «Cortando la pieza y ajustando los conectores», «Verificando la malla»…
- El **porcentaje**, solo cuando se puede contar de verdad. Si no, ves la fase y el tiempo, sin un número inventado.
- El **tiempo** que lleva.
- El botón **Cancelar**.

![El cuadro de avance de Ahuecar sobre una malla pesada](img/avance-01-cuadro.png)

## Cancelar

1. Pulsa **Cancelar** en el cuadro, o **Esc**.
2. Kurra Studio pregunta, por ejemplo, «¿Cancelar Ahuecar?». La operación **sigue corriendo mientras decides**.
3. Pulsa **Sí, cancelar** para cortarla: la escena queda como estaba antes de empezar. **Seguir** cierra la pregunta y no cambia nada.

![La pregunta antes de cancelar, con la operación todavía en marcha](img/avance-02-pregunta.png)

Si la operación termina antes de que respondas, la pregunta se cierra sola y el resultado queda aplicado; para quitarlo usa **Deshacer**.

Al guardar o exportar hay un momento, mientras se escribe el archivo, en que **Cancelar** se apaga: cortar ahí dejaría el archivo a medias.

## Cancelar sin que pregunte

1. Abre **Ajustes › Proyecto y medidas**.
2. Apaga **Confirmar antes de cancelar una operación**.

Desde entonces, **Cancelar** y **Esc** cortan de inmediato. El ajuste se guarda en tu equipo.

![El ajuste «Confirmar antes de cancelar una operación»](img/avance-03-ajuste.png)

## Problemas frecuentes

- **No veo el cuadro:** la operación terminó antes de que hiciera falta mostrarlo.
- **No hay porcentaje:** esa fase no se puede medir por partes; el tiempo sigue corriendo.
- **«El motor geométrico se quedó sin memoria…»:** la operación se descartó y la escena quedó como estaba. Cierra otras pestañas o programas, o prueba con un modelo más liviano, y repite; no hace falta recargar.
- **«La operación terminó antes de poder cancelarse.»:** el resultado ya está en la escena; pulsa **Ctrl+Z** si no lo quieres.

Anterior: [Mensajes](mensajes.md) · Siguiente: [Módulos](modulos.md) · [Índice](README.md)
