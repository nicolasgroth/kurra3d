# Tablero de Kurra Studio

**Actualizado el 7 de diciembre de 2026.** Muestra qué funciona hoy, qué le falta a cada función y qué viene. El historial de lotes, pruebas y evaluaciones está en otros archivos (ver el final).

## En corto: hoy, 26 de noviembre

**Notas a ciegas vigentes** (mínimo 85): funcional **86** · código **85** · usabilidad **81** en la última evaluación completa. En las dos funcionalidades más bajas, última ronda: placas **84** y Simplificar **72**; los cuatro defectos que encontró ya están corregidos, sin reevaluar todavía.

**Pruebas en `main`:** 4916 del programa y 234 del servidor MCP, en verde. Recorridos de navegador de lo nuevo, todos en verde: patrones 23, Dividir a mano 2, partes de la figura 1, tapa roscada 3, acople de tubería 2, instrucciones de armado 2, arrastre 15, escala de grupo 2, Simplificar 52.

Cerrado (28-nov, usabilidad 87): centro de mensajes (un solo mensaje emergente e iconos de errores, advertencias e información con su histórico). En revisión por decisión del autor (28-nov): placas, 83 en su décima ronda tras dos lotes de usabilidad. Corregido el 28-nov: el desfase entre vista previa y hueco creado en los agregados (imán). Simplificar: cerrado el 29-nov con motor nuevo (meshoptimizer): usabilidad **86** (28-nov) y funcional **86** (29-nov, tercera ronda). Las seis funcionalidades de la noche del 26 se evaluaron a ciegas el 27: ninguna llega al mínimo de 85 en usabilidad y dos tampoco en funcional (las dos variantes de Dividir). No se lanzaron correcciones: el autor pidió revisar el consumo y el rumbo antes de seguir.

Lo que entró hoy y está en `main`:

- **Dividir con cortes a mano e inclinados**, y conmutador para ver solo las piezas. Evaluado el 27-nov: usabilidad 72, funcional 84 (mínimo 85).
- **Dividir por las partes de la figura** (cortes en los estrechamientos). Evaluado el 27-nov: usabilidad 72, funcional 80 (mínimo 85).
- **Recipiente con tapa roscada** y **pareja de roscas que enrosca**, con comprobación de holgura. Evaluado el 27-nov: usabilidad 80, funcional 90 (mínimo 85).
- **Patrón** lineal, en rejilla, circular y espejo. Evaluado el 27-nov: usabilidad 83, funcional 90 (mínimo 85).
- **Acople de tubería** roscado o a presión. Evaluado el 27-nov: usabilidad 82, funcional 89 (mínimo 85).
- **Instrucciones de armado** después de dividir, con descarga en Markdown y HTML. Evaluado el 27-nov: usabilidad 81, funcional 86 (mínimo 85).
- **Corregido:** la barra flotante tapaba el agarre vertical al escalar un grupo; foco y encuadre en Simplificar; «Escena vacía» sobre la vista previa de un asistente; la cámara muestra todas las copias del patrón.
- **Corregido:** con la vista inicial, arrastrar una pieza la movía en vertical en vez de sobre la cama.
- **Tira de placas rediseñada:** el selector Imprimir / Armado / Libre y los controles de Armado viven en la tira; el visor queda libre a 1024 px.
- **3MF que el laminador abre con sus bandejas:** con un «proyecto de ejemplo» de tu laminador (Exportar › 3MF › Laminador) llegan bandejas, nombres, filamento por pieza y colores. Probado por el autor en Elegoo Slicer y OrcaSlicer.
- **Corregido:** los 3MF exportados perdían nombres y filamentos en laminadores de la familia Orca.
- **Proyecto `.kura` comprimido** (formato 6) y guardado más rápido: de unos 4 s a unos 2 s en un modelo de 478 mil triángulos.
- **Licencia AGPL-3.0-or-later** en todo el proyecto, recetas incluidas, con acuerdo de contribuyentes vigente y enlace al código fuente en «Acerca de».
- **De la noche anterior:** paneles con un solo «Volver», vistas de placas, repartir, cama por placa, Simplificar con vista previa, imanes rectangulares, firmeza de uniones, datos del proyecto, galería de Asistentes, arrastre por plano.

Qué falta verificar:

- Evaluación a ciegas de las seis funcionalidades de la noche, y reevaluación de placas y Simplificar.
- «Por las partes de la figura» con figuras reales: en las pruebas con modelos de terceros solo una de cinco tuvo un estrechamiento útil; en figuras con pelo o capa vuelve a los cortes rectos y lo dice.
- Los cuatro defectos de la última evaluación están corregidos y con recorrido de navegador (aviso y ajuste a la cama al arrastrar entre placas; informe de Simplificar tras «Aplicar de todos modos»; tolerancia pedida; Enter hace vista previa). Falta reevaluar.
- Si la barra de avance del guardado se ve en un equipo con tarjeta gráfica (consulta abierta).
- El 3MF con bandejas en Bambu Studio (el autor no lo tiene).
- En navegador: dividir con imanes cuadrados o rectangulares y exportar por placa a ZIP con camas distintas.

## En corto: lo que viene

**Orden vigente desde el 30 de noviembre** (aprobado por el autor; ver [el diseño](diseno/CARRILES_MODULOS_Y_DIVIDIR.md)). Primero se cierra lo funcional; la interfaz y la usabilidad van después, en una etapa propia.

1. Dividir con cortes a mano: **experimental** desde el 30-nov. Carril funcional con dos rondas de corrección: 81, 74 y 74 (mínimo 85). Las correcciones están en `main`; guía pendiente.
2. Registro de módulos (cada funcionalidad se activa o desactiva desde Ajustes) y **Vista de corte** como primer módulo ([ver el diseño](diseno/REGISTRO_DE_MODULOS.md)). Lote 1, el registro con «Rayos X» como primer módulo: **cerrado el 30-nov** en el carril funcional, código **87** (mínimo 85; primera ronda 84); guía pendiente. Lote 2, Vista de corte (orientación, tapa y medición; reemplaza a «Rayos X» en el mismo botón y la tecla X): **cerrado el 1-dic** en el carril funcional, funcional **92** (mínimo 85; primera ronda 84); guía pendiente.
   - **Migrar «Comprobar encaje» al registro de módulos** (primera migración de una funcionalidad existente; sin cambio de comportamiento): **cerrado la noche del 2-dic** en el carril funcional, funcional **94** y código **86** (mínimo 85), en la primera ronda; guía pendiente. Ya es el módulo `kura.fit-check` y se apaga en Ajustes › Módulos.
3. **Dividir por zonas de la figura:** el programa propone zonas en colores, el usuario las junta o subdivide, y se corta con planos entre zonas. Reemplaza a «Por las partes de la figura», que no recibe más trabajo. [Diseño](diseno/DIVIDIR_POR_ZONAS.md) **aprobado el 3-dic**; 4 lotes en el carril funcional, uno a la vez:
   - Lote 1, zonas por ramas, edición y plan (solo lectura): **cerrado el 3-dic** en el carril funcional, funcional **86** y código **87** (mínimo 85; código 83 y 84 en las rondas anteriores, dos correcciones); guía pendiente. Por decisión del autor, las ramas se buscan en una copia reducida y el criterio de rendimiento quedó en 15 s y 25 s (medido: 7,1 s y 5,2 s). Ya en `main`; quedan abiertas las preguntas de la [consulta 5](CONSULTAS_PROYECTO.md). Para el lote 2: fronteras `dirty` en cadenas de zonas, «volver a dividir» en mallas grandes, validar la malla y la cama antes de detectar, cálculo de cama común con Dividir.
   - Lote 2, corte local, uniones y piezas (escritura): **cerrado el 3-dic** en el carril funcional, con funcional **88** y código **88** (mínimo 85; en la primera ronda código dio 84 y hubo una corrección); guía pendiente. Antes de evaluar se detuvo dos veces por un cuerpo nulo en Saitama. Nacía en la resta del corte por zonas y se arregló armando el resto sin resta. Por decisión del autor, el tope de Saitama quedó en 90 s (medido: 49 s; el busto 48 s, con tope de 180 s). Ya está en `main`. Pendiente: unir antes de cortar deja aristas sin par en el núcleo (arreglado el 4-dic de noche, ver más abajo), Saitama da `ASSEMBLY_BLOCKED`, y quedan abiertas las [consultas 6 y 7](CONSULTAS_PROYECTO.md). Sobre la 7: el lote mecánico «suite estable» (noche del 3-dic) quedó **sin unir** en `test/suite-estable`. La caída de la suite viene de un acceso fuera de límites en el WASM de Manifold y no se corrige con la configuración de pruebas. El 4-dic, el lote de diagnóstico `fix/manifold-fuera-de-limites` quedó **diagnosticado, sin arreglo**. Si la memoria del WASM no puede crecer, Manifold escribe sobre la dirección 0. La causa de las fallas de las pruebas no se demostró: hoy no se reprodujeron. Quedan opciones y decisiones para el autor en la consulta 7; unir solo el caso «por tolerancia» sigue abierto.
   - Lote 3, Dividir como módulo: **cerrado el 4-dic de madrugada** (trabajo de noche del 3-dic) en el carril funcional, con funcional **90** y código **87** (mínimo 85; código 80 y 84 en las rondas anteriores, dos correcciones). Ya en `main`. Dividir es el módulo estable `kura.split`; «Cortes a mano» (`kura.split-manual`), «Por las partes de la figura» (`kura.split-natural`) y «Dividir por zonas» quedan como módulos experimentales apagados que requieren Dividir y se encienden en Ajustes › Módulos. Guía pendiente, también la de «Cortes a mano» y la de «Por las partes de la figura» (sus capturas necesitan el módulo encendido; la configuración de capturas ya lo hace). Decisiones del desarrollador para revisar en la [consulta 8](CONSULTAS_PROYECTO.md); lo que falta para 100, en `docs/EVALUACIONES.md` (3-dic, noche, lote 3).
   - **Protección del motor ante memoria agotada** (consulta 7, letra d; fuera de la serie de zonas): **cerrado el 4-dic** en el carril funcional, con funcional **90** y código **87** (mínimo 85; funcional 79 en la primera ronda, una corrección). Ya en `main`. Si la memoria del WASM de Manifold no puede crecer, la operación se descarta con un error de memoria en los 6 idiomas, la escena y el historial no cambian y la siguiente funciona sin recargar, en la app y en el servidor MCP. Queda anotado, sin arreglar: sin la app, el servidor MCP puede quedar colgado hasta reiniciarlo. Decisiones para revisar en la [consulta 9](CONSULTAS_PROYECTO.md). Guía pendiente: el aviso, en la guía de Mensajes.
   - **Unir zonas antes de cortar** (`fix/zonas-unir-antes-de-cortar`, pendiente del lote 2): **cerrado el 4-dic de noche** en el carril funcional, con funcional **88** y código **86** (mínimo 85, primera ronda, sin correcciones). Ya en `main`. Reproducido en el muñeco (cabeza unida al torso: el núcleo salía con 58 y 60 aristas sin pareja); el corte que pasa justo por vértices se repite con el plano corrido 0,001 mm y, si tampoco suelda, falla con `ZONES_CUT_FAILED`. Sin zonas unidas, el resultado es idéntico al de antes; Saitama se corta en 40 s. Queda abierta la [consulta 10](CONSULTAS_PROYECTO.md): la pieza z3 de Saitama trae pellizcos de la fuente (14 aristas sin pareja al soldar, también sin unir zonas y en `main`). Guía pendiente.
   - Lote 4, panel básico de «Por zonas»: **cerrado el 5-dic** en el carril funcional, con funcional **88** y código **88** (mínimo 85). Ya en `main`. La noche del 4-dic quedó sin unir (funcional 84 → 88; código 79 → 84 → 80 tras las dos correcciones permitidas); el autor aprobó el 5-dic una tercera ronda acotada a tres cambios ([consulta 11](CONSULTAS_PROYECTO.md), opción a) y dos evaluadores nuevos dieron 88 y 88 sobre el código final. Con el módulo encendido, Dividir ofrece «Por zonas»: detectar, unir, volver a dividir, corte propio, renombrar, deshacer la edición, estado de cada frontera en texto, «Cabe» o «No cabe» y «Cortar por zonas». La capa colorea también con la figura movida, girada o escalada, y moverla después de detectar pide volver a detectar. El módulo sigue experimental y apagado por defecto. Pendiente sin lote: zonas «En ciclo» en figuras reales que obligan a unir a mano, tiempos en mallas grandes y la huella recalculada en el hilo principal (detalle en `EVALUACIONES.md`). Guía pendiente.
4. **Detallar** (lo contrario de Simplificar): [diseño](diseno/DETALLAR.md) **aprobado el 5-dic** con las cuatro opciones recomendadas: módulo nuevo `kura.detail` (experimental, apagado) y «Refinar» sin cambios por ahora; proteger solo la región que se infla; tope de 300 mil triángulos por defecto y 1 millón como máximo. 2 lotes en el carril funcional, uno a la vez, 10 a 12 puntos:
   - Lote 1, motor, comando y herramienta: **cerrado el 6-dic de madrugada** (trabajo de noche del 5-dic) en el carril funcional, con funcional **90** y código **86** (mínimo 85; en la primera ronda funcional 74 y código 88, una corrección). Ya en `main`. Es el módulo `kura.detail`, experimental y apagado por defecto, con el comando `detail_mesh` y la herramienta `kura_detail_mesh` (con la app y sin ella); todavía sin acción de menú ni panel, que llegan con el lote 2. Los 10 criterios se cumplen, el 10 con una precisión: por el comando, con el tope en 1 millón la esfera llega a 641 904 triángulos (por la regla ×3 del diseño), y el tiempo a 1 millón se midió con los mismos pasos internos (1,1 millones en 5 s; tope 15 s). La corrección cambió cómo se protege una región que se infla: en vez de repetir las tangentes, esa cara vuelve a su posición original y el resto se detalla. Con eso los modelos reales simplificados, que antes nunca aplicaban, ahora aplican con 32 % a 72 % de la figura detallada. Decisiones y límites para revisar en la [consulta 12](CONSULTAS_PROYECTO.md); lo que falta para 100, en `docs/EVALUACIONES.md` (5-dic, noche). Guía pendiente.
   - Lote 2, panel básico: **cerrado el 6-dic** en el carril funcional, con funcional **90** y código **86** (mínimo 85, primera ronda, sin correcciones). Ya en `main`. Con el módulo encendido, Acciones › Malla ofrece «Detallar» (también en la paleta) y abre su panel sobre el objeto elegido: el texto fijo de lo que no promete, tolerancia, ángulo de aristas protegidas y tope de triángulos, «Calcular» (informe sin tocar la escena) y «Aplicar» (un paso; Ctrl+Z lo devuelve), avisos en texto y malla abierta con «Reparar malla». El módulo sigue experimental y apagado por defecto. Después de evaluar se reescribió el aviso de «sin cambio» (solo texto, en los 6 idiomas), porque con un tope bajo decía algo falso. Pendiente sin lote: el informe puede quedar obsoleto si la malla cambia mientras calcula, «Reparar malla» no muestra un fallo de la reparación, con tope bajo el motor entrega dos avisos juntos, y una región protegida deja caras planas subdivididas (motor). El autor decidió el 6-dic que Detallar se queda como módulo apagado ([consulta 12](CONSULTAS_PROYECTO.md)); no se abre otro trabajo sobre Detallar. Lo que falta para 100, en `docs/EVALUACIONES.md` (6-dic). Guía pendiente.
5. **Cola nacida de las respuestas del autor del 6-dic** (por empezar; sin fecha ni orden acordado, cada lote con criterios fijos antes de programar; detalle en `CONSULTAS_PROYECTO.md` y `TRASPASO.md`):
   - Unir el arreglo del caso lento de la suite de pruebas (consulta 7, opción a): **cerrado la noche del 6-dic**, con código **86** (mínimo 85; 80 en la primera ronda, una corrección). Ya en `main`. Solo pruebas: el caso «por tolerancia» de Simplificar baja a un toro de 32 segmentos (14,7 s en la suite final, antes unos 25 s, con tope de 30 s) y la variante de 64 segmentos pasa a `npm run test:perf`. Sin guía: no cambia nada de lo que ve la persona.
   - Simplificar: bajar el tope de volumen de 25 % a 10 %, con error sobre eso (consulta 2): **cerrado la noche del 6-dic** en el carril funcional, con funcional **92** y código **86** (mínimo 85, primera ronda, sin correcciones). Ya en `main`. Ningún resultado aplicado de «Por cantidad» o «Por tolerancia» cambia el volumen más de 10 %: sobre eso se aplica la versión segura o se rechaza, como antes sobre 25 %. Con meshoptimizer, la esfera y el cilindro al 25 % quedan bajo el tope (−8,7 % y −7,8 %) y se siguen aplicando; los pedidos de 11 a 22 % pasan a la versión segura (detalle en la consulta 2). Guía al día (solo texto, sin capturas nuevas).
   - «Por zonas»: un cuerpo suelto simple, como una base, queda como una sola zona (consulta 5). La consulta 18 lo resolvió el 7-dic («Solo el principal»): **cerrado el 7-dic** en el carril funcional, con funcional **91** y código **88** (mínimo 85, primera ronda; después se arregló el desempate que señaló el evaluador funcional), ya en `main` (lote `feat/zonas-cuerpo-principal`). En «Ramas», con varios cuerpos sueltos solo se divide el principal (el de mayor volumen); los demás quedan como una zona cada uno, con el aviso `ZONES_BODIES_KEPT_WHOLE`, y se dividen con «Volver a dividir», que da las mismas zonas que antes daba la detección. Saitama pasa de 13 a 6 zonas y detecta más rápido. Pendiente sin lote: cada edición después de volver a dividir un cuerpo grande rearma la copia reducida (unos 11 s en Saitama), y el aviso no sale con mallas de normales invertidas; lo que falta para 100, en `docs/EVALUACIONES.md` (7-dic). Guía pendiente.
   - «Por zonas»: reparar lo que la fuente trae mal y, si no se puede, preguntar a la persona (consultas 10 y 19): **cerrado el 7-dic** en el carril funcional, con funcional **86** y código **86** (mínimo 85, primera ronda; después se arreglaron dos hallazgos chicos), ya en `main` (lote `feat/zonas-reparar-o-preguntar`). Cada pieza con pellizcos o abierta pasa por la reparación verificada y se acepta si cierra y su volumen cambia menos de 1 %, con aviso; si una sigue abierta, el panel pregunta «Cortar igual» o «No cortar» (parámetro `onOpenPieces` en el comando y el MCP). En Saitama, z2 sale reparada sin cambio de volumen (6,2 s de reparación). Pendiente sin lote: responder la pregunta vuelve a calcular el corte entero, y una pieza que la reparación cierra conserva sus uniones «para pegar»; lo que falta para 100, en `docs/EVALUACIONES.md` (7-dic). Guía pendiente.
   - Dividir: las piezas de un modelo ahuecado conservan el hueco, como ya pasa en «Por zonas» (consulta 6; respondida el 6-dic): **cerrado la noche del 6-dic** en el carril funcional, con funcional **91** y código **87** (mínimo 85, primera ronda, sin correcciones), ya en `main` desde el 7-dic (lote `fix/dividir-conserva-hueco`). Lo coordinó el orquestador con agentes directos, sin sesión de lote (excepción anotada el 7-dic en `docs/DECISIONES.md`). La pieza que contiene la cavidad ya no sale maciza ni avisa volumen distinto, y los conectores ya no caen dentro del hueco; donde la pared no alcanza, la unión queda «para pegar». Un modelo macizo da lo mismo que antes. Pendiente sin lote: los planos inclinados con un modelo ahuecado no tienen prueba propia; lo que falta para 100, en `docs/EVALUACIONES.md` (6-dic, noche). Guía pendiente.
   - Decidido por el autor el 6-dic: Detallar se queda como módulo experimental apagado (consulta 12); no entra a la cola.
   - Actualizar las dependencias con alerta de seguridad (consulta 15, aprobada el 7-dic; lote de mantenimiento `chore/dependencias-seguridad`): **cerrado el 7-dic** en el carril funcional, sin evaluadores (solo cambian lockfiles). Ya en `main`. Las 4 alertas abiertas de Dependabot eran de `cross-spawn` 7.0.6 (2 críticas y 2 altas, en la raíz y en `mcp-server/`); pasa a 7.1.2 en los dos lockfiles y `npm audit` queda en 0. Suites completas y humo en navegador en verde. Sin cambio de comportamiento ni guía. Detalle en `docs/EVALUACIONES.md` (7-dic).
6. **Cerrar el flujo principal de punta a punta antes de abrir funcionalidades nuevas** (consulta 20, «Sí, flujo primero», 8-dic):
   - Recorrido del flujo principal que corre en GitHub, más el botón «Cortar por zonas» deshabilitado con la pregunta a la vista: **cerrado el 8-dic** en el carril funcional, con código **86** (mínimo 85; 84 en la primera ronda, una corrección) y funcional **72** por defectos del producto anteriores al lote (regla especial de la consulta 20: el recorrido se une y los defectos van al orquestador). Ya en `main` (lote `test/flujo-principal-ci`). `e2e/flujo-principal.spec.ts` encadena importar → dividir con tarugos → comprobar encaje → repartir → exportar (3MF con todas las placas y ZIP por placa) → guardar → recargar y reabrir → exportar, con una pieza hueca y un proyecto multicolor generados en la prueba, verificando por la interfaz y por los archivos; el trabajo `main-flow-e2e` de GitHub lo corre contra la compilación de producción y deja los archivos como artefacto. Defectos que quedaron como `test.fail` (arreglados el mismo día, ver abajo): encaje «Justo 0 mm» en las piezas en diagonal, «cuerpos separados» al importar una pieza hueca, y piezas de un corte en Z que quedan flotando (y encimadas) tras repartir con las opciones por defecto. Guía pendiente (no aplica: es una prueba).
   - Arreglo de los tres defectos del flujo principal (consulta 21, «Sí, los tres»): **cerrado el 8-dic** en el carril funcional, con código **85** y funcional **80** (sin fallas de los arreglos; baja porque no cerró el recorrido con modelos reales y por una caída al reabrir que la sesión no reprodujo; regla de la sección «Evaluación»: se une igual). Ya en `main` (lote `fix/flujo-principal-defectos`). Repartir con «Mantener orientación» apoya cada pieza en la cama sin girarla; una cavidad cerrada no es un cuerpo (sin aviso al importar; «Separar cuerpos» la conserva); las piezas del mismo corte que solo se tocan en una arista o un punto salen «Unión del corte», no «Justo». Los tres `test.fail` del recorrido pasaron a pruebas normales. Guía pendiente.
   - Evaluación funcional del flujo con modelos reales (consulta 22, «Sí, lánzala», 9-dic, sin cambios de código): **52**. Con un busto real defectuoso de 325 mil triángulos el flujo completo funciona; con modelos grandes aparecen dos bloqueos: **no se puede guardar un proyecto de 1,25 millones de triángulos** y **Repartir separa las partes de una pieza de dos colores**. Además, Comprobar encaje marca choques y «Justo» dudosos en divisiones reales. El flujo sigue abierto; lo que sigue se decide en la consulta 23.
   - Guardar y reabrir proyectos grandes (consultas 23, 24 y 25): **unido a `main` el 10-dic por decisión del autor** («Sí, únelo»), con código **85** y funcional **84** en la última ronda, sin bloqueos: guardar, recargar y reabrir salen idénticos en todos los casos grandes y reales, el borrador bajó de 463 s a 6 s, y la caída con Saitama más «Cortar» no se reprodujo (ni en la rama ni en `main`). Queda para el lote siguiente, con diseño breve: que el historial que no cabe se recorte al guardar o se diga y se ofrezca vaciar, y un indicador al guardar escenas de muchas piezas. Detalle en `docs/EVALUACIONES.md` (9-dic). Guía pendiente.
   - Repartir mueve juntas las partes de una misma pieza (consulta 26, vínculo invisible, aprobado por el autor el 10-dic): **cerrado el 10-dic** en el carril funcional, con código **87** (76 en la primera ronda, una corrección) y funcional **88**. Ya en `main` (lote `fix/repartir-partes-juntas`). Con `llaveros.3mf`, 35 de 35 logos sobre su base y ninguna placa con solo logos; el aviso dice «60 piezas». Guía pendiente. Cada parte de un 3MF recuerda de qué objeto del archivo viene, Repartir las mueve como un bloque y el árbol de objetos no cambia; en el mismo lote, el aviso de malla abierta al importar cuenta piezas y no queda tapado por la oferta de placas. Después: que la exportación a 3MF escriba cada pieza como un solo objeto con sus partes.
   - Comprobar encaje con modelos reales (consulta 27, «Sí, los dos», 10-dic): dos lotes chicos del carril funcional, uno a la vez. Lote 1, `fix/dividir-astillas` (Dividir descarta las astillas bajo el umbral antes de fundirlas y no funde una que queda solapada con otra pieza): **unido por excepción** el 10-dic (consulta 29, `e1d1062d`) tras las 2 rondas de corrección, con código **87** (74 y 84 antes) y funcional **76** (64 y 88 antes): el busto de Anubis queda con 0 choques, 0 «Justo» y 60 uniones de corte. El volumen de más con cáscaras que se cruzan quedó resuelto el 12-dic (ver la línea del lote 4). Guía pendiente. Lote 2, `fix/encaje-espesor-real` (el encaje mide el espesor real del solape; bajo 0,01 mm es contacto): **cerrado y unido** el 10-dic en la tercera ronda aprobada por el autor (consulta 31), con código **87** y funcional **86** (antes 86/72, 84/84 y 86/70); `main` `3edec4d2`. Una pieza encerrada en una cavidad cerrada ya se mide por el cruce real. Saitama queda con 0 choques y sus «Justo» de 0,064 y 0,102 mm; el busto, 0/0/60. Guía pendiente. Detalle en `docs/EVALUACIONES.md`.
   - Separar por color las partes de una pieza vinculada (consulta 28, «A: casilla en Repartir», 10-dic): **cerrado el 11-dic** (noche del 10) en el carril funcional, en la primera ronda, con código **87** y funcional **88**. Ya en `main` (lote `feat/repartir-separar-partes`, `4873de01`). Una casilla en Repartir, «Mantener juntas las partes de cada pieza», marcada por defecto; al desmarcarla cada parte se reparte por su cuenta y deja de estar vinculada, y un solo Deshacer lo devuelve todo. Con `llaveros.3mf` y «una placa por color»: 35 piezas separadas en 3 placas de un solo color. Guía pendiente. Lo coordinó el orquestador con agentes directos (la app no dejó abrir la sesión de lote). Detalle en `docs/EVALUACIONES.md`.
   - Guardar un modelo grande pintado (consulta 35, aprobada por el autor el 11-dic): **cerrado el 11-dic** en el carril funcional, en la primera ronda, con código **87** y funcional **89**. Unido a `main` (lote `fix/guardar-historial-cabe`). Con 2 millones de triángulos y 15 trazos guarda los últimos 9 pasos y reabre con Deshacer y Rehacer exactos; sin GPU la barra tarda 3,9 s en aparecer (con GPU el guardado de 95 piezas dura 0,35 s). Detalle en `docs/EVALUACIONES.md`. Guardar recorta el historial para que siempre quepa y lo avisa, un aviso anticipado en modelos grandes y la barra de avance desde el primer instante. Diseño: `docs/diseno/HISTORIAL_PINTURA_Y_GUARDADO.md`. Guía pendiente.
   - En cola, aprobados por el autor el 11-dic, uno a la vez: exportar cada pieza a 3MF como un objeto con sus partes, con una casilla en el diálogo para exportar las partes sueltas (consulta 33; el autor abre un archivo en su laminador antes de unir).
   - Dividir: volumen real en modelos cuyas cáscaras se cruzan, con aviso (consulta 34, lote 4): **cerrado el 12-dic** en el carril funcional, con código **86** (84 en la primera ronda) y funcional **88** (82 en la primera, por la pintura que Dividir ya perdía antes del lote). Unido a `main` (lote `fix/volumen-cascaras-cruzadas`). Dividir une antes de cortar las cáscaras que se cruzan y avisa; dos esferas solapadas en cama de 40 mm pasan de +14,1 % a volumen exacto. Pendientes sin lote en `docs/EVALUACIONES.md` (12-dic): Dividir pierde la pintura por cara en todo modelo; Comprobar encaje marca «Justo» con holgura 0 entre piezas en diagonal; Reparar invierte una de dos cáscaras que se cruzan. Guía pendiente.
   - Barra de progreso ante ráfagas de avisos (consulta 39, pregunta 39a): **cerrado el 13-dic** en el carril funcional, con código **88** (84 en la primera ronda) y funcional **88**. Unido a `main` (lote `fix/barra-progreso-rafaga`). Dividir con unos 50 cortes o más ya no lanza el error de React 185 en la consola; los avisos del motor llegan a la barra agrupados por cuadro, también en Comprobar encaje, recetas y Repartir. Lo coordinó el orquestador con agentes directos. Pendientes sin lote en `docs/EVALUACIONES.md` (13-dic). Sigue, cuando el autor decida: que Dividir conserve la pintura por cara (consulta 39), con un diseño corto.
   - Dividir conserva la pintura por cara (consulta 39): **cerrado el 13-dic** en el carril funcional, en la primera ronda, con código **87** y funcional **88**. Unido a `main` (lote `feat/dividir-conserva-pintura`; diseño en `docs/diseno/DIVIDIR_CONSERVA_PINTURA.md`). Por cama, con cortes a mano y por zonas, en la app y por MCP, las piezas conservan el color de sus caras; tapas y conectores en el color base; los modelos pintados que se cruzan ahora se unen. Un modelo sin pintar se divide igual que antes. Guía pendiente. Pendientes sin lote en `docs/EVALUACIONES.md` (13-dic).
   - Reparar: no dar vuelta las partes que se cruzan ni ahuecar una parte que está dentro de otra (consulta 39): **cerrado el 13-dic** en el carril funcional, con una ronda de corrección, con código **86** y funcional **90** (82 en la primera ronda). Unido a `main` (lote `fix/reparar-cascaras-cruzadas`, `65dac217`). Reparar conserva la orientación relativa que trae el archivo; Dividir deja fuera una parte al revés suelta, entrega las buenas enteras y lo avisa. Pendientes sin lote en `docs/EVALUACIONES.md` (13-dic): el inspector no avisaba que un modelo cerrado trae una parte al revés (resuelto el mismo día en el lote de muchas partes), zonas todavía no lleva el aviso, y Reparar y Dividir deciden «dentro» con criterios distintos. Guía pendiente.
   - Reparar con muchas partes y mallas grandes (consulta 40, puntos R2 y R4 de la revisión de Codex): **cerrado el 13-dic** en el carril funcional, con una ronda de corrección, con código **85** y funcional **92** (84 y 82 en la primera ronda). Unido a `main` (lote `fix/reparar-tope-partes`, `306f6853`). Un hueco real se conserva con miles de partes en una malla; lo que no se alcanza a comprobar queda «sin verificar» y se informa; el inspector avisa cuando una malla cerrada trae partes al revés y ofrece Reparar; `composeWithCavities` libera sus temporales aunque falle. Pendientes sin lote en `docs/EVALUACIONES.md` (13-dic): Reparar quita las partes cerradas de menos del 1 % del lado mayor del modelo y, en archivos en metros, suelda a una milésima del modelo y pierde detalle (medido el 13-dic; consulta 43), 14 a 22 s para reparar un cuerpo de 2 millones de triángulos, y la comparación de cajas con miles de partes una dentro de otra. Guía pendiente.
   - Reparar: conservar las partes chicas y tolerancias según el tamaño del modelo (consulta 43, «Si, arregla ambas», 13-dic): **cerrado el 14-dic** en el carril funcional, de noche y sin el autor, con dos rondas de corrección, con código **88** (86 y 84 en las anteriores) y funcional **86** (80 en la primera). Unido a `main` (lote `fix/reparar-partes-chicas-escala`, `7e15ea1a`; diseño en `docs/diseno/REPARAR_PARTES_CHICAS_Y_ESCALA.md`). Reparar conserva las partes cerradas chicas y solo quita restos; botón «Quitar diminutos» en el inspector; tolerancias según el tamaño del modelo (un archivo en metros ya no pierde detalle); nunca borra todo; las partes cerradas que se tocan conservan su volumen. Las fallas previas que aparecieron al medir pasaron al lote corto de la línea siguiente. Guía pendiente.
   - Reparar: no tocar las mallas limpias y coser las grietas (consulta 44, «Lote corto», 14-dic): **cerrado y unido** el 14-dic en `4726d80a`, con una ronda de corrección; código 86, funcional 91. En las 162 piezas reales: ninguna limpia cambia, 161 terminan limpias (antes 150), ninguna deja de cerrar. Guía pendiente. Diseño en `docs/diseno/REPARAR_LIMPIAS_Y_GRIETAS.md`. Lo que anotaron los evaluadores y no se hizo quedó en la consulta 45.
   - Simplificar «Por tolerancia»: avisar temprano el límite y la tolerancia mínima, con tiempo estimado (consulta 36): **cerrado el 12-dic** en el carril funcional, en la segunda ronda, con código **87** y funcional **88** (74 en la primera, que no alcanzó a probar pelusa por carga del equipo). Unido a `main` (lote `fix/simplificar-tolerancia-piso`, `315b62c1`). Con pelusa, 0,05 y 0,1 mm responden en unos 62 a 65 s en Node (antes 171 y 134 s) con la tolerancia mínima, 0,12 mm, y pedirla aplica sin pasarse. Guía pendiente.
7. Etapa de interfaz: foco, teclado, paneles a 1024 px, indicador de trabajo, guías y capturas pendientes.

La lista que sigue es anterior al 30 de noviembre y queda en pausa:

1. Corregir los cuatro defectos de placas y Simplificar, con recorrido de navegador para cada uno.
2. Actualizar Playwright (pedido de Dependabot).

Siguientes funcionalidades, en este orden:

3. Encajes: clips, preajustes de insertos y biblioteca de conectores.
4. Instrucciones de armado con imágenes de cada paso.
5. Tiradores en las caras para estirar una pieza.
6. Mejoras de pintura (cursor de área, borde duro o suave, relleno con tolerancia).

Pendientes chicos anotados: cinco recorridos antiguos siguen en rojo tras la corrida completa del 27-nov (menú del fondo en «Sin cama», avisos sobre la barra flotante con el manipulador de escala, dos tolerancias de colocación del imán y el foco al volver de una acción con Esc); deslizadores en las formas básicas del inspector, conmutador «Ver lo pedido» en Simplificar, alojamientos rectangulares dibujados como círculos en la guía de armado, «Ajustar a la impresora» y «Cama de Placa N» todavía como diálogos.

Sin fecha: instalador con actualización desde la app y firma de instaladores; revisar qué código de OrcaSlicer conviene aprovechar ahora que la licencia lo permite.

Más adelante: todo lo de «Planificada» e «Idea», más abajo. Tiempos estimados en [ESTIMACION.md](ESTIMACION.md).

## Funciona hoy

Lo que ya puede usar cualquiera. Las guías con capturas están en `guia/`.

### Importar y exportar

- **Importar** STL, 3MF, OBJ y PLY, uno o varios, con diálogo o arrastrando. Los 3MF de slicers conservan grupos, colores y posiciones. [Importar y reparar](guia/importar-y-reparar.md)
- **Ida y vuelta por 3MF:** al exportar y volver a abrir, piezas, grupos, colores y posiciones quedan iguales.
- **Aviso de unidades dudosas** al importar, con la escala sugerida y un solo deshacer.
- **Exportar** en 3MF, STL, OBJ con colores, GLB y PLY, la escena completa o solo la selección. Un grupo, como un archivo o uno por objeto. [Exportar](guia/exportar.md)
- **3MF para el laminador:** en Exportar › 3MF, la sección Laminador abre el archivo con sus bandejas, nombres, filamento y colores. Probado en Elegoo Slicer y abierto en OrcaSlicer.
- **Placas de laminador:** un 3MF de Bambu Studio u OrcaSlicer con placas se puede convertir en placas de Kurra Studio.

### Formas y asistentes

- **Primitivas** con medidas editables aunque ya estén creadas, y **texto 3D**.
- **Booleanas:** unión, resta e intersección. Los **negativos** (tecla H) se restan todos juntos con «Aplicar restas». [Sólidos negativos y restas](guia/solidos-negativos-y-restas.md)
- **Texto y SVG** en relieve, grabado o incrustado sobre cualquier superficie. [Generadores](guia/generadores.md)
- **Litofanías** planas y cilíndricas, y **cortadores** desde una imagen. [Generadores](guia/generadores.md)
- **Moldes** de una pieza, de dos mitades, caja madre y núcleo con cavidad. [Generadores](guia/generadores.md)
- **Roscas ISO M3 a M64** con paso y holgura según la norma: perno, tuerca y agujero roscado. [Generadores](guia/generadores.md)
- **Pareja de roscas que enrosca:** en el diálogo de roscas, perno y tuerca (o agujero y perno) de una vez, con la holgura comprobada. Evaluado el 27-nov: usabilidad 80, funcional 90 (mínimo 85).
- **Recipiente con tapa roscada** (Insertar › Asistentes): frasco y tapa con rosca gruesa imprimible sin soportes, holgura ajustable y aviso de si enrosca. Evaluado el 27-nov: usabilidad 80, funcional 90 (mínimo 85). [Recipiente con tapa roscada](guia/tapa-roscada.md)
- **Acople de tubería** (Insertar › Asistentes): macho y hembra para unir tubos, roscado o a presión, con el paso interior libre y aviso de si encaja. Evaluado el 27-nov: usabilidad 82, funcional 89 (mínimo 85). [Acople de tubería](guia/acople-de-tuberia.md)
- **Asistentes** (Insertar › Asistentes): caja con tapa, llavero y placa de enchufe, con formulario, vista previa en el visor y «Editar con el asistente» para reabrir una pieza. [Asistentes](guia/asistentes.md)
- **Alojamiento de imán** (Insertar): un clic sobre una cara deja el hueco para un imán redondo, cuadrado o rectangular, con holgura y preajustes propios. [Alojamiento de imán](guia/alojamiento-de-iman.md)
- **Torreta para tornillo** (Insertar): un poste con agujero para tornillo directo o inserto roscado. [Torreta para tornillo](guia/torreta-para-tornillo.md)
- **Colgar en el muro** (Insertar): ojo de cerradura para tornillos de 3 a 5 mm. [Colgar en el muro](guia/colgar-en-el-muro.md)
- **Paso de cable** (Insertar): agujero pasante redondo u ovalado para USB-C, micro-USB o cable plano. [Paso de cable](guia/paso-de-cable.md)
- **Colocar agregados sin ratón:** imán, torreta, colgar y paso de cable tienen selector de cara y un botón que los centra en ella.

### Editar la malla

- **Ahuecado** con pared uniforme y orificio de drenaje. [Cortar y ahuecar](guia/cortar-y-ahuecar.md)
- **Suavizar malla:** quita el facetado y el ruido de los escaneos, con aristas protegidas y vista previa. [Suavizar](guia/suavizar.md)
- **Simplificar:** reduce triángulos sin pérdida, por tolerancia o por cantidad, con vista previa, informe y deshacer. Si el resultado estropearía la pieza, no lo aplica sin tu confirmación.
- **Reparar malla:** el inspector dice si la malla está cerrada, muestra los bordes abiertos y un botón la repara. [Importar y reparar](guia/importar-y-reparar.md)
- **Alinear y distribuir** objetos en la cama.
- **Patrón** (Acciones › Posición › Patrón…): repite una pieza en fila, rejilla o alrededor de un eje, o la refleja, con vista previa. Evaluado el 27-nov: usabilidad 83, funcional 90 (mínimo 85). [Patrón](guia/patrones.md)
- **Segmentación estructural:** detecta, colorea y extrae partes de un modelo.

### Dividir para imprimir y uniones

- **Dividir para imprimir:** parte un modelo más grande que la cama en piezas con nombre (A1, B1…), uniones, marcas de pareja, animación de armado, «Preparar para imprimir» por placas y exportación de un archivo por pieza. [Dividir para imprimir](guia/dividir-para-imprimir.md)
- **Cortes a mano e inclinados** (experimental): pones los planos donde quieras, los inclinas hasta 45° y puedes ver solo las piezas. Funcional 74 el 30-nov, tras dos rondas (mínimo 85); usabilidad 72 el 27-nov. Guía pendiente. [Dividir para imprimir](guia/dividir-para-imprimir.md)
- **Cortes por las partes de la figura:** los planos van a los estrechamientos (cuello, cintura) en vez de la rejilla pareja. Evaluado el 27-nov: usabilidad 72, funcional 80 (mínimo 85). [Dividir para imprimir](guia/dividir-para-imprimir.md)
- **Instrucciones de armado:** pasos en orden, con la unión de cada uno y la lista de materiales; se descargan en Markdown o HTML. Evaluado el 27-nov: usabilidad 81, funcional 86 (mínimo 85). [Dividir para imprimir](guia/dividir-para-imprimir.md)
- **Corte por plano con conectores** (espiga, pasador, cola de milano), con holgura configurable. Al conservar una sola mitad, eliges dónde dejarla. [Cortar y ahuecar](guia/cortar-y-ahuecar.md)
- **Uniones con imanes enfrentados** para una figura desmontable.
- **Tamaño de conector automático** según la sección del corte, y un resumen que dice cuántas uniones quedan firmes, regulares, débiles o para pegar.
- **Comprobar encaje:** muestra choques y holguras entre piezas y referencias, con la zona resaltada en el visor. No cambia la escena. [Comprobar encaje](guia/comprobar-encaje.md)
- **Orientar para imprimir:** compara cómo apoyar la pieza, con las zonas en voladizo resaltadas, y aplica la opción elegida. No genera soportes. [Orientar para imprimir](guia/orientar-para-imprimir.md)
- **Análisis de imprimibilidad:** malla cerrada, voladizos, tamaño de cama y peso aproximado.
- **Ajustar a la impresora:** alternativas con vista previa (escalar, girar, girar y escalar, dividir), con camas propias y siluetas de 12 impresoras. [Ajustar a la impresora](guia/ajustar-a-la-impresora.md)

### Placas

- **Varias camas** en un mismo proyecto, con la tira de placas abajo en el visor. Creas placas con «+ Placa», las renombras y mueves piezas entre ellas (menú, paleta o arrastrando). [Placas](guia/placas.md)
- **Cama propia por placa**, con aviso de piezas fuera de volumen en cada una.
- **Vistas Imprimir, Armado y Libre.** En Armado se ve la figura junta, con un deslizador para separar las piezas. En Libre, las piezas se mueven sin la cama a la vista.
- **Repartir en placas** con vista previa: compacto, una placa por color, por grupo o por objeto.
- **Acomodar piezas** en la cama de la placa.
- **Exportar por placa:** un 3MF con todas las placas o un archivo por placa en un ZIP.

### Pintura y color

- **Pintura 3D por caras** para impresión multicolor. [Colores y pintura](guia/colores-y-pintura.md)
- **Separar por colores:** cada color sale como sólido cerrado, con la profundidad que elijas.
- **Paleta de pintura personalizable:** editar y agregar colores, cinco paletas y los colores del proyecto.

### Medir

- **Medir** (tecla D): distancia con imán, ángulo, área, volumen y la capacidad de un recipiente hasta su rebalse. Usa mm, cm o pulgadas, y mL o litros. [Medir](guia/medir.md)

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
- **Módulos** (Ajustes › Módulos): cada funcionalidad declarada como módulo se apaga y se enciende; apagada desaparece del menú, la paleta, la barra de vista y los atajos, y sus herramientas MCP dejan de ofrecerse. Por ahora el único es Vista de corte. Código 87 el 30-nov. Guía pendiente.
- **Vista de corte** (tecla X; reemplaza a «Rayos X»): corta las piezas visibles con un plano horizontal, vertical de frente, vertical de lado o inclinado; la sección se ve rellena, con borde y los huecos vacíos; una malla abierta muestra solo su contorno y avisa. El panel informa área, contornos y si cierra cada pieza, y `kura_measure_section` lo mide también sin la app. No cambia la geometría. Funcional 92 el 1-dic. Guía pendiente (salvo el nombre del botón en «Primeros pasos»).
- **Aviso de pantalla angosta:** avisa bajo 1024 px de ancho, sin bloquear el uso.
- **Acerca de:** qué es el programa, su licencia y las bibliotecas abiertas que usa.

### Servidor MCP e IA

- **Asistente local** sin conexión que entiende órdenes simples en español e inglés.
- **Proveedores externos:** Anthropic, OpenAI, Gemini, Ollama y cualquier API compatible con OpenAI.
- **Servidor MCP** para que un agente externo use el mismo motor de la app. Requiere token, puede ser solo lectura y solo escribe en una carpeta de exportación acotada. [Guía del servidor MCP](MCP.md)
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
| Análisis de imprimibilidad | Revisar la versión reescrita |
| Registro de módulos | Solo Vista de corte y Comprobar encaje son módulos (las demás funcionalidades se migran cuando un lote las toque); en Comprobar encaje, la herramienta MCP y los componentes siguen fuera de las carpetas de módulos, el esquema de `check_fit` está duplicado entre el bus y el MCP, `isModuleActionEnabled` acepta cualquier texto y un `check_fit` cancelado al apagar el módulo responde `failed` en vez de `module-disabled` (código 86); falta un recorrido en navegador de «Ver encaje» con el módulo apagado (funcional 94); la tecla y la ayuda de un módulo todavía se anotan a mano en tres listas; el cierre de la vista al apagar depende de que se cargue Ajustes; apagar Vista de corte cierra también «Ver interior» de Ahuecar; guía pendiente |
| Vista de corte | Funcional 92 (1-dic). Para subir: acotar el campo «Posición» a lo visible y restaurar el último valor válido ante texto inválido; al cambiar de orientación, no dejar el plano en un hueco entre piezas; área exacta con cuerpos solapados (hoy solo avisa); un tirón de 200 ms al empezar a arrastrar el modelo pesado; guía pendiente |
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
| IA e integraciones | Dictado por voz en español e inglés |
| IA e integraciones | Imagen a modelo 3D |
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

El historial de lotes, pruebas y evaluaciones está en [EVALUACIONES.md](EVALUACIONES.md) y [CHANGELOG.md](../CHANGELOG.md); el detalle anterior de este tablero, en [TABLERO_HISTORIAL.md](TABLERO_HISTORIAL.md).
