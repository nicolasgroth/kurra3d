# Tablero de Kurra Studio

**Actualizado el 26 de diciembre de 2026.** Muestra qué funciona hoy, qué le falta a cada función y qué viene. El historial de lotes, pruebas y evaluaciones está en otros archivos (ver el final).

## En corto

- **Hasta el 24 de diciembre:** ocho lotes, en [PLAN_CIERRE_24_DIC.md](PLAN_CIERRE_24_DIC.md). Ahí se anota la etapa de cada uno.
- **Después:** doce grupos, las extensiones y los deseables, en [ANEXO_DESPUES_DEL_24.md](ANEXO_DESPUES_DEL_24.md).
- **Lotes cerrados hasta el 14 de diciembre:** [historico/TABLERO_EN_CORTO_HASTA_2026-12-14.md](historico/TABLERO_EN_CORTO_HASTA_2026-12-14.md).
- **Foco (lote 6):** segunda vuelta el 19-dic sobre `codex/foco-08` `b9f8e04d`, en una rama local y sin unir: código 85 (antes 80), funcional 91 (antes 90), sin bloqueos. De las 12 correcciones pedidas hay 6 hechas, 4 a medias y 2 sin hacer; lo principal que queda está en los modelos recientes. **Tercera vuelta el 20-dic** sobre `74db1ff5` y `main` `5ef93c5b`, también sin unir: código 85, funcional 91, sin bloqueos; 7 de las 12 correcciones hechas, 3 a medias y 2 sin hacer; los dos fallos de modelos recientes están corregidos y nada de Clásico se rompe con Foco unido. Espera la decisión del autor del 20-dic. Detalle en [EVALUACIONES.md](EVALUACIONES.md). **Unido a `main` el 20-dic como opción** (decisión del autor: «Sí, como opción»; Clásico por defecto): sobre la unión pasan 6 286 pruebas del frontend, 366 del MCP, la compilación y 116 recorridos de Foco y de teclado. Guía hecha; falta el recorrido en el ejecutable de Windows; las correcciones que siguen las hace Codex en una rama nueva desde `main`. **Foco 18 unida el 21-dic** (`5930b2eb`): con Recientes desactivado, importar en escritorio ya no copia el modelo antes del Worker; código 86, funcional 90, sin bloqueos. Falta el recorrido en el ejecutable de Windows. Detalle en [EVALUACIONES.md](EVALUACIONES.md). **Foco 19 a 22 (Recientes, teclado, disposición y rótulos): unidos el 23-dic** (`945a8f71`) tras la segunda evaluación sobre `3e46acd2`: código 86, funcional 90, sin bloqueos; guía y capturas de Foco al día. Queda un defecto menor de Esc dentro de un grupo, en el anexo. Primera evaluación el 23-dic sobre `97e8e345`: código 83, funcional 84, sin bloqueos; dos defectos de teclado (Proyecto caducado al pasar a Foco; Esc en el buscador dentro de un grupo). Volvió a Codex (`CLAUDE-012` y `CLAUDE-013`); no está en el instalador 0.6.0.
- **QA de Clásico (lote 7, adelantado):** hecha la noche del 18-dic, sin corregir: 29 de 45 funciones sin QA probadas, ningún bloqueo, cuatro fallos mayores (dos en Placas, uno al importar con placas, uno en Dividir). Los recorridos `e2e/qa26-*` están en `main` desde el 19-dic. Correcciones, [diseño aprobado el 19-dic](diseno/CORRECCIONES_QA_CLASICO.md): **lote A (placas e importación) cerrado y unido el 19-dic**, código 86 y funcional 92, sin bloqueos; **lote B (uniones al dividir) cerrado y unido el 19-dic**, código 87 y funcional 91, sin bloqueos. Detalle en [EVALUACIONES.md](EVALUACIONES.md).
- **QA de Clásico, segunda parte (lote 7):** hecha el 19-dic: las 16 funciones que faltaban, 14 probadas y 2 parciales (drenaje y paleta). Ningún bloqueo, tres fallos mayores (orificio de drenaje por una esquina, drenaje arriba en piezas giradas, «Excede cama» falso en otras placas) y uno menor (consejo de encaje). Recorridos `e2e/qa27-*`. **Lote E, los cuatro corregidos: cerrado y unido el 19-dic**, código 86 y funcional 92, sin bloqueos. Detalle en [EVALUACIONES.md](EVALUACIONES.md).
- **Lote G (defecto menor de Medir del QA de Clásico): cerrado y unido la noche del 19-dic**, código 86 y funcional 88, sin bloqueos, con una ronda de corrección. Criterios del orquestador, por revisar contigo. Detalle en [EVALUACIONES.md](EVALUACIONES.md).
- **QA de teclado y foco en Clásico a 1024 px (lote 7):** hecho el 20-dic, sin corregir. Ningún bloqueo ni fallo mayor; cuatro defectos menores (Escape desde un campo numérico suelta el foco en cinco paneles, Escape no cierra Simplificar desde el campo, el foco se pierde al crear el cubo de ejemplo, el separador del inspector queda tapado) y uno sin confirmar en Historial. Recorridos `e2e/qa28-*` en `main`. Las correcciones esperan el diseño que apruebe el autor. Detalle en [EVALUACIONES.md](EVALUACIONES.md). **Lote H de corrección aprobado por el autor el 20-dic** (más los valores iniciales del Cortador desde imagen y de Simplificar); **lote I de motor** (OBJ con Z arriba, clavija cuadrada, porcentaje de la segmentación) con sus decisiones tomadas el mismo día. Criterios en `docs/diseno/CORRECCIONES_QA_CLASICO.md`. **Lote H cerrado y unido el 20-dic**, código 86 y funcional 93 (82 en la ronda 1), sin bloqueos: Escape de dos tiempos en los campos de los paneles, cubo de ejemplo con Enter, separador libre a 1024 px, Historial, Cortador desde imagen con 2 + 12 mm y Simplificar «Por tolerancia» en 0,05 mm. Detalle en [EVALUACIONES.md](EVALUACIONES.md). **Lote I cerrado y unido el 20-dic**, código 85 y funcional 88 en la ronda 2 (86 y 92 en la ronda 1), sin bloqueos: el OBJ sale con Z arriba y vuelve a abrirse igual, la clavija cuadrada deja la holgura pedida y el porcentaje de la segmentación va por volumen o por área. Detalle en [EVALUACIONES.md](EVALUACIONES.md).
- **Evaluación global de usabilidad (lote 7): hecha la noche del 21-dic**, sin corregir, sobre `main` `3a343697`. Siete alcances, dos evaluadores a ciegas en cada uno. Ningún bloqueo duro confirmado, pero hay casi bloqueos por medir en un navegador con ventana: Ahuecar en mallas medianas no terminó en más de 2 minutos, y Detectar sub-partes y Dividir tardan minutos con poca señal de avance. Globales por alcance (A / B): importar y proyecto 82 / 84, formas 76 / 77, roscas y agregados 82 / 81, malla y color 77 / 74, dividir y preparar 73 / 74, placas e interfaz 81 / 81, Foco 83 / 74. **Correcciones por aprobar** en [diseno/CORRECCIONES_EVAL_GLOBAL.md](diseno/CORRECCIONES_EVAL_GLOBAL.md) (propuesta; lo de Foco va aparte para Codex). Detalle en [EVALUACIONES.md](EVALUACIONES.md).
- **Lotes J y M de usabilidad: unidos juntos el 22-dic por excepción del autor** («Sí, únelos»), los dos bajo el mínimo de 85 y sin bloqueos duros del lote. **Lote J** (cuadro de avance y Cancelar en toda operación larga): código 82, funcional 74, tres rondas. **Lote M** (avisos, contraste, textos parejos y F-02 de Foco): código 80, funcional 72, dos rondas. Suites en verde sobre la unión y recorridos en navegador completos, con dos fallas que ya estaban en `main`. Lo que pidieron los evaluadores y no se corrigió está en el [anexo](ANEXO_DESPUES_DEL_24.md). **Guía hecha** en el lote 8. Hasta entonces `docs/guia/` usaba nombres viejos (cortar y ahuecar, colgar en el muro, generadores, objetos de referencia, índice) y sus capturas. Detalle en [EVALUACIONES.md](EVALUACIONES.md).
- **Lote K de usabilidad (foco del teclado en diálogos y paneles): cerrado y unido el 23-dic**. Código 86 y funcional 93, sin bloqueos, con una tercera ronda autorizada por el autor. Lo que quedó fuera, en el [anexo](ANEXO_DESPUES_DEL_24.md). Detalle en [EVALUACIONES.md](EVALUACIONES.md).
- **Lote L (motor chico): cerrado y unido el 23-dic**, código 87 y funcional 92, sin bloqueos, con dos rondas de corrección: PNG transparente en Silueta y Cortador, piezas nuevas en un lugar libre y a la vista, la resta dice a qué afecta por la forma real, Detectar sub-partes sin recalcular y aviso antes de perder los parámetros en toda operación que los quita. Decisiones tomadas sin el autor en [DECISIONES.md](DECISIONES.md); lo que quedó fuera, en el [anexo](ANEXO_DESPUES_DEL_24.md). Detalle en [EVALUACIONES.md](EVALUACIONES.md).
- **Lote N (Corte por plano con modelos pesados): cerrado y unido el 23-dic**, código 88 y funcional 90, sin bloqueos: el panel dice por qué no puede cortar y ofrece reparar, la comprobación de conectores ya no traba la interfaz y se puede cancelar. Lo que quedó fuera, en el [anexo](ANEXO_DESPUES_DEL_24.md). Detalle en [EVALUACIONES.md](EVALUACIONES.md).
- **Lote O (siete defectos chicos): cerrado y unido el 23-dic**, código 86 y funcional 88, sin bloqueos: la vista de corte que abre Ahuecar se puede girar, mover e invertir; hasta 8 conectores en el Corte por plano, con las zonas que quedan sin conector dichas antes y después; avisos al restar con el nombre del botón; el aviso de reparar se va al reparar; y Rust compila en release sin parámetros extra. Lo que quedó fuera, en el [anexo](ANEXO_DESPUES_DEL_24.md). Detalle en [EVALUACIONES.md](EVALUACIONES.md).
- **Lote P (ocho detalles chicos): cerrado y unido el 23-dic**, código 88 y funcional 87, sin bloqueos: el consejo de Cortar nombra «Vista de corte»; Patrón dice por qué no se puede aplicar; no se ofrece «Aplicar 0 restas»; deshacer una reparación devuelve el motivo a su panel; el corte dice cuántas zonas quedan lisas por la cantidad; la cámara vuelve al salir de la vista que abre Ahuecar; y las capturas de las guías muestran la 0.6. Lo que quedó fuera, en el [anexo](ANEXO_DESPUES_DEL_24.md). Detalle en [EVALUACIONES.md](EVALUACIONES.md).
- **Lote Q (verificación de `main` antes de la entrega): cerrado el 24-dic.** `npm test`, MCP, build y `cargo check` en verde. En rendimiento, 3 pruebas superan su tope dentro de la suite y las 3 lo cumplen a solas; `simplifyMeshopt` no alcanzó a terminar. Corrieron los 237 archivos de recorridos de navegador, sin bloqueos. Un defecto menor nuevo (agregado con la pieza elegida bloqueada), en el [anexo](ANEXO_DESPUES_DEL_24.md); las dos fallas que estaban sin aclarar eran de la prueba. Detalle en [EVALUACIONES.md](EVALUACIONES.md).
- **Cola del 24-dic (aprobada por el autor en general, lista elegida por el orquestador): lote S cerrado; lote U cerrado y unido (`049332eb`); lote T cerrado y unido (`b6cdf9c4`), fuera del instalador 0.6.2; lote W sin unir tras sus 2 rondas (código 83, funcional 80), y tampoco tras la tercera y última del 25-dic (código 87, funcional 84); lote V (recorridos intermitentes) cerrado y unido el 25-dic**, uno a la vez. **Instalador 0.6.2** compilado a las 16:34 y en `instaladores/`, sin publicar (consulta 52); el 0.6.1 quedó en `instaladores/anterior-0.6.1/`. **Limpieza del lote U pendiente:** un control de seguridad rechazó el comando que borraba su copia, su rama y su carpeta temporal; espera la respuesta del autor en la sesión del lote. **Lote T:** elegir el eje hacia arriba al exportar OBJ. **Lote U:** ocho detalles chicos y versión 0.6.2. **Lote V:** recorridos de navegador intermitentes, sin tocar el producto. **Versión 0.6.0 publicada en GitHub el 24-dic a las 9:24** como versión preliminar, etiqueta `v0.6.0` sobre `25a0b0ce`, solo con los dos instaladores de Windows probados por el autor (https://github.com/nicolasgroth/kurra3d/releases/tag/v0.6.0); Linux y macOS, pospuestos para 2027 por el autor. **Cola del 25-dic hasta las 11:00 (pedida por el autor a las 3:00, lista elegida por el orquestador):** tercera ronda del W (cerrada sin unir a las 5:13) → lote X (defectos que mostraron los recorridos y versión 0.6.3; cerrado y unido a las 9:08, `ab5e0fa8`) → lote Y (avisos equivocados del motor, reserva): **no partió**, porque el X cerró después de las 7:30; su encargo queda en `.eval-tmp/encargos/lote-y.md` → **instalador 0.6.3 compilado a las 9:14 y en `instaladores/`, sin publicar** (consulta 52); el 0.6.2 quedó en `instaladores/anterior-0.6.2/`.
- **Lote X (defectos que mostraron los recorridos y versión 0.6.3): cerrado y unido el 25-dic**, código 88 y funcional 93, sin bloqueos: «Enderezar» un OBJ que llega acostado; aviso cuando falta su `.mtl`; Repartir en placas y Corte por plano completos con teclado a 1024 px; el foco vuelve al cerrar un aviso con el equipo lento; deshacer Ahuecar cierra la vista de interior; y seis recorridos que se omitían vuelven a correr. **Instalador 0.6.3 compilado** el 25-dic a las 9:14, en `instaladores/`, sin publicar: falta decidir si se publica (consulta 52). Lo que quedó fuera, en el [anexo](ANEXO_DESPUES_DEL_24.md). Detalle en [EVALUACIONES.md](EVALUACIONES.md).
- **Lote V (recorridos de navegador intermitentes): cerrado y unido el 25-dic**, solo pruebas, sin evaluadores. Tres causas comunes, todas de las pruebas: el enlace con el visor, la pantalla de carga y la cámara en movimiento; un ayudante nuevo (`e2e/visor-helpers.ts`) las resuelve. Los 27 intermitentes del lote Q y los sumados después pasan al repetirlos. Corrieron los 240 archivos de recorridos: 1 452 verdes y 4 fallas (tres ya anotadas y una corregida). `simplifyMeshopt` no se cuelga: tarda unos 75 min. Falta tu respuesta sobre los nombres de la barra de vista a 1280 px (consulta 55). Detalle en [EVALUACIONES.md](EVALUACIONES.md).
- **Lote W2 (cuatro defectos del motor, sin el drenaje): cerrado y unido el 25-dic**, código 88 y funcional 90, sin bloqueos: el volumen de partes huecas encimadas es el real, en Medir, el inspector, Dividir y el corte por zonas; Comprobar encaje no llama «Justo» a dos piezas que solo se tocan en una arista o un punto; Reparar cuenta solo las caras que traía el archivo; y el diálogo de roscas acepta la misma holgura máxima que los comandos. **No está en el instalador 0.6.3.** Guías de texto al día. Lo que quedó fuera, en el [anexo](ANEXO_DESPUES_DEL_24.md): lo principal es que una rosca chica con mucha holgura sale inservible sin aviso. Detalle en [EVALUACIONES.md](EVALUACIONES.md).
- **Lote Y (avisos equivocados del motor, segunda tanda): cerrado y unido el 25-dic**, código 93 y funcional 88, sin bloqueos: el volumen aproximado dice el motivo cierto; el aviso de partes que se cruzan sale en la unidad elegida; el informe de imprimibilidad nombra su cama y avisa si cambia; Ajustar a la impresora por comando y MCP nombra las alternativas como la app; exportar por MCP sin contenido es un error; Imagen a 3D toma sus valores de una sola fuente; y «Crear cubo de ejemplo» avisa si falla. **No está en el instalador 0.6.3.** Guías de texto al día; la captura del informe queda como guía pendiente. Lo que quedó fuera, en el [anexo](ANEXO_DESPUES_DEL_24.md). Detalle en [EVALUACIONES.md](EVALUACIONES.md).
- **Lote Y2 (avisos que no llegaban por MCP, y restos del lote Y): cerrado y unido el 25-dic**, código 89 y funcional 87, sin bloqueos, con una ronda de corrección: con la app abierta, los avisos, el código y el motivo de un error llegan al asistente; el informe de imprimibilidad ya no desaparece al deshacer una cama o agregar una placa; «Estudio 3D Libre» no mide contra 400 mm; un error sin motivo se lee en los 6 idiomas; exportar por MCP no reemplaza un archivo bueno por uno vacío o cortado; pedir `split` en Ajustar a la impresora dice con qué herramienta se hace. **No está en el instalador 0.6.3.** Lo que quedó fuera, en el [anexo](ANEXO_DESPUES_DEL_24.md). Detalle en [EVALUACIONES.md](EVALUACIONES.md).
- **Lote Drenaje (orificio de drenaje de Ahuecar): cerrado y unido el 25-dic**, código 88 y funcional 87, sin bloqueos, con dos rondas de corrección. Trae lo que quedó en `fix/lote-w-motor` (lote W) y lo remata: no corta patas, columnas, tallos ni cuellos; las bases delgadas bajo un tallo quedan con su orificio; el radio que ofrece está comprobado; y todo hueco o zona que no se vacía se avisa en el panel, los comandos y MCP. **No está en el instalador 0.6.3.** Guía de texto al día, sin capturas nuevas. Lo que quedó fuera, en el [anexo](ANEXO_DESPUES_DEL_24.md). Detalle en [EVALUACIONES.md](EVALUACIONES.md).
- **Lote 3 de correcciones (restos de los lotes X y W2): cerrado y unido el 26-dic**, código 90 y funcional 90, sin bloqueos, con una ronda de corrección: «Enderezar» no toca lo que ya se giró a mano; el aviso de materiales de un OBJ dice cuál `.mtl` falta y si se perdió todo o una parte; las roscas con demasiada holgura avisan y la pareja ya no dice que enrosca; las cuentas de Reparar dicen lo que son; y la guía de Comprobar encaje explica qué es «Justo». **No está en el instalador 0.6.4.** Guías de texto al día, sin capturas nuevas. Lo que quedó fuera, en el [anexo](ANEXO_DESPUES_DEL_24.md). Detalle en [EVALUACIONES.md](EVALUACIONES.md).
- **Lote 3b (respuestas equivocadas por MCP y comandos): cerrado y unido el 26-dic**, código 90 y funcional 87, sin bloqueos, en una tercera ronda acotada que aprobó el autor: `kura_transform_object` cumple todo lo que declara; un argumento desconocido se rechaza; el motivo de un error es el suyo; un archivo dañado no reemplaza al bueno; exportar con un negativo sin aplicar lo avisa; y sin la app, el corte por plano y el agujero roscado dejan las piezas donde las deja la app. Queda para después, ya en `main`: el espejo por comando con `ids` puede reflejar la pieza seleccionada en vez de la pedida. Detalle en [EVALUACIONES.md](EVALUACIONES.md) y en el [anexo](ANEXO_DESPUES_DEL_24.md).
- **Lote 3c (restos del orificio de drenaje): cerrado y unido el 26-dic**, código 86 y funcional 88, sin bloqueos, con las dos rondas de corrección: lo que queda detrás de un paso de menos de 0,8 mm se avisa con su volumen (una copa inclinada decía 70 mm³ y quedaban unos 36.700); un hueco con arreglo ofrece su radio aunque otro no lo tenga (queda una forma conocida en que no lo encuentra); si el orificio se lleva el piso, el aviso lo dice; y no quedan astillas sueltas. **No está en el instalador 0.6.4.** Guía de texto al día, sin capturas nuevas. Lo que quedó fuera, en el [anexo](ANEXO_DESPUES_DEL_24.md); lo principal es que con el orificio «más arriba» no se nombra lo que queda sobre él detrás de un paso angosto, igual que en el código anterior. Detalle en [EVALUACIONES.md](EVALUACIONES.md).
- **Lote 3d (roscas, restos que son fallas): SIN UNIR, 26-dic**, código 80 y funcional 76, sin bloqueos, con las dos rondas de corrección usadas. Rama `fix/lote-3d-roscas`, todo en commit. Funcionan el aviso único de la pareja que no agarra, la holgura en pasos finos y el aviso en recetas. Lo que bajó la nota está en Comprobar enroscado: una tolerancia agregada en la última ronda tapa choques reales en placas anchas con rosca chica, una tuerca junto a una pared sale «Enrosca» aunque no pueda girar, y un perno dentro de una caja sale «invertido». Falta decidir si se corrige eso o si se unen aparte los otros tres puntos. Detalle en [EVALUACIONES.md](EVALUACIONES.md) y en el [anexo](ANEXO_DESPUES_DEL_24.md).
- **Lote T (eje hacia arriba al exportar OBJ): cerrado y unido el 24-dic**, código 89 y funcional 87, sin bloqueos: al exportar OBJ se elige Z (laminadores, por defecto) o Y (modelado y animación); se puede exportar OBJ por comando y por MCP (`kura_export_obj`); y al importar un OBJ que no dice su eje, el resumen dice cómo enderezarlo. **No está en el instalador 0.6.2.** Guías de texto al día; la captura de la opción queda como guía pendiente. Lo que quedó fuera, en el [anexo](ANEXO_DESPUES_DEL_24.md). Detalle en [EVALUACIONES.md](EVALUACIONES.md).
- **Lote U (ocho detalles y versión 0.6.2): cerrado y unido el 24-dic**, código 89 y funcional 92, sin bloqueos: los máximos del Corte por plano siguen a los valores escritos y no hacen esperar para cortar; un doble clic no cierra el cuadro que abre; Suavizar y Dividir preguntan solo si la pieza va a cambiar, y una vez; el menú del clic derecho no sale al desplazar la vista; la tecla C, «Ver interior» e Imagen a 3D, corregidos. **Instalador 0.6.2 compilado** el 24-dic a las 16:34, en `instaladores/`, sin publicar: falta decidir si se publica (consulta 52). Lo que quedó fuera, en el [anexo](ANEXO_DESPUES_DEL_24.md). Detalle en [EVALUACIONES.md](EVALUACIONES.md).
- **Lote S (defectos reales y versión 0.6.1): cerrado y unido el 24-dic**, código 86 y funcional 92, sin bloqueos: cada medida del Corte por plano se completa por separado; un agregado no se crea en otra pieza si la elegida está bloqueada; no se vuelve a ofrecer una reparación que no pudo cerrar la malla; nombres únicos en Espejo y Patrón; motivos del motor traducidos; y el aviso «Creado: …» deja pasar el clic al visor. El número 0.6.1 está en los archivos; **falta compilar el instalador** (`npm run instalador`) y decidir si se publica (consulta 52). Lo que quedó fuera, en el [anexo](ANEXO_DESPUES_DEL_24.md). Detalle en [EVALUACIONES.md](EVALUACIONES.md).
- **Lote R (ocho detalles chicos): cerrado y unido el 24-dic**, código 85 y funcional 91, sin bloqueos: «Reparar malla» también al cortar sin conectores; el aviso de reparar vuelve al deshacer; el Corte por plano dice si la malla no se pudo cerrar; una sola comprobación al escribir una medida (busto: de 7,9 a 6,6 s); el conector recomendado no pasa del máximo mostrado; un solo aviso para las partes sueltas al dividir; copias con nombre propio; y el aviso de textura con el nombre de la lista. **No está en el instalador 0.6.0**. Lo que quedó fuera, en el [anexo](ANEXO_DESPUES_DEL_24.md). Detalle en [EVALUACIONES.md](EVALUACIONES.md).
- **Lote 8 (entrega): cerrado y unido el 23-dic**: guías y capturas al día, seis guías nuevas (Clásico y Foco, Avance y Cancelar, Revisar si se puede imprimir, Vista de corte, Texto, textura y piezas, y Módulos), README, notas de versión e instalador de Windows. No quedan guías pendientes de lo que está en `main`. **Versión 0.6.0 por decisión del autor (23-dic);** el instalador 0.6.0 se compiló a las 12:56 y espera la prueba del autor; no está firmado ni publicado. Detalle en [EVALUACIONES.md](EVALUACIONES.md).

## Funciona hoy

Lo que ya puede usar cualquiera. Las guías con capturas están en `guia/`.

### Importar y exportar

- **Importar** STL, 3MF, OBJ y PLY, uno o varios, con diálogo o arrastrando. Los 3MF de slicers conservan grupos, colores y posiciones. Con modelos grandes la app se detiene menos al importar (lote 3, 17-dic: código 88, funcional 87; 0,27 s con 2 millones de triángulos, antes 0,49 s). [Importar y reparar](guia/importar-y-reparar.md)
- **Ida y vuelta por 3MF:** al exportar y volver a abrir, piezas, grupos, colores y posiciones quedan iguales.
- **Aviso de unidades dudosas** al importar, con la escala sugerida y un solo deshacer.
- **Exportar** en 3MF, STL, OBJ con colores (con Z o Y hacia arriba), GLB y PLY, la escena completa o solo la selección. Un grupo, como un archivo o uno por objeto. [Exportar](guia/exportar.md)
- **3MF para el laminador:** en Exportar › 3MF, la sección Laminador abre el archivo con sus bandejas, nombres, filamento y colores. Probado en Elegoo Slicer y abierto en OrcaSlicer. Cada pieza sale como un objeto con sus partes, y un 3MF de varias bandejas importado y exportado sin convertir en placas deja cada bandeja en su lugar de la cama (lote 1, 17-dic: código 87, funcional 87).
- **Placas de laminador:** un 3MF de Bambu Studio u OrcaSlicer con placas se puede convertir en placas de Kurra Studio.

### Formas y asistentes

- **Primitivas** con medidas editables aunque ya estén creadas, y **texto 3D**.
- **Booleanas:** unión, resta e intersección. Los **negativos** (tecla H) se restan todos juntos con «Aplicar restas». [Sólidos negativos y restas](guia/solidos-negativos-y-restas.md)
- **Texto y SVG** en relieve, grabado o incrustado sobre cualquier superficie. [Generadores](guia/generadores.md)
- **Litofanías** planas y cilíndricas, y **cortadores** desde una imagen. [Generadores](guia/generadores.md)
- **Moldes** de una pieza, de dos mitades, caja madre y núcleo con cavidad. [Generadores](guia/generadores.md)
- **Roscas ISO M3 a M64** con paso y holgura según la norma: perno, tuerca y agujero roscado. El largo que propone el diálogo es el mismo de los comandos y MCP. [Generadores](guia/generadores.md)
- **Pareja de roscas que enrosca:** en el diálogo de roscas, perno y tuerca (o agujero y perno) de una vez, con la holgura comprobada. Evaluado el 27-nov: usabilidad 80, funcional 90 (mínimo 85). Con la pareja marcada, el largo es el del perno y sigue al diámetro (consulta 46; 18-dic: código 87, funcional 90).
- **Recipiente con tapa roscada** (Insertar › Asistentes): frasco y tapa con rosca gruesa imprimible sin soportes, holgura ajustable y aviso de si enrosca. Evaluado el 27-nov: usabilidad 80, funcional 90 (mínimo 85). [Recipiente con tapa roscada](guia/tapa-roscada.md)
- **Acople de tubería** (Insertar › Asistentes): macho y hembra para unir tubos, roscado o a presión, con el paso interior libre y aviso de si encaja. Evaluado el 27-nov: usabilidad 82, funcional 89 (mínimo 85). [Acople de tubería](guia/acople-de-tuberia.md)
- **Asistentes** (Insertar › Asistentes): caja con tapa, llavero y placa de enchufe, con formulario, vista previa en el visor y «Editar con el asistente» para reabrir una pieza. [Asistentes](guia/asistentes.md)
- **Alojamiento de imán** (Insertar): un clic sobre una cara deja el hueco para un imán redondo, cuadrado o rectangular, con holgura y preajustes propios. [Alojamiento de imán](guia/alojamiento-de-iman.md)
- **Torreta para tornillo** (Insertar): un poste con agujero para tornillo directo o inserto roscado. [Torreta para tornillo](guia/torreta-para-tornillo.md)
- **Colgar en el muro** (Insertar): ojo de cerradura para tornillos de 3 a 5 mm. [Colgar en el muro](guia/colgar-en-el-muro.md)
- **Paso de cable** (Insertar): agujero pasante redondo u ovalado para USB-C, micro-USB o cable plano. [Paso de cable](guia/paso-de-cable.md)
- **Colocar agregados sin ratón:** imán, torreta, colgar y paso de cable tienen selector de cara y un botón que los centra en ella.

### Editar la malla

- **Ahuecado** con pared uniforme y orificio de drenaje, centrado en la zona más baja del hueco y hacia la cama. [Cortar y ahuecar](guia/cortar-y-ahuecar.md)
- **Suavizar malla:** quita el facetado y el ruido de los escaneos, con aristas protegidas y vista previa. [Suavizar](guia/suavizar.md)
- **Simplificar:** reduce triángulos sin pérdida, por tolerancia o por cantidad, con vista previa, informe y deshacer. Si el resultado estropearía la pieza, no lo aplica sin tu confirmación.
- **Reparar malla:** el inspector dice si la malla está cerrada, muestra los bordes abiertos y un botón la repara. [Importar y reparar](guia/importar-y-reparar.md)
- **Alinear y distribuir** objetos en la cama.
- **Patrón** (Acciones › Posición › Patrón…): repite una pieza en fila, rejilla o alrededor de un eje, o la refleja, con vista previa. Evaluado el 27-nov: usabilidad 83, funcional 90 (mínimo 85). [Patrón](guia/patrones.md)
- **Segmentación estructural:** detecta, colorea y extrae partes de un modelo.

### Dividir para imprimir y uniones

- **Dividir para imprimir:** parte un modelo más grande que la cama en piezas con nombre (A1, B1…), uniones, marcas de pareja, animación de armado, «Preparar para imprimir» por placas y exportación de un archivo por pieza. [Dividir para imprimir](guia/dividir-para-imprimir.md)
- **Cortes a mano e inclinados** (experimental): pones los planos donde quieras, los inclinas hasta 45° y puedes ver solo las piezas. Funcional 74 el 30-nov, tras dos rondas (mínimo 85); usabilidad 72 el 27-nov. [Dividir para imprimir](guia/dividir-para-imprimir.md)
- **Cortes por las partes de la figura:** los planos van a los estrechamientos (cuello, cintura) en vez de la rejilla pareja. Evaluado el 27-nov: usabilidad 72, funcional 80 (mínimo 85). [Dividir para imprimir](guia/dividir-para-imprimir.md)
- **Instrucciones de armado:** pasos en orden, con la unión de cada uno y la lista de materiales; se descargan en Markdown o HTML. Evaluado el 27-nov: usabilidad 81, funcional 86 (mínimo 85). [Dividir para imprimir](guia/dividir-para-imprimir.md)
- **Corte por plano con conectores** (espiga, pasador, cola de milano), con holgura configurable. Al conservar una sola mitad, eliges dónde dejarla. Con modelos pesados comprueba los conectores sin trabar la página, y con una malla abierta ofrece repararla (lote N, 23-dic: código 88, funcional 90). Admite hasta 8 conectores y dice cuántas zonas quedan sin conector, porque no cabe o porque no alcanza la cantidad (lotes O y P, 23-dic). [Cortar y ahuecar](guia/cortar-y-ahuecar.md)
- **Uniones con imanes enfrentados** para una figura desmontable.
- **Tamaño de conector automático** según la sección del corte, y un resumen que dice cuántas uniones quedan firmes, regulares, débiles o para pegar.
- **Comprobar encaje:** muestra choques y holguras entre piezas y referencias, con la zona resaltada en el visor. No cambia la escena. [Comprobar encaje](guia/comprobar-encaje.md)
- **Orientar para imprimir:** compara cómo apoyar la pieza, con las zonas en voladizo resaltadas, y aplica la opción elegida. No genera soportes. [Orientar para imprimir](guia/orientar-para-imprimir.md)
- **Análisis de imprimibilidad:** malla cerrada, voladizos, si cabe en la cama de su placa y peso aproximado.
- **Ajustar a la impresora:** alternativas con vista previa (escalar, girar, girar y escalar, dividir), con camas propias y siluetas de 12 impresoras. [Ajustar a la impresora](guia/ajustar-a-la-impresora.md)

### Placas

- **Varias camas** en un mismo proyecto, con la tira de placas abajo en el visor. Creas placas con «+ Placa», las renombras y mueves piezas entre ellas (menú, paleta o arrastrando). [Placas](guia/placas.md)
- **Cama propia por placa**, con aviso de piezas fuera de volumen en cada una.
- **Vistas Imprimir, Armado y Libre.** En Armado se ve la figura junta, con un deslizador para separar las piezas. En Libre, las piezas se mueven sin la cama a la vista.
- **Repartir en placas** con vista previa: compacto, una placa por color, por grupo o por objeto.
- **Acomodar piezas** en la cama de la placa.
- **Exportar por placa:** un 3MF con todas las placas o un archivo por placa en un ZIP.
- **Notas por placa** (17-dic): el lápiz de la tira abre el nombre y una nota de hasta 500 caracteres; viaja en el `.kura` (versión 8) y en el 3MF de escena, y `kura_list_plates` la entrega. Código 88, funcional 88. [Placas](guia/placas.md)

### Pintura y color

- **Pintura 3D por caras** para impresión multicolor. [Colores y pintura](guia/colores-y-pintura.md)
- **Separar por colores:** cada color sale como sólido cerrado, con la profundidad que elijas.
- **Paleta de pintura personalizable:** editar y agregar colores, cinco paletas y los colores del proyecto.

### Medir

- **Medir** (tecla D): distancia con imán, ángulo, área, volumen y la capacidad de un recipiente hasta su rebalse. Usa mm, cm o pulgadas, y mL o litros. [Medir](guia/medir.md)
- **Volumen real de partes que se cruzan** (17-dic, lote 5): el inspector, Medir y `kura_measure_object` informan el volumen de la unión y explican la diferencia; Separar cuerpos y por color avisan el cruce. Código 87, funcional 90. **Lote G (19-dic):** también cuando la importación deja dos partes soldadas por una cara, una arista o un punto; código 86, funcional 88, sin bloqueos, cerrado y unido.

### Proyecto

- **Proyectos `.kura`:** nuevo, abrir, guardar y guardar como. Se guardan comprimidos y los guardados largos muestran un avance. [Guardar y recuperar](guia/guardar-y-recuperar.md)
- **Autoguardado y recuperación** de borradores al reabrir.
- **Datos del proyecto:** descripción, notas, autor, fechas y tiempo de trabajo, guardados en el archivo.
- **Historial de deshacer** con un límite que depende de la memoria, ajustable en Ajustes.
- **Recientes** en la versión de escritorio: reabre con un clic (se puede desactivar en Ajustes).

### Interfaz

- **Barra flotante** junto al objeto seleccionado, con las acciones más usadas, una paleta de colores y Alt+. para llegar con teclado.
- **Arrastrar para mover** el objeto seleccionado sobre su plano horizontal.
- **Grupos y panel Escena** como árbol de capas: agrupar (Ctrl+G), plegar, ocultar, bloquear, renombrar y arrastrar. [Grupos y escena](guia/grupos-y-escena.md)
- **Campos numéricos** que aceptan expresiones y unidades (`10+5`, `2cm`).
- **Uso por teclado:** atajos, paleta de comandos (Ctrl/⌘+K), lista de escena y menús navegables.
- **6 idiomas**, 6 temas en claro y oscuro, y modo compacto.
- **Paneles** con un solo «Volver» y un solo Esc para cerrar.
- **Módulos** (Ajustes › Módulos): cada funcionalidad declarada como módulo se apaga y se enciende; apagada desaparece del menú, la paleta, la barra de vista y los atajos, y sus herramientas MCP dejan de ofrecerse. Hoy son módulos Vista de corte, Comprobar encaje y Dividir para imprimir, y cuatro experimentales apagados: Cortes a mano, Por las partes de la figura, Dividir por zonas y Detallar. Código 87 el 30-nov. [Módulos](guia/modulos.md)
- **Vista de corte** (tecla X; reemplaza a «Rayos X»): corta las piezas visibles con un plano horizontal, vertical de frente, vertical de lado o inclinado; la sección se ve rellena, con borde y los huecos vacíos; una malla abierta muestra solo su contorno y avisa. El panel informa área, contornos y si cierra cada pieza, y `kura_measure_section` lo mide también sin la app. No cambia la geometría. Tras Ahuecar se abre sola y se maneja igual (lote O, 23-dic). Funcional 92 el 1-dic. [Vista de corte](guia/vista-de-corte.md)
- **Aviso de pantalla angosta:** avisa bajo 1024 px de ancho, sin bloquear el uso.
- **Acerca de:** qué es el programa, su licencia y las bibliotecas abiertas que usa.

### Servidor MCP e IA

- **Asistente local** sin conexión que entiende órdenes simples en español e inglés.
- **Proveedores externos:** Anthropic, OpenAI, Gemini, Ollama y cualquier API compatible con OpenAI.
- **Servidor MCP** para que un agente externo use el mismo motor de la app. `kura_export_stl` y `kura_export_3mf` respetan `objectIds` y `binary: false` también con la app conectada, con el mismo archivo que sin ella (18-dic: código 87, funcional 90). Requiere token, puede ser solo lectura y solo escribe en una carpeta de exportación acotada. [Guía del servidor MCP](MCP.md)
- **Motor protegido ante memoria agotada:** si el sistema no le da más memoria al motor geométrico, la operación se descarta con un aviso, la escena no cambia y la siguiente funciona sin recargar, también desde el servidor MCP (sin la app puede quedar colgado; ver consulta 9).

### Escritorio

- **Versión de escritorio** con Tauri: las claves de IA se guardan en el llavero del sistema.

## Existe, con mejoras pendientes

Funciones que ya se usan y lo que les falta, en una línea cada una.

| Funcionalidad | Qué le falta |
|---|---|
| Dividir: cortes a mano (experimental) | Conectores de caras inclinadas que chocan con otros planos y van a pegar habiendo espacio; tarugo suelto e imanes en caras inclinadas ponen menos conectores que la espiga; «sin espacio macizo» como motivo cuando la causa es un choque o falta de fondo; el cruce de planos del mismo eje se mide con la caja y no con la malla; arrastrar un plano inclinado en el visor |
| Dividir: por las partes de la figura | Solo planos rectos que atraviesan todo el modelo; no reconoce partes del cuerpo, solo estrechamientos; sin avance propio durante el análisis |
| Recipiente con tapa roscada | Solo rosca derecha; el ángulo de flanco no está en el formulario; un recipiente grande puede pausar la vista previa |
| Acople de tubería | Sin junta tórica ni púas para manguera; la pared mínima informada es la de diseño, no medida |
| Instrucciones de armado | Sin imágenes del visor; el aviso de unión débil se repite en cada paso |
| Proyectos `.kura` | Encuadrar la vista al abrir; confirmar en un equipo real que la barra de avance al guardar aparece y avanza |
| Recuperación local | Vista previa del borrador |
| Importar | Importar GLB |
| Exportar | Perfil de slicer con efecto real; verificar en Bambu Studio, PrusaSlicer y Cura |
| Transformar con precisión | Eje vertical Y frente a Z |
| Primitivas | Deslizadores en las formas básicas del inspector |
| Corte con uniones | Uniones vinculadas entre mitades; un plano por vez; cortes por partes naturales e inclinados (en Planificada) |
| Ahuecado | Vista previa antes de aplicar |
| Moldes | Verificar llaves y vertedero; vista previa en vivo |
| Texto y SVG sobre superficie | Vista previa en vivo del texto 3D |
| Roscas ISO | Tapa roscada (en Planificada) |
| Litofanía y cortador | Vista previa 3D |
| Segmentación estructural | Dividir el archivo en partes |
| Pintura 3D | Pincel lento en mallas grandes |
| Análisis de imprimibilidad | Revisar la versión reescrita; el informe abierto no se actualiza al cambiar la cama o el perfil |
| Ahuecado | Un orificio por zona baja (hoy va uno por hueco y avisa las demás); la nota del orificio se pierde al recargar |
| Registro de módulos | Solo Vista de corte y Comprobar encaje son módulos (las demás funcionalidades se migran cuando un lote las toque); en Comprobar encaje, la herramienta MCP y los componentes siguen fuera de las carpetas de módulos, el esquema de `check_fit` está duplicado entre el bus y el MCP, `isModuleActionEnabled` acepta cualquier texto y un `check_fit` cancelado al apagar el módulo responde `failed` en vez de `module-disabled` (código 86); falta un recorrido en navegador de «Ver encaje» con el módulo apagado (funcional 94); la tecla y la ayuda de un módulo todavía se anotan a mano en tres listas; el cierre de la vista al apagar depende de que se cargue Ajustes; apagar Vista de corte cierra también «Ver interior» de Ahuecar |
| Vista de corte | Funcional 92 (1-dic). Para subir: acotar el campo «Posición» a lo visible y restaurar el último valor válido ante texto inválido; al cambiar de orientación, no dejar el plano en un hueco entre piezas; área exacta con cuerpos solapados (hoy solo avisa); un tirón de 200 ms al empezar a arrastrar el modelo pesado |
| Simplificar | Usabilidad 86 (28-nov). Para subir: foco al cerrar el panel, «Escape restaura» al valor de partida, informe más compacto. Funcional 86 (29-nov, motor meshoptimizer); tope de volumen destructivo en 10 % desde el 6-dic (funcional 92, código 86). Para subir: «Por tolerancia» no siempre entrega lo mínimo, versión segura lenta y de poca reducción en piezas con túneles finos. «Por tolerancia» con piso temprano, tolerancia mínima y tiempo estimado desde el 12-dic (funcional 88, código 87); para subir: avisar el piso antes en mallas grandes (unos 105 s con pelusa en el navegador), el estimado tras el primer intento, la desviación en piezas finas |
| Asistentes | Recetas guardables por el usuario (en Planificada); revisión de la galería |
| Chat IA y proveedores | Previsualizar antes de aplicar; que no encoja el visor; adjuntar imágenes |
| Servidor MCP | Modo propuesta y permisos por operación (en Planificada); revisión funcional |
| Placas | «Cama de Placa N» todavía es un diálogo |
| Ajustar a la impresora | Pasar de diálogo a panel |
| Paneles de herramientas | Cortar, Dividir, Ajustar, Molde, Proyectar, Rosca y Medir siguen con su panel propio; Comprobar encaje falta en la paleta de comandos y en pulgadas |
| Guía de armado | Los alojamientos rectangulares se dibujan como círculos |
| En revisión | Acerca de, datos del proyecto, Asistentes, torreta, colgar, paso de cable, Simplificar, Suavizar, imanes en Dividir, firmeza de uniones, Orientar, Placas y vistas, barra flotante: ya se usan, falta QA en navegador y evaluación completa |

## Planificada

Lo que todavía no existe. Ordenado por prioridad dentro de cada grupo.

| Grupo | Funcionalidad |
|---|---|
| Interfaz | Tiradores en las caras para estirar una pieza paramétrica (arrastrar una cara cambia esa medida); redimensionar arrastrando las esquinas de la caja de selección, con Ctrl para proporcional |
| Interfaz | Deslizadores en las formas básicas del inspector (ya están en Asistentes) |
| Interfaz | Estudio configurable: guardar y restablecer la disposición del escritorio, pestañas de proyecto, atajos editables, línea de comandos, barra de herramientas configurable con perfiles básico y pro, y entrada numérica flotante al pulsar M, R o S |
| Idiomas | Escritura de derecha a izquierda (agregar un idioma ya no requiere código) |
| Dividir para imprimir | Uniones vinculadas entre mitades (mover una mueve su pareja) |
| Dividir para imprimir | Unión de enchufe para tubos: una boca se ensancha y la otra se alarga para conservar el largo total (opción del usuario) |
| Dividir para imprimir | Colocar piezas en diagonal sobre la cama para ganar largo sin cortar |
| Dividir para imprimir | Flujo inteligente: separar primero por color y dividir solo las piezas que no caben |
| Dividir para imprimir | Guía de uniones: previsualizar, editar y confirmar (hoy hay vista previa, no edición) |
| Dividir para imprimir | Uniones firmes: tamaño mínimo de pared según la sección (el tamaño del conector ya es automático) |
| Dividir para imprimir | Vista sin camas, con las piezas flotando entre armado y desarmado (la vista Libre de Placas es el punto de partida) |
| Encajes | Clips, tornillos, insertos y biblioteca de conectores |
| Encajes | Preajustes para insertos, y holgura de encajes a presión (hoy fija en 0,2 mm). Los imanes ya tienen preajustes |
| Placas y escena | Asistente de importación con 11 modos de distribución (repartir hoy tiene 4) |
| Placas y escena | Árbol de escena con instancias, filtros y búsqueda |
| Pintura y color | Mejoras de pintura: cursor que muestra el área también en esculpir y borrar; pincel de borde duro o suave; relleno hasta el borde con tolerancia; profundidad del pintado como parte del pincel; y color en todo el volumen si la pieza queda pintada entera. Criterio del autor: separar por colores es opcional, y cortar, dividir y exportar deben conservar los colores |
| Pintura y color | 3MF multimaterial verificado en Bambu Studio, PrusaSlicer, Snapmaker Orca y Cura (OrcaSlicer abre bien; Elegoo Slicer, probado) |
| Asistentes | Recetas configurables y guardables por el usuario, en el mismo formato que usarán las extensiones. El formato existe; falta la interfaz para crearlas |
| Asistentes | Agregado de compartimento con tapa (pilas, etiqueta NFC) y gancho de encaje |
| Edición | Instancias: copias vinculadas que cambian todas juntas al editar una |
| Edición | Recargar un objeto desde su archivo de origen cuando cambia en disco |
| Edición | Modificadores no destructivos e historial editable |
| Edición | Vista previa en vivo en molde, ahuecado y litofanía |
| Edición | Tubos y refuerzos (patrones y espejo ya existen) |
| Edición | Patrones de perforación sobre una superficie (por ejemplo, una esfera hueca calada) |
| Edición | Reparación de malla con mapa de defectos (hoy hay diagnóstico y bordes abiertos resaltados) |
| Edición | Medición con tolerancias (hoy Medir ya usa el imán) |
| Base | Pruebas de regresión geométrica (las pruebas de navegador ya existen) |
| IA e integraciones | Chat que previsualiza y pide aprobación antes de aplicar |
| IA e integraciones | Contrato único de operaciones para interfaz, comandos, MCP y API, con `dryRun` y auditoría |
| IA e integraciones | MCP con modo propuesta y permisos por operación |
| IA e integraciones | API local con tokens revocables |
| IA e integraciones | Capturas y visor sin abrir la ventana |
| IA e integraciones | Dictado por voz en español e inglés (deseable, sin fecha: decisión del autor del 16-dic) |
| IA e integraciones | Imagen a modelo 3D (deseable, sin fecha: decisión del autor del 16-dic) |
| IA e integraciones | Adjuntar imágenes y archivos de referencia en el chat |
| Automatización | Recetas: guardar una secuencia de pasos y repetirla sobre otra pieza o un lote |
| Aprender | Tutorial interactivo de uso y modelos de ejemplo |
| Aprender | Instrucciones de armado con una imagen del visor por paso (el texto ya existe) |
| Distribución | Instaladores firmados para Windows, Linux y macOS, con actualizaciones |
| Distribución | Estimación de material por pieza |

## Idea

Sin compromiso todavía; se evalúan antes de planificarlas.

| Idea |
|---|
| **Extensiones con colocación interactiva** (pedido el 26-nov): que una extensión no sea solo un formulario que crea una pieza, sino que pueda pedirle al usuario que arrastre y ubique algo sobre el modelo, y actuar según dónde lo dejó |
| **Bisagras** como extensión (pedido el 26-nov): unir dos piezas con una bisagra imprimible, eligiendo dónde va y con qué holgura |
| **Tapas** como extensión (pedido el 26-nov): generar la tapa de una pieza existente (a presión, deslizante o con bisagra) a partir de su boca |
| **Botones e interruptores de tecla mecánica** (pedido el 26-nov): elegir el tamaño estándar del interruptor, arrastrarlo sobre una cara y que el programa haga el alojamiento con sus medidas |
| Modelos con cientos o miles de colores (impresoras que mezclan): paleta, leyenda de filamentos y separar por colores preparados para muchos colores, con agrupación por parecido |
| Dividir: numerar las caras de unión de cada pieza para saber cuál va con cuál al armar |
| Cajas y carcasas: caja desde medidas o desde cualquier forma ahuecada; tapa por dentro, por fuera o sobre el borde; cierre con tornillos, insertos roscados, a presión, deslizante o imanes; esquinas rectas o redondeadas; ranuras de ventilación. Hoy existe la caja con tapa de Asistentes |
| Recetas (macros): encadenar pasos con parámetros (por ejemplo ahuecar, crear tapa, agregar tornillos, agregar fijación al muro), guardarlas y aplicarlas a otra pieza; disponibles también por MCP |
| Parámetros editables después: las primitivas y las piezas de Asistentes ya recuerdan sus medidas; falta que lo hagan todas las piezas generadas y se pueda cambiar una sin rehacerla |
| Biblioteca paramétrica: tornillos, tuercas y arandelas; engranajes; bisagras impresas en sitio; rejilla Gridfinity; panel perforado de pared con sus ganchos; soportes rectos y esquineros para barras y tubos; portapilas 18650 y 21700; bandejas y organizadores de cajón; jarrones y pantallas de lámpara; cortador de galletas; código QR |
| Desde imagen: llaveros multicolor (imagen o QR), letreros de letras retroiluminadas y cajas de luz, losetas de patrón hexagonal o Voronoi |
| Fuera de foco por ahora (referencia): calculadora de precio de impresión, estimación de filamento, mapas 3D de ciudades, generación de modelos con IA |
| Sitios revisados el 23-nov como fuente de ideas (se toma el concepto, la implementación es propia): SolidCraft, Modly, Split3MF, Layerling, ShaperLab, 3DKoneko |
| Extensiones de terceros con permisos acotados |
| Evaluador externo de otro proveedor (Codex, Gemini) al cerrar cada versión |
| Uso para modelos de videojuegos (GLB con UV y texturas) |
| Esculpido |
| STEP y reconstrucción de sólidos |
| Bisagras, engranajes y mecanismos |
| Restricciones paramétricas |
| Comparar variantes de un diseño |

El historial de lotes, pruebas y evaluaciones está en [EVALUACIONES.md](EVALUACIONES.md) y [CHANGELOG.md](../CHANGELOG.md); el detalle anterior de este tablero, en [TABLERO_HISTORIAL.md](historico/TABLERO_HISTORIAL.md).
