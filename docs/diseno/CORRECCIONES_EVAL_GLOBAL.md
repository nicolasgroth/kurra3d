# Correcciones de la evaluación global de usabilidad

**Propuesta sin aprobar por el autor.** Fecha: 21-dic-2026. Versión evaluada: `main` `3a343697`. 14 evaluadores `eval-usabilidad` (Opus), a ciegas, dos por alcance (A y B), en Chromium sin ventana a 1024×768 y 1440×900. Las correcciones las aprueba el autor; nada se corrige sin su visto bueno.

Informes: `.eval-tmp/eval-global/alcance-<n>-<a|b>.md`. Las capturas se citan relativas a `.eval-tmp/eval-global/` (por ejemplo `4a/14-ahuecar-fin.png`).

Aviso sobre los tiempos: el navegador sin ventana dibuja por software (SwiftShader). Todo tiempo de este documento hay que medirlo de nuevo en un navegador con ventana antes de calificarlo.

---

## 1. Resumen

| Alcance | A | B |
|---|---|---|
| 1 Importar, exportar y proyecto | 82 | 84 |
| 2 Formas y generadores | 76 | 77 |
| 3 Roscas, asistentes y agregados | 82 | 81 |
| 4 Editar la malla y color | 77 | 74 |
| 5 Dividir y preparar para imprimir | 73 | 74 |
| 6 Placas e interfaz Clásica | 81 | 81 |
| 7 Disposición Foco | 83 | 74 |

Lo que más pesa: operaciones de uno a tres minutos sin avance real (Ahuecar, Detectar sub-partes, Dividir, Reparar); piezas nuevas que caen encima de otras, lo que llevó a restar la pieza equivocada; el foco del teclado que se escapa de los diálogos o cae en BODY; y textos que no cuadran entre paneles.

Notas por funcionalidad (A / B):

| Alcance | Funcionalidad | A | B |
|---|---|---|---|
| 1 | Importar | 84 | 84 |
| 1 | Aviso de unidades | 78 | 80 |
| 1 | Exportar | 85 | 82 |
| 1 | 3MF para el laminador | 80 | 82 |
| 1 | Guardar y abrir `.kura` | 80 | 83 |
| 1 | Autoguardado y recuperación | 82 | 88 |
| 1 | Datos del proyecto | 84 | 84 |
| 1 | Deshacer e historial | 85 | 86 |
| 2 | Primitivas y texto 3D | 80 | 80 |
| 2 | Booleanas y negativos | 74 | 86 |
| 2 | Texto y SVG sobre superficie | 68 | 68 |
| 2 | Litofanías y cortadores | 72 | 64 |
| 2 | Moldes | 79 | 82 |
| 2 | Medir | 77 | 82 |
| 2 | Volumen real | 82 | 80 |
| 3 | Roscas ISO | 80 | 80 |
| 3 | Pareja que enrosca | 76 | 77 |
| 3 | Recipiente con tapa | 84 | 86 |
| 3 | Acople de tubería | 82 | 83 |
| 3 | Caja, llavero, placa de enchufe | 83 | 85 |
| 3 | Agregados sobre una pieza | 87 | 83 |
| 3 | Colocar agregados sin ratón | 84 | 74 |
| 4 | Ahuecado | 70 | 72 |
| 4 | Suavizar | 86 | 75 |
| 4 | Simplificar | 85 | 88 |
| 4 | Reparar malla | 72 | 70 |
| 4 | Alinear y distribuir | 68 | 66 |
| 4 | Patrón | 86 | 80 |
| 4 | Segmentación estructural | 60 | 48 |
| 4 | Pintura 3D | 82 | 77 |
| 4 | Separar por colores | 84 | 80 |
| 4 | Paleta de colores | 80 | 72 |
| 5 | Dividir para imprimir | 77 | 74 |
| 5 | Cortes por las partes de la figura | 58 | No evaluable |
| 5 | Instrucciones de armado | 82 | 75 |
| 5 | Corte por plano con conectores | 79 | 76 |
| 5 | Uniones con imanes | 82 | 70 |
| 5 | Comprobar encaje | 82 | 68 |
| 5 | Orientar para imprimir | 70 | 78 |
| 5 | Análisis de imprimibilidad | 60 | 72 |
| 5 | Ajustar a la impresora | 83 | 80 |
| 6 | Placas | 80 | 84 |
| 6 | Barra flotante y arrastrar | 80 (arrastrar: no evaluable) | 82 |
| 6 | Grupos y panel Escena | 82 | 85 |
| 6 | Campos con expresiones | 80 | 80 |
| 6 | Teclado y paleta de comandos | 83 | 78 |
| 6 | Idiomas, temas y modo compacto | 84 | 80 |
| 6 | Módulos | 80 | 78 |
| 6 | Vista de corte | 84 | 82 |
| 7 | Activar Foco | 78 | 80 |
| 7 | Recorrido principal en Foco | 82 | 68 |
| 7 | Paneles y menús de Foco | 77 | 74 |
| 7 | Teclado y foco en Foco | 84 | 72 |
| 7 | Volver a Clásico | 92 | 88 |

---

## 2. Bloqueos y casi bloqueos

Ningún evaluador confirmó un bloqueo duro: no hubo pérdida de datos y todos los recorridos principales se completaron (salvo Ahuecar en Foco con un modelo mediano, que 7b dejó sin terminar). Lo que sigue se acerca a un bloqueo. Todos los tiempos hay que medirlos en un navegador con ventana antes de calificarlos.

### Medición con ventana (21-dic, 04:05 a 04:31)

El orquestador hizo repetir G-01 a G-05 en un Chromium con ventana y GPU real (GTX 1080 Ti por Direct3D 11, 1440×900, un modelo por corrida). **Ninguno se confirma como casi bloqueo:** los minutos de espera eran del navegador sin ventana, que dibuja por software y le quita el procesador al motor. Detalle, guiones y capturas en `.eval-tmp/eval-global/medicion/resultado.md`.

| Caso | Modelo | Con ventana | Sin ventana (evaluación) |
|---|---|---|---|
| G-01 Ahuecar 2 mm, con y sin drenaje | Ocarina (38 k) | 4,5 s | no terminaba |
| G-01 Ahuecar 2 mm, con y sin drenaje | tinker (183 k) | 25,7 s y 24,2 s | 153 s sin terminar |
| G-01 Ahuecar 2 mm, con y sin drenaje | Phoenix (253 k) | 9,1 s y 7,6 s | 16 s y 124 s sin terminar |
| G-02 Detectar sub-partes | tinker (183 k) | 54,3 s | más de 190 s |
| G-03 Dividir, opciones por defecto | Ocarina ×2 | 1,5 s el plan y 1,7 s dividir | 104 s |
| G-03 Dividir, opciones por defecto | Phoenix ×3 | 2,2 s el plan y 6,8 s dividir | 120,6 s |
| G-04 Reparar malla | tinker (183 k) | 3 s o menos | 71,7 s |
| G-04 Reparar todas | `llaveros.3mf` (2,5 M) | 3,2 s | 68 s |
| G-05 Convertir en placas | `llaveros.3mf` | 0,6 s; después, clics en 0,1 a 0,4 s | sin respuesta a los 8 s |

La interfaz no se trabó en ningún caso: el retraso máximo de un reloj de 100 ms fue de 0,8 s, una sola vez, en «Reparar todas»; el promedio fue de 4 a 51 ms. El drenaje no cambia el tiempo de Ahuecar.

Lo que sí queda en pie de G-01 a G-05:
- Ahuecar, Detectar y Dividir muestran un contador de segundos, una barra chica y Cancelar, pero ni porcentaje ni tiempo estimado; Reparar dice solo «Procesando…».
- Detectar sub-partes tarda 54 s en una malla de 183 mil triángulos, y la detección parte sola al abrir el panel: pulsar el botón la repite entera.
- No se midieron «Por las partes de la figura» ni Dividir con imanes.

Con esto, las notas de Ahuecado, Reparar, Dividir, Segmentación, Placas y del recorrido en Foco de 7B quedaron castigadas por una espera que el usuario no tiene. No se corrigen aquí: son notas a ciegas y se dejan como llegaron. El aviso vale también para G-16.

- **G-01 Ahuecar no termina en mallas medianas** · 4 Ahuecado y 7 Recorrido en Foco · 4A, 7B (4B lo vio terminar) · grande · orquestador (motor)
  - Pasos: importar un modelo de 180–250 mil triángulos › Acciones › Preparar para imprimir › Ahuecar… › Grosor 2–2,2 mm › Aplicar ahuecado.
  - Evidencia: 4A, `obj_1_tinker.obj.stl` (183 k): «Ahuecar… 153,0 s» sin terminar, barra indeterminada, sin estimación (`4a/11-ahuecar-progreso.png`, `4a/14-ahuecar-fin.png`); en la ocarina (38 k) seguía corriendo cuando el guion lo cortó. 7B, Phoenix (253 k), sin drenaje: «Ahuecar… 124,2 s» sin terminar (`7b/21-ahuecado.png`). En cambio 4B, Phoenix con drenaje, terminó en unos 16 s (`4b/07-ahuecado.png`). Un cubo tarda 1,9 s. Dato a medir: con drenaje terminó y sin drenaje no; puede ser casualidad o carga del equipo.
  - Propuesta: medir en ventana con los tres modelos, con y sin drenaje. Si se confirma, avisar antes de empezar («puede tardar minutos; ¿simplificar primero?») y mostrar avance determinado con tiempo estimado.

- **G-02 Detectar sub-partes corre más de 3 minutos sin avance** · 4 Segmentación estructural · 4B · grande · orquestador (motor)
  - Pasos: importar `obj_1_tinker.obj.stl` › icono Detectar estructuras del inspector › Detectar sub-partes.
  - Evidencia: a los 190,6 s seguía sin barra, sin estimación y sin resultado; Cancelar respondió («Operación cancelada.») (`4b/31-estructuras-largo.png`). 4B no sabe si habría terminado. 4A no probó sub-partes.
  - Propuesta: medir en ventana. Avance por pasos con estimación y un tope o aviso previo en mallas medianas.

- **G-03 Dividir tarda dos a tres minutos con poca señal de avance** · 5 Dividir y Partes de la figura; 7 Recorrido · 5A, 5B, 7A · grande · orquestador (motor)
  - Pasos: escalar una figura hasta que no quepa › Dividir para imprimir › Dividir.
  - Evidencia: 5A, ocarina ×2 (38 k): 104 s con solo «Dividiendo para la cama…»; la propuesta «Por las partes de la figura» sobre 477 k tardó 110 s. 5B, Phoenix ×3 (253 k): 120,6 s; no vio una fase legible ni confirma si hubo Cancelar. 7A, frieren (477 k): 2,5 a 3 min, con píldora «Dividiendo para la cama… 5,4 s · Cancelar» (`7a/18-dividiendo.png`, `7a/20-dividiendo-t.png`). El panel sí avisa antes que puede tardar y ofrece Simplificar.
  - Propuesta: medir en ventana. Avance por fases con porcentaje y Cancelar siempre visible; ofrecer Simplificar de forma más directa en mallas pesadas.

- **G-04 Reparar malla: espera larga y opaca que traba la interfaz** · 4 Reparar malla · 4B (7A y 7B vieron esperas de 10 y 36 s en mallas sanas) · grande · orquestador (motor)
  - Pasos: importar `obj_1_tinker.obj.stl` › «Con defectos · Reparar malla». También `llaveros.3mf` › Reparar todas.
  - Evidencia: 71,7 s con «Procesando…» genérico, sin pasos ni estimación; `llaveros.3mf` 68 s, y cada espera de 1 s del guion tardaba unos 4 s: el hilo de la interfaz estaba ocupado (`4b/22-tinker.png`, `4b/27-reparar-detalles.png`). 7B: 36 s para concluir «no hubo nada que reparar» en Phoenix (`7b/20-reparado.png`).
  - Propuesta: medir en ventana. Rótulo propio («Reparando malla…») con pasos o estimación, trabajo en segundo plano que no trabe la interfaz, y diagnóstico rápido «sin problemas» antes de buscar arreglos.

- **G-05 Escena pesada tras «Convertir en placas» deja de responder** · 6 Placas · 6A, 6B · grande · orquestador (motor)
  - Pasos: importar `llaveros.3mf` (95 piezas, 2,5 M triángulos) › Convertir en placas.
  - Evidencia: 6A: el clic en «Convertir en placas» no respondió en 8 s y no pudo completar el recorrido. 6B: convertir tardó 3,1 s, pero después tres capturas seguidas pasaron de 30 s y los clics esperaron más de 8 s (`6b/02-import.png`). Ambos lo atribuyen en parte al dibujo por software.
  - Propuesta: medir en ventana. Si se confirma, que la interfaz siga respondiendo aunque el visor baje de calidad.

- **G-06 La resta cortó una pieza que no se veía** · 2 Booleanas y negativos · 2A · mediano · orquestador
  - Pasos: crear Texto 3D › agregar Cilindro › H (negativo) › Aplicar 1 resta.
  - Evidencia: el cilindro apareció en X = 71,26, dentro de la caja del texto y fuera de cámara (`2a/07-negativo-lejos.png`). «Resta completada», pero lo cortado fue el texto «Año Ñu», que además perdió sus parámetros (`2a/08-resta-sin-cruce.png`). Ctrl+Z lo deshizo en un paso (`2a/09-undo-historial.png`). Un usuario nuevo puede no notarlo.
  - Propuesta: antes de aplicar, decir a qué piezas afecta («Restará Cilindro 1 de Texto 3D») y avisar si están fuera de la vista. La causa de fondo es G-19 (colocación de piezas nuevas).

- **G-07 Cortador desde PNG transparente sale con un marco cuadrado** · 2 Litofanías y cortadores · 2B · mediano · orquestador (motor)
  - Pasos: Insertar › Imagen → 3D › `star.png` (estrella negra sobre fondo transparente) › Cortador / Sello › Generar Malla 3D.
  - Evidencia: sale un marco de 100 × 100 × 14 mm con la estrella dentro, sin aviso (`2b/28-cortador.png`). Con la misma estrella sobre blanco opaco sale bien, 69 × 70 mm (`2b/29-cortador-opaco.png`). Es el caso típico de un logo.
  - Propuesta: en Silueta y Cortador, tratar el canal alfa transparente como fondo.

---

## 3. Señalado por los dos evaluadores del mismo alcance o por varios alcances

### Transversales

- **G-08 El foco del teclado se escapa de los diálogos modales** · 1 Exportar, Aviso de unidades, Laminador; 6 Teclado · 1A, 1B, 6A · mediano · orquestador
  - Pasos: abrir Exportar u «Otra unidad…» y recorrer con Tab.
  - Evidencia: Exportar: tras Exportar, Tab pasa a «Separar cuerpos» y «Cerrar» de un aviso fuera del cuadro y luego a BODY (1A); en otra corrida, de Cerrar a «Saltar a las herramientas» de la página (1B). «¿En qué unidad está este modelo?»: Tab pasa por BODY (1A); a los 5 Tab llega a BODY (1B, `1b/08_otra_unidad.png`). Tras cargar el proyecto del laminador el foco queda en BODY (1B). En Clásico el orden de Tab pasa por BODY sin foco visible (6A).
  - Propuesta: encerrar el foco en todo diálogo modal y sacar los avisos del orden de Tab mientras hay un modal abierto.

- **G-09 El foco no vuelve a su disparador tras cerrar, aplicar o deshacer** · 1 Unidades, Historial; 3 Agregados, Sin ratón; 4 Suavizar; 6 Barra flotante · 1A, 3A, 3B, 4B, 6B · mediano · orquestador
  - Pasos: según el caso: Esc en el diálogo de unidad; Tab o Esc en Historial; Esc o Volver en un agregado; Ctrl+Z tras colocar un imán; Aplicar en Suavizar; Duplicar con teclado desde la barra flotante.
  - Evidencia: unidad: Esc deja el foco en BODY y el aviso con «Otra unidad…» ya no existe (1A, `1a/13-tras-cancelar.png`; 1B dice que en su corrida Esc sí devolvió el foco). Historial: Esc deja el foco en «Idioma» (1A). Agregados: `document.activeElement` = BODY tras Esc en los cuatro (3A). Tras Ctrl+Z el foco va al inicio de la página (3B, `3b/54-undo-1024.png`). Suavizar: tras Aplicar, BODY (4B). Barra flotante: Alt+. y Enter en Duplicar dejan el foco en BODY (6B, `6b/b-31-barra-color.png`).
  - Propuesta: regla común: al cerrar, el foco vuelve a quien abrió; al aplicar o deshacer, queda en el botón o en el resultado.

- **G-10 Foco inicial en «Cerrar» o en un campo, no en la opción útil** · 1 Unidades; 5 Ajustar, Orientar; 7 Exportar · 1A, 1B, 5A, 5B, 7B · chico · orquestador
  - Pasos: abrir «Otra unidad…», «Ajustar a la impresora…», «Orientar para imprimir…» o Exportar.
  - Evidencia: Otra unidad: foco en «Cerrar», con contorno `none` (1A, 1B). Ajustar: foco en «Cerrar» y la flecha abajo no lleva a las opciones (5A, `5a/17-ajustar.png`; 5B). Orientar: foco en el campo del ángulo y las flechas no recorren la lista (5A, 5B, `5b/21-orientar-1024-oscuro.png`). Exportar abre con el foco en «Cerrar» (7B).
  - Propuesta: foco inicial en la opción propuesta o sugerida, o en la lista de resultados al terminar el cálculo.

- **G-11 Avisos y capas que tapan diálogos, paneles y el visor** · 1 Importar, Exportar; 4 Ahuecado, Pintura; 6 Placas · 1B, 4A, 4B, 6A · mediano · orquestador
  - Pasos: importar `llaveros.3mf` y abrir Exportar antes de que se vaya el aviso; ahuecar con «Ver interior»; pintar a 1024 px.
  - Evidencia: un aviso largo queda encima del diálogo Exportar y tapa Cancelar y parte del botón Exportar (1B, `1b/14_export_dialog.png`, `1b/16_export_stl_escena.png`). El aviso de un 3MF con placas es un bloque de unas 12 líneas que tapa media vista (6A, `6a/03-llaveros-cargado.png`; 1B lo pide resumido). «Vista de sección activa…» tapa su propio panel (4B, `4b/07-ahuecado.png`, `4b/51-oscuro-1024-ahuecar.png`). La ayuda de «Volver (Esc)» aparece al abrir Ahuecar y tapa el primer campo (4A, `4a/10-ahuecar-panel.png`). A 1024 px se apilan «Plegar pincel», el aviso de sección y su panel (4B, `4b/53-oscuro-1024-pintar.png`).
  - Propuesta: avisos debajo de los diálogos o en pausa mientras hay uno abierto; avisos largos resumidos con el detalle en Mensajes; un solo aviso flotante a la vez.

- **G-12 Avisos del visor que se parten palabra por palabra a 1024 px** · 1 Importar; 5 Corte por plano · 1B, 5A · chico · orquestador
  - Pasos: a 1024×768, con una pieza que no cabe, mirar el aviso «No cabe en la cama».
  - Evidencia: «No / cabe / en la / cama…» en columna angosta (5A, `5a/18-corte-oscuro-1024.png`); en 1B el texto del aviso se parte palabra por palabra (`1b/14_export_dialog.png`).
  - Propuesta: ancho mínimo razonable para los avisos del visor.

- **G-13 La barra flotante de booleanas aparece sin pedirla y tapa el visor** · 3 Asistentes, Recipiente; 4 Patrón; 7 Recorrido · 3A, 3B, 4A, 7A · chico · orquestador
  - Pasos: crear caja con tapa o recipiente (quedan dos piezas seleccionadas); aplicar un patrón; dividir.
  - Evidencia: tras crear la caja aparece «Unir / Restar / Intersectar / Base: Caja / Herramienta: Tapa» encima del consejo y del chip de tamaño, e invita a restar la tapa (3B, `3b/32-llavero-form-1024.png`); el inspector ofrece justo «Restar» con la tapa de herramienta (3A). A 1024 px tapa la pastilla «Tamaño» (4A, `4a/42-patron-d1024.png`). Tras dividir aparece con «Restar» en rojo (7A).
  - Propuesta: no mostrarla por quedar seleccionadas las piezas de un asistente, un patrón o una división; y que nunca tape las pastillas del visor.

- **G-14 Contraste y color que falla o confunde** · 1 Unidades; 2 Superficie; 4 Patrón, Pintura, Paleta · 1A, 1B, 2A, 4B · chico · orquestador
  - Pasos: ver el enlace del inspector tras escalar por unidades; colocar un texto con clic; patrón circular con piezas que se cruzan; muestras oscuras en tema oscuro.
  - Evidencia: «¿Unidad equivocada?» blanco sobre `rgb(248,250,252)`, 1,05:1, 12 px (1A, 1B, `1b/35_link_unidad_light.png`); en oscuro, muy tenue (1B). Aviso de Patrón «Algunas copias podrían solaparse…» en `rgb(251,191,36)` sobre blanco, unos 1,7:1 (4B, `4b/41-patron-circular.png`). El éxito «Colocado en la cara +X…» sale en rojo de error (2A, `2a/44-colocar-clic.png`). La muestra «Carbón» se confunde con el fondo oscuro (4B).
  - Propuesta: 4,5:1 mínimo en enlaces y avisos de ambos temas; color neutro o de éxito para éxitos; contorno en muestras oscuras o claras según el tema.

- **G-15 Números y fechas con formatos mezclados** · 1 Proyecto, Datos, Autoguardado; 3 Roscas, Pareja, Acople; 4 Ahuecado · 1A, 1B, 3A, 3B, 4B · chico · orquestador
  - Pasos: ver Recientes, Datos del proyecto y la franja de borradores; crear un perno; ver la nota del acople; ver el historial tras ahuecar desde la paleta.
  - Evidencia: fechas «21-12-2026, 1:03 a. m.», «21 dic 2026, 1:05» y «21/12/26, 1:03:03»; conviven 12 h y 24 h (1A, 1B). Punto decimal en «Perno M8×1.25» y «Diámetro exterior ≈ 30.6 mm» (3A, 3B); «Ahuecar (2.2 mm)» junto a «Repetir: Ahuecar (2,2 mm)» (4B, `4b/54-historial.png`).
  - Propuesta: un solo formato de fecha y hora, y todo número visible formateado según el idioma.

- **G-16 Esperas de 8 a 45 segundos sin avance visible** · 1 Guardar, Exportar; 2 Litofanías; 5 Orientar, Encaje, Ajustar, Corte · 1A, 1B, 2B, 5A, 5B · mediano · orquestador
  - Pasos: guardar un proyecto de 11 piezas; exportar un 3MF de 250 k; generar una litofanía; orientar, comprobar encaje, ajustar o cortar un modelo mediano.
  - Evidencia: guardar `Nero placas.kura` (271 k triángulos) tardó 24,6 s sin avance (1A); 3 piezas de 253 k, 0,6 s. 3MF de 8 s sin indicador (1B). Litofanía unos 8 s (2B). Orientar 30 a 34,6 s (5A, 5B). Comprobar encaje unos 45 s (5A; 5B 2,2 s con otras piezas). Ajustar, primer cálculo 20,8 s con solo «Calculando alternativas…» (5B). Primer corte 36,5 s (5B). Simplificar sí trae «Tiempo estimado: cerca de 5 s» y Cancelar (4B, `4b/15-simplificar-calc.png`): es el modelo a copiar.
  - Propuesta: medir en ventana; toda operación de más de 2 s con fase, avance o estimación como Simplificar. Investigar los 24 s del guardado.

- **G-17 Avisos de resultado sin «Deshacer»** · 1 Deshacer; 4 Ahuecado, Suavizar, Reparar, Alinear, Patrón, Separar · 1A, 4A, 4B · chico · orquestador
  - Pasos: aplicar cualquiera de esas operaciones; pulsar Ctrl+Z.
  - Evidencia: solo Simplificar trae Deshacer en el aviso (4B); 4A lo pide para Separar por colores. Ctrl+Z no da retroalimentación («Deshecho: …») (1A).
  - Propuesta: botón Deshacer en todo aviso de resultado y un aviso breve al deshacer o rehacer que reemplace al anterior.

- **G-18 Avisos y paneles que no se actualizan al deshacer** · 1 Unidades; 4 Suavizar · 1A, 1B, 4B · chico · orquestador
  - Pasos: escalar ×100 desde el aviso de unidades y pulsar Ctrl+Z; aplicar Suavizar y pulsar Ctrl+Z.
  - Evidencia: tras Ctrl+Z la pieza vuelve a 0,9 mm, pero sigue «escalado ×100: ahora mide 90 mm» (1A, `1a/10-undo.png`; 1B). El panel de Suavizar sigue diciendo «Suavizado aplicado» (4B).
  - Propuesta: retirar o actualizar el aviso o el resultado del panel al deshacer.

- **G-19 Las piezas nuevas no caen en un hueco libre ni quedan a la vista** · 1 Importar; 2 Primitivas, Booleanas, Moldes · 1A, 2A, 2B (3B lo vio sin medir) · mediano · orquestador
  - Pasos: crear un texto 3D y luego un cilindro; generar un molde; importar con piezas en la cama.
  - Evidencia: el cilindro cayó en X = 71,26 dentro de la caja del texto y fuera de cámara (2A, `2a/07-negativo-lejos.png`). El texto quedó encima del cubo y la esfera al lado (2B, `2b/08-texto-creado.png`). Las mitades del molde quedan cruzadas con el original y con piezas vecinas (2A, 2B, `2b/32-molde-hecho.png`); después Medir no alcanzaba el cubo (2A). Lo importado se solapa con lo que había (1A).
  - Propuesta: colocar siempre contra la caja de todas las piezas, encuadrar o señalar lo nuevo si queda fuera de la vista, y dejar las mitades del molde a un lado.

- **G-20 Textos que no cuadran entre paneles** · varios alcances · 1A, 1B, 2A, 2B, 3A, 3B, 4A, 4B, 5A, 5B, 6A, 6B · chico · orquestador
  - Pasos: comparar el nombre del menú, del título y del botón de cada función.
  - Evidencia:
    - Ahuecar: el aviso dice «pulsa «Ahuecar»» y el botón se llama «Aplicar ahuecado» (4A, 4B, `4a/61-ahuecar-oca.png`).
    - Imprimibilidad: «Revisar si se puede imprimir», «Validar imprimibilidad» y «Validación 3D» (5A, 5B).
    - Proyectar: «Proyectar Texto/SVG en Superficie», «Proyectar en superficie 3D», «Proyectar sobre Modelo», en mayúsculas de título (2A, 2B).
    - Molde: «Generar Molde / Silicona», «Molde, silicona y velas», «Generar Molde 3D»; la guía dice que está en Insertar y está en Acciones (2A, 2B).
    - Colgar en el muro crea «Ojo de cerradura 4 mm» (3A, 3B); «Preset» frente a «Preajuste» y «Holgura impresión 3D» (3B); rangos del paso distintos entre panel (0,2–6) e inspector (0,2–16) (3A).
    - Segmentación: «Detección de Estructuras», «100 % Local», «Colorear estructuras (3MF)» (4A, 4B); Pintura: «caras 3MF» (4A, 4B).
    - Formatos: «STL, 3MF u OBJ/PLY» en el botón, «STL, 3MF, OBJ o PLY, un SVG o una imagen» en la barra de estado (el selector no acepta SVG ni imágenes) y «STL/3MF/OBJ» sin PLY en la escena vacía (1A, 1B); «Importar» frente a «Importar 3D» (1B); la guía dice «Importar apoyando en la cama» y la interfaz «Apoyar en la cama» (1A).
    - «Módulos (sumar o restar)…» es una operación de geometría y choca con Ajustes › Módulos (6A, 6B).
    - No existe un «modo compacto»: es «Rótulos»; la ayuda promete un ciclo Expandido → Compacto → Zen y Ctrl+Mayús+Enter solo alterna Zen (6A, 6B).
  - Propuesta: un nombre por función en menú, título, botón, paleta y guía, en minúscula de oración y sin jerga de formato.

- **G-21 Nombres de color de filamento erróneos o repetidos** · 1 Importar; 2 Moldes; 3 Recipiente, Acople; 4 Paleta · 1A, 2A, 2B, 3A, 3B, 4B · chico · orquestador
  - Pasos: importar con colores; generar un molde; crear acople o recipiente; elegir la paleta Pastel o Vivos.
  - Evidencia: «Rojo 1 pieza» y «Rojo · #FF0000 1 pieza» (1A); «Verde» y «Verde aprox. · #10B981» (2A, 2B); «Gris aprox. · #0369A1» para un azul (3A, 3B, `3b/36-acople-creado-1024.png`); «Gris aprox. · #64748B» que nadie pidió para la tapa (3B); en Pastel las 8 muestras se anuncian «Blanco mate aprox.» y en Vivos «Azul aprox.» sale dos veces (4B, `4b/48-*.png`).
  - Propuesta: nombre perceptual correcto o el nombre propio de la muestra; no crear colores nuevos sin pedirlo; fusionar fichas con el mismo nombre.

- **G-22 Disposición que se corta o desborda** · 1 Proyecto; 2 Superficie, Medir; 3 Recipiente; 6 Placas, Vista de corte · 1A, 1B, 2A, 2B, 3B, 6A, 6B · mediano · orquestador
  - Pasos: ver Recientes, el panel Proyectar a 1024, Medir a 1024, el recipiente a 900 de alto, la ficha de placa con nota, la Vista de corte a 1024.
  - Evidencia: la tarjeta de Recientes se sale y corta la fecha, a 1024 (1A, `1a/33-oscuro-1024-proyecto.png`) y también a 1440 (1B, `1b/31b_tras_seleccion.png`). Selectores cortados: «Código SVG vecto», «Relieve positivo (+» (2A). El panel flotante de Medir ocupa unos 230 × 330 px de una vista de ~420 px (2B, `2b/37-frieren-medir-oscuro-1024.png`). El aviso de holgura del recipiente queda bajo el pie fijo (3B, `3b/22-recipiente-sin-holgura.png`). La ficha de placa muestra «B.» en vez de «Bien» a 1440 (6A, `6a/30-repartido.png`; 6B, `6b/a-18-repartir.png`). En Vista de corte la unidad sale «m / m» en dos líneas y la Rejilla queda cortada (6B).
  - Propuesta: revisar estos paneles a 1024 px con elipsis y prioridad al estado; la nota de la placa en el tooltip.

- **G-23 Orden de Tab que pasa por BODY y deja los enlaces de salto después** · 6 Teclado; 7 Activar, Teclado · 6A, 6B, 7A, 7B · mediano · orquestador
  - Pasos: quitar el foco y pulsar Tab desde el inicio, en Clásico y en Foco.
  - Evidencia: desde la barra de estado: «Unidad», «Atajos», BODY con `outline: none` y luego los enlaces de salto (6A). El primer Tab cae en «Consejo completo» del visor (6B). En Foco no aparecieron los «Saltar a…» en el primer Tab (7A, dudoso). 7B midió en Foco: … → body → 3 enlaces de salto → 7 botones de vista del cubo → recién entonces la barra superior; y en Clásico el conmutador Foco es el Tab nº 12, detrás de esos 7 botones. Según el comentario de `src/components/SkipLinks.tsx`, esos botones aparecen al recibir el foco, así que 7B pudo verlos como ocultos sin serlo.
  - Propuesta: enlaces de salto como primer tope y luego la barra superior; los botones de vista del cubo como grupo con flechas o al final. Es código compartido por las dos disposiciones.

- **G-24 Opciones apagadas sin decir por qué** · 1 Exportar; 4 Alinear, Separar, Paleta · 1A, 4A, 4B (7B en Foco, ver G-134) · chico · orquestador
  - Pasos: con un objeto, abrir Alinear y distribuir; abrir Separar por colores sin pintura; mirar «+» de la paleta; abrir Exportar sin selección.
  - Evidencia: «Alinear y distribuir» gris sin motivo cuando «Agrupar» sí dice «Selecciona dos o más objetos» (4A). «Separar por colores» habilitado sin pintura y avisa recién al pulsar, cuando otros ítems del menú salen grises con su motivo (4B; 4A pide lo mismo). «Agregar el color actual a la paleta» gris sin explicación (4A). «Selección (0)» desactivada sin explicación (1A).
  - Propuesta: misma regla que el resto del menú: gris con su motivo.

- **G-25 Controles sin indicador de foco visible** · 1 Unidades, Historial; 3 Sin ratón; 6 Barra flotante, Grupos, Módulos · 1B, 2B, 3B, 6A, 6B · chico · orquestador
  - Pasos: recorrer con Tab los controles nombrados.
  - Evidencia: «Cerrar» del diálogo de unidad con contorno `none` (1B). Historial abierto con ratón: la lista con foco sin contorno (1B). Campos numéricos con `outline: none` (3B; 2B lo vio en dos campos de Proyectar, sin confirmarlo en captura). Primer botón de la barra flotante al entrar con Alt+. con `outline: none` (6A, 6B). Contenedor del árbol de Escena sin anillo (6A; 6B sí vio anillo en la fila). Interruptor de módulos de 13 px con `outline: none` (6B).
  - Propuesta: anillo visible en todo control y contenedor que recibe foco; interruptores de 24 px o más.

- **G-26 Operaciones que quitan los parámetros sin avisar** · 2 Booleanas, Superficie; 3 Agregados · 2A, 2B, 3B · chico · orquestador
  - Pasos: restar sobre un texto 3D; proyectar texto sobre un cilindro; aplicar las restas de los agregados.
  - Evidencia: el texto pasa a «BOOLEANA» y ya no se edita (2A). Tras proyectar: «Una operación cambió la malla de este objeto, así que ya no se puede editar por parámetros», sin aviso previo (2B). 3B pide avisar que «Aplicar restas» deja fijos los agregados. En cambio Pintar sí pregunta antes («Pintar quita los parámetros», 4B, `4b/44-*.png`).
  - Propuesta: el mismo aviso de Pintar antes de toda operación que quita los parámetros.

- **G-27 Anuncios duplicados o que quedan en las regiones vivas** · 3 Agregados; 6 Paleta · 3A, 6B · chico · orquestador
  - Pasos: colocar un imán; buscar algo sin resultado en Ctrl+K y cerrar.
  - Evidencia: cada aviso aparece dos veces en las regiones `role=status` («Imán 5 × 2 agregado.» ×2) (3A). «No se encontraron comandos coincidentes.» queda en una región viva con la paleta cerrada (6B).
  - Propuesta: un anuncio por acción y vaciar la región al cerrar.

### Alcance 1: Importar, exportar y proyecto

- **G-28 Nombre propuesto al exportar sin sentido** · 1 Exportar · 1A, 1B · chico · orquestador
  - Pasos: seleccionar toda la escena y abrir Exportar; o vaciar el campo nombre.
  - Evidencia: con las 11 piezas seleccionadas propone «feet2_seleccion» (1A). Con el campo vacío, sin aviso, sale «kura3d_escena.3mf», distinto de «Escena_sin_título» (1B, `1b/17_nombre_vacio.png`).
  - Propuesta: si la selección es toda la escena o el campo queda vacío, usar el nombre del proyecto.

- **G-29 Sección Laminador: conteo y ayuda que no cuadran** · 1 3MF para el laminador; 6 Placas · 1A, 1B, 6B · chico · orquestador
  - Pasos: cargar un proyecto de ejemplo del laminador en Exportar.
  - Evidencia: «4 filamentos:» y lista 3 nombres (1A, 1B, `1b/21_laminador_cargado.png`). Con el ejemplo cargado sigue visible «Sin él, el laminador abre todas las piezas en una sola bandeja» (1B), que además contradice «Bambu Studio y OrcaSlicer abren cada placa por separado» del mismo diálogo (6B). 1A: las instrucciones largas siguen iguales tras cargar.
  - Propuesta: conteo coherente («y 1 más»), resumen corto cuando ya hay ejemplo y una sola frase sobre cómo abre el laminador las placas.

- **G-30 Datos del proyecto al fondo del panel** · 1 Datos del proyecto · 1A, 1B · chico · orquestador
  - Pasos: abrir Proyecto a 1024×768 o 1440×900.
  - Evidencia: hay que desplazarse para llegar (1A bajo el pliegue a 1024; 1B a 900 de alto).
  - Propuesta: acceso directo junto al nombre del proyecto.

- **G-31 Botón Proyecto sin rótulo a 1024 px** · 1 Guardar y abrir · 1A, 1B · chico · orquestador
  - Pasos: ver la barra superior a 1024 px.
  - Evidencia: dice solo «fenix.kura» (1A) o es solo icono con punto (1B); el nombre accesible es completo (1B).
  - Propuesta: texto corto «Proyecto» visible.

### Alcance 2: Formas y generadores

- **G-32 Texto por defecto «KURA3D» que se suma a lo escrito** · 2 Primitivas y texto 3D, Superficie · 2A, 2B · chico · orquestador
  - Pasos: Insertar › Texto 3D › escribir «Ñandú 3D» › Enter.
  - Evidencia: se creó «KURA3DÑandú 3D», de 205,63 mm (2B, `2b/08-texto-creado.png`). Proyectar también trae «KURA3D» (2A, 2B); no es la marca vigente.
  - Propuesta: texto inicial seleccionado o como placeholder, con la marca de `BRAND`.

- **G-33 Validación numérica: el aviso tapa el campo siguiente y el valor inválido se queda** · 2 Primitivas · 2A, 2B · chico · orquestador
  - Pasos: Ancho «-5» › Enter; luego Escape.
  - Evidencia: «Fuera de rango… Escape restaura.» tapa el campo Fondo (2A, 2B, `2b/05b-crop.png`). Tras Enter el campo sigue con «-5» y el modelo en 50,5; Escape no restauró (2A). En una corrida, Ancho 50 + Enter no se aplicó (2B, dudoso, no reproducido).
  - Propuesta: al confirmar un valor inválido, volver al último válido; Escape debe restaurar como promete; globo que no tape el campo siguiente.

- **G-34 Sin vista previa de Unir, Restar e Intersectar al pasar el cursor** · 2 Booleanas · 2A, 2B · chico · orquestador
  - Pasos: seleccionar dos piezas y pasar el cursor o el foco sobre Intersectar.
  - Evidencia: ninguno de los dos vio la vista previa con rótulos Base/Herramienta que promete la guía (2A, `2a/13-hover-intersectar.png`; 2B con piezas que no se cruzaban).
  - Propuesta: comprobar con piezas que se cruzan; si falta, mostrarla en hover y foco.

- **G-35 Proyectar en superficie: vista previa que se pierde o no se ve** · 2 Texto y SVG sobre superficie · 2A, 2B · mediano · orquestador
  - Pasos: abrir Proyectar, usar «Colocar con clic» o cambiar la cara.
  - Evidencia: tras colocar, la vista previa desaparece; al reseleccionar no vuelve hasta tocar un campo (2A, `2a/16-proyectar-clic.png`, `2a/44-colocar-clic.png`). Vista previa como «mancha celeste sobre el cilindro azul» (2B, `2b/20-proyectar-lateral.png`).
  - Propuesta: vista previa con el color elegido o contorno, siempre visible, y la cámara hacia la cara elegida.

- **G-36 Litofanía: proporción libre, modo apagado y controles que no aplican** · 2 Litofanías y cortadores · 2A, 2B · mediano · orquestador
  - Pasos: Insertar › Imagen → 3D › cargar imagen › Ancho 100 › Generar; cambiar a Cortador.
  - Evidencia: el largo no se ajusta y la imagen sale deformada: 100 × 53 (2A, `2a/23-litofania.png`) y 100 × 70 (2B, `2b/24-litofania.png`); al reabrir mostró 100 × 75 (2A). «Modo Litofanía (oscuro = más grueso)» viene desmarcada en Litofanía plana (2A, 2B). En Cortador sigue visible y marcada, y el campo se llama «Nombre del relieve» (2A, 2B). Sin vista previa 3D antes de generar (2A, 2B).
  - Propuesta: candado de proporción activo, el modo litofanía como modo y no como casilla, solo los controles de cada modo, y vista previa antes de generar.

- **G-37 Medir aparece en dos paneles que se contradicen** · 2 Medir · 2A, 2B · chico · orquestador
  - Pasos: pulsar Medir o D.
  - Evidencia: panel flotante y panel del inspector; este dice «las medidas aparecen en la barra del visor», y salen en el flotante (2A, `2a/31-medir-abierto.png`; 2B). El flotante tapa piezas y la cámara no se corre (2A, 2B).
  - Propuesta: un solo panel; corregir el texto; que no tape la pieza medida.

- **G-38 Volumen real sin la acción natural** · 2 Volumen real · 2A, 2B · chico · orquestador
  - Pasos: combinar dos piezas que se cruzan y leer el inspector.
  - Evidencia: la nota «Las partes de este modelo se cruzan; sumadas por separado darían…» es clara, pero no ofrece unir las partes (2A, `2a/35-combinado.png`; 2B, `2b/33-combinado.png`).
  - Propuesta: botón «Unir partes» junto a la nota.

### Alcance 3: Roscas, asistentes y agregados

- **G-39 La tarjeta «Escena vacía» tapa las vistas previas** · 3 Roscas, Recipiente · 3A, 3B · chico · orquestador
  - Pasos: con la escena vacía, abrir Rosca ISO o Recipiente y previsualizar.
  - Evidencia: el perno se ve detrás de «Escena vacía / Importar 3D / Abrir proyecto» (3A, `3a/r03-preview.png`; 3B, `3b/11-rosca-prev.png`); lo mismo mientras calcula el recipiente (3A, 3B).
  - Propuesta: ocultar la tarjeta mientras haya una vista previa o un generador abierto.

- **G-40 Presets de rosca sin estado fiable** · 3 Roscas ISO · 3A, 3B · chico · orquestador
  - Pasos: elegir M8, escribir diámetro 200, volver a pulsar M8; recorrer los presets con Tab.
  - Evidencia: M8 sigue marcado con d = 200 y volver a pulsarlo no restaura (3A, `3a/r02-invalid.png`). Los presets no tienen `aria-pressed` y son 27 paradas de Tab: 33 Tab hasta «Crear Rosca ISO» (3B).
  - Propuesta: grupo de radios con una parada de Tab y flechas; pulsar un preset siempre reescribe; desmarcar o «Personalizado» si los valores no coinciden.

- **G-41 Pareja que enrosca: la holgura se comprueba después de crear** · 3 Pareja · 3A, 3B · mediano · orquestador
  - Pasos: marcar «Crear la pareja que enrosca» › holgura 0,35 (o 0) › Crear pareja.
  - Evidencia: el aviso «Enrosca: holgura mínima 0,18 mm» (3A) o «0,16 mm» (3B) llega después de crear, es efímero y no explica por qué difiere de 0,35. Con holgura 0 crea igual y avisa después (3A, `3a/p04-holgura0.png`). El selector «Perno + tuerca» no tiene rótulo propio: su nombre accesible es el de la casilla (3A, 3B). El recipiente y el acople sí muestran la holgura antes.
  - Propuesta: mostrar la comprobación en la vista previa como el recipiente; una nota sobre radial frente a flanco; rótulo para el selector.

- **G-42 Recipiente y acople: la comprobación de holgura queda lejos de Crear** · 3 Recipiente, Acople · 3A, 3B · chico · orquestador
  - Pasos: abrir Recipiente a 1440×900 y bajar la holgura.
  - Evidencia: el formulario largo deja Crear lejos de la vista previa (3A); el aviso «Sin holgura suficiente…» queda bajo el pie fijo (3B, `3b/22-recipiente-sin-holgura.png`).
  - Propuesta: fijar el resultado de la comprobación junto a Crear.

- **G-43 Colocar sin ratón solo en el centro de la cara** · 3 Colocar sin ratón · 3A, 3B · mediano · orquestador
  - Pasos: abrir un agregado › bloque «Colocar sin ratón» › Cara › Colocar en el centro de la cara, dos veces.
  - Evidencia: no hay desplazamiento ni posición en la cara; dos imanes en la misma cara quedan superpuestos (3A, 3B, `3b/55-sinsel-1024.png`). Hay que pasar 9 a 11 Tab para llegar (3A, 3B).
  - Propuesta: desplazamiento U/V en mm o una cuadrícula de 3 × 3 puntos, y un atajo al bloque.

### Alcance 4: Editar la malla y color

- **G-44 Ahuecado sin resumen de material al terminar** · 4 Ahuecado · 4A, 4B · chico · orquestador
  - Pasos: aplicar Ahuecar y leer el aviso.
  - Evidencia: «Ahuecado aplicado (2 mm)» sin cifra; el volumen pasa de 57.132,5 a 37.250,2 mm³, pero solo se ve bajando al inspector (4B). 4A pide el resumen de volumen y material ahorrado.
  - Propuesta: «volumen 57.132 → 37.250 mm³ (−35 %)» en el aviso, y una estimación antes de aplicar.

- **G-45 Simplificar mezcla tres tareas en un panel** · 4 Simplificar · 4A, 4B · chico · orquestador
  - Pasos: Acciones › Malla › Simplificar…
  - Evidencia: el panel incluye Refinar, Suavizado orgánico y Envolvente convexa, con títulos repetidos; el botón que aplica se llama igual que la sección (4A, `4a/31-simpl-panel.png`; 4B).
  - Propuesta: separar Refinar y Envolvente (ya tienen su ítem) o plegarlos; pie fijo «Aplicar» como Suavizar.

- **G-46 Suavizar: la vista previa no deja comparar** · 4 Suavizar · 4A, 4B · chico · orquestador
  - Pasos: Suavizar › Vista previa en una malla densa.
  - Evidencia: solo un fantasma translúcido (4A); en Phoenix la superficie se ve moteada, como ruido (4B, `4b/11b-suavizar-preview.png`). Solo informa el volumen, no el desplazamiento (4A, 4B).
  - Propuesta: antes y después alternable y desviación máxima en mm, como Simplificar.

- **G-47 Alinear y distribuir: enterrado, con iconos iguales y sin repartir parejo** · 4 Alinear y distribuir · 4A, 4B · mediano · orquestador
  - Pasos: seleccionar tres piezas › Acciones › Posición y tipo › Alinear y distribuir.
  - Evidencia: tres niveles de menú y el tercero se abre desplazado, encima del menú padre (4A, `4a/22-alinear-menu.png`; 4B, `4b/35-alinear-menu.png`). En el inspector, nueve botones con el mismo icono «≡» y rótulos partidos («Centro\nX») (4B, `4b/37-alinear-inspector.png`). «Distribuir» solo existe como «en cama (Auto)», sin espacio igual en un eje ni referencia elegible (4A, 4B).
  - Propuesta: botones de alinear a la vista en el inspector con iconos por dirección; distribuir con espacio igual o fijo en mm; elegir referencia; anclar el submenú.

- **G-48 Segmentación: no se encuentra como «partes» y una sola parte no orienta** · 4 Segmentación estructural · 4A, 4B · mediano · orquestador
  - Pasos: buscar «partes» o «segmentar»; abrir Analizar › Detectar estructuras sobre la ocarina o Phoenix.
  - Evidencia: solo se encuentra como «Detectar estructuras» (4A). Ocarina: «Cuerpo principal 100,0 %» (4A, `4a/38-estruct-panel.png`). Phoenix, figura con alas: lo mismo con 15° y 28° (4B, `4b/19-*.png`, `4b/20-*.png`). No explica qué es una «sub-estructura» ni qué hacer (4A, 4B). Desde el menú se ejecuta sola; desde el icono del inspector no (4B).
  - Propuesta: nombre reconocible y sinónimos en Ctrl+K; frase de propósito; si sale una parte, decir por qué y qué subir; zonas coloreadas en vivo; un solo comportamiento al abrir.

- **G-49 Pintura: indicaciones con jerga y sin cursor de pincel** · 4 Pintura 3D · 4A, 4B · chico · orquestador
  - Pasos: P › mirar el panel y el visor.
  - Evidencia: «pintar caras 3MF» (4A, 4B). La misma indicación sale tres veces: encabezado flotante, consejo del pie y panel (4A). No hay círculo del radio antes de hacer clic (4A, 4B). El primer arrastre sin selección giró la cámara en vez de pintar (4B, `4b/43-*.png`).
  - Propuesta: «Haz clic o arrastra sobre el modelo para pintar», una sola indicación, cursor de pincel visible y primer trazo predecible.

- **G-50 Separar por colores sin vista previa** · 4 Separar por colores · 4A, 4B · chico · orquestador
  - Pasos: pintar dos zonas › Separar por colores.
  - Evidencia: separa bien («Separado en 2 piezas de color: Azul, Rojo», `4a/53-separado.png`), pero no se ven las piezas antes, sobre todo con «Profundidad del color», que no tiene explicación (4A, 4B).
  - Propuesta: vista previa por color y una línea de ayuda para la profundidad.

### Alcance 5: Dividir y preparar para imprimir

- **G-51 Las piezas divididas o cortadas no están donde los paneles creen** · 5 Imprimibilidad, Orientar, Encaje, Corte · 5A, 5B · mediano · orquestador
  - Pasos: dividir y abrir Revisar si se puede imprimir y Orientar sobre A2; cortar con tarugo y abrir Comprobar encaje.
  - Evidencia: A2 (180 × 102 × 133 mm, cabe) sale «Excede cama» con 54/100 porque flota a 146,51 mm en posición de armado (5A, `5a/16-imprimibilidad.png`); Orientar dice «La orientación actual ya es la mejor» sin avisar que no está apoyada (5A, `5a/15-orientar.png`). El corte dice «Conservas las dos mitades: quedan en su lugar», pero quedan separadas lado a lado (5B); por eso Comprobar encaje, que promete comprobar «con las piezas armadas», no encuentra pares (5B, `5b/27-encaje-resultado.png`).
  - Propuesta: evaluar la posición de impresión en Imprimibilidad y Orientar (o decirlo con un botón «Apoyar en la cama»); Comprobar encaje en posición armada; texto del corte que diga lo que pasa.

- **G-52 «Por las partes de la figura» escondido como módulo apagado** · 5 Cortes por las partes de la figura · 5A, 5B · chico · orquestador
  - Pasos: abrir Dividir › «Cómo cortar».
  - Evidencia: solo ofrece «Rejilla pareja»; el módulo está «Experimental · Apagado» en Ajustes › Módulos (5A, `5a/07-modulos.png`; 5B, `5b/15-modulos.png`). La guía `dividir-para-imprimir.md` lo promete en «Cómo cortar» (5B).
  - Propuesta: enlace «Más formas de cortar (módulos)» en el selector y la guía corregida.

- **G-53 Instrucciones de armado sin imágenes** · 5 Instrucciones de armado · 5A, 5B · grande · orquestador
  - Pasos: dividir › Instrucciones de armado › exportar HTML.
  - Evidencia: pasos solo en texto; la nota «Esta versión no incluye imágenes del visor» lo admite (5A, `5a/13-instrucciones.png`; 5B, `5b/19-instrucciones.png`).
  - Propuesta: una vista del visor por paso con la pieza nueva resaltada, también en el HTML.

- **G-54 Uniones con imanes: sin anticipar la firmeza ni dónde caen** · 5 Uniones con imanes, Dividir · 5A, 5B · mediano · orquestador
  - Pasos: Dividir › Imanes (desmontable) › Dividir.
  - Evidencia: no se ve dónde irán los imanes antes de dividir (5A). En Phoenix ×3 el imán por defecto de 5 × 2 dejó las 3 uniones «Débil» sin advertirlo antes (5B, `5b/18-dividido.png`); con 253 k el plan no mide la firmeza en vivo (5B). El resumen previo habla de «conector» y no de imanes (5A; 5B lo vio en imanes).
  - Propuesta: dibujar los imanes en la vista previa; sugerir la medida según la sección y avisar antes si todas quedan débiles.

- **G-55 Imprimibilidad: la nota no dice qué resta** · 5 Análisis de imprimibilidad · 5A, 5B · chico · orquestador
  - Pasos: Revisar si se puede imprimir › Validar imprimibilidad.
  - Evidencia: «Puntuación 54/100» (5A) y «97/100» (5B) sin desglose.
  - Propuesta: desglose con cada problema enlazado a su zona y a su arreglo (Orientar, Reparar, Ajustar).

- **G-56 Ajustar a la impresora tapa el inspector** · 5 Ajustar · 5A, 5B · chico · orquestador
  - Pasos: pie › Ajustar a la impresora…
  - Evidencia: el diálogo flota sobre el inspector sin fondo que lo separe (5A, `5a/17-ajustar.png`); tapa el inspector (5B, `5b/07-ajustar-opciones.png`).
  - Propuesta: separar el diálogo del inspector o abrirlo en el panel derecho.

### Alcance 6: Placas e interfaz Clásica

- **G-57 «Acomodar» no se encuentra** · 6 Placas, Teclado · 6A, 6B · chico · orquestador
  - Pasos: buscar «acomodar» en Ctrl+K y en la tira de placas.
  - Evidencia: sin resultados (6A, 6B); la guía lo llama «Distribuir en cama» (6B).
  - Propuesta: comando visible junto a Repartir con los sinónimos acomodar, ordenar y organizar.

- **G-58 La paleta de comandos no encuentra conceptos por su nombre** · 6 Teclado y paleta · 6A, 6B · mediano · orquestador
  - Pasos: Ctrl+K y buscar «nota», «vista corte», «exportar placa», «modo compacto», «agrupr», «módulos».
  - Evidencia: «nota» sin resultado (6A); «vista corte», «exportar placa», «modo compacto» y «agrupr» sin resultado; «módulos» lleva a la operación de geometría (6B, `6b/d-53-paleta.png`).
  - Propuesta: palabras sueltas en cualquier orden, tolerancia a faltas y sinónimos; comando para abrir Ajustes › Módulos.

- **G-59 La barra flotante del objeto se monta sobre la caja de selección y los popovers** · 6 Barra flotante · 6A, 6B · chico · orquestador
  - Pasos: seleccionar piezas cercanas; abrir Vista de corte.
  - Evidencia: tapa piezas vecinas y el popover de Corte se superpone (6A, `6a/36-corte.png`); queda sobre el borde de la caja de selección (6B, `6b/c-42-expresion-invalida.png`, `6b/d-50-arrastrando.png`). Con selección múltiple no dice a cuántos afecta (6A). La barra del objeto también tapa «Fuera de volumen» del pie (5A, `5a/03-acciones.png`).
  - Propuesta: que se aparte de la caja, de los popovers y de los avisos del pie; contador en selección múltiple.

- **G-60 Expresiones sin pista ni resultado en vivo** · 6 Campos con expresiones · 6A, 6B · chico · orquestador
  - Pasos: escribir «20*2+5», «2**» o «20*/» en un campo.
  - Evidencia: nada indica que se aceptan expresiones (6B). El error habla de rango y no de sintaxis (6B); burbuja de unos 75 px cortada (6B, `6b/c-42-expresion-invalida.png`). «=10+5» queda como texto sin explicación (6A). Dudoso: 6A no vio `aria-invalid` en «Radio» (`6a/16-expr-invalida.png`) y 6B sí lo vio en «Posición X»; puede variar por campo.
  - Propuesta: «= 45 mm» en vivo junto al campo, mensaje de sintaxis propio, aceptar el prefijo «=», y revisar `aria-invalid` en todos los campos.

- **G-61 Tema claro y oscuro escondido en «Más» a 1024 px** · 6 Idiomas y temas · 6A, 6B (1A no alcanzó a activarlo) · chico · orquestador
  - Pasos: a 1024 px buscar el cambio de tema.
  - Evidencia: queda en «Más controles de la barra superior» (6A, `6a/41-1024-claro-o-oscuro.png`; 6B, `6b/h-90-overflow-1024.png`); «oscuro» en la paleta da «Tema visual», un paso más (6B). 1A no llegó a activar el tema oscuro por esto.
  - Propuesta: dejarlo visible a 1024 px o comando directo «Tema oscuro / claro».

- **G-62 «Foco» sin traducir en los otros idiomas** · 6 Idiomas · 6A, 6B · chico · orquestador (decisión del autor)
  - Pasos: cambiar a English o Deutsch.
  - Evidencia: «Foco» queda igual (6A, `6a/45-ingles-1024.png`; 6B, `6b/i-105-ingles.png`). 6A dice que puede ser intencional; en `src/i18n/locales/foco.ts` la clave `foco.name` es «Foco» en los seis idiomas.
  - Propuesta: confirmar con el autor si se traduce o se explica.

- **G-63 Módulos sin aviso al cambiar** · 6 Módulos · 6A, 6B · chico · orquestador
  - Pasos: Ctrl+, › Módulos › apagar «Vista de corte»; pulsar X.
  - Evidencia: no confirma ni ofrece Deshacer (6A, 6B); con el módulo apagado X no hace nada ni avisa (6B, `6b/i-103-sin-corte.png`).
  - Propuesta: «Vista de corte apagada · Deshacer», y si alguien pulsa X, decir dónde se enciende.

- **G-64 Vista de corte: el popover tapa la pieza y la barra cambia** · 6 Vista de corte · 6A, 6B · chico · orquestador
  - Pasos: activar Vista de corte.
  - Evidencia: el popover tapa la barra flotante y parte del visor (6A, `6a/36-corte.png`; 6B). La barra de vista pierde sus rótulos (6A) o se extiende y corta la Rejilla (6B). El deslizador no anuncia la unidad (sin `aria-valuetext`) (6B).
  - Propuesta: popover plegable o en el inspector, barra estable y «24 mm» en el deslizador.

---

## 4. Señalado por un solo evaluador

### Alcance 1

- **G-65 Autoguardado: franja y panel se contradicen** · 1 Autoguardado · 1A · chico · orquestador
  - Pasos: recargar con un borrador pendiente.
  - Evidencia: franja «Borradores locales · Nero placas.kura · 11 objetos» y a la vez panel «Escena sin título · Estado: Guardado · 0 objetos» (`1a/26-recarga.png`). No explica qué hace Posponer.
  - Propuesta: con borrador pendiente no mostrar «Guardado»; aclarar Posponer.

- **G-66 Descartar el borrador sin confirmar** · 1 Autoguardado · 1B · chico · orquestador
  - Pasos: recargar › Descartar.
  - Evidencia: 1B pide decir qué se pierde y pedir confirmación.
  - Propuesta: confirmación que diga cuántos objetos se pierden.

- **G-67 Historial: cabecera técnica y nombres de paso que no cuadran** · 1 Deshacer e historial · 1B · chico · orquestador
  - Pasos: abrir Historial.
  - Evidencia: «HISTORIAL DE ACCIONES · 2 / 500 · 256 MB»; importar aparece como «Agregar cubo_20mm» y como «Importar cubo_09mm»; nombres cortados («Eliminar Cubo Kurra Studio …») (`1b/31_historial.png`, `1b/32_historial_2.png`).
  - Propuesta: «2 pasos de 500», memoria como dato avanzado, un nombre para importar y texto completo en tooltip.

- **G-68 Al saltar en el historial no queda claro qué pasó** · 1 Deshacer e historial · 1A · chico · orquestador
  - Pasos: flechas hasta «Inicio» › Enter.
  - Evidencia: pasa a 0 objetos sin anuncio del paso al que se llegó (`1a/30-historial.png`).
  - Propuesta: anunciar «Volviste a: Inicio».

- **G-69 Resumen de importación que desaparece con varios archivos** · 1 Importar · 1A · chico · orquestador
  - Pasos: importar OBJ+MTL y PLY juntos.
  - Evidencia: el aviso «trae 2 cuerpos separados» tapó el resumen «Importado…» (`1a/18-reimport-obj-ply.png`).
  - Propuesta: resumen persistente o en el centro de mensajes.

- **G-70 El foco no entra al menú de opciones de importación** · 1 Importar · 1A (1B vio foco visible y Esc que lo devuelve) · chico · orquestador
  - Pasos: abrir la flecha junto a Importar.
  - Evidencia: el foco queda en el disparador (`1a/02-menu-import.png`).
  - Propuesta: foco al primer elemento al abrir.

- **G-71 Reabrir un 3MF de Kurra pierde sus placas** · 1 3MF para el laminador · 1A · mediano · orquestador
  - Pasos: exportar un 3MF con 3 placas y volver a importarlo.
  - Evidencia: vuelve como 3 grupos y pide «Convertir en placas» otra vez (`1a/22-reimport-placas.png`). 6B vio que antes de convertir el grupo se llama «Placa 1» y se confunde con una placa real.
  - Propuesta: recuperar las placas al reabrir un 3MF propio; rotular los grupos de origen.

- **G-72 Sin aviso de unidad con piezas enormes** · 1 Aviso de unidades · 1B · chico · orquestador
  - Pasos: importar un cubo de 5000 mm.
  - Evidencia: solo «No cabe en la cama… Dividir para imprimir» (`1b/10_enorme.png`).
  - Propuesta: proponer ÷10 o ÷1000 también.

- **G-73 Laminador: sin confirmación de que se usó el perfil** · 1 3MF para el laminador · 1B · chico · orquestador
  - Pasos: cargar ejemplo › Exportar.
  - Evidencia: exportó en 756 ms con el aviso de siempre (`1b/22_tras_export_lam.png`).
  - Propuesta: «Exportado con el perfil de <impresora>».

- **G-74 Nombre del proyecto con y sin «.kura»** · 1 Guardar y abrir · 1B · chico · orquestador
  - Pasos: renombrar el proyecto.
  - Evidencia: se muestra «Soporte eval.kura»; el nombre por defecto no lleva extensión.
  - Propuesta: una sola forma.

- **G-75 Botón con el mismo nombre accesible que el campo «Descripción»** · 1 Datos del proyecto · 1A · chico · orquestador
  - Pasos: buscar por etiqueta «Descripción».
  - Evidencia: `getByLabel('Descripción')` encuentra dos elementos.
  - Propuesta: renombrar el botón.

- **G-76 Visor encuadrado en una pieza diminuta oculta las demás** · 1 Importar · 1B · chico · orquestador
  - Pasos: importar un cubo de 0,9 mm con otras piezas.
  - Evidencia: las demás desaparecen de la vista sin indicación (`1b/05_unidades.png`).
  - Propuesta: indicar que hay piezas fuera de la vista o encuadrar el conjunto.

### Alcance 2

- **G-77 «Colocar con clic» quita la selección en vez de colocar** · 2 Superficie · 2A · mediano · orquestador
  - Pasos: Proyectar › Colocar con clic › clic sobre la cara del cubo.
  - Evidencia: falló dos de tres veces: el clic deseleccionó y borró la vista previa; el segundo no colocó nada (`2a/16-proyectar-clic.png`, `2a/18-*.png`, `2a/19-*.png`).
  - Propuesta: el clic nunca cambia la selección, siempre coloca, y la vista previa queda en el punto.

- **G-78 Texto proyectado ilegible al cambiar de cara** · 2 Superficie · 2B · chico · orquestador
  - Pasos: Proyectar «HOLA» › cara −Y en un cilindro.
  - Evidencia: el ancho bajó solo a 4,6 mm y salió ilegible (`2b/20-proyectar-lateral.png`, `2b/21-zoom.png`).
  - Propuesta: ancho por defecto según la cara (por ejemplo 70 %) y aviso bajo unos 5 mm.

- **G-79 «Proyectar sobre Modelo» habilitado aunque no quepa** · 2 Superficie · 2A · chico · orquestador
  - Pasos: SVG de 39,5 mm sobre una cara chica.
  - Evidencia: aviso «no cabe en la cara» y el botón sigue activo (`2a/41-*.png`).
  - Propuesta: desactivar con motivo o advertir en el botón.

- **G-80 Proyectar está en «Preparar para imprimir»** · 2 Superficie · 2B · chico · orquestador
  - Pasos: buscar la función en Acciones.
  - Evidencia: Acciones › Preparar para imprimir › «Proyectar texto o SVG en la superficie…».
  - Propuesta: también en un grupo «Formas» o «Decorar».

- **G-81 La lista dice «Verde» para un negativo que se dibuja naranja** · 2 Booleanas · 2A · chico · orquestador
  - Pasos: convertir una pieza en negativo.
  - Evidencia: «color: Verde» con muestra verde; el visor lo dibuja naranja.
  - Propuesta: mostrar el color con que se dibuja.

- **G-82 Booleanas al final del inspector a 1024 px** · 2 Booleanas · 2B · chico · orquestador
  - Pasos: seleccionar dos piezas a 1024 px.
  - Evidencia: hay que bajar hasta el final (`2b/13-hover-intersectar-oscuro-1024.png`).
  - Propuesta: subir la sección con varias piezas seleccionadas o dar atajos para Unir, Restar e Intersectar.

- **G-83 Litofanía y cortador quedan con el mismo nombre y sin parámetros** · 2 Litofanías · 2A · chico · orquestador
  - Pasos: generar litofanía y cortador desde la misma imagen.
  - Evidencia: ambos «degradado»; el inspector no guarda los parámetros de la imagen (`2a/25-cortador.png`).
  - Propuesta: «degradado (cortador)» y parámetros reeditables.

- **G-84 Medir: resumen que desaparece en Capacidad y tecla D poco fiable** · 2 Medir · 2A · chico · orquestador
  - Pasos: Medir › Capacidad; pulsar D tras F con el foco en la escena.
  - Evidencia: en Capacidad desaparece el resumen de superficie y volumen (`2a/36-*.png`). D no activó Medir la segunda vez (no reproducido una tercera).
  - Propuesta: resumen en todos los modos; revisar D con el foco en filas de la escena.

- **G-85 Volumen real: superficie sumada y caras internas parpadeando** · 2 Volumen real · 2B · chico · orquestador
  - Pasos: combinar dos cubos cruzados › Medir.
  - Evidencia: «superficie 10.800 mm²» (suma de dos cubos) cuando la unión tiene 7.200; franjas de z-fighting (`2b/35-medir-distancia.png`).
  - Propuesta: corregir la superficie o marcarla «suma de partes»; evitar el parpadeo.

- **G-86 Moldes: el diálogo no abre sin selección** · 2 Moldes · 2B · chico · orquestador
  - Pasos: Mayús+M sin selección.
  - Evidencia: 2B pide abrirlo con el aviso «Selecciona una pieza».
  - Propuesta: abrir con el aviso.

- **G-87 Molde sin volumen de silicona** · 2 Moldes · 2A · chico · orquestador
  - Evidencia: la vista previa no dice cuánta silicona o resina hace falta (`2a/27-*.png`).
  - Propuesta: mostrar el volumen a colar.

- **G-88 Crear una forma activa Mover sin pedirlo** · 2 Primitivas · 2A · chico · orquestador (decisión)
  - Evidencia: tras crear, la herramienta Mover queda activa (`2a/03-cubo.png`).
  - Propuesta: decidir si conviene o dejar Seleccionar.

- **G-89 Texto 3D exige «Aplicar texto»** · 2 Primitivas · 2B · chico · orquestador
  - Evidencia: el texto se cambia solo con «Aplicar texto».
  - Propuesta: actualizar en vivo con debounce.

- **G-90 Rótulo «✓ Redondeados» partido en dos líneas** · 2 Primitivas · 2A · chico · orquestador
  - Evidencia: a 1440 el botón activo parte el texto.
  - Propuesta: ancho o texto que quepa.

### Alcance 3

- **G-91 Colocar sin ratón coloca en silencio sin selección** · 3 Sin ratón · 3B · chico · orquestador
  - Pasos: deseleccionar › Colocar en el centro de la cara.
  - Evidencia: colocó un segundo imán en el cubo («Se superpone con otro hueco»), sin pedir pieza; la guía promete «Selecciona primero…» (`3b/55-sinsel-1024.png`).
  - Propuesta: pedir la pieza o decir sobre cuál se colocará.

- **G-92 Los cuatro agregados no son uniformes** · 3 Agregados · 3B · chico · orquestador
  - Evidencia: el imán dice «Preajuste / Guardar preajuste / Eliminar preajuste» y los otros «Medida / Guardar / Eliminar el preajuste propio»; solo el imán informa pared mínima (`3b/41-*.png` a `3b/44-*.png`).
  - Propuesta: mismos rótulos, botones y comprobación de pared en los cuatro.

- **G-93 Agregado ya colocado no se puede mover** · 3 Agregados · 3A · mediano · orquestador
  - Evidencia: hay que borrar y volver a colocar.
  - Propuesta: arrastrar o ajustar con números antes de aplicar las restas.

- **G-94 Panel de asistente sin el nombre del asistente** · 3 Recipiente, Acople, Asistentes · 3B · chico · orquestador
  - Evidencia: la cabecera dice «Asistentes» (`3b/30-caja-form-1024.png`).
  - Propuesta: «Asistentes › Recipiente con tapa roscada» y vuelta clara a la galería.

- **G-95 Galería con iconos genéricos** · 3 Asistentes · 3A · mediano · orquestador
  - Evidencia: tarjetas con un cubo genérico (`3a/w01-galeria.png`); el chip «Llaveros y etiquetas» se parece a la tarjeta «Llavero con texto».
  - Propuesta: miniaturas reales y chips distintos de las tarjetas.

- **G-96 Piezas de un asistente quedan sueltas** · 3 Recipiente, Asistentes · 3A · chico · orquestador
  - Evidencia: caja y tapa, recipiente y tapa quedan sin agrupar y seleccionados.
  - Propuesta: opción «Agrupar al crear».

- **G-97 Sin medidas finales junto a Crear** · 3 Roscas, Asistentes · 3A · chico · orquestador
  - Evidencia: no muestra diámetro menor, alto de cabeza, entrecaras ni medidas exteriores.
  - Propuesta: mostrarlas junto a Crear.

- **G-98 Placa de enchufe con variantes sin verificar como opción principal** · 3 Asistentes · 3A · chico · orquestador
  - Evidencia: variantes «(sin verificar)» y la nota «Medidas de ejemplo» (`3b/34-placa-form-1024.png`).
  - Propuesta: decidir con el autor si se muestran así.

- **G-99 Fuente de los campos de rosca chica** · 3 Roscas · 3A · chico · orquestador
  - Evidencia: monoespaciada de 11,5–12 px.
  - Propuesta: subir el tamaño.

- **G-100 Rosca sin indicador «Calculando vista previa…»** · 3 Roscas · 3B · chico · orquestador
  - Evidencia: previsualizar tarda unos 3 s sin indicador; los asistentes sí lo tienen.
  - Propuesta: mismo indicador y vista previa que se actualice sola.

### Alcance 4

- **G-101 Ctrl+K › Ahuecar aplica sin abrir el panel** · 4 Ahuecado · 4B · chico · orquestador
  - Pasos: Ctrl+K › «Ahuecar» › Enter.
  - Evidencia: aplica «Ahuecar (2.2 mm)» al instante; confirmado dos veces en el historial (`4b/54-historial.png`, `4b/55-*.png`, `4b/56-*.png`).
  - Propuesta: primero «Ahuecar…» (abre el panel) o rotular la variante directa «aplicar con 2,2 mm».

- **G-102 Ahuecar deja un cuerpo suelto diminuto** · 4 Ahuecado · 4B · chico · orquestador (motor)
  - Evidencia: tras ahuecar aparece «1 cuerpo suelto diminuto · Quitar diminutos».
  - Propuesta: explicarlo o evitarlo.

- **G-103 Reparar: «Ver detalles» no abre un informe** · 4 Reparar malla · 4B · mediano · orquestador
  - Evidencia: solo lleva a «Geometría y métricas»; el aviso desapareció antes de poder pulsarlo (`4b/27-reparar-detalles.png`).
  - Propuesta: informe con antes y después y defectos resaltados; aviso que dure mientras su botón sirve.

- **G-104 Reparar con malla sana no muestra qué revisó** · 4 Reparar malla · 4A · chico · orquestador
  - Evidencia: «La malla ya era un sólido cerrado: no hubo nada que reparar.» (`4a/30-reparar.png`).
  - Propuesta: decir qué se revisó (bordes libres, caras invertidas).

- **G-105 Patrón no avisa cruces con otras piezas ni salida de la cama** · 4 Patrón · 4A, 4B (aspectos distintos) · chico · orquestador
  - Evidencia: en Lineal las copias atravesaban el cilindro vecino sin aviso (4B). «Fuera de volumen» recién después de aplicar (4A, `4a/43-patron-apl-d1024.png`).
  - Propuesta: avisar en la vista previa ambos casos.

- **G-106 Patrón con estilo de tarjeta flotante** · 4 Patrón · 4B · chico · orquestador
  - Evidencia: estilo distinto del resto de paneles (`4b/39-patron.png`).
  - Propuesta: integrarlo al panel derecho.

- **G-107 Primer campo de Patrón sin nombre accesible confirmado** · 4 Patrón · 4A · chico · orquestador
  - Evidencia: INPUT sin `aria-label` (puede tener etiqueta asociada; no verificado).
  - Propuesta: comprobar «Piezas en total».

- **G-108 Suavizar: zona pintada sin enlace a Pintar y cabecera que corta texto** · 4 Suavizar · 4A, 4B (aspectos distintos) · chico · orquestador
  - Evidencia: «Solo la zona pintada» apagada sin enlace (4A, `4a/34-suav-panel.png`). La cabecera fija corta la primera línea de ayuda al desplazarse (4B).
  - Propuesta: botón «Pintar una zona» y cabecera que no corte.

- **G-109 Paleta: editar solo con clic derecho, ventana que tapa, original sin deshacer** · 4 Paleta · 4A, 4B (aspectos distintos) · chico · orquestador
  - Evidencia: editar una muestra solo se descubre con clic derecho; la ventana de opciones tapa «Separar por colores» (4A, `4a/51-paleta-opc.png`). «Volver a la paleta original» sin confirmación ni Deshacer (4B). 4A pide guardar la paleta en el proyecto.
  - Propuesta: lápiz al pasar el cursor, ventana que no tape y Deshacer al reemplazar.

- **G-110 Chevron de «Más variantes» vacío** · 4 Simplificar · 4B · chico · orquestador
  - Evidencia: recuadro vacío de 18 px (`4b/28-iconos.png`).
  - Propuesta: dibujar el chevron.

- **G-111 Simplificar: vista previa lenta en 250 k** · 4 Simplificar · 4B · chico · orquestador (motor)
  - Evidencia: el informe recibe el foco a los 24,6 s (`4b/16-simplificar-preview.png`).
  - Propuesta: acortar o mostrar la estimación desde el primer segundo.

- **G-112 Pintura sin aviso de refinar en mallas de pocos triángulos** · 4 Pintura · 4A · chico · orquestador
  - Evidencia: en el cubo no apareció el aviso que promete la guía.
  - Propuesta: ofrecer refinar con el pincel esférico.

### Alcance 5

- **G-113 Activar un módulo cierra el panel Dividir** · 5 Partes de la figura · 5A · chico · orquestador
  - Pasos: con Dividir abierto, Ajustes › Módulos › encender › cerrar.
  - Evidencia: el panel ya no estaba (`5a/08-trasmodulo.png`).
  - Propuesta: conservar el panel en curso.

- **G-114 El resumen de Dividir habla de la rejilla** · 5 Dividir, Partes de la figura · 5A · chico · orquestador
  - Evidencia: «Piezas 3 (rejilla 1 × 2 × 2)»; sigue así en el modo figura (`5a/05-dividir.png`, `5a/09-partes.png`).
  - Propuesta: hablar de piezas reales y, en modo figura, señalar el estrechamiento usado.

- **G-115 Dividir: cámara pegada y rótulos cortados** · 5 Dividir · 5A · chico · orquestador
  - Evidencia: A1a y A1b cortados (`5a/09-partes.png`).
  - Propuesta: encuadrar el plan al abrir.

- **G-116 Ctrl+Z no deshizo con el foco en el visor** · 5 Dividir · 5A · chico · orquestador (dudoso)
  - Evidencia: tras clic en el visor seguían 2 objetos; el botón Deshacer sí funcionó. 5A no aisló la causa.
  - Propuesta: reproducir antes de corregir.

- **G-117 Panel Dividir largo** · 5 Dividir · 5B · chico · orquestador
  - Evidencia: hay que desplazarse; el foco inicial va a Ancho X.
  - Propuesta: plegar Uniones, Marcas y Avanzado; resumen y Dividir siempre a la vista.

- **G-118 Botón de Dividir solo con `title`** · 5 Dividir · 5B · chico · orquestador
  - Evidencia: «Vuelve a las posiciones automáticas de los planos» sin nombre accesible propio.
  - Propuesta: nombre accesible.

- **G-119 Instrucciones que se contradicen** · 5 Instrucciones, Imanes · 5B · chico · orquestador
  - Evidencia: «Une B1 con A1 por su cara izquierda… Entra bajando desde arriba (−Z)»; con imanes cada paso dice «pégala además de encajarla» (`5b/19-instrucciones.png`).
  - Propuesta: dirección coherente con la cara; con imanes, sugerir más imanes o uno mayor.

- **G-120 Instrucciones con el foco en «Markdown»** · 5 Instrucciones · 5A · chico · orquestador
  - Propuesta: foco al título o al paso 1.

- **G-121 Corte por plano sin imanes y con deslizador mínimo** · 5 Corte por plano · 5A · chico · orquestador
  - Evidencia: ofrece tarugo, clavija y cola de milano, no imanes como Dividir; el deslizador es mínimo.
  - Propuesta: mismos tipos de unión que Dividir o explicar; deslizador con etiqueta visible.

- **G-122 Orientar: motivo del botón apagado bajo el botón** · 5 Orientar · 5A · chico · orquestador
  - Propuesta: motivo en la propia opción.

- **G-123 Ajustar: pared mínima que queda al escalar** · 5 Ajustar · 5A · chico · orquestador
  - Evidencia: 5B vio «una pared de 1,2 mm queda en 0,82 mm» en su caso; 5A no lo vio en la tarjeta.
  - Propuesta: mostrarlo siempre en la tarjeta de escalar.

- **G-124 Comprobar encaje no se ofrece tras dividir** · 5 Encaje · 5A · chico · orquestador
  - Propuesta: «Comprobar que encajan» en el inspector Uniones.

### Alcance 6

- **G-125 Esc descarta la descripción de la placa sin preguntar** · 6 Placas · 6A · chico · orquestador
  - Pasos: editar nombre y descripción › escribir › Esc.
  - Evidencia: el modal se cierra y la descarta (`6a/21-notas-placa.png`).
  - Propuesta: confirmar o guardar el borrador.

- **G-126 Editor de nombre rechazado queda abierto** · 6 Placas · 6A · chico · orquestador
  - Evidencia: tras «Otra placa ya se llama…» queda abierto mientras se usan otros controles (`6a/50-rename-dup.png`, `6a/51-rotulos-off.png`).
  - Propuesta: al perder el foco, volver al nombre anterior.

- **G-127 «Girar en Z» trae 90 con 95 objetos seleccionados** · 6 Placas · 6B · chico · orquestador
  - Evidencia: `6b/02-import.png`.
  - Propuesta: campo vacío o explicar el valor.

- **G-128 Árbol: nombre accesible pegado a la insignia y nombres cortados** · 6 Grupos · 6A · chico · orquestador
  - Evidencia: «Grupo 12, Grupo, 2 objetos»; filas «1_Tapa_Fro... egro.stl» (`6a/17-grupo.png`, `6a/03-llaveros-cargado.png`).
  - Propuesta: «Grupo 1, grupo de 2 objetos»; tooltip con nombre completo; filtro por placa o color.

- **G-129 Árbol: se entra a un grupo con flechas sin querer** · 6 Grupos · 6B · chico · orquestador
  - Evidencia: tras → y ↓↓ apareció «Dentro de «Grupo 1» · Esc sale» (`6b/e-65-arbol-abajo.png`). La ayuda de atajos ocupa el panel como un párrafo.
  - Propuesta: entrar solo con Enter o doble clic; atajos en «?».

- **G-130 Cambiar el radio movió la pieza sin pedirlo** · 6 Expresiones · 6A · chico · orquestador (decisión)
  - Evidencia: «La pieza creció sobre otro objeto: se movió a un hueco libre de la cama.»; luego Ctrl+Z dejó 30 en vez del valor previo (ambiguo).
  - Propuesta: hacer opcional el reacomodo o avisar antes.

- **G-131 Arrastrar sobre zona vacía orbita sin aviso** · 6 Barra flotante y arrastrar · 6B · chico · orquestador
  - Evidencia: `6b/d-50-arrastrando.png`.
  - Propuesta: cursor de mover sobre la pieza seleccionada.

- **G-132 X sin aviso al activar el corte** · 6 Vista de corte, Teclado · 6A · chico · orquestador
  - Propuesta: «Vista de corte activa · X para salir».

### Transversales vistos desde un solo alcance

- **G-133 Durante una operación larga se pueden lanzar otras encima** · 7 Recorrido · 7B · mediano · orquestador (motor compartido)
  - Evidencia: con Ahuecar corriendo, los menús siguen disponibles.
  - Propuesta: bloquear o encolar con aviso.

- **G-134 «Dividir» apagado sin motivo cuando la pieza cabe** · 7 Recorrido · 7B · chico · orquestador (panel Dividir compartido)
  - Evidencia: Phoenix de 120 mm en cama de 256 mm (`7b/22-dividir.png`).
  - Propuesta: «La pieza ya cabe en la cama».

- **G-135 La barra de placas muestra solo «P1 Placa 1» tras Preparar** · 7 Recorrido · 7A · mediano · orquestador
  - Evidencia: con 3 placas en el visor, la tira muestra solo P1, también en Clásico (`7a/21-preparado.png`, `7a/28-clasico-vuelta.png`); placas 2 y 3 sin rejilla.
  - Propuesta: listar todas las placas creadas.

- **G-136 Esc no cierra Historial** · 7 Teclado · 7B · chico · orquestador (Historial compartido)
  - Evidencia: tras Esc el foco queda en la lista «Historial de acciones». 1A vio en Clásico que Esc deja el foco en «Idioma» (G-09).
  - Propuesta: Esc cierra y devuelve el foco al botón.

---

## 5. Diferencias de más de 10 puntos entre A y B

Ninguna nota global difiere en más de 10 puntos (la mayor es el alcance 7: 83 y 74).

| Funcionalidad | A | B | Por qué difieren |
|---|---|---|---|
| 2 Booleanas y negativos | 74 | 86 | A cayó en el caso de la pieza nueva encima de otra fuera de cámara y la resta cortó el texto (G-06). B probó un cubo y un cilindro a la vista, con volumen correcto. Distinto caso probado. |
| 4 Suavizar | 86 | 75 | A usó la ocarina (38 k) y vio el panel completo. B usó Phoenix (253 k): foco a BODY tras Aplicar, aviso sin Deshacer, panel que sigue «aplicado» tras Ctrl+Z y vista previa como ruido. Modelo distinto y pasos que A no probó (deshacer). |
| 4 Segmentación estructural | 60 | 48 | A solo vio la ocarina con una parte y no probó sub-partes. B probó Phoenix (figura con alas, igual una parte) y sub-partes en tinker, que pasó de 190 s (G-02). Paso no probado por A. |
| 5 Uniones con imanes | 82 | 70 | A dividió la ocarina ×2 y la unión salió firme. B dividió Phoenix ×3: las tres uniones salieron débiles con el imán por defecto y las instrucciones mandan a pegar. Modelo distinto. |
| 5 Comprobar encaje | 82 | 68 | A comprobó A1 y A2 de una división: «Todo calza». B comprobó las mitades de un corte, que quedaron separadas: 0 pares (G-51). Distinto caso. |
| 5 Análisis de imprimibilidad | 60 | 72 | A lo corrió sobre A2 recién dividida, flotando en posición de armado: «Excede cama», 54/100 (G-51). B sobre Phoenix apoyado: 97/100. Distinto caso. |
| 5 Cortes por las partes de la figura | 58 | No evaluable | B no alcanzó a probarla tras encender el módulo. No comparable. |
| 7 Recorrido principal en Foco | 82 | 68 | A eligió Escalar como operación y completó todo. B eligió Ahuecar, que no terminó en más de 2 min (G-01); además vio el botón de aplicar solo con icono. Operación distinta; la diferencia viene sobre todo del motor compartido. |
| 7 Teclado y foco en Foco | 84 | 72 | A recorrió Tab desde la barra superior y vio un orden lógico. B midió el ciclo completo con la barra superior al final, y vio que Esc no cierra Historial ni Proyecto. Punto de partida del Tab y criterio distintos (G-23). |

---

## 6. Lista para Codex (disposición Foco)

Cada hallazgo se comprobó contra `src/components/foco/` o `src/i18n/locales/foco.ts`. Lo que es motor o componente compartido visto desde Foco queda arriba y aquí solo se cita: G-01 (Ahuecar lento), G-03 (Dividir lento), G-04 (Reparar lento), G-09 y G-136 (foco y Esc en Historial), G-10 (Exportar abre en Cerrar), G-13 (barra booleana tras dividir), G-23 (orden de Tab compartido, `src/components/SkipLinks.tsx`), G-61 (menú «Más» y tema a 1024 px, compartido con Clásico), G-133, G-134 y G-135.

- **F-01 No se explica qué es Foco y el anuncio dice la etiqueta del botón** · 7 Activar Foco · 7A, 7B · chico · Codex
  - Pasos: en Clásico, pasar el cursor por «Foco» y pulsarlo.
  - Evidencia: el tooltip solo dice «Cambiar al diseño Foco» (`7a/02-hover-foco.png`); la región `aria-live` anuncia ese mismo texto y no «Diseño Foco activo»; la barra de estado sigue diciendo «Cambiar al diseño Foco» ya en Foco, y lo mismo al volver (`7a/28-clasico-vuelta.png`). No hay presentación la primera vez (7A, 7B). En español dice «diseño», que se confunde con el diseño del modelo (7B). Clave `foco.switch` usada en `FocoControls.tsx`.
  - Propuesta: una línea que describa Foco en el tooltip y un aviso descartable la primera vez; anunciar el estado resultante; corregir la barra de estado; revisar «diseño» frente a «disposición».

- **F-02 No hay comando ni atajo para cambiar de disposición** · 7 Activar, Teclado · 7A, 7B · chico · Codex
  - Pasos: Ctrl+K › «foco», «diseño», «disposición», «Clásico».
  - Evidencia: «No se encontraron comandos coincidentes» (`7a/35-paleta-diseno.png`, `7b/02-paleta-foco.png`). Los atajos de Foco (N, Mayús+N, O, F3) no están en la paleta (7B); 7A no pudo verificar si están en el modal de Atajos.
  - Propuesta: comandos «Cambiar a Foco / a Clásico» con atajo visible en el tooltip, y una sección «Foco» arriba en Atajos.

- **F-03 Sin guía pública de Foco** · 7 Activar · 7A, 7B · mediano · Codex (carril de interfaz)
  - Evidencia: grep de «Foco» en `docs/guia/` sin resultados sobre la disposición.
  - Propuesta: guía con capturas generadas desde la app.

- **F-04 Selector Edición / Armado / Placas: vocabulario distinto y estado desfasado** · 7 Recorrido, Paneles, Volver · 7A, 7B · mediano · Codex
  - Pasos: entrar en Foco; dividir; mirar el selector y sus tooltips.
  - Evidencia: el selector dice «Edición / Armado / Placas», sus tooltips «Libre: …» e «Imprimir: …», y Clásico «Imprimir / Armado / Libre» (7A, `7a/28-clasico-vuelta.png`). Tras dividir marca «Placas» mientras el aviso dice «Armado: usa «Preparar para imprimir»» (7A, `7a/20-dividiendo-t.png`). Al entrar en Foco queda marcado «Placas» aunque en Clásico estaba la edición libre (7B, `7b/03-foco-vacio-1440.png`). Claves `foco.edit` y `foco.plates` en `FocoControls.tsx`.
  - Propuesta: un solo vocabulario en etiquetas, tooltips y las dos disposiciones; sincronizar con el estado real; recordar el espacio de cada disposición.

- **F-05 Riel, Insertar y Acciones solo con icono aunque «Rótulos» esté activo** · 7 Paneles · 7A, 7B · chico · Codex
  - Pasos: entrar en Foco con Rótulos activo.
  - Evidencia: el riel muestra 9 herramientas solo con icono, e Insertar y Acciones sin texto; en Clásico tienen rótulo (7B, `7b/03-foco-vacio-1440.png`; 7A). `foco.css` oculta `.kura-tool-rail-label` salvo con `data-foco-labels`, que es un ajuste propio de Foco distinto de «Rótulos».
  - Propuesta: respetar «Rótulos» en Foco, o mostrar el rótulo al pasar el cursor o el foco.

- **F-06 Iconos de Mover y Escalar distintos entre el riel y la tarjeta de pieza** · 7 Paneles · 7A · chico · Codex
  - Evidencia: riel «Mover (M)» con 4 flechas y «Escalar (S)» con ejes ∟; en la tarjeta, «Mover» usa los ejes ∟ y «Escalar» una caja con flecha (`7a/05-importado-1440.png`, `7a/14-escalar-panel.png`). Tarjeta en `FocoDock.tsx`.
  - Propuesta: un icono por herramienta en toda la app.

- **F-07 «Inspector completo» se comporta como interruptor del panel derecho** · 7 Paneles · 7B · chico · Codex
  - Pasos: con Proyecto abierto, pulsar «Inspector completo».
  - Evidencia: el primer clic cerró Proyecto y el botón quedó presionado sin mostrar el inspector; hizo falta otro clic (`7b/06-inspector-completo.png`, `7b/07-piezas-O.png`). Clave `foco.inspector` en `FocoControls.tsx` y `FocoDock.tsx`.
  - Propuesta: que siempre muestre el inspector y refleje su estado real.

- **F-08 Lista de piezas: Esc no la cierra y O no lleva el foco al buscador** · 7 Teclado · 7A, 7B · chico · Codex
  - Pasos: pulsar O; luego Esc.
  - Evidencia: Esc no la cierra; O otra vez sí (7A). Con O el foco se queda en el body en vez de ir a «Buscar objeto…» (7B, `7b/35-O-1024.png`).
  - Propuesta: Esc cierra la lista y el inspector de Foco y devuelve el foco a su botón; O enfoca el buscador.

- **F-09 Esc no cierra el panel Proyecto en Foco** · 7 Teclado · 7B · chico · Codex (confirmar si el cierre lo maneja Foco)
  - Evidencia: tras Esc el foco queda en el h2 «Proyecto» y el panel sigue abierto.
  - Propuesta: Esc cierra y devuelve el foco al botón Proyecto.

- **F-10 Acento y anillo de foco en dos colores** · 7 Paneles, Teclado · 7A, 7B · chico · Codex (decisión del autor)
  - Evidencia: el acento pasa de azul a violeta al entrar en Foco (7A); en claro, los menús usan anillo azul `rgb(2,108,163)` y la barra violeta `rgb(88,54,179)` (7B). `foco.css` redefine `--accent-cyan` con `--foco-accent`.
  - Propuesta: un solo color de foco y acento, o justificarlo como tema de Foco.

- **F-11 Botón de aplicar de los paneles de operación solo con icono** · 7 Recorrido · 7B · chico · Codex
  - Pasos: Foco › Acciones › Ahuecar…
  - Evidencia: el botón de aplicar es un icono violeta con `aria-label` «Aplicar ahuecado»; «Ver interior» también es icono sin texto (`7b/11-ahuecar-panel.png`, `7b/12-ahuecar-hecho.png`). En Clásico el botón tiene texto (4A, 4B).
  - Propuesta: texto visible en el botón primario y en «Ver interior».

- **F-12 Paneles heredados con otros controles numéricos** · 7 Paneles · 7A · mediano · Codex
  - Evidencia: Dividir usa spinners nativos ▲▼ y la edición rápida campos con −/+ (`7a/16-dividir-panel.png` frente a `7a/14-escalar-panel.png`).
  - Propuesta: los mismos controles de número en Dividir, Inspector y edición rápida.

- **F-13 Insertar en un solo nivel de 18 opciones** · 7 Paneles · 7B · chico · Codex (confirmar si el menú difiere de Clásico)
  - Evidencia: primitivas, asistentes y generadores mezclados. En Clásico 2B vio secciones «Formas básicas» y «Desde archivo o generador».
  - Propuesta: secciones Formas, Texto e imagen, Asistentes, Generadores.

- **F-14 Menú «Más» con aspecto de lista de botones** · 7 Paneles · 7A, 7B · chico · Codex (el contenido es compartido con Clásico, ver G-61)
  - Evidencia: mezcla idioma, rótulos, comandos, temas, MCP e IA en botones con borde (`7a/30-mas-1024.png`); no es obvio que el tema esté ahí (7B).
  - Propuesta: estilo y semántica de menú con grupos y separadores.

- **F-15 Panel Proyecto dice «Ningún objeto seleccionado» con una pieza seleccionada** · 7 Paneles · 7B · chico · Codex (el texto vive en `src/i18n/translations.ts`; confirmar si el componente es de Foco)
  - Evidencia: `7b/05-menu-3.png`.
  - Propuesta: corregir el encabezado cuando hay selección.

- **F-16 Resultado de Reparar solo en el centro de mensajes e inspector que se abre solo** · 7 Recorrido · 7A (dudoso: 7B sí vio el aviso) · chico · Codex
  - Evidencia: el resultado solo se vio al abrir Mensajes (`7a/12-mensajes.png`); además se abrió solo el Inspector completo (`7a/10-*.png`, `7a/11-reparado*.png`). 7B vio «La malla ya era un sólido cerrado…» como aviso (`7b/20-reparado.png`).
  - Propuesta: reproducir; aviso visible siempre y no abrir el inspector sin pedirlo.

- **F-17 Tarjeta Armado encima del consejo y de la barra inferior** · 7 Recorrido · 7A · chico · Codex
  - Evidencia: tras dividir, la tarjeta tapa el consejo (`7a/20-dividiendo-t.png`).
  - Propuesta: reservar su espacio en la disposición de Foco.

- **F-18 Barra inferior a 1024 px pierde el nombre de la cama** · 7 Paneles · 7B · chico · Codex (confirmar si la barra es de Foco)
  - Evidencia: queda «Cama: (256 mm × 256 mm × 256 mm)» sin la impresora (`7b/35-O-1024.png`).
  - Propuesta: elipsis en el nombre en vez de quitarlo.

- **F-19 Al volver a Clásico se cierran paneles sin decirlo** · 7 Volver · 7A, 7B · chico · Codex
  - Evidencia: al cambiar se cierran la lista y el inspector de Foco (7A) y el panel de Dividir abierto (7B). Sin aviso del cambio de disposición (7A).
  - Propuesta: conservar cámara y paneles abiertos o decir qué se cierra; aviso breve del cambio.

- **F-20 Operación en curso al cambiar de disposición** · 7 Volver · 7B · chico · Codex (no evaluado)
  - Evidencia: 7B no pudo comprobar que una operación lanzada en Foco y aún en curso termine y quede en el historial tras cambiar a Clásico.
  - Propuesta: probarlo y, si falla, avisar al cambiar.

---

## 7. No evaluado

- **Alcance 1:** tema oscuro a 1024 px (1A no llegó al botón; `1a/33-oscuro-1024-proyecto.png` está en claro); restauración con «Recuperar» (1A; 1B sí la probó); selector nativo de guardado real (sin ventana se cancela solo); apertura de un 3MF en un laminador real (1A, 1B); varios borradores con «Elegir borrador» (1B).
- **Alcance 2:** capacidad positiva de un recipiente, modos Ángulo y Área de Medir, volumen real en STL o 3MF importados, moldes «1 pieza» y «Núcleo y cavidad» generados (2A); SVG sobre superficie en un cilindro y el cálculo de Capacidad (2B).
- **Alcance 3:** colocación con ratón en caras curvas y en modelos importados; superposición medida de piezas nuevas de un asistente; edición de medidas de un agregado antes de aplicar restas (3B).
- **Alcance 4:** Reparar con agujeros reales (4A, solo malla sana); Detectar sub-partes en figura de varias partes (4A); Ahuecado completo en mallas medianas (4A); lector de pantalla real y contraste medido (4A); tema claro a 1024 y oscuro a 1440, Espejo en Patrón, Relleno por ángulo y Objeto completo en Pintura, «Cambiar el color» de la paleta con selector nativo (4B).
- **Alcance 5:** casos con choque en Comprobar encaje (5A, 5B); aplicar y deshacer en Orientar y Ajustar (5A); división real con «Por las partes de la figura» (5A) y la estrategia entera (5B); contraste medido (5A); cortes a mano e inclinados (5A, por encargo); avance de Dividir con Cancelar (5B no lo verificó); Volver o Esc en Instrucciones (5B).
- **Alcance 6:** arrastrar para mover (6A; 6B sí lo probó); «Convertir en placas» con `llaveros.3mf` (6A); contraste medido (6A); «Acomodar» con otro nombre (6A); rendimiento real con más de 2 M de triángulos (6B); cama distinta por placa (6B).
- **Alcance 7:** contenido del modal de Atajos y texto de la paleta con «Foco» y «Clásico» (7A); selector nativo de guardado (7A); descarga del archivo exportado desde Foco (7B, falló su localizador); resultado de Ahuecar (7B); hoja de atajos con «?» (7B, sin confirmar); 1440 oscuro y 1024 claro (7B).
