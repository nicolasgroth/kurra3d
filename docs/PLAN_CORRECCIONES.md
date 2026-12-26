# Plan de correcciones (25 al 31 de diciembre de 2026)

Pedido del autor del 25-dic-2026, por la tarde: «las correcciones de errores son lo que me interesa primero matar, antes de cualquier otra cosa»; las mejoras y los aportes nuevos quedan para más adelante; y «anda documentando bien, recordando todo, anotar todo lo que tenemos».

Este documento es la cola de correcciones y su estado. El detalle de cada punto está en [ANEXO_DESPUES_DEL_24.md](ANEXO_DESPUES_DEL_24.md); las notas de cada lote, en [EVALUACIONES.md](EVALUACIONES.md); lo decidido, en [DECISIONES.md](DECISIONES.md).

## Reglas

- Solo correcciones: casos donde el programa da un resultado malo, pierde algo o no avisa. Nada de funciones nuevas.
- Un lote a la vez, cada uno en su rama desde `main`, con el lote anterior ya cerrado.
- Cada lote cierra con las suites completas, los recorridos de su área, `eval-codigo` y `eval-funcional` a ciegas. Se une a `main` solo con 85 o más en ambos; tope de 2 rondas de corrección.
- Si un lote no llega, su rama queda sin unir y anotada aquí, y sigue el siguiente que no dependa de él.
- El encargo de cada lote, con criterios numerados, lo escribe el orquestador desde el anexo antes de partirlo.
- Una versión por tanda (ver «Versiones»). El autor aprobó el 25-dic publicarlas en GitHub al cerrarlas, sin esperar su prueba (consulta 52): como versión preliminar y solo con los instaladores de Windows.
- Lo que aparezca en el camino y no sea corrección se anota en el anexo, no se hace.

## Cola

Estado: **pendiente**, **en curso**, **unido** (con su commit) o **sin unir** (con el motivo). Se actualiza al cerrar cada lote.

| N.º | Lote | Qué corrige | Estado |
|---|---|---|---|
| 0 | W2 | Volumen de partes huecas encimadas, Comprobar encaje en arista o vértice, cuentas de Reparar, holgura de roscas | **Unido** el 25-dic (`1eaab42f`), código 88 y funcional 90 |
| 1 | Y | Siete avisos equivocados: «las partes se cruzan» sin haberlo comprobado, mm³ con el proyecto en pulgadas, informe de imprimibilidad que queda viejo, motivo interno en Ajustar a la impresora, exportaciones MCP que dicen éxito sin escribir, valores de litofanía y relieve distintos a los del motor, «Crear cubo de ejemplo» sin manejo de error | **Unido** el 25-dic (`c8e28f5e`), código 93 y funcional 88 |
| 1b | Y2 | Con la app conectada, MCP pierde los avisos y el código de error de todas sus herramientas (anterior al lote Y, que lo descubrió); informe de imprimibilidad que se oculta al deshacer un cambio de cama; «Estudio libre» dice «sin límites» y mide contra 400 mm; «Error: undefined» al crear el cubo; exportar por MCP acepta contenido vacío; Ajustar a la impresora lista `split` y el comando lo rechaza | **Unido** el 25-dic (`0c0ee35b`), código 89 y funcional 87 |
| 2 | Drenaje | El orificio de drenaje corta patas, tallos o cuellos sin avisar (hoy en `main`). Rematar la rama `fix/lote-w-motor`: copa de base delgada que queda sin orificio y tarda 34 s, radio ofrecido que no sirve, columna que pierde sección sin decirlo | **Unido** el 25-dic (`057876fd`), código 88 y funcional 87 |
| 3 | Restos de los últimos lotes | «Enderezar» vuelve a acostar un OBJ ya girado a mano; OBJ con dos `mtllib` no avisa del segundo y el aviso dice que no cargó nada cuando cargó parte; tuerca chica con mucha holgura sale perforada y dice «Creado»; Reparar cuenta de más una cara duplicada invertida y sus propias tapas; la guía de Comprobar encaje dice que «Justo» es «no se tocan» | **Unido** el 26-dic (`ce177cbd`), código 90 y funcional 90 |
| 3b | Respuestas equivocadas por MCP y comandos | Con la app, `kura_transform_object` ignora `locked`, `visible` y `name` y responde éxito; un comando que no hizo nada puede responder un aviso ajeno (lo introdujo el Y2); `ungroup` con un grupo bloqueado da un motivo falso; `kura_paint_object` responde éxito sin pintar; un 3MF dañado por dentro reemplaza al archivo bueno; sin la app varios rechazos no traen código; exportar con un negativo sin aplicar entrega la pieza sin el hueco y no avisa; exportar un OBJ por MCP puede reemplazar el `.mtl` de un OBJ ajeno | **Sin unir** el 26-dic: código 89 y funcional 84 tras las dos rondas (un punto bajo el mínimo), sin bloqueos; rama `fix/lote-3b-mcp` (`2c679774`) con todo en commit. Espera al autor (consulta 58) |
| 3c | Drenaje, restos | Una rendija de unos 0,3 mm no se cuenta como paso cerrado y el aviso dice 60 mm³ sin vaciar cuando son unos 36 800 (copa girada 25°); con varios huecos un aviso puede salir sin radio aunque haya uno que sirve; el texto habla de una pata cuando lo que pierde sección es el piso; astillas sueltas que deja la perforación | **En curso** desde el 26-dic, 04:15 |
| 3d | Roscas, restos | Comprobar enroscado responde que enrosca con piezas modificadas (agujero ya restado, tuerca escalada, macho y hembra invertidos, o a 60 mm una de otra); al crear una pareja que no agarra salen dos mensajes; con pasos de 0,25 mm o menos la holgura por defecto deja la rosca casi sin agarre y la app avisa contra su propio valor | Pendiente |
| 4 | Volumen y partes | Reparto de partes que da la suma o una unión errada sin aviso; inspector y `measure_object` con números distintos en una malla abierta; modelo al revés que se cruza sin nota; huecos unidos sin contar en el tope; Separar cuerpos sin aviso cuando el reparto quedó sin decidir; región de Segmentación con caras invertidas que da una cifra errada sin aviso | Pendiente |
| 5 | 3MF | Exportar «Selección» con una bandeja corrida deja piezas fuera de la cama; no avisa al exportar algo fuera de su cama; pieza vinculada que se descuadra al centrar; `plateCount` dice 1 con 2 placas; el archivo pesa 27,6 MB contra 1,1 MB porque repite mallas | Pendiente |
| 6 | Dividir: uniones | Cara de unión recortada con una caja cuando el contacto forma una L; planos inclinados con fragmentos fundidos sin celdas de contacto; fragmento que toca la parte absorbida y queda como pieza propia; frase de firmeza repetida; conectores que chocan en caras inclinadas | Pendiente |
| 7 | Placas | Copias de Patrón hechas en Armado que salen en su posición de Armado al imprimir; copia que no cabe y queda fuera sin aviso; «Distribuir» no dice cuántas piezas quedaron sin ubicar; un `.kura` con una nota de más de 500 caracteres se rechaza entero; nombres de placa recortados partiendo caracteres | Pendiente |
| 8 | Simplificar | La desviación informada sale hasta 1,5 veces menor que la real (diseño aprobado el 16-dic) | Pendiente |
| 9 | Silueta y Cortador | Texto fino 20 % más grueso por el corte de alfa; marco con centro transparente que da «No se detectó ninguna figura»; sombras difusas que entran en la figura; cortador de un ícono redondeado con 4 aristas abiertas | Pendiente |
| 10 | Cancelar y avance | Corte por plano pesado que traba la página y «Sí, cancelar» que no responde; exportación por comando que pisa el estado de la de la interfaz; un análisis nuevo tapa al anterior, que sigue corriendo sin Cancelar; Abrir sin botón de cancelar al armar la escena | Pendiente |
| 11 | Deshacer | Cada «Deshacer» atado al paso que registró su operación; Recalcular como un solo paso; Mensajes vaciados antes de reparar que no vuelven al deshacer (lo que pidieron los evaluadores del lote M, unido por excepción con 80 y 72) | Pendiente |
| 12 | Menores de interfaz que son fallas | Submenú que se reabre solo tras Escape; marcas de copia mezcladas al cambiar de idioma; «Enderezar» visible fuera de Imprimir; colocación de piezas creadas por comando o más grandes que la cama; la prueba `rediseno-panel-contexto` pide los nombres de la barra de vista solo cuando caben (consulta 55, opción A) | Pendiente |

El orden va de lo que da un resultado malo en la pieza (drenaje, volumen, 3MF, uniones) a lo que molesta al usar. Puede cambiar si un lote descubre algo más grave; el cambio se anota aquí.

## Lo que no entra en esta cola

- **Mejoras a lo que existe** (velocidad, vistas previas que faltan, importar GLB, indicador común de procesos, código repetido) y **aportes nuevos** (grupos 2 a 12 y extensiones del anexo): después, por decisión del autor.
- **Lo que es de Codex:** las fallas de Foco (Esc dentro de un grupo, foco que se pierde, F8 en campos numéricos). Codex vuelve el 26-dic a las 20:00; se le avisa por el buzón.
- **Recorridos que fallan a veces** sin que falle el producto (`qa23`, `qa24-iman`, `qa29`): se arreglan solo cuando estorban a un lote de esta cola.
- **Carril de interfaz** (teclado, lectores de pantalla, guías con capturas): se abre cuando el autor lo indique.

## Lo que necesita al autor

- Abrir un 3MF exportado en su laminador (lote 5): nadie lo ha abierto en un programa real.

## Versiones

Se publican al cerrarlas como versión preliminar, con el procedimiento de la 0.6.0 (fila del 25-dic en `DECISIONES.md`). Cada instalador se compila con `npm run instalador`, se comprueban sus sumas y se abre el programa.

| Versión | Qué trae | Estado |
|---|---|---|
| 0.6.3 | Lotes T, V y X | Compilada el 25-dic; no se publica aparte, va dentro de la 0.6.4 |
| 0.6.4 | W2, Y, Y2 y Drenaje | **Publicada** el 26-dic a las 00:10 como versión preliminar, solo con los dos instaladores de Windows: [v0.6.4](https://github.com/nicolasgroth/kurra3d/releases/tag/v0.6.4) |
| 0.6.5 | Lotes 3, 3b, 3c, 3d y 4 a 7 | Pendiente |
| 0.6.6 | Lotes 8 a 12 | Pendiente |

## Avance

- **25-dic, 15:57.** Plan escrito. W2 listo sin commit. Nada más en curso.
- **25-dic, 16:31.** W2 unido a `main` (`1eaab42f`) después de que el autor lo confirmó en la sesión del lote; 46 archivos, ninguno del drenaje; sin cambio de versión ni etiquetas. Lote U: limpieza hecha y sesión archivada. Parte el lote Y.
- **25-dic, 17:32.** Lote Y unido (`c8e28f5e`): entraron los siete puntos, código 93 y funcional 88, de 16:32 a 17:30; suites 7 311 y 405 de MCP en verde. Descubrió que MCP con la app conectada pierde avisos y códigos de error: se agrega el lote Y2 antes del drenaje, con los restos del lote Y que son fallas. CI de la unión del W2 en verde.
- **25-dic, 19:02.** Lote Y2 unido (`0c0ee35b`): entraron los seis puntos, código 89 y funcional 87 tras una ronda de corrección (la primera vuelta dio 90 y 84); suites 7 325 y 425 de MCP en verde; 49 archivos, nada de Foco ni del drenaje; versión sigue en 0.6.3, sin etiquetas. CI de la unión del lote Y en verde; el del Y2 corriendo al anotar. Dejó anotadas respuestas equivocadas por MCP que ya existían (la más importante: `kura_transform_object` ignora `locked`, `visible` y `name`): se agregan como lote 3b. Parte el lote Drenaje (`.eval-tmp/encargos/lote-drenaje.md`, rama `fix/lote-drenaje`), con tope de 4 h.
- **25-dic, 23:32.** Lote Drenaje unido (`057876fd`): entraron los siete puntos, código 88 y funcional 87 tras las dos rondas de corrección (82 y 79 al inicio); suites 7 440 y 428 de MCP en verde; 36 archivos, nada de volumen, encaje, Reparar, roscas ni Foco; copa y trofeos de base delgada quedan con su orificio y más rápido que en `main`. CI del lote Y2 en verde. Limpieza: borradas la copia `lote-w` y la rama `fix/lote-w-motor` (`199df0e0`), reemplazadas por W2 y Drenaje. Versión 0.6.4 en los archivos (`d1071d52`), sin etiqueta; instalador: Compilada el 25-dic a las 23:31, abre, sin publicar. Restos del drenaje que son fallas: lote 3c. Parte el lote 3 (`.eval-tmp/encargos/lote-3.md`, rama `fix/lote-3-restos`), tope 3 h 30 min.
- **25-dic, 23:55.** El autor respondió las consultas 52 (publicar al cerrar), 55 (solo iconos a 1280 px) y 57 (nombre: después de las correcciones), pidió una conversación nueva del orquestador y seguir toda la noche; vuelve entre las 10 y las 11. Etiqueta `v0.6.4` subida; publicación en curso. Lote 3 corriendo (tope 03:05).
- **26-dic, 00:11.** Versión 0.6.4 publicada en GitHub como preliminar (etiqueta `v0.6.4` en `d1071d52`): `release.yml` compiló Windows y Linux y dejó un borrador (macOS cancelado: GitHub no le asignó máquina, igual que con la 0.6.0); se quitaron sus cinco archivos y se subieron los dos instaladores de Windows de `instaladores/`, con el mismo tamaño y SHA-256 que `SHA256SUMS.txt`; notas con los cambios de la 0.6.1 a la 0.6.4; publicar no disparó otra corrida. La conversación nueva del orquestador (`local_7e3c91a5-874e-4a14-a2ee-a39f91565c16`) lleva la cola desde aquí.
- **26-dic, 01:05.** Lote 3 unido (`ce177cbd`): entraron los cinco puntos, código 90 y funcional 90 tras una ronda de corrección (90 y 87 al inicio), de 23:32 a 00:55; suites 7 490 y 429 de MCP en verde; 55 archivos, nada de Foco ni del drenaje; versión sigue en 0.6.4, sin etiquetas nuevas; copia y rama borradas, puerto 5189 libre. Una rosca con demasiada holgura ahora se crea con aviso (`THREAD_LOW_GRIP`, bajo un tercio del agarre). Después de la reevaluación se corrigió una frase de la guía de Comprobar encaje, sin volver a evaluar. CI de la unión corriendo al anotar. Lo que dejó y es falla: Comprobar enroscado con piezas modificadas, los dos mensajes de la pareja y la holgura por defecto en pasos finos pasan a un lote nuevo, **3d**; el `.mtl` ajeno que puede reemplazar `kura_export_obj` entra en el 3b. La app rechazó abrir una sesión de lote de reserva para la conversación nueva (modo automático); no se reintentó y la cola sigue en la sesión de lote que ya existe. Parte el lote 3b (`.eval-tmp/encargos/lote-3b.md`, rama `fix/lote-3b-mcp`), tope 3 h 30 min. Encargo del 3c ya escrito (`.eval-tmp/encargos/lote-3c.md`). Cuota semanal a la 01:00: 18 % (la noche partió en 18 %; tope de la noche, 27 %).
- **26-dic, 04:15.** Lote 3b **sin unir**: código 89 y funcional 84 tras las dos rondas de corrección (90 y 77 al inicio, 89 y 80 tras la primera), sin bloqueos, de 01:00 a 04:02; un punto bajo el mínimo. Rama `fix/lote-3b-mcp` en `2c679774`, sin subir, con sus registros adentro; copia `.claude/worktrees/lote-3b` en su lugar; 114 archivos, nada de Foco; suites 7 523 y 674 de MCP en verde según la sesión. Lo que bajó la nota es la igualdad con la app y sin ella (70): `kura_plane_cut` sin la app cambia la pieza de lugar o deja la mitad de arriba flotando (ya pasa en `main`), y un agujero roscado con `targetId` sin la app queda a otra altura en una pieza escalada o inclinada (es del lote). Verificado contra el repositorio: `main` sigue en `61758feb`, versión 0.6.4, etiquetas solo `v0.6.0` y `v0.6.4`, puerto 5189 libre. Una tercera ronda la decide el autor: consulta 58. CI y CodeQL de la unión del lote 3 (`ce177cbd`) en verde. El autor escribió a la 01:02 que la cuota semanal no detenga la cola (ver `DECISIONES.md`). Parte el lote 3c (`.eval-tmp/encargos/lote-3c.md`, rama `fix/lote-3c-drenaje`), tope 3 h 30 min; no depende del 3b. Encargos del 3d y del 4 ya escritos. Cuota semanal a las 04:05: 21 %.
