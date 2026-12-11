# Guardar un modelo grande pintado: el historial que no cabe y el indicador

Estado: **aprobado por el autor el 11-dic-2026** (consulta 35: el paso 1, con un agregado suyo, el aviso anticipado en modelos grandes). Escrito por el orquestador el 11-dic. El paso 2 no está aprobado.

## El problema

Son dos cosas que dejó el arreglo del guardado (unido el 10-dic, consulta 25):

1. **Un modelo grande pintado deja de poder guardarse.** Con un modelo de 2 millones de triángulos, después de unos 10 trazos de pintura el proyecto supera el tope del `.kura` y Guardar se niega. Deshacer los trazos no lo arregla. El mensaje dice que «la escena» tiene demasiados triángulos y recomienda Simplificar, cuando lo que no cabe es el historial de Deshacer.
2. **Guardar muchas piezas congela la página sin avisar.** Con `llaveros.3mf` (95 piezas), la página quedó unos 15 s detenida antes de que apareciera la barra de avance.

## Cómo está hoy (leído en el código)

- Mientras trabajas, cada trazo se guarda en memoria como un cambio chico: 8 bytes por cara pintada (`src/engine/paint/colorDelta.ts`).
- Al guardar, cada trazo se convierte en una copia completa de los colores de la pieza (`materializeHistory`, llamado desde `src/store/projectDocument.ts`). Para el tope de seguridad del archivo, cada copia cuenta como la malla entera: 2 millones de triángulos por trazo, contra un total de unos 21 millones (`MAX_TOTAL_TRIANGLES`, `src/project/codecLimits.ts`).
- Antes de eso el historial se recorta a 40 pasos o 64 MB (`trimHistoryForFile`, `src/project/historyBudget.ts`), pero ese recorte pesa el cambio chico, no la copia completa. Por eso deja pasar 40 trazos que después no caben.
- Cuando no cabe, el guardado se corta con un error (`fileProject.saveError` más el texto del límite). El historial no se recorta más. Existe «Vaciar historial» en Ajustes, pero el mensaje no lo nombra. También se guardan los pasos de Rehacer, por eso deshacer no ayuda.
- La barra de avance existe (fases de codificar, comprimir y escribir; `src/store/saveProgress.ts`), pero parte después de `captureProject`, que arma el documento en el hilo principal. Ese tramo es el que congela la página.
- El tope de triángulos no es un capricho: acota el trabajo que un archivo dañado o malicioso puede pedir al abrirlo. Cuenta cada copia aunque comparta la geometría.

## Qué se propone

**Paso 1 (el que se recomienda ahora): que Guardar nunca se niegue por el historial.**

- El recorte previo pesa cada trazo por lo que de verdad va a ocupar en el archivo, con la misma cuenta que usa la revisión de límites (`projectFileFit.ts`). Si el historial no cabe, se guardan los pasos más recientes que sí caben; la escena se guarda siempre.
- Cuando se recorta, un aviso lo dice sin alarma: «Proyecto guardado. Se conservaron los últimos N pasos de Deshacer; los anteriores no caben en el archivo.» En la sesión abierta el historial sigue completo: solo el archivo lleva menos.
- Si lo que no cabe es la escena misma, sale el mensaje de hoy, que para ese caso es correcto.
- La barra de avance parte antes de armar el documento, con una fase «Preparando el proyecto», y ese tramo cede el control al navegador para que la página no se congele.
- **Aviso anticipado en modelos grandes (agregado del autor, 11-dic).** La persona se entera antes de guardar de que un modelo grande trabaja con esta restricción. La primera vez que el historial de la sesión deja de caber entero en el archivo, un aviso que no bloquea lo dice: «Modelo grande: el archivo del proyecto guardará solo los últimos N pasos de Deshacer. En esta sesión el historial sigue completo.» Sale una vez por proyecto abierto, no en cada trazo. El autor pidió que la advertencia exista; cuándo sale y qué dice lo concretó el orquestador.
- No cambia el formato del `.kura` ni sus topes de seguridad.

Costo para el usuario: un modelo de 2 millones de triángulos muy pintado se reabre con unos 9 pasos de Deshacer en vez de 40.

**Paso 2 (después, solo si hace falta): guardar los trazos como cambios chicos.** Una versión interior nueva del `.kura` en que cada trazo va como lo que cambió (unos 0,4 MB para un trazo de 50 mil caras, contra unos 8 MB de la copia completa). Devuelve los 40 pasos en modelos grandes, pero toca el formato, su lectura estricta y el presupuesto de seguridad, y una versión anterior de la app no abriría esos proyectos.

### Criterios de aceptación del paso 1 (fijos desde el 11-dic)

1. Un modelo de 2 millones de triángulos con 15 trazos se guarda; el archivo abre y trae la escena completa y los pasos más recientes que caben. Lo mismo con trazos deshechos (pasos de Rehacer).
2. El aviso dice cuántos pasos se conservaron, en los 6 idiomas; no aparece si no se recortó nada.
3. Un proyecto que hoy cabe se guarda byte a byte igual que hoy.
4. Si la escena sola no cabe, el mensaje es el actual.
5. Con 95 piezas, la barra de avance aparece en menos de 1 s desde que se pide guardar.
6. Pruebas afectadas revisadas: las del códec, `historyBudget`, `projectFileFit`, el borrador local y el recorrido `guardar-grande`.
7. Aviso anticipado: en un modelo grande, cuando el historial deja de caber entero en el archivo aparece una sola vez el aviso de modelo grande, con el número de pasos que caben, en los 6 idiomas. No aparece en un modelo chico ni se repite en cada trazo.

## Riesgos y lo que no se sabe

- El peso real por trazo en un modelo de 2 millones de triángulos sale de las constantes del código y de la medición del 9-dic («unos 10 trazos»); no hay una medición fina.
- Ceder el control al navegador mientras se arma el documento obliga a cuidar que la escena no cambie a mitad del guardado (hoy `projectBusy` ya bloquea un segundo guardado; hay que revisar las ediciones).
- Tamaño estimado del paso 1: un lote chico del carril funcional (unos 2 puntos del límite semanal). El paso 2 es un lote mediano y toca el formato.

## Respuesta del autor (consulta 35, 11-dic)

Aprobó la opción recomendada, el paso 1, y pidió una advertencia: «en el caso de los modelos grandes tal vez debería haber una advertencia al respecto […] para informar de que se trabaja de modo diferente […] de que van a tener estas restricciones». De ahí sale el aviso anticipado y el criterio 7.
