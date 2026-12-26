# Historial de Versiones (Changelog) — Kurra Studio

**Autor:** Nicolás Groth (`ngroth@gmail.com`)  
**Organización:** **ISGROTH** — *Innovación y Soluciones GROTH*  
**Licencia:** AGPL-3.0-or-later

El proyecto sigue versionamiento pre-1.0 (`0.x.y`) durante su maduración hasta el lanzamiento estable `1.0.0`.

---

## [Sin publicar]

### Corregido

- **Enderezar un OBJ:** lo que ya giraste a mano no se toca; se endereza solo el resto y el mensaje lo dice. Antes, con varios archivos importados juntos, giraba todos y el corregido volvía a quedar acostado. Si no queda nada por enderezar, no gira nada y lo dice.
- **Materiales de un OBJ (`.mtl`):** se leen todas las líneas `mtllib`, estén donde estén en el archivo, y el aviso nombra el que falta. Si parte de los colores sí se cargó, lo dice así; antes afirmaba que no se cargó ninguno.
- **Roscas con demasiada holgura:** si la rosca casi no va a agarrar, el diálogo, los comandos y MCP lo avisan y dicen hasta cuánta holgura puedes usar (0,7 mm en M8). Si la tuerca sale perforada o en tiras, como una M3 con 1,3 mm, también lo dicen; antes solo salía «Creado». La comprobación de la pareja ya no responde que enrosca en esos casos.
- **Reparar malla:** las caras sobrantes ya no cuentan tapas que puso el propio Reparar, y un triángulo suelto o una cara pegada a su reverso se informan como tales, no como duplicados (por MCP, en `removedLooseFaces`). Si se cierra un agujero grande, el resumen queda a la vista junto con la advertencia. La malla reparada es la misma.
- **Servidor MCP, lo que se pide se cumple o se rechaza:** `kura_transform_object` aplica también bloqueo, visibilidad y nombre, en un solo paso de deshacer; `keepTools`, `resultName`, `name`, `placement`, `maxRegions` y `materialPreset` funcionan igual con la app abierta y sin ella; y un argumento o una medida que la herramienta no conoce es un error que lo nombra. Antes respondía «hecho» sin hacerlo.
- **Servidor MCP, colocación:** las piezas nuevas van al primer hueco libre también con la app abierta, como decía la herramienta; antes se encimaban en el centro.
- **Servidor MCP sin la app, corte por plano:** las mitades quedan donde las deja la app. Antes, una mitad que ya apoyaba en la cama cambiaba de lugar, y al conservar las dos la de arriba quedaba flotando.
- **Agujero roscado sobre una pieza (`targetId`):** funciona también sin la app. En una pieza inclinada baja desde su superficie; antes, con la app, podía quedar en el aire o sin abrir la cara.
- **Nombres por defecto:** una booleana y un SVG se llaman igual con la app y sin ella.
- **Motivo de los errores por comando y MCP:** es el de esa acción y no el de otro aviso que salió mientras corría; desagrupar un grupo bloqueado, orientar una pieza bloqueada o pintar un punto que no toca la pieza dicen lo que pasa. Con la app y sin ella, el mismo rechazo trae el mismo código, salvo al repetir una pieza en la lista.
- **Exportar por MCP:** un STL, 3MF u OBJ dañado (números que no lo son, piezas o colores que faltan, un paquete alterado) no reemplaza al archivo que había. Los tres se escriben enteros o no se tocan.
- **Exportar con un negativo sin aplicar:** la app, los comandos y MCP avisan qué piezas salen sin su hueco. El archivo es el mismo de antes.
- **Orificio de drenaje de Ahuecar:** un paso de menos de 0,8 mm de espesor cuenta como cerrado, y el aviso suma lo que queda detrás. Una copa de base fina inclinada 25° avisaba 70 mm³ de resina y quedaban unos 36.000. En una base así, el orificio se hace donde llega a lo que hay arriba, no en una esquina que solo da a la rendija.
- **Radio ofrecido con varios huecos:** un hueco con arreglo ofrece el suyo aunque otro no lo tenga; antes un aviso podía salir sin radio. Quedan formas poco comunes en que no lo encuentra. No se ofrece uno con el que la pieza, en total, se vacíe menos. Dos orificios en la misma parte suman lo que quitan.
- **Orificio que se lleva el piso:** el aviso habla del piso, no de una pata o una columna. Por MCP llega con `reason: "floor"`.
- **Sin astillas sueltas tras perforar:** los pedacitos que dejaba el orificio (centésimas de mm³) se botan; las partes chicas que ya traía la pieza siguen.
- **Comprobar enroscado (comandos y MCP):** mide si las roscas se agarran en las piezas donde están, también con el agujero ya restado de un bloque o la tuerca escalada, y la respuesta dice qué comparó (`checked`) y lo explica (`message`). Si diste las piezas al revés o no son pareja, lo dice. Si no lo pudo comprobar (están inclinadas, hay una pared muy cerca de donde gira la tuerca, el agujero no se ha restado…), responde «Sin comprobar» con el motivo. Antes respondía que enrosca en todos esos casos.
- **Tuerca apoyada en la cabeza del perno:** ya no se informa como choque.
- **Recipiente y acople:** si con la holgura elegida las roscas casi no se tocan, el asistente dice que no enrosca.
- **Pareja de roscas que no agarra:** un solo aviso dice que se creó, que no enrosca y hasta cuánta holgura usar, con **Deshacer**. Antes salían dos y el «Creado» quedaba en Mensajes.
- **Roscas de paso fino (0,25 mm o menos):** la holgura por defecto ahora agarra (0,1 mm en 0,25), y el diálogo avisa si el paso es demasiado fino para imprimir.
- **Recetas:** el aviso de rosca que casi no agarra llega también con la app abierta.

## [0.6.4] — 2026-12-25

Solo correcciones: el orificio de drenaje de Ahuecar ya no corta la pieza, el volumen de partes huecas encimadas, Comprobar encaje, Reparar, roscas, y avisos que decían algo que no era, en la app y por MCP. Los proyectos guardados se abren igual.

### Corregido

- **Orificio de drenaje de Ahuecar:** ya no corta patas, columnas, barras, tallos ni cuellos; si ahí los cortaría, se corre al lado, va más arriba o no se hace, y el panel, los comandos y MCP lo dicen. Cuando otro radio lo resuelve, te lo ofrecen ya comprobado. También avisan cuánto le queda a una pata que pierde sección y qué zonas bajas del hueco no se vacían. Antes, un hongo con tallo de 4 mm pasaba de 45 a 15 mm de alto sin aviso.
- **Volumen de partes huecas encimadas:** Medir, el inspector, Dividir y el corte por zonas dan a cada parte su propio hueco; antes una podía quedar maciza en la cuenta y el volumen salía de más (dos cubos huecos encimados daban 64.000 mm³ en vez de 37.000). Si dos huecos se cruzan dentro de una misma parte, o el modelo es tan pesado que no se alcanza a comprobar, el volumen se marca como aproximado.
- **Comprobar encaje:** dos piezas que solo se tocan, o casi, en una arista o un punto ya no salen «Justo»: el panel dice que se tocan sin encajar y cuánto separarlas.
- **Reparar malla** informa solo las caras repetidas o degeneradas que traía el archivo, y ya no muestra líneas con cero. La malla reparada es la misma.
- **Roscas:** el diálogo acepta la misma holgura máxima que los comandos y MCP (1,5 mm; antes 0,8).
- **Volumen aproximado, con el motivo cierto:** si no se pudo comprobar si las partes de un modelo se cruzan, el inspector, Medir y MCP dicen eso; antes afirmaban que se cruzaban, también en piezas de una sola parte. Con huecos interiores que se cruzan, el mensaje habla de los huecos.
- **Aviso de partes que se cruzan** al separar piezas: el volumen sale en la unidad elegida (mm³, cm³ o in³).
- **Revisar si se puede imprimir** nombra la cama contra la que midió, quepa o no la pieza. Si después cambias la impresora o la cama de la placa, el informe dice que quedó desactualizado y ofrece **Volver a revisar**; no desaparece al deshacer un cambio de cama ni al agregar una placa. Con **Estudio 3D Libre**, que no tiene límites, ya no se avisa que la pieza excede una cama de 400 mm. Por comando y MCP, la cama viene en `bed`, con las medidas en `null` si no hay límites.
- **Ajustar a la impresora por comando o MCP:** cuando una alternativa no está disponible, el mensaje la nombra como en el diálogo y dice por qué; antes mostraba nombres internos. Pedir `split` responde que se hace con «Dividir para imprimir»; antes salía como parámetro inválido.
- **Exportar por MCP con la app abierta:** si la app responde sin el contenido del archivo, la herramienta da error y no toca el disco; antes informaba éxito sin haber escrito (STL, 3MF y OBJ). También comprueba que lo recibido sea un archivo de ese formato, con todos sus triángulos: uno vacío o cortado no reemplaza al que había. Dos OBJ exportados a la vez con nombres parecidos ya no comparten el archivo de materiales.
- **MCP con la app abierta:** los avisos de un comando y el código de un error llegan al asistente, igual que sin la app. Antes se perdían: por ejemplo, separar un modelo con partes que se cruzan no lo decía. Si una operación no se puede hacer, el asistente recibe el motivo que muestra la app («Las piezas no se tocan…») en vez de «No se pudo completar».
- **Crear cubo de ejemplo:** si no se puede crear, sale un mensaje con el motivo y el botón sigue sirviendo. Si el error no trae motivo, lo dice con palabras, en los 6 idiomas; antes podía salir «Error: undefined».

## [0.6.3] — 2026-12-25

Exportar en OBJ con el eje que elijas, enderezar un OBJ que llega acostado y arreglos del uso con teclado en pantallas de 1024 px. Los proyectos guardados se abren igual.

### Agregado

- **Exportar OBJ con Z o con Y arriba:** al elegir OBJ, el diálogo pregunta por el **Eje hacia arriba**. Z (para impresión 3D y laminadores) sigue siendo el que viene marcado y da el mismo archivo de antes; Y es para programas de modelado y animación. La elección se recuerda y vale también para varias piezas y para un archivo por placa. El archivo dice su eje en la cabecera, y al volver a abrirlo la pieza queda donde estaba.
- **OBJ por comando y por MCP:** nuevos `export_obj` y `kura_export_obj`, con `upAxis` (`z` por defecto, o `y`) y las mismas reglas de selección y placas que STL. Escriben el `.obj` y su `.mtl`.
- **Enderezar un OBJ de otro programa:** si el archivo no dice qué eje va hacia arriba, el aviso cuenta que se leyó con Y y trae el botón **Enderezar**, que gira −90° en X todo lo importado de ese archivo, sin desarmarlo, y lo apoya en la cama. Se deshace en un paso. Al agregarlo como módulo, al reemplazar una geometría o fuera de la vista Imprimir, el aviso dice cómo girarlo a mano. La forma de importar no cambia.
- **Aviso de colores que no llegaron:** si un OBJ nombra su archivo de materiales (`.mtl`) y no venía, se dice cuál falta y que los colores no se cargaron. También se leen varios `.mtl` en una misma línea.

### Corregido

- **Repartir en placas en pantallas bajas** (1024×700): todas las opciones se alcanzan desplazando el cuadro, también con el teclado, y los botones quedan siempre a la vista.
- **Paneles con teclado:** el campo donde estás ya no queda tapado por el pie cuando llega un resultado o cambia el tamaño; se notaba en Corte por plano.
- **Cerrar un aviso** devuelve el foco a donde estabas también si el equipo va lento.
- **Deshacer Ahuecar** cierra la vista del interior y devuelve la cámara.

## [0.6.2] — 2026-12-24

Correcciones de detalle sobre la 0.6.1. Los proyectos guardados se abren igual.

### Corregido

- **Corte por plano:** el máximo que aparece bajo el diámetro, la profundidad y la cantidad es el que vale con los otros valores que tienes escritos, y se recalcula al cambiarlos, sin hacerte esperar para cortar; antes correspondía a las medidas recomendadas y se aceptaban valores mayores. Si no cabe, el motivo dice hasta cuánto bajar.
- **Cortar con la tecla C** deja activa la misma herramienta y el mismo consejo que el botón.
- **Doble clic en un botón que abre un cuadro** (Ahuecar, Cortar, Ajustes, Exportar y los demás) ya no lo cierra ni pulsa lo que aparece debajo del cursor.
- **Menú del clic derecho:** girar o desplazar la vista arrastrando con el botón derecho ya no lo abre al soltar.
- **Ver interior tras Ahuecar:** si borras la pieza que mirabas y quedan otras, la vista se cierra y la cámara vuelve a donde estaba.
- **Suavizar** ya no pregunta por los parámetros cuando no hay nada que suavizar: lo dice y no cambia la pieza. Si la superficie ya es lisa, ese es el motivo que da.
- **Dividir** no pregunta si la pieza ya cabe en la cama. Por zonas, las piezas abiertas y la pérdida de parámetros se preguntan juntas.
- **Imagen a 3D:** en Silueta y Cortador, el modo Litofanía queda apagado y dice por qué cuando la imagen tiene fondo transparente.

## [0.6.1] — 2026-12-24

Correcciones de la 0.6.0. Los proyectos guardados se abren igual.

### Corregido

- **Corte por plano:** cada medida del conector se completa por separado. Si escribes una mientras el panel busca, esa se respeta (aunque coincida con el valor inicial) y las demás reciben la recomendada; antes ninguna se ajustaba y el corte podía quedar bloqueado. Un campo con el foco puesto muestra la recomendada cuando llega, y salir sin escribir no cuenta como haberla escrito. Escape devuelve la medida a la recomendada.
- **Agregados (imán, torreta, paso de cable, colgar en el muro):** con la pieza elegida bloqueada ya no se crean en otra pieza; el aviso dice cuál está bloqueada y qué hacer.
- **Reparar malla:** cuando la reparación no logra cerrar la malla, ni el aviso ni los paneles de Corte, Simplificar, Detallar e inspector la vuelven a ofrecer; dicen que no se pudo y qué hacer. Con otra malla se ofrece de nuevo. «Reparar todas» sigue con las demás piezas si una no se puede cerrar. Y si una operación falla por una malla abierta, el aviso ofrece reparar la pieza que falló, no la seleccionada.
- **Nombres:** las copias de Patrón y Espejo ya no repiten nombres («Cubo 1 (copia 2)», «Cubo 1 (espejo 2)»), con la misma regla que Duplicar, también por comando y por MCP. En Dividir, el aviso de una parte suelta la nombra como quedó en la escena («A1·2»).
- **Textos en inglés del motor:** el motivo de una malla abierta y otros parecidos («Not manifold») salen en el idioma de la interfaz.
- **Avisos sobre el visor:** un clic sobre el texto de un aviso llega a la pieza que está detrás, así «Creado: …» no impide medir en esa zona. Sus botones funcionan igual.
- **Título de la ventana:** el número de versión sale de un solo lugar al compilar.

### Para quien compila

- **`npm run instalador`** compila la app de escritorio y deja en `instaladores/` los dos instaladores de Windows de esa versión con su `SHA256SUMS.txt`; quita los de versiones anteriores.

## [0.6.0] — 2026-12-23

Publicada en GitHub el 24-dic-2026 como versión preliminar, solo para Windows y sin firmar. Cambios desde la 0.5.0. El registro completo, entrada por entrada, está en [docs/historico/CHANGELOG_SIN_PUBLICAR_DETALLE_2026-12-23.md](docs/historico/CHANGELOG_SIN_PUBLICAR_DETALLE_2026-12-23.md).

### Lo que conviene saber antes de actualizar

- **El programa se llama Kurra Studio** (antes Kura3D). Los proyectos `.kura` y las herramientas `kura_*` conservan su nombre.
- **La licencia pasa de MIT a AGPL-3.0-or-later.** Lo publicado hasta el commit `5bc2699` sigue bajo MIT.
- **Z es la altura** en toda la interfaz, los comandos y las herramientas MCP, como en los laminadores. STL, 3MF, OBJ y PLY se exportan con Z arriba.
- **El formato `.kura` cambió** (hasta la versión 8, comprimido). Se siguen abriendo los proyectos anteriores; una versión vieja del programa no abre los nuevos.
- **Pantalla mínima: 1024 px** de ancho.
- **Módulos experimentales, apagados por defecto:** Cortes a mano, Por las partes de la figura, Dividir por zonas y Detallar. Se encienden en **Ajustes › Módulos**.

### Interfaz

- **Dos disposiciones, Clásico y Foco.** El botón **Foco** de la barra superior (o F8) cambia de una a otra sin tocar el proyecto. La app abre en Clásico y recuerda la elección. Foco trae paneles propios para mover, girar, escalar, transformar grupos, alinear y unir, y una lista de modelos recientes, que distingue los archivos con el mismo nombre. F8 también responde desde el buscador de piezas y los campos numéricos, y con **Rótulos** los botones de la barra conservan su texto hasta 1024 px.
- **Interfaz rediseñada:** barra superior con Importar, Proyecto, Exportar, Insertar y Acciones; herramientas en una barra vertical; menú de clic derecho corto; barra flotante junto al objeto seleccionado.
- **Avance y Cancelar en toda operación larga:** un solo cuadro con el nombre, la fase, el tiempo y Cancelar. Cancelar pregunta antes y deja la escena como estaba; la pregunta se apaga en **Ajustes › Proyecto y medidas**.
- **Mensajes que no tapan el trabajo:** a lo más dos a la vista, con «Deshacer» en los de resultado y «Ver detalle» en los largos. Los demás quedan en un histórico junto al rótulo de la cama.
- **Módulos:** Vista de corte, Comprobar encaje y Dividir para imprimir se pueden apagar.
- **Vista de corte** (tecla X) reemplaza a Rayos X: plano horizontal, vertical o inclinado, con la sección rellena y su área. La que se abre sola tras Ahuecar se puede mover, girar e invertir igual que cualquiera; al salir, la cámara vuelve a donde estaba si no la moviste.
- **Arrastrar para mover**, con el plano según la vista; Alt fuerza el vertical y Mayús deja un eje.
- **Acerca de**, logo e ícono nuevos.

### Teclado y accesibilidad

- El foco no se escapa de los diálogos, vuelve a quien los abrió y siempre se ve.
- Cada Escape hace una sola cosa. En los campos numéricos de los paneles, el primero deshace lo escrito y el segundo cierra.
- `N` y `Mayús+N` recorren las piezas; `O` muestra u oculta el panel Escena; el cubo de vistas se recorre con flechas.
- Los agregados (imán, torreta, colgar en el muro, paso de cable) se pueden colocar sin ratón, eligiendo la cara de una lista.
- Contraste de 4,5:1 o más en enlaces y avisos, en claro y oscuro. Lo que está apagado dice por qué.

### Importar, reparar y simplificar

- **3MF reales de Bambu Studio y OrcaSlicer:** se leen con piezas, nombres, colores y posiciones, y sus placas se pueden convertir en placas del proyecto. También entra PLY.
- **Unidades dudosas:** un modelo diminuto o enorme avisa y propone la escala.
- **Reparar malla** cose grietas y cierra agujeros sin tocar las mallas limpias, sin borrar partes chicas válidas y sin confundir partes que se cruzan. «Quitar diminutos» queda como opción aparte. Los avisos de malla abierta o de orientación mezclada ofrecen reparar y se van al hacerlo; si deshaces la reparación, vuelven. Si no logra cerrar la malla, el Corte por plano lo dice y explica qué hacer.
- **Modelos grandes:** la importación entra por tandas con avance y detiene menos la app.
- **Simplificar** en tres modos (sin pérdida, por tolerancia, por cantidad), con vista previa, informe de antes y después y tiempo estimado. Si el resultado estropearía la pieza, aplica una versión segura y lo explica. «Por tolerancia» abre en 0,05 mm.
- **Suavizar malla** quita facetado y ruido con aristas protegidas. **Detallar** (experimental) redondea el facetado de mallas gruesas.

### Modelado y generadores

- **Asistentes** con miniaturas y vista previa: caja con tapa, llavero, placa de enchufe, recipiente con tapa roscada y acople de tubería. «Editar con el asistente» reabre una pieza creada.
- **Agregados sobre una cara:** alojamiento de imán (redondo, cuadrado o rectangular), torreta para tornillo, colgar en el muro y paso de cable.
- **Patrón:** repite en fila, en rejilla o alrededor de un eje, o refleja con copia. Si no se puede aplicar, dice por qué.
- **Bordes redondeados y chaflanes** en caja, cilindro, tubo y prisma.
- **Medir** (D): distancia, ángulo, área, volumen y capacidad de un recipiente. Si las partes de un modelo se cruzan, el volumen es el real.
- **Roscas ISO M3 a M64** con la pareja que enrosca.
- **Ahuecar** con pared uniforme en modelos reales y drenaje en la zona más baja del hueco, hacia la cama.
- **Corte por plano** que no traba la app con modelos pesados y ofrece reparar una malla abierta en el mismo panel, con o sin conectores. El conector recomendado nunca pasa del máximo que se muestra. Admite hasta 8 conectores y dice, antes y después de cortar, cuántas zonas quedan sin conector: porque no cabe o porque no alcanza la cantidad pedida.
- **Restar** dice qué se quita de qué, qué queda fuera de la vista y qué no toca nada.
- **Duplicar** da a cada copia un nombre propio: «Cubo 1 (copia)», «Cubo 1 (copia 2)».
- **Las piezas nuevas** caen en un lugar libre y a la vista, y la app avisa antes de una operación que deja la pieza sin edición por medidas.
- **Cortador y silueta desde imagen:** lo transparente de un PNG es fondo; el cortador abre con base de 2 mm y cuchilla de 12 mm.
- **Pintar** avisa antes de convertir una forma en malla y cada trazo es un paso de Deshacer. **Separar por colores** entrega sólidos cerrados.

### Dividir y armar

- **Conectores que caben:** se mueven, se achican o se quitan si no dejan pared, y el resumen dice qué uniones quedan firmes, regulares, débiles o para pegar.
- **Imanes como unión** y **cola de milano** que sí se puede armar.
- **Instrucciones de armado** por pasos, con lista de materiales, para leer en la app o descargar.
- **Un solo aviso** para las partes sueltas que quedan como pieza propia, con la cuenta.
- **Se conserva** el hueco de un modelo ahuecado y la pintura de cada cara. Si las partes del modelo se cruzan, se unen antes de cortar para dar el volumen real.
- **Experimentales:** cortes a mano con planos inclinados, por las partes de la figura y por zonas.
- **Comprobar encaje:** choques con su profundidad, holguras y una recomendación por par, sin cambiar la escena.
- **Ajustar a la impresora:** escalar, girar o dividir cuando algo no cabe, con camas propias.
- **Orientar para imprimir:** compara apoyos por soporte, voladizo, base y altura.

### Placas y exportación

- **Placas:** varias camas en un proyecto, cada una con su impresora, su nombre y una nota de hasta 500 caracteres.
- **Repartir en placas:** compacto, por color, por grupo o por objeto, con vista previa; las partes de una misma pieza se mueven juntas.
- **Vistas Imprimir, Armado y Libre,** con separación de piezas en Armado.
- **Exportar por placa** en un 3MF o en un ZIP.
- **3MF para el laminador** con sus bandejas, nombres y filamentos, y cada pieza como un objeto con sus partes. Probado en Elegoo Slicer y OrcaSlicer; todavía no en Bambu Studio.
- **Corregido:** los 3MF perdían nombres y filamentos en laminadores de la familia Orca, y las bandejas salían corridas.

### Proyecto y guardado

- Todo lo que se puede importar y dividir se guarda y se reabre. Los guardados largos muestran su avance.
- Un modelo grande muy pintado se guarda siempre, con los pasos de Deshacer más recientes que quepan.
- Datos del proyecto: descripción, notas, autor, fechas y tiempo de trabajo.
- Borradores locales con recuperación al volver a abrir.
- Si el motor geométrico se queda sin memoria, la operación se descarta con un aviso y la escena no cambia.

### Servidor MCP e inteligencia artificial

- El servidor usa el mismo motor que la app, funciona con ella y sin ella, y suma herramientas para placas, patrones, asistentes, agregados, medidas, orientación, encaje y división. La lista vigente está en [docs/MCP.md](docs/MCP.md).
- **Cambios que afectan a quien ya lo usa:**
  - Los ejes son X derecha, Y fondo y Z arriba, y `kura_generate_mold.splitAxis` recibe `'x'` o `'y'`.
  - `kura_hollow_object` con orificio y sin `drainHoleRadius` usa 4 mm de radio (antes 2).
  - `kura_simplify_mesh` por tolerancia parte en 0,05 mm (antes 0,01).
  - `kura_export_stl` y `kura_export_3mf` respetan `objectIds` también con la app conectada.
  - Las herramientas de un módulo apagado no se ofrecen y responden `module-disabled`.
- Proveedores de IA compatibles con OpenAI (DeepSeek, Qwen, OpenRouter, LM Studio).

### Seguridad y dependencias

- Las claves de IA ya no se guardan en `localStorage`: en la web quedan en memoria y en escritorio, en el llavero del sistema.
- Política de contenido estricta en escritorio y sin comandos nativos de lectura o escritura arbitraria.
- Límites contra archivos maliciosos al importar.
- `cross-spawn` 7.1.2, que resuelve cuatro alertas de seguridad; three.js 0.187, Vite 8 y TypeScript 7.

## [0.5.0] — 2026-11-21
### Identidad Oficial, 6 Idiomas, Temas WCAG con Preview y Distribución Nativa
- **Identidad visual oficial Kura3D:** integrados logotipo hero, ícono de app (`icon.ico` multi-resolución y PNGs), lockup horizontal y variante monocroma + **Splash Screen animada** de arranque.
- **Soporte multiidioma en 6 idiomas:** Español (`es`), English (`en`), Deutsch (`de`), Français (`fr`), हिन्दी (`hi`) y 中文 (`zh`) con paridad estricta de claves y cambio instantáneo en caliente.
- **Temas de color WCAG AA/AAA con vista previa en vivo:** 6 temas conmutables en caliente manteniendo **Obsidian Cyan** como tema por defecto (*Obsidian Cyan, Kura Prism, Carbon Pro, Nordic Slate, Forge Amber, Alto Contraste AAA*), cada uno con tarjeta de preview interactiva en *Ajustes → Apariencia*.
- **Instaladores multiplataforma y CI 100 % verde:** workflow de releases Tauri v2 para Windows (`.msi`/`.exe`), Linux (`.AppImage`/`.deb`) y macOS (`.dmg`), instalador nativo de Windows compilado, *code-splitting* web (`manualChunks`) y corrección de `mcp-server/vitest.config.ts` en CI.

## [0.4.0] — 2026-11-20
### Segmentación Estructural Local, Precisión CAD y Atajos Pro
- **Detección y segmentación estructural 3D 100 % local** (`PCA 3×3` + pliegues cóncavos/diedros + cierre de tapas) con reconocimiento de cuerpo, tanques, tubos, cúpulas y bloques, coloreo 3MF y extracción individual.
- **`PrecisionNumberInput`:** flechas `↑/↓`, `Shift` (10×), `Alt/Ctrl` (0.1×), rueda del ratón y *drag-scrub* horizontal a 60fps con 1 solo paso Undo.
- **Modificadores CAD en gizmo** (`Alt` clona al arrastrar, `Shift` escala proporcional, `Ctrl` snap), empuje con flechas, **ViewCube 3D interactivo**, Pro Tips contextuales, modal de Atajos (`?`) y **30 herramientas MCP**.

## [0.3.0] — 2026-11-20
### Herramientas Maker Pro e Interfaz Adaptativa
- **Generador automático de moldes y contra-moldes** (1 pieza, 2 mitades con llaves + embudo, Caja Madre para silicona/velas, Núcleo/Cavidad).
- **Proyección conformal de Texto y SVG sobre cualquier superficie** (relieve, grabado, incrustación multicolor a ras).
- **Validador estructural 3D** (voladizos > 45° en rojo, peso/filamento), **Simplificador/Refinador** (`simplify`/`refineToLength`), **Convex Hull**, **Roscas ISO M3–M20**, **Litofanía cilíndrica**, **Cortador de imagen**, **Alineación inteligente**, **Vista Rayos X**, **Materiales PBR**, **12 impresoras multi-marca** (Elegoo Centauri Carbon 1 & 2, Bambu Lab, Snapmaker, FlashForge), **3MF Multi-Slicer** e interfaz adaptativa (**Expandido / Compacto / Zen**).

## [0.2.0] — 2026-11-20
### Visual Obsidian Glow, Seguridad MCP y Blindaje GitHub
- Menú contextual clic derecho y resta rápida en 1 clic, **Paleta de Comandos (`Ctrl+K`)**, vista previa láser 3D de corte, etiquetas transparentes **100 % Local vs. IA Externa**, control ON/OFF/puerto/Bearer Token (`timingSafeEqual`)/Solo Lectura/Rate-Limit para MCP y blindaje del repositorio GitHub (`CODEOWNERS`, `CodeQL`, `Dependency Review`, branch protection).

## [0.1.0] — 2026-11-20
### Núcleo Inicial Nativo + Web
- Arquitectura Tauri v2 (Rust) + React + Three.js + **Manifold-3D WASM**, 8 primitivas, ahuecado, booleanas CSG *watertight*, corte con uniones (*dowel/peg/dovetail*), separar islas y colores, SVG, Imagen→Relieve, texturas, pintado 3D, STL/3MF/OBJ, 5 sistemas de unidades, servidor MCP base y Chat IA multi-proveedor.
