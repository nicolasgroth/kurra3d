<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/branding/kurra-studio-banner-oscuro.svg" />
    <img src="public/branding/kurra-studio-banner.svg" alt="Kurra Studio: una K de piedra y geometría 3D, modelado 3D para imprimir" width="800" />
  </picture>
</p>

<h1 align="center">Kurra Studio</h1>

<p align="center">
  <strong>Estudio abierto de modelado 3D para dejar cualquier pieza lista para imprimir</strong><br/>
  Creado por <strong>Nicolás Groth</strong> · <strong>ISGROTH — Innovación y Soluciones GROTH</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/versi%C3%B3n-0.6.4--beta-7c3aed?style=for-the-badge" alt="Versión 0.6.4 beta" />
  <img src="https://img.shields.io/badge/licencia-AGPL--3.0--or--later-0d9488?style=for-the-badge" alt="Licencia AGPL-3.0-or-later" />
  <img src="https://img.shields.io/badge/web_%2B_escritorio-Tauri_v2-0284c7?style=for-the-badge" alt="Web y escritorio" />
  <img src="https://img.shields.io/badge/motor-Manifold_WASM-f97316?style=for-the-badge" alt="Motor Manifold" />
  <img src="https://img.shields.io/badge/idiomas-ES_EN_DE_FR_HI_ZH-22c55e?style=for-the-badge" alt="6 idiomas" />
</p>

---

**Kurra Studio** (*kurra* es "piedra" en mapudungun) reúne en una sola herramienta lo que hoy está repartido en varias: importar o crear un modelo, cortarlo, ahuecarlo, unirlo con encajes, pintarlo por colores y exportarlo para tu slicer. Funciona en el navegador y como aplicación de escritorio, **100 % local**: la inteligencia artificial es opcional.

El trabajo del slicer (laminado, G-code, boquillas, soportes) queda fuera. Kurra Studio entrega archivos que los slicers abren sin sorpresas.

> **Estado: beta en desarrollo activo.** El avance de cada funcionalidad, con sus notas de calidad, está en el [tablero](docs/TABLERO.md). La versión web es la más probada; la aplicación de escritorio todavía tiene verificaciones pendientes.

## Capturas

Las capturas de abajo y las de las [guías](docs/guia/README.md) se generan desde la propia app con `npm run docs:capturas`, así no quedan desactualizadas.

![Estudio con una caja seleccionada, un cilindro y una esfera, y el inspector con sus parámetros](docs/guia/img/primeros-pasos-02-interfaz.png)

*El estudio: formas y escena a la izquierda, visor 3D con la cama de tu impresora y el inspector con medidas exactas a la derecha.*

![Dividir para imprimir: dos piezas A1 y B1 con el control de armado y las uniones](docs/guia/img/dividir-para-imprimir-02-resultado.png)

*Dividir para imprimir: una pieza más grande que la cama queda en piezas con código, uniones y animación de armado.*

![Medir la capacidad de un vaso: 48,8 mL](docs/guia/img/medir-03-capacidad.png)

*Medir: distancias, ángulos, áreas, volumen y cuánto líquido cabe en un recipiente.*

![Corte por plano con conectores](docs/guia/img/cortar-y-ahuecar-01-corte.png)

*Corte por plano con uniones: el plano naranja y los puntos azules marcan dónde irán los conectores.*

![Ajustes en tema claro e inglés](docs/screenshots/04-temas-e-idiomas.png)

*Seis idiomas y temas accesibles, claro y oscuro, desde Ajustes.*

## Qué funciona hoy

Todo lo de esta lista está implementado y habilitado en la app. Se actualiza cada vez que se cierra un tema. Lo marcado con «(en revisión)» ya se puede usar, pero todavía no pasa la QA en navegador y la evaluación independiente que exige el proyecto.

Pantalla mínima: **1024 px** de ancho; bajo eso la app avisa y sigue funcionando.

**Proyecto**
- **Acerca de** (en revisión): qué es el programa, cómo se construyó, su licencia y las bibliotecas abiertas que usa (desde Ajustes, la paleta de comandos o la insignia de versión junto al logo).
- **Datos del proyecto** (en revisión): descripción, notas, autor, fechas y tiempo de trabajo, guardados en el archivo y visibles en recientes.
- Proyectos `.kura` con escena, materiales, pintura e historial de deshacer, guardados **comprimidos** (la app sigue abriendo los formatos anteriores) y, en guardados largos, con el cuadro de avance. Se guardan y reabren proyectos grandes (todo lo que se puede importar y dividir); si una escena llega a no caber, la barra de estado lo avisa apenas pasa. Un modelo grande muy pintado se puede guardar siempre: el archivo lleva los pasos de Deshacer más recientes que caben (en la sesión el historial sigue completo) y la app lo avisa. Autoguardado y recuperación de borradores. En escritorio, la lista de recientes recuerda las rutas y reabre con un clic (se puede desactivar en Ajustes).
- Importar **STL, 3MF, OBJ y PLY**, varios archivos a la vez, por diálogo o arrastrando. Si un OBJ no dice qué eje va hacia arriba, el aviso ofrece **Enderezar**, que no toca lo que ya giraste a mano; si falta alguno de sus archivos de materiales, dice cuál. Lee los 3MF de slicers (componentes, instancias, colores de filamento) conservando las posiciones.
- **Ida y vuelta por 3MF exacta:** piezas, grupos, colores y posiciones se conservan al exportar y volver a abrir.
- **Aviso de unidades dudosas** al importar, con la corrección sugerida (por ejemplo «Escalar ×100») y un solo Deshacer.
- **Estado de la malla y Reparar malla:** el inspector dice si la malla está cerrada; si tiene agujeros o caras repetidas, un botón la repara y resume lo hecho, junto con la advertencia si hubo que cerrar un agujero grande. Reparar no da vuelta las partes que solo se cruzan ni convierte en hueco una parte que está entera dentro de otra; endereza lo que viene al revés y dice cuántas partes dio vuelta. Con miles de partes en una misma malla, o cientos de huecos, los huecos reales se conservan; lo que no se alcanza a comprobar queda sin tocar y se informa como «sin verificar». El inspector avisa cuando una malla cerrada trae partes al revés y ofrece repararla ahí mismo. Reparar conserva las partes cerradas chicas (puntos en relieve, pasadores, huecos chicos): solo quita restos que no se pueden imprimir, y el botón «Quitar diminutos» las quita si la persona lo pide. Las tolerancias siguen el tamaño del modelo, así que un archivo en metros se repara sin perder detalle, y las partes cerradas que se tocan conservan sus caras y su volumen. Una malla que ya está limpia no se toca, y las grietas se sueldan o se cosen en vez de taparse.
- Exportar **3MF, STL, OBJ con colores, GLB y PLY**, la escena completa o la selección; un grupo como un archivo o uno por objeto. STL, 3MF, OBJ y PLY salen con Z arriba, como los espera el laminador; en OBJ puedes elegir Y arriba para programas de modelado y animación.
- **Grupos y panel Escena** como árbol de capas: agrupar (`Ctrl+G`), plegar, ocultar, bloquear, renombrar y arrastrar.

**Modelado**
- Primitivas, texto 3D, unión, resta e intersección; **negativos** (`H`) que se restan todos juntos con «Aplicar restas»; antes de aplicar, la app dice qué se quita de qué, qué queda fuera de la vista y qué negativo no toca nada.
- **Piezas nuevas en un lugar libre y a la vista**, sin cruzarse con las demás, y **aviso antes de perder los parámetros** en toda operación que deja una pieza sin edición por medidas.
- **Medir** (`D`): distancia con imán, ángulo, área, volumen y **capacidad de un recipiente** hasta su rebalse, en mm, cm o pulgadas y mL o litros. Si un modelo trae partes que se cruzan sin estar unidas, el inspector y Medir dan el volumen real (el de la unión), también si las partes son huecas, y explican cuánto darían sumadas; separar cuerpos y separar por color lo avisan.
- **Corte por plano con conectores** (hasta 8 por corte: espiga, pasador, cola de milano) con holgura configurable, también en aros y piezas en L; al conservar una sola mitad, tú eliges dónde dejarla. Con modelos de cientos de miles de triángulos comprueba los conectores sin trabar la página, y si la malla está abierta ofrece repararla, con o sin conectores.
- **Ahuecado** con pared uniforme y orificio de drenaje, centrado en la zona más baja del hueco y hacia la cama; si ahí cortaría una pata, un tallo o un cuello, se corre o va más arriba y te avisa. También dice cuánta resina o polvo queda detrás de un paso muy delgado.
- **Motor protegido ante memoria agotada:** si el sistema no le da más memoria al motor geométrico, la operación se descarta con un aviso claro, la escena y el historial no cambian y la siguiente funciona sin recargar, también en el servidor MCP.
- **Moldes** de 1 pieza, 2 mitades, caja madre y núcleo/cavidad.
- **Roscas ISO M3–M64** con paso y holgura automáticos según la norma, y un aviso si con la holgura que pides la rosca casi no agarra, si la tuerca sale perforada o si el paso es demasiado fino para imprimir.
- **Asistentes**, con galería de miniaturas y deslizadores (en revisión): crea una caja con tapa, un llavero o una placa de enchufe respondiendo unas preguntas, con reglas en vivo y un solo paso de deshacer (**Insertar › Asistentes**).
- **Recipiente con tapa roscada** (en revisión): asistente de frasco con tapa que enrosca, rosca de paso grueso imprimible sin soportes, holgura radial y axial ajustable y comprobación de que la tapa enrosca (holgura mínima medida) antes de crear; el diálogo de roscas ISO crea además la pareja perno + tuerca o agujero + perno; por comando y MCP se comprueba si dos piezas ya colocadas enroscan, también con el agujero restado de un bloque ([guía](docs/guia/tapa-roscada.md)).
- **Acople de tubería** (en revisión): asistente de pareja macho/hembra para unir dos tubos o mangueras impresos, roscada (perfil imprimible sin soportes) o a presión (espiga cónica con tope y boca ensanchada), con el paso interior libre de punta a punta, tramo liso para pegar y comprobación de la holgura medida antes de crear ([guía](docs/guia/acople-de-tuberia.md)).
- **Alojamiento de imán**: un clic sobre una cara deja el hueco para un imán redondo, cuadrado o rectangular, con holgura, opción oculta y aviso de pared mínima; tus medidas se guardan como preajustes (**Insertar › Alojamiento de imán**).
- **Torreta para tornillo** (en revisión): un clic sobre una cara deja un poste con agujero para tornillo directo o inserto roscado (tabla de medidas M2 a M5 por verificar), con avisos de pared, agujero que atraviesa y choques; al aplicar las restas queda una sola pieza (**Insertar › Torreta para tornillo**).
- **Colocar agregados sin ratón** (en revisión): imán, torreta, colgar en el muro y paso de cable traen un bloque con selector de cara y un botón que los deja en el centro de esa cara; en caras curvas siguen la superficie. La torreta suma tornillo directo M5 (por verificar).
- **Colgar en el muro** (en revisión): un clic sobre la cara que va contra la pared deja un ojo de cerradura (entrada para la cabeza, ranura del cuello hacia arriba y cámara detrás) para tornillos de 3 a 5 mm, con avisos de pared detrás, borde, cara no vertical y ojos a distinta altura (**Insertar › Colgar en el muro**).
- **Paso de cable** (en revisión): un clic sobre una pared deja un agujero pasante redondo u ovalado (Ø 5, 8, 12; USB-C, micro-USB, cable plano, por verificar) con chaflán en las bocas; el largo se mide solo con rayos, con avisos de borde, de otro agregado cercano y de pared demasiado gruesa (**Insertar › Paso de cable**).
- Texto y SVG en relieve, grabado o incrustado sobre cualquier superficie ([guía](docs/guia/texto-textura-y-piezas.md)).
- Litofanías planas y cilíndricas, y cortadores desde una imagen (abren con base 2 mm y cuchilla de 12 mm; lo transparente de un PNG es fondo).
- Refinar mallas, alinear y distribuir en la cama.
- **Simplificar** para equipos con poca memoria, con vista previa del resultado en el visor antes de aplicar: «sin pérdida» (solo se aplica si no cambia la forma), por tolerancia (abre en 0,05 mm; un tope real de cuánto se mueve la superficie; si la malla no puede cumplirla, lo dice pronto y propone la tolerancia mínima que sí funciona) o por cantidad de triángulos, con un informe de antes y después (triángulos, volumen, agujeros pasantes, cuerpos y desviación medida) y un botón **Deshacer** en el aviso y en el informe. Si el resultado estropearía la pieza (pierde un agujero pasante de verdad, cambia el volumen más de 10 % o mueve la superficie más de un cuarto de su lado menor), se aplica la **versión segura** y el informe da los motivos y ofrece **Aplicar de todos modos**. Mientras corre, la barra muestra el tiempo transcurrido y uno estimado, y **Cancelar** o Escape lo cortan sin tocar la pieza. Se abre desde **Simplificar…** en el inspector, o desde el aviso de modelo pesado ya en «Por cantidad».
- **Suavizar malla** (en revisión): quita facetado y ruido de escaneos sin cambiar los triángulos, con aristas protegidas, zona pintada y vista previa antes de aplicar (**Acciones › Malla › Suavizar…**).
- **Detallar** (experimental, apagado por defecto): redondea el facetado de una malla gruesa sin inflarla. Con el módulo encendido en **Ajustes › Módulos**, **Acciones › Malla › Detallar** abre un panel con tolerancia, ángulo de aristas protegidas y tope de triángulos: «Calcular» muestra el informe medido (triángulos, desvío, volumen, medidas, aristas y regiones protegidas) sin tocar la escena, y «Aplicar» reemplaza la malla en un paso que se deshace. No crea detalle nuevo: redondea lo que el modelo ya trae facetado. También por comando y por la herramienta MCP `kura_detail_mesh` ([guía](docs/guia/modulos.md)).

**Preparación para imprimir**
- **Dividir para imprimir:** parte un modelo más grande que tu cama en piezas con código (A1, B1…), uniones (conectores o, en revisión, imanes enfrentados para que quede desmontable), marcas de pareja, animación de armado, «Preparar para imprimir» por placas y exportación de un archivo por pieza. Los cortes van en rejilla; **por las partes de la figura** (en los estrechamientos) y **a mano**, con planos inclinados, son formas experimentales que se encienden en **Ajustes › Módulos** («Por las partes de la figura» y «Cortes a mano», apagadas por defecto). También experimental y apagada, **por zonas**: «Detectar» colorea la figura por sus partes (cabeza, brazos, piernas); unes, vuelves a dividir o cortas a mano una zona, revisas el estado de cada frontera y si cada pieza cabe, y «Cortar por zonas» deja las piezas con el nombre de su zona en un solo paso que se deshace entero. Si el modelo trae varios cuerpos sueltos, solo se divide el principal (el de más volumen); los demás quedan enteros, con un aviso, y se dividen con «Volver a dividir». Las piezas que salen con pellizcos o abiertas se reparan solas, con un aviso; si una no se puede cerrar, la app pregunta si cortar igual o no cortar. Las astillas mínimas que deja el corte se descartan y ninguna pieza queda metida en otra. Si el modelo tiene partes que se cruzan sin estar unidas, Dividir las une antes de cortar y lo avisa, para que el volumen de cada pieza sea el real. Si el modelo está pintado, las piezas conservan la pintura de sus caras; las tapas de corte y los conectores quedan del color base. Si el modelo trae una parte al revés que no está dentro de otra, Dividir la deja fuera, entrega las partes buenas enteras y lo avisa. La cola de milano se arma con ranura pasante; si no, la unión lleva espiga.
- **Instrucciones de armado** (en revisión): tras dividir, pasos numerados desde la pieza base (qué pieza va con cuál, por qué cara, con cuántas espigas, imanes o pegamento y en qué dirección entra), avisos de unión débil o pieza que hay que sostener y lista de materiales; se leen en la app (cada paso resalta sus piezas) y se descargan en Markdown o HTML imprimible ([guía](docs/guia/dividir-para-imprimir.md#instrucciones-de-armado)).
- **Firmeza de las uniones** (en revisión): antes de dividir, el resumen dice cuántas uniones quedan firmes, regulares, débiles o para pegar, con el motivo y cómo corregirlas.
- Pintura 3D por caras para impresión multicolor, con separación por color.
- Detección de estructuras para separar un modelo en partes.
- Análisis de imprimibilidad: malla cerrada, voladizos, si cabe en la cama de su placa (el informe nombra esa cama y avisa si después la cambias) y peso aproximado ([guía](docs/guia/revisar-si-se-puede-imprimir.md)).
- **Orientar para imprimir** (en revisión): compara cómo apoyar la pieza en la cama (soporte aproximado, voladizo, base, altura y si cabe), con motivos claros, vista previa en el visor con las zonas en voladizo resaltadas y un paso para aplicar; no genera soportes.
- **Comprobar encaje:** choques (en mm³, con la profundidad medida como espesor real del solape) y holguras entre piezas y referencias, con las restas pendientes aplicadas en copia, una recomendación por par y la zona o la cota resaltada en el visor; un roce de menos de 0,01 mm es contacto y no choque, y dos piezas que solo se tocan en una arista o un punto se informan como que no encajan. No cambia la escena.
- Siluetas de cama de 12 impresoras (Elegoo, Bambu Lab, Snapmaker, FlashForge y genéricas).

**Estudio**
- **Diseño Foco** (opcional, en revisión): un segundo diseño de la interfaz, con paneles propios para mover, girar, escalar, transformar grupos, alinear y unir. Se cambia entre **Clásico** y **Foco** con el botón de la barra superior, con `F8` o desde la paleta de comandos; Clásico es el diseño por defecto y la elección se recuerda en el equipo. El proyecto, el historial y los comandos son los mismos. En Foco, la flecha de Importar guarda copias locales de los modelos recientes, que se pueden olvidar una a una ([guía](docs/guia/foco.md)).
- **Placas** (en revisión): varias camas en un mismo proyecto, con una **tira de placas** rediseñada abajo en el visor. Crea placas con **+ Placa**, renómbralas, mueve piezas entre ellas (menú, paleta o arrastrando) y mira «Fuera de volumen» por placa. Cada placa puede tener **su propia cama** (dos impresoras en un proyecto) y una **nota** de hasta 500 caracteres, con el lápiz de la tira; la nota se guarda en el proyecto y en el 3MF de escena.
- **Vistas Imprimir / Armado / Libre** (en revisión): el selector está al inicio de la tira de placas; en Armado se ve la figura junta y se puede mover y editar sin cambiar el lugar de cada pieza en su placa; un deslizador separa las piezas para verlas «explotadas».
- **Patrón** (en revisión): **Acciones › Posición y tipo › Patrón…** repite una pieza en fila, rejilla o alrededor de un eje (con vista previa fantasma en el visor) o la refleja con copia; las copias quedan en un grupo con nombre y en un solo paso de deshacer. ([guía](docs/guia/patrones.md)).
- **Repartir en placas** (en revisión): reparte las piezas entre placas con vista previa: compacto, una placa por color, por grupo o por objeto; cada pieza queda apoyada en la cama y sin pisar a otra. Las partes de una misma pieza de un 3MF (por ejemplo, la base y el logo de un llavero de dos colores) se mueven juntas, sin separarse; si imprimes un color por placa, desmarca «Mantener juntas las partes de cada pieza» y cada parte se reparte por su cuenta.
- **Exportar por placa** (en revisión): con piezas en varias placas, un 3MF con todas las placas o un archivo por placa en un ZIP (STL siempre en ZIP).
- **3MF para el laminador** (en revisión): en **Exportar › 3MF**, la sección **Laminador** carga una vez un proyecto guardado desde tu laminador; con él, el 3MF abre con sus bandejas, nombres, filamento por pieza y colores (hay que elegir cargar el archivo completo). De ese proyecto solo se toman la versión y los nombres de perfil. Probado en Elegoo Slicer con 1, 3 y 5 placas, y abierto bien en OrcaSlicer; aún no en Bambu Studio.
- **Placas de laminador** (en revisión): al importar un 3MF de Bambu Studio u OrcaSlicer con placas, se pueden convertir en placas reales.
- **Piezas con sus partes en el 3MF:** al exportar a 3MF, las partes de una misma pieza (por ejemplo, la base y el logo de un llavero de dos colores importado de un 3MF) llegan al laminador como un solo objeto con sus partes, cada una con su filamento. La casilla «Exportar cada pieza como un objeto con sus partes» de **Exportar › 3MF**, marcada por defecto, permite sacarlas sueltas como antes. Un 3MF de laminador con varias bandejas, importado y exportado sin convertirlo en placas, vuelve a tener cada bandeja en su lugar de la cama.
- **Barra flotante** (en revisión) junto al objeto seleccionado, fuera de la pieza, con las acciones más usadas a un clic, una paleta de colores y **Alt+.** para llegar a ella con el teclado; se oculta mientras hay un panel de operación abierto.
- **Arrastrar para mover**: el objeto seleccionado se arrastra sobre su plano horizontal; en las vistas de frente y de lado, en vertical (en revisión).
- **Paneles con un solo patrón** (en revisión): «Volver» en todos los paneles y herramientas, y un solo Esc para cerrar.
- 6 idiomas, 6 temas en claro y oscuro con contraste verificado, y modo compacto.
- **Avance y Cancelar** (en revisión): toda operación larga muestra el mismo cuadro, con su nombre, la fase, el tiempo y **Cancelar** (o Esc). Cancelar pregunta antes, y deja la escena como estaba; la pregunta se apaga en **Ajustes › Proyecto y medidas** ([guía](docs/guia/avance-y-cancelar.md)).
- **Centro de mensajes** (en revisión): a lo más dos mensajes a la vista (el nuevo y el último que pide atención), que no tapan el trabajo; los resultados traen **Deshacer**; iconos de errores, advertencias e información junto al rótulo de la cama, cada uno con su histórico de la sesión; un mensaje con un botón (**Reparar malla**, **Deshacer**) no se pierde mientras el botón sirva ([guía](docs/guia/mensajes.md)).
- Uso por teclado: atajos, paleta de comandos (`Ctrl/⌘+K`), lista de escena y menús navegables. El foco no se escapa de los diálogos, vuelve a quien los abrió y siempre se ve. En los campos numéricos de los paneles, Escape primero deshace lo escrito y después cierra el panel.
- **Módulos**: las funcionalidades se pueden apagar y encender en **Ajustes › Módulos**; un módulo apagado desaparece del menú, la paleta, la barra de vista y los atajos, y sus herramientas MCP dejan de ofrecerse. Por ahora los módulos son **Vista de corte**, **Comprobar encaje** y **Dividir para imprimir**, con sus formas experimentales **Cortes a mano**, **Por las partes de la figura** y **Dividir por zonas** (apagadas por defecto; apagar Dividir las apaga también), y **Detallar**, experimental y apagado por defecto; el resto se irá sumando ([guía](docs/guia/modulos.md)).
- **Vista de corte** (tecla `X`): corta las piezas con un plano horizontal, vertical o inclinado para ver el interior, con la sección rellena y los huecos vacíos; informa el área y si la sección cierra, y avisa si la malla está abierta. No cambia la geometría. También se mide desde el MCP (`kura_measure_section`), con o sin la app ([guía](docs/guia/vista-de-corte.md)).
- Campos numéricos que aceptan expresiones y unidades (`10+5`, `2cm`).

**Inteligencia artificial (opcional)**
- Asistente local sin conexión que entiende órdenes simples en español e inglés.
- Proveedores externos: Anthropic, OpenAI, Gemini, Ollama y **cualquier API compatible con OpenAI** (DeepSeek, Qwen, OpenRouter, LM Studio). En escritorio las claves se guardan en el llavero del sistema.
- **Servidor MCP** con 78 herramientas `kura_*` para que un agente externo opere el mismo motor de la app y reciba sus avisos y el motivo de cada error, con la app abierta o sin ella, con token obligatorio, modo solo lectura y carpeta de exportación acotada. Guía de uso, seguridad y ejemplos en [docs/MCP.md](docs/MCP.md); detalle técnico en [mcp-server/README.md](mcp-server/README.md).

## Guías

Paso a paso con capturas, para quien imprime y no programa: [**índice de guías**](docs/guia/README.md).

[Primeros pasos](docs/guia/primeros-pasos.md) · [Clásico y Foco](docs/guia/foco.md) · [Módulos](docs/guia/modulos.md) · [Avance y Cancelar](docs/guia/avance-y-cancelar.md) · [Importar y reparar](docs/guia/importar-y-reparar.md) · [Mensajes](docs/guia/mensajes.md) · [Suavizar](docs/guia/suavizar.md) · [Dividir para imprimir](docs/guia/dividir-para-imprimir.md) · [Cortar y ahuecar](docs/guia/cortar-y-ahuecar.md) · [Sólidos negativos y restas](docs/guia/solidos-negativos-y-restas.md) · [Objetos de referencia](docs/guia/objetos-de-referencia.md) · [Comprobar encaje](docs/guia/comprobar-encaje.md) · [Revisar si se puede imprimir](docs/guia/revisar-si-se-puede-imprimir.md) · [Vista de corte](docs/guia/vista-de-corte.md) · [Orientar para imprimir](docs/guia/orientar-para-imprimir.md) · [Grupos y escena](docs/guia/grupos-y-escena.md) · [Medir](docs/guia/medir.md) · [Colores y pintura](docs/guia/colores-y-pintura.md) · [Generadores](docs/guia/generadores.md) · [Texto, textura y piezas](docs/guia/texto-textura-y-piezas.md) · [Asistentes](docs/guia/asistentes.md) · [Patrón](docs/guia/patrones.md) · [Recipiente con tapa roscada](docs/guia/tapa-roscada.md) · [Acople de tubería](docs/guia/acople-de-tuberia.md) · [Alojamiento de imán](docs/guia/alojamiento-de-iman.md) · [Exportar](docs/guia/exportar.md) · [Guardar y recuperar](docs/guia/guardar-y-recuperar.md) · [Servidor MCP](docs/MCP.md) · [Ajustar a la impresora](docs/guia/ajustar-a-la-impresora.md) · [Torreta para tornillo](docs/guia/torreta-para-tornillo.md) · [Colgar en el muro](docs/guia/colgar-en-el-muro.md) · [Paso de cable](docs/guia/paso-de-cable.md) · [Placas](docs/guia/placas.md)

## En camino

Lo que falta, en el orden del [roadmap](docs/ROADMAP.md). El detalle está en el [tablero](docs/TABLERO.md) y lo que entra en el cierre de diciembre, en [docs/PLAN_CIERRE_24_DIC.md](docs/PLAN_CIERRE_24_DIC.md).

**Lo siguiente**
1. Cerrar la revisión de lo marcado «(en revisión)» arriba.
2. Deslizadores también en las formas básicas del inspector.
3. **3MF con bandejas** verificado en Bambu Studio, y **multimaterial** en los cinco laminadores.
4. **Dividir por zonas**, que hoy es un módulo experimental apagado: pulir la interfaz (foco, teclado y disposición) antes de encenderlo por defecto.

**Más adelante**
- Dividir: uniones vinculadas, cortes que sigan una curva.
- Encajes: clips y biblioteca de conectores.
- Edición: instancias, tiradores en las caras, modificadores no destructivos.
- **Estudio configurable:** paneles móviles, pestañas de proyecto, atajos editables y línea de comandos.
- Tutorial interactivo, e imagen por paso en las instrucciones de armado.
- **Extensiones de terceros**, con las reglas ya escritas en [docs/EXTENSIONES.md](docs/EXTENSIONES.md).
- Instaladores firmados para Windows, Linux y macOS (los que se compilan hoy no llevan firma).

**Fuera de alcance:** laminado, G-code, soportes y control de impresoras.

## Instalación y desarrollo

**Instalador para Windows (versión preliminar, sin firmar):** en la página de [versiones](https://github.com/nicolasgroth/kurra3d/releases). Linux y macOS, por ahora, se compilan desde el código.

Requisitos: **Node.js 22.22.2 o superior de la rama 22, 24.15 o superior de la rama 24, o 26 en adelante**. Para la aplicación de escritorio, además **Rust estable** y los [requisitos de Tauri v2](https://tauri.app/start/prerequisites/).

```bash
# Dependencias
npm install
npm --prefix mcp-server install

# Versión web
npm run dev
npm run build

# Aplicación de escritorio (Windows, Linux, macOS)
npm run tauri:dev
npm run tauri:build
npm run instalador   # compila y deja los instaladores de Windows, con sus sumas SHA-256, en instaladores/

# Servidor MCP
npm run mcp:build
npm run mcp:start

# Pruebas
npm test
npm run mcp:test
npm run test:e2e

# Guías: regenerar capturas y comprobar enlaces
npm run docs:capturas
npm run docs:enlaces
```

GitHub corre además, en cada cambio, el recorrido del flujo principal (`e2e/flujo-principal.spec.ts`: importar, dividir, comprobar encaje, repartir, exportar, guardar y reabrir) contra la compilación de producción. Para correrlo en tu equipo, sirve `dist` y pasa su dirección: `KURA_URL=http://127.0.0.1:4173/ npx playwright test e2e/flujo-principal.spec.ts --project chromium` (con `npx vite preview` en otra terminal).

## Tecnología

React 19, TypeScript y Vite · Three.js con react-three-fiber · Zustand · [Manifold](https://github.com/elalish/manifold) en WebAssembly como motor geométrico · Tauri v2 con Rust para el escritorio.

Todas las dependencias tienen licencias compatibles con AGPL-3.0-or-later (MIT, Apache-2.0, BSD, ISC, MPL-2.0, LGPL, GPL-3.0, AGPL-3.0).

## Cómo se construye

Kurra Studio se desarrolla con agentes de IA organizados en tres equipos independientes: desarrollo, QA y evaluación. Cada funcionalidad recibe una nota de 1 a 100 en código y en funcionalidad, con evidencia, y la usabilidad se evalúa al cerrar una versión. El mínimo para darla por lista es 85; las excepciones las decide el autor y quedan anotadas. Las reglas están en [CLAUDE.md](CLAUDE.md) y las notas en [docs/EVALUACIONES.md](docs/EVALUACIONES.md).

## Documentación

- [Guías de uso](docs/guia/README.md) · [Servidor MCP: guía](docs/MCP.md)
- [Tablero de funcionalidades](docs/TABLERO.md) · [Plan de cierre de diciembre](docs/PLAN_CIERRE_24_DIC.md) · [Lo que sigue después](docs/ANEXO_DESPUES_DEL_24.md)
- [Roadmap y prioridades](docs/ROADMAP.md)
- [Registro de funcionalidades](docs/FUNCIONALIDADES.md)
- [Evaluaciones de calidad](docs/EVALUACIONES.md)
- [Consultas pendientes](docs/CONSULTAS_PROYECTO.md) · [Decisiones tomadas](docs/DECISIONES.md)
- [Reglas para extensiones](docs/EXTENSIONES.md)
- [Backlog detallado](docs/PLAN_DESARROLLO.md)
- [Servidor MCP](mcp-server/README.md)
- [Historial de versiones](CHANGELOG.md) · [Seguridad](SECURITY.md) · [Cómo contribuir](CONTRIBUTING.md)

## Contribuir y apoyar

El proyecto es de código abierto y los aportes son bienvenidos: errores, traducciones, ideas y código. Lee [CONTRIBUTING.md](CONTRIBUTING.md) antes de empezar. Agregar un idioma no requiere programar; está explicado en [docs/EXTENSIONES.md](docs/EXTENSIONES.md).

## Licencia

Kurra Studio se distribuye bajo **GNU AGPL-3.0-or-later** (ver [LICENSE](LICENSE) y [NOTICE](NOTICE)).
Puedes usar, estudiar, modificar y redistribuir el programa; si lo distribuyes o lo ofreces como servicio por red, debes entregar el código fuente de tus cambios bajo la misma licencia.

Las versiones publicadas hasta el commit `5bc2699` inclusive se distribuyeron bajo licencia MIT.

---

<p align="center">
  © 2026 <strong>Nicolás Groth</strong> · <strong>ISGROTH — Innovación y Soluciones GROTH</strong> · <a href="LICENSE">Licencia AGPL-3.0-or-later</a>
</p>
