# Anexo: lo que sigue después del 24 de diciembre

Escrito el 16-dic-2026. Es el punto de partida del chat nuevo que el autor quiere abrir después del cierre. Lo de antes del 24 está en [PLAN_CIERRE_24_DIC.md](PLAN_CIERRE_24_DIC.md); el estado de cada función, en [TABLERO.md](TABLERO.md).

**Tamaño total:** 58 a 88 lotes, unas 4 a 6 semanas usando la cuota completa, a razón de unos 6 puntos por lote. Son cifras gruesas: casi nada de esto tiene diseño. El orden es una propuesta del orquestador; el autor no lo ha decidido.

**25-dic-2026: el autor pidió cerrar primero todas las correcciones, antes de las mejoras y de lo nuevo. La cola está en [PLAN_CORRECCIONES.md](PLAN_CORRECCIONES.md).**

## Grupos, en el orden propuesto

### 1. Pulir lo que existe (8 a 12 lotes)
- **Resuelto el 18-dic en las correcciones del motor del lote 7** (código 87, funcional 90; ya no es candidato): con `objectIds` y `binary: false` la app conectada da el mismo archivo que sin ella. Lo que anotaron los evaluadores y queda para después: el diálogo de roscas conserva su estado entre aperturas (la pareja marcada y la marca de «largo editado», así que un largo escrito deja de seguir al diámetro hasta recargar; ya en `main`); los dos errores nuevos del Command Bus (`objectIds` con `onlySelected` y `objectIds` sin bytes) dicen «se esperaba» con la explicación en inglés, como otros esquemas del bus; «nada que exportar» con ids pedidos usa el texto general «No hay objetos visibles en la escena para exportar» (uno más preciso pide textos nuevos en los 6 idiomas); el comando `export_stl` del bus con `binary: false` y bytes arma el texto en la app (el MCP ya no lo usa: pide el binario y transcribe en el servidor, así que un cliente propio del bus con modelos sobre unos 200 mil triángulos pasaría el tope del puente); `binary` se descarta en silencio en la descarga del navegador y se lee sin efecto en `export_3mf`; el recorrido `e2e/pareja-enrosca.spec.ts` busca textos en español y usa `as any`, y cubre solo M8 desde tuerca (M3, M64 y desde agujero están en pruebas de componente). Texto original del hallazgo: con la app conectada, `kura_export_3mf` y `kura_export_stl` ignoraban `objectIds` sin avisar: MCP lo manda en `liveParams` (`mcp-server/src/tools.ts`) pero `parseExport` (`src/core/bus/commandSchemas.ts`) no lo lee, y se exporta la escena completa (en 3MF, desde el lote 1, con ocultos, negativos y `kura_scene.json`), aunque la descripción de las dos herramientas promete exportar los objetos indicados. Sin la app, `objectIds` sí se respeta. Ya pasaba en `main` antes del lote 1.
- 3MF, lo que dejó el lote 1 del 17-dic (evaluadores): exportar con alcance «Selección» una bandeja que la importación dejó corrida, o una escena con una sola bandeja corrida, saca piezas fuera de la cama (el criterio 2 fijo pide ese archivo como antes); avisar al exportar cuando algo queda fuera de su cama (cama chica, objeto suelto lejos, parte asignada a otra bandeja); una pieza vinculada con una parte dentro del grupo raíz y otra fuera se descuadra al centrar; `plateCount` del comando dice 1 aunque el archivo traiga 2 placas del laminador; el 3MF pesa 27,6 MB contra 1,1 MB del original porque cada malla va repetida; los extrusores salen renumerados respecto del original y los nombres repetidos llevan « (n)»; no se abrió en un laminador real. Del código: `piecesAsObjects` va de cuatro formas distintas con su valor por defecto repetido (y vive en `ThreeMfSlicerOptions`); la vista previa del diálogo (`pieceExportPreview.ts`) repite el árbol de decisión de `exportModel`; el `useMemo` de la casilla no lista todas sus dependencias; la caja de la bandeja copia la malla transformada y se calcula en tres sitios casi iguales.
- Recorrido `qa23-arrastrar-asistentes`: en cada corrida falla una prueba distinta con «Cannot read properties of undefined (reading 'getState')», porque `aPixel` (`e2e/qa12-helpers.ts`) lee `window.__r3f` antes de que el lienzo lo registre; medido el 18-dic también en `main` `9e8ab3a2` (23 de 24). Falta esperar a que exista antes de leerlo.
- Prueba `qa25j-placas` «3MF real de laminador con placas»: deshacer «Convertir en placas» con `llaveros.3mf` tarda unos 7,2 s en `main` y en la rama y la prueba espera 10 s; con el equipo cargado falla. Ver por qué deshacer tarda tanto o darle margen.
- Dividir con cortes a mano e inclinados (hoy experimental): conectores que chocan en caras inclinadas y motivos mal informados.
- Dividir por las partes de la figura y por zonas: avance propio durante el análisis; avisar de una parte al revés; uniones de las piezas que la reparación cierra.
- El botón Dividir con el busto Anubis en una cama de 50 mm está bien apagado, no trabado (revisado en el lote N, 23-dic, en Node y en el código; no visto en navegador): con la malla abierta el plan falla en 1 s y lo dice; reparado, hacen falta unas 200 piezas y el tope es 64, también con motivo. Con tope automático el plan sale en 9,3 s. Por ver: si el motivo se entiende y si conviene ofrecer «Reparar malla» ahí, como en el Corte.
- Simplificar: la desviación sale hasta 1,5 veces menor que la real cuando elimina un hilo de 0,01 mm o menos (medido el 16-dic; detalle en `diseno/ROSCAS_Y_PRUEBA_TINKER.md`). Queda para después del 24 con el diseño que aprobó el autor el 16-dic.
- Otros pendientes del lote G (evaluadores, 19-dic): el reparto por orden de `partsByEdges.ts` puede dar la suma o una unión errada sin aviso si dos cuerpos comparten todo un contorno con láminas no planas intercaladas en el archivo (10 de 199 órdenes barajados; comprobar el orden contra el ángulo o marcarlo aproximado); dos partes con un solo punto en común sobre 100 000 triángulos siguen con la suma en la app; partes curvas o muy teseladas intercaladas salen «podrían cruzarse»; un modelo entero al revés que se cruza da la suma sin nota; en una malla abierta el inspector y `measure_object` pueden dar números distintos (186 666,7 y 192 000 con tres cubos y una cara menos: leído por un evaluador, sin investigar); unificar el recorrido de volumen y caja por parte con `meshBodies.ts`.
- Volumen real, lo que dejó el lote 5 del 17-dic (evaluadores y sesión): con 2,4 millones de triángulos cruzados, el Worker tarda 93 s (35 s con dos esferas de 1 M) y, mientras, una operación del usuario sobre la misma pieza espera; cancelar del todo el cálculo cuando hay otra tarea o bajar el tope para el inspector. Separar repite la unión que el inspector ya tiene. Los avisos de MCP van en el sobre con la app y en `result.warnings` sin ella. El aviso de importación dice «2 cuerpos separados» de dos cubos que se cruzan. Fijar por escrito que sobre el tope las cajas que solo comparten una cara no cuentan como «se tocan». La unión de Dividir (`unite` en `splitShellUnion.ts`) se traga también un error fatal del WASM. El factor |sx·sy·sz| está repetido en tres lugares, y el filtro previo repite el recorrido de `countMeshBodies`.
- Notas por placa, lo que dejó el lote del 17-dic (evaluadores y desarrollador): editar la nota por MCP (hoy `kura_list_plates` solo la lee) y, sin la app, abrir un `.kura` o importar un 3MF con notas, porque el modo sin interfaz no tiene cómo recibirlas y `description` nunca aparece ahí; una sola función que limpie la nota para el `.kura`, el 3MF y la edición, que recorte por caracteres y no parta un emoji en el 500, y que una nota vacía en un `.kura` no obligue a escribir la versión 8; el cuadro de la nota toma la placa al abrirse y, si otra vía la renombra con el cuadro abierto, Guardar pisa ese cambio sin avisar; la marca de «Editar placa» vive solo en memoria, así que al reabrir el `.kura` ese paso se llama «Crear placa»; un recorrido de Deshacer después de reabrir el `.kura`; el contador «n / 500» sin anuncio para lectores de pantalla y el estado de tres valores del cuadro en `PlateStrip.tsx` sin comentario (carril de interfaz). El Kurra anterior (instalador del 10-dic) abre un `.kura` con notas como «dañado»: se sabía desde el diseño.
- Otros pendientes del lote E (evaluadores, 19-dic): en Comprobar encaje, con las piezas tocándose la dirección aconsejada puede ser arbitraria, y «sepáralas» se queda corto con paredes inclinadas (deja 0,165 a 0,235 de 0,25 mm); un par «Justo» muy denso tarda 15 a 34 s; hacer obligatoria la pose de impresión en `hollowObject` (`meshOperations.ts`), una sola fuente para el radio por defecto (hay literales en `HollowPanel.tsx` y `RightInspector.tsx`) y para la tolerancia del borde de la cama (`printabilityTarget.ts`, `printability.ts`); que la receta use `layoutPoseOf`; extraer el bloque de drenaje de `hollowMeshDetailed`; pruebas de la posición en un piso en L, de la cama a medida del proyecto y de la paridad con figuras curvas.
- Reparar: progreso fiable en mallas de 2 millones de triángulos; miles de partes una dentro de otra; grietas apenas más anchas que la tolerancia.
- Reparar, lo que dejó el remate del 17-dic (evaluadores y desarrollador): `unfilledHoles` y el aviso `REPAIR_HOLES_LEFT` listan bucles de partes que después se quitan (cambiarlo puede cambiar la malla, porque decide si corre la soldadura gruesa); una tapa vecina a un triángulo original que se quitó se cuenta como el mismo agujero. Código: hacer obligatorio `RepairWork.hole` o validar su largo y marcar cada triángulo con su id donde se agrega; una prueba de integración de la unión de tapas (`borderHoles`); una prueba que fije la malla de salida contra mallas guardadas; corregir los comentarios de `holeLedger.ts` (dice «tras fundir» y guarda los vértices antes), documentar en `MeshRepairReport` que los conteos son de la malla final, quitar `cappedSizesMm` del retorno de `fillHoles`, cambiar la aserción `/1/` de `repairHonestReport` por el texto exacto y partir la línea larga de la cabecera de `repair/index.ts`.
- Roscas, lo que dejó el lote 4 del 17-dic: la pareja M3 sale «justa» con la holgura por defecto (0,075 mm de holgura mínima, sin choque); estado inicial de `ThreadModal.tsx` con valores a mano; una prueba que compare el diálogo con `kura_create_thread` sin largo; los presets ISO viven en la carpeta de interfaz y los importan pruebas del motor; `screwFitTools.ts` repite la lógica de la pareja.
- Prueba de Simplificar con modelos reales: usar las funciones del motor (`isUsefulSafeReduction`, `holes_lost`) en vez de copiarlas y exigir que tinker ofrezca versión segura.
- Un evaluador vio a Playwright tardar más de 5 minutos en cerrar el navegador tras 90 cambios seguidos en el diálogo de roscas; una sola vez, sin causa conocida.
- Pruebas intermitentes vistas el 17-dic: `checkDevHooks` en `npm run mcp:test` y una caída del worker de vitest (código 0xC0000005) en `projectionStlRoundTrip`; las dos pasan solas.
- Vistas previas que faltan: ahuecado, molde, litofanía, cortador y texto 3D.
- Pincel lento en mallas grandes; borrador local lento en escenas grandes.
- Importar GLB; deslizadores en las formas básicas; «Cama de Placa N» y «Ajustar a la impresora» como paneles.
- Indicador común para todo proceso de más de 3 segundos.
- Alojamientos rectangulares dibujados como círculos en la guía de armado.
- Pasar las funciones existentes al registro de módulos.
- Lo que dejó el lote H del 20-dic (teclado en Clásico):
  - Los campos numéricos de Proyectar texto no tienen nombre accesible.
  - Enter en un campo numérico confirma y además le quita el foco.
  - Medir y el corte de Cortar con teclado no tienen recorrido.
  - El tooltip de ayuda deja pasar el Escape mientras se cierra (120 ms), también cuando el control sigue con el foco.
  - Revisar si el asa del panel izquierdo tapa su separador como tapaba la derecha.

### 2. Dividir mejor (6 a 10 lotes)
- Uniones vinculadas: mover una mueve su pareja.
- Enchufe para tubos: una boca se ensancha y la otra se alarga.
- Piezas en diagonal sobre la cama para ganar largo.
- Separar primero por color y dividir solo lo que no cabe.
- Guía de uniones editable, pared mínima según la sección y vista sin camas.
- Pendientes del lote B de correcciones del QA de Clásico (uniones de piezas que absorbieron fragmentos, 19-dic): la cara de unión se recorta con una caja que va de la celda mínima a la máxima, así que si las celdas de contacto forman una L cubre celdas que la pareja no ocupa (recortar por celda); en planos inclinados con fragmentos fundidos el marco de la unión no recibe las celdas de contacto y ninguna prueba lo cubre; falta probar fragmentos fundidos con imanes; el fragmento que solo toca la parte absorbida de otra pieza no se funde con ella y queda como pieza propia; en una caja maciza de 90 × 40 × 40 mm girada 0,4 rad en X y 0,35 en Z, una unión que quedaba «para pegar» ahora lleva tarugo (no choca; falta una prueba que fije cuándo puede cambiar una unión que ya existía); la L de 20 mm y el marco con agujero de 30 mm quedan casi enteros para pegar con uniones de 10 a 18 mm de ancho (viene de antes); el resumen previo de firmeza puede mostrar dos veces la misma frase y `firmnessFacts` sigue entregando hechos repetidos a otros consumidores.

### 3. Encajes (4 a 6 lotes)
- Clips, tornillos, insertos y biblioteca de conectores.
- Preajustes para insertos y holgura de encajes a presión.

### 4. Armado y aprendizaje (3 a 5 lotes)
- Instrucciones de armado con una imagen por paso.
- Numerar las caras de unión de cada pieza.
- Tutorial interactivo y modelos de ejemplo.

### 5. Color (3 a 4 lotes)
- Pintura: cursor que muestra el área, borde duro o suave, relleno con tolerancia y profundidad.
- 3MF verificado en Bambu Studio, PrusaSlicer, Snapmaker Orca y Cura.

### 6. Placas y escena (3 a 4 lotes)
- Del lote A de correcciones del QA de Clásico (19-dic), lo que anotaron los evaluadores y no se hizo: las copias de **Patrón hechas en Armado** no reciben pose de impresión propia y en Imprimir aparecen en su posición de Armado (igual que antes del lote); la copia en Armado se reconoce por compartir malla y pose, sin una marca explícita, y un grupo con piezas en varias placas se acomoda en la cama de la primera; si la copia no cabe en la cama queda fuera sin aviso en Armado; «Distribuir» con una bloqueada ubica cada pieza en el hueco libre más cercano al centro, sin empaquetar compacto, y el aviso no dice cuántas piezas quedaron sin ubicar; el aviso de cama sin espacio está escrito dos veces en `selectionSlice.ts` (unificar después de unir Foco); los nombres de placa se recortan en 6 lugares sin respetar caracteres completos (ya existe `clipPlateNote` para reutilizar); ninguna herramienta MCP escribe la nota de una placa; un `.kura` con una nota de más de 500 se rechaza entero en vez de recortarse; duplicar en Armado, pasar a Imprimir y deshacer devuelve también la vista a Armado; falta probar cancelar una importación por tandas a la mitad con placas.
- Asistente de importación con 11 modos de distribución (hoy hay 4).
- Árbol de escena con instancias, filtros y búsqueda.

### 7. Edición (7 a 11 lotes)
- Estirar una pieza desde sus caras y desde las esquinas de la caja.
- Copias vinculadas que cambian juntas.
- Recargar un objeto cuando su archivo cambia en disco.
- Perforaciones sobre una superficie; tubos y refuerzos.
- Mapa de defectos de la malla; medición con tolerancias.

### 8. Recetas (3 a 4 lotes)
- Guardar una secuencia de pasos con parámetros y repetirla en otra pieza o en un lote.
- Compartimento con tapa y gancho de encaje.

### 9. IA y conexiones (6 a 9 lotes)
- Chat que muestra el cambio y pide aprobación antes de aplicarlo; adjuntar imágenes de referencia.
- Contrato único de operaciones para interfaz, comandos, MCP y API.
- MCP con permisos por operación; API local; capturas sin abrir la ventana.

### 10. Escritorio configurable (6 a 9 lotes; candidato para Codex)
- Paneles guardados, pestañas de proyecto, atajos editables, línea de comandos y perfiles básico y pro.

### 11. Historial editable (6 a 10 lotes)
- Cambiar un paso anterior sin rehacer todo. Es un cambio de arquitectura: pide diseño propio.

### 12. Distribución (3 a 4 lotes)
- Instaladores firmados con actualizaciones. Los certificados y las cuentas los gestiona el autor.
- **Instaladores de Linux y macOS publicados: pospuesto para 2027 por el autor (24-dic).** Linux ya compila en GitHub (`.deb`, `.rpm`, `.AppImage`, sin probar); macOS no se ha podido compilar todavía (GitHub no asignó máquina el 24-dic). Antes de publicarlos, alguien tiene que abrirlos.
- Idiomas de derecha a izquierda; estimación de material por pieza.

## Extensiones

Van aparte del programa base, como lógica propia. El autor pidió el 16-dic que las bisagras vayan aquí.

- **Primero:** colocación interactiva, para que una extensión pueda pedir un punto o una cara del modelo. Las demás la necesitan.
- **Bisagras:** unir dos piezas con una bisagra imprimible.
- Tapas para una pieza existente; botones e interruptores de tecla mecánica; cajas y carcasas.
- Engranajes, Gridfinity, panel perforado, portapilas y soportes.
- Llaveros multicolor, letreros y losetas de patrón.
- **Texturizar una superficie por zonas (idea del autor, 23-dic):** marcar una cara o una región de la pieza (una cara plana completa, o una zona curva que crece hasta la arista viva) y darle relieve con un patrón: ladrillo, madera, panal, rombos, puntos o una imagen en grises. Cada zona con su patrón, su escala y su profundidad. Se apoya en lo que ya existe (Pintura 3D para marcar, Refinar para subdividir, Textura rugosa, Proyectar y Litofanía). Falta: elegir la región sola por ángulo, desplazar la superficie según el patrón sin abrir la malla en el borde, y repartir el patrón en curvas sin estirarlo. Cuidar la cuenta de triángulos. Estimado: 4 a 6 lotes, con diseño aprobado antes.
- **Cajas a medida (idea del autor, 23-dic; amplía «cajas y carcasas» y la receta «caja con tapa» de Asistentes):** dar el tamaño y obtener caja y tapa con holgura elegible, tipo de tapa (a presión, deslizante), divisiones interiores y paredes caladas con un patrón (ranuras, cuadrados, panal). Estimado: 2 a 3 lotes. Comparte la biblioteca de patrones con la textura por zonas.
- Extensiones de terceros con permisos acotados. Reglas en [EXTENSIONES.md](EXTENSIONES.md).

## Cambio de nombre del producto

Pedido del autor del 25-dic-2026: el nombre «Kurra Studio» y `kurra3d` ya se usan en proyectos parecidos y hay que cambiarlo. Candidato sin decidir: «Grogon». Va después de la cola de correcciones, como lote propio. El autor confirmó el 25-dic (23:50) que todavía no: va después de las correcciones, junto con las extensiones. Lo que falta decidir (el nombre, hasta dónde llega el cambio y cuándo) y la revisión de disponibilidad de «Grogon» están en la fila «Cambio de nombre del producto» de [DECISIONES.md](DECISIONES.md).

## Deseables, sin fecha

Decisión del autor del 16-dic-2026: no se implementan en el corto plazo.

- **Imagen a modelo 3D:** ya hay muchos sistemas que lo hacen.
- **Dictado por voz:** no es urgente.

## Ideas sin evaluar

Modelos con cientos de colores, esculpido, STEP, restricciones paramétricas, comparar variantes y uso para videojuegos. El detalle sigue en la sección «Idea» del tablero.

## Deuda técnica

- **Avance y cancelar (lote J, 21-dic), lo que quedó fuera:**
  - Las exportaciones por comando o MCP (`exportSceneStl`, `exportScene3mf`, `exportSceneObj`) no salen en el cuadro de avance y comparten el rastreo de `src/store/exportTracking.ts` con la de la interfaz: una exportación del bus durante una de la interfaz puede pisar su estado. Rastreo por exportación y, si corresponde, su propio cuadro.
  - `backgroundProgress` guarda un solo análisis: uno nuevo (Comprobar encaje, buscar orientaciones, analizar el ajuste) tapa al anterior, que sigue corriendo sin cuadro ni Cancelar. Una lista de análisis, o cancelar el anterior al empezar otro.
  - La regla de «el avance no retrocede» y la lectura de fases están repetidas entre el store (`progressPatchForPhase` en `src/store/progressPhase.ts`) y el componente (`OperationProgressBar.tsx`, `progressPhaseLabels.ts`). Una sola función.

- `src/store/__tests__/moveToPlateLlaveros.store.test.ts` lee el modelo con una ruta absoluta del equipo del autor; `importLlaverosPlates.store.test.ts` ya usa `KURA_MODELS_DIR` o la ruta relativa, y sirve de ejemplo. Con `node_modules` enlazado desde un worktree, Vite de desarrollo no sirve `manifold.wasm` (queda fuera de `server.fs.allow`); los agentes usan una configuración temporal.
- Cinco recorridos antiguos en rojo desde el 27-nov y rutas absolutas en `e2e/`.
- Servidor MCP: operaciones pesadas en un hilo aparte.
- Dos PR de Dependabot abiertos (23 y 28), que esperan al autor.
- Cajas de mallas (lote 3, 17-dic): juntar en `src/core/scene/meshBox.ts` la unión de cajas de varias piezas que sigue copiada en `sceneFootprint`, `unitRescale`, `centerOnBed` y `patterns`; pasar `computeTransformedMinY` (`sceneObjects.ts`) a la caja guardada; guardar unos pocos giros por malla para piezas que comparten malla; sacar de la renderización la escritura de la lista de la paleta; usar la topología como clave de la cuenta de cuerpos (hoy pintar crea otro objeto y la cuenta se repite al abrir la paleta); una prueba de rendimiento que sostenga la ganancia.
- Pausa al importar (lote 3): lo que queda en la tarea larga con 900 000 triángulos es el redimensionado del lienzo del visor (unos 100 ms), el render de React, `topbarFit.ts` y el primer cuadro; el diseño lo dejó fuera.
- Recorridos: `qa22-ajustes` con `llaveros.3mf` vive al borde de su tope de 180 s en `main` y en las ramas; `e2e/import-export.spec.ts` se salta porque faltan sus archivos de prueba y su generador (`.eval-tmp/qa-interfaz/`); `playwright.config.ts` usa por defecto el puerto 5290, que hoy usa Codex. `qa25h-repartir:173` («Cara plana abajo» con una pieza real) falla en `main` y en las ramas: el botón «Cancelar cálculo» se separa del DOM una y otra vez y el clic no llega (visto el 17-dic, lote 3).
- Segmentación (lote I, 20-dic), pendientes que dejaron los evaluadores:
  - Una región cerrada con caras de orientación inconsistente (un triángulo invertido) sale «por volumen» con una cifra equivocada y sin aviso; falta comprobar la orientación de cada arista y pasar a área si no cuadra.
  - Una isla cerrada que la detección parte en varias regiones (base y torre vaciadas, vaciado con drenaje) se mide por área y la pared de la cavidad cuenta como parte; repartir el volumen de la isla entre sus regiones daría la cifra real. Un modelo cerrado con todas las normales invertidas cae a área en vez de usar el volumen absoluto.
  - La prueba de paridad del rayo (`regionShare.ts`) cuenta los bordes como cerrados y usa tolerancias absolutas; falta una prueba donde el rayo decida (cavidad dentro de la caja de un cuerpo en L o anillo que no la encierra) y otra de huecos anidados, más las vueltas a área de peso ≤ 0 y área 0, y una prueba del camino de `detect_structures` en el bus con `percentBasis`.
  - `minRegionPercent` (detectar y `kura_detect_structures`) sigue contado en triángulos mientras el porcentaje visible va por volumen o área: qué regiones salen puede cambiar al subdividir. Unificar o aclararlo.
  - El panel muestra el porcentaje sin decir si es por volumen o por área (`percentBasis`): carril de interfaz.
  - Detectar tarda unos 30 % más en mallas grandes (262 mil triángulos: 2,35 s contra 1,76 s); una sola pasada de aristas lo bajaría.
  - `mcp-server/src/types.ts` repite `DetectedStructureRegion` de `src/types/kura.ts` (ya era así).

## Cómo partir el chat nuevo

1. Cerrar antes el plan del 24 y pasar a este anexo lo que haya quedado pendiente.
2. Abrir el chat con este texto:

> Eres el orquestador de Kurra Studio en `G:\proyectos\kura3d`. Lee `CLAUDE.md`, `docs/TRASPASO.md` y `docs/ANEXO_DESPUES_DEL_24.md`. No programes nada todavía: propón qué grupo va primero, con su costo, y espera mi respuesta.

### Lote M, lo que pidieron los evaluadores (unido por excepción el 22-dic)

Código 80 y funcional 72 (ver `EVALUACIONES.md`). Lo que falta para llegar a 85, según los evaluadores: atar cada «Deshacer» al paso que registró su operación sin depender del turno; `selectionByUser` en `jumpToHistory` y un invariante de selección que el código haga cumplir; Recalcular como un solo paso; la paleta reconoce acciones por id y no por rótulo; Suavizar detecta el deshacer por identidad del paso; motivos de apagado accesibles (no solo `title`) en Unidad y Ajustar a la impresora; resumen de avisos que corte en «。» y «।». Sin probar en navegador tras la ronda 2: la pila de dos avisos, el despeje con el panel de Vista de corte, asistentes y División con la barra de booleanas, Pintar a 1024 px, Suavizar, paletas Pastel y Vivos. Guías de `docs/guia/` con nombres viejos (lote 8): las que nombran «Importar 3D», «Aplicar ahuecado», «Validar imprimibilidad», «Proyectar sobre Modelo», «Generar Molde 3D», «Módulos (sumar o restar)» u «Ojo de cerradura».

### Lote J, lo que pidieron los evaluadores (unido por excepción el 22-dic)

Código 82 y funcional 74 (ver `EVALUACIONES.md`). Se suma a lo que ya está en «Deuda técnica» (exportaciones del bus, un solo análisis en `backgroundProgress` y la regla de «no retrocede» repetida):

- **Corte por plano con modelos pesados:** el corte del Phoenix (unos 2,3 s) traba la página al final y «Sí, cancelar» no responde a tiempo. (Que «Ejecutar Corte» no se habilitara con el busto lo resolvió el lote N, 23-dic.)
- **Reloj atrasado más de 1 s:** 1 063 ms en el Corte y 1 530 ms al abrir un proyecto de 5,6 millones de triángulos (el «Paso 2 de 2» de Abrir no llega a verse).
- **Comprobar encaje** no muestra porcentaje aunque cuenta pasos, y al cerrar el foco vuelve a «Volver».
- **Exportar:** el Esc de captura de `ExportDialog.tsx` queda activo toda la exportación y se salta la cadena de Esc; el diálogo se cierra antes de exportar y, si falla, se pierden los valores; estado de módulo en `ExportDialog`, `cancelPrompt` y `exportTracking`.
- **Abrir:** «armar la escena» sin `cancelBlocked` (el botón desaparece) y `defer` que deja la cancelación pendiente aunque la operación nunca fue cancelable; `captureProjectAsync` sin `signal`; `previous` obsoleto en `runEngine`.
- **Pruebas:** `test.skip` por tiempo y `waitForTimeout` en `e2e/qa29-avance-cancelar.spec.ts`. El tramo de escritura con Cancelar apagado no se pudo ver en la web, y lo nativo (cerrar con cambios, descartar borrador) falta probarlo en el ejecutable de Windows.

### Unión de los lotes J y M, lo que quedó anotado (22-dic)

- **Foco a 1280×720:** con dos avisos a la vista, la pila roza unos 12 px el primer botón de la barra flotante. El arreglo de Clásico (`useToastBarRoom`) no se aplica en Foco, que tiene su propio pie; lo ve quien lleva Foco.
- **Avisos de varias líneas:** cuando no caben entre la barra flotante y el Consejo, la pila sube sobre la barra y tapa parte del objeto hasta que se cierran.
- **Detalle tras un clic:** los pasos de Deshacer que se conservan al guardar un proyecto grande y los nombres de los archivos que no se pudieron importar ya no se leen en el aviso, sino en «Ver detalle» o en Mensajes.
- **Submenús del menú contextual:** si el puntero queda sobre un submenú y se aprieta Escape antes de 180 ms, el submenú se vuelve a abrir solo (`close()` de `MenuKit.tsx` no cancela el temporizador). Hace intermitente a `qa22-ajustes:692`: el 22-dic falló 2 de 3 veces en la unión y 1 de 3 en `main`.
- **Recorridos que ya fallaban, vistos al verificar la unión de J y M (22-dic):** (1) `dividir-zonas:27` y `detallar:26` buscan el botón de tema en la barra superior y a 1024 px está dentro de «Más» desde el 18-dic; cambiando el tema por otro camino las dos pasan completas, así que basta abrir «Más» en la prueba; (2) `qa23-arrastrar-asistentes:74`, vistas frontal y casi rasante, fija la cámara mientras sigue la transición de 380 ms al crear el cubo (falla 2 o 3 de 5): esperar el fin de la transición y comprobar que la cámara quedó donde se pidió; (3) `qa23-arrastrar-asistentes:417`: arrastrar el modelo pesado `Spiral+Phoenix` cuesta 7,2 a 7,7 s contra 1,2 a 1,4 s de orbitar, sobre el límite de la prueba, igual antes y después de la unión: es un tema de rendimiento del arrastre por revisar; (4) `import-export` se omite sola: faltan sus archivos de prueba y `.eval-tmp/qa-interfaz/gen.mjs`; (5) `qa25d-suavizar-orientar:171` (la pestaña se cayó una vez con la ocarina real) y `dividir-zonas:185` son intermitentes.
- **Dos botones con el mismo nombre accesible:** en el inspector, el icono de Operaciones y el botón del panel se llaman «Revisar si se puede imprimir» (`ObjectOperations.tsx` y `PrintCheckPanel.tsx`); un lector de pantalla no los distingue. Viene del nombre único del lote M.

### Lote K, lo que quedó anotado (23-dic)

Código 86 y funcional 93 en la tercera ronda (ver `EVALUACIONES.md`).

- **Lo que pidió `eval-codigo` (86):** que `useModalFocus` devuelva el foco también cuando el diálogo se desmonta abierto, y quitar los parches de `PlateStrip`; borrar `FocusLadder.selector`, que solo usa una prueba; corregir el comentario invertido de `watchUserMoved` (`modalFocus.ts:67`); un solo ayudante para volver tras un cálculo (Orientar, Suavizar y la guarda); compartir `actionLive` entre `ToastStack` y `ToastItem`; sacar la confirmación de `PrecisionNumberInput` a un hook; medir la guarda al orbitar; pruebas del desmontaje, de la guarda con un diálogo abierto y del plazo de 2 s.
- **Lo que pidió `eval-funcional` (93):** el anillo del cuerpo de Atajos se corta a los lados; recortes de 3 a 5 px en Acerca de y Ajustes; probar Detalles de la placa, Cama y el foco tras aplicar en Corte y Dividir.
- **Caída de la pestaña (Chromium):** fallo interno al empezar o terminar un hilo, de vez en cuando y con la memoria normal; falta comprobarlo en `main` y en otro equipo.
- **`qa29-avance-cancelar`:** con el equipo libre, Reparar, Corte por plano y Suavizar terminan antes de que la prueba lea el cuadro (igual en `main`); conviene un modelo más pesado o leer el cuadro de una sola vez.
- **Suavizar › Aplicar:** el foco pasó una vez unos 300 ms por la página antes de volver al botón (ronda 2); no se vio en la tercera.

Lo demás:

- **Anillo:** `focusRing.css` le gana por orden de carga al desplazamiento propio de la barra flotante y de Orientar; convendría una variable (`--focus-offset`) y bajar su especificidad. Faltan pasar a `focusWithRing` los `.focus()` de `PlateStrip`, `SimplifySection`, `RowContextMenuHost`, `SceneSearch` y `focusById`, con una prueba que vigile los nuevos.
- **Bucles de espera del foco:** además de `focusRetry` quedan cuatro, con plazos distintos (`ToastActionButton`, `usePanelFocus`, `floatingBarFocus`, `focusSceneTreeAfterCreate`).
- **Dos diálogos apilados:** si quien abrió el de arriba quedó apagado, el primer destino del foco puede caer fuera del diálogo de abajo; la guarda lo rescata unos 80 ms después. Deducido del código, sin prueba.
- **Paleta desde un campo:** Ctrl+K no abre la paleta con el foco en un campo numérico (ya era así; ahora se nota más, porque Enter ya no suelta el campo).
- **«Otra unidad…» cancelado con Esc:** el evaluador no pudo reabrirlo desde el aviso, que ya se había ido; el enlace sigue en el inspector completo.
- **Orientar sin base plana:** Enter lleva a «Aplicar de todos modos» (ya era así).
- **Duplicar:** conserva el foco, así que un segundo Enter duplica otra vez (permitido).
- **Ayuda emergente:** con una abierta en otro control, el primer Esc solo la cierra.
- **Foco (de Codex):** al cerrar Proyecto con Esc puede quedar el inspector completo en vez del dock.
- **Recorrido `qa29-foco-dialogos`:** 670 líneas con esperas fijas de 500 a 700 ms; en «acciones sobre la pieza» algunas comprobaciones solo exigen que el foco no quede en la página.

### Lote L, lo que quedó fuera (unido el 23-dic)

Código 87 y funcional 92 (ver `EVALUACIONES.md`).

- **Resta:** `useHoleScopeLines` y `applyHolesLabel` se calculan varias veces por render (falta un selector con memoria); `applyHoles` repite una resta completa para saber si un negativo habría cortado; en modelos de más de 50 000 triángulos la frase es siempre condicional.
- **Aviso de parámetros:** `markConsumed()` corre antes de la pregunta (`PlaneCutModal.tsx`, `SplitForBedPanel.tsx`); una acción síncrona que pregunta devuelve `false` o `null` sin distinguirse de un fallo; `groupsSlice.ts` no captura un error de Combinar tras aceptar; `repeatParamsLoss` repite reglas de `replay`; la regla de reemplazos de `parametersLost.ts` es gruesa.
- **Pruebas:** una que falle si una acción con `paramsLoss.confirm` no está en `createGuardedSlices` (`unattendedView.ts`); `reinforceSplitGroup` y `repairObjectMeshes`; `qa15-generadores` (`:45` y `:65`) busca rótulos que ya no existen en `main`.
- **Colocación:** `create_primitive` por comando sin posición cae en el origen; una pieza importada más grande que la cama queda centrada si es la primera y al lado si es la segunda; un molde que solo cabría con 5 mm queda fuera de la cama con aviso; encuadrar el molde junto con su original.
- **Código:** listas de nombres duplicadas (`holeScopeLabel.ts` y `parametricLossGuard.ts`); lectura del DOM por cuadro al orbitar (`OffscreenPiecesTracker.tsx`); los comandos de lectura arman la vista completa; `storeContext.ts` y `quickActionsSlice.ts` pasan de 500 líneas.
- **Visto de paso:** el cortador de un ícono redondeado sobre blanco opaco quedó con 4 aristas abiertas.
- **Lo que pidió `eval-funcional` en la nota 92:** en Silueta y Cortador, cortar el alfa cerca del 50 % (hoy 12 %: un texto fino sale 20 % más grueso que sobre blanco), tratar como fondo la transparencia interior aunque no toque el borde (un marco a sangre con centro transparente da «No se detectó ninguna figura») y dejar fuera las sombras difusas; ver la lista completa cuando la frase de la resta dice «y 2 más»; con una malla abierta, decir antes de restar que hay que repararla; ofrecer «Repartir en placas» al duplicar un grupo que no cabe.
- **Recorrido que falla:** `qa29-avance-cancelar`, «Importar» (2 de 10 corridas el 23-dic; la noche del 24, 5 de 5 con el código del lote R y 3 de 3 con el de `main`): con el globo de ayuda a la vista el primer Esc lo cierra y la importación termina antes del segundo. Conviene un modelo más pesado o quitar el puntero del botón.

### Lote N, lo que quedó fuera (unido el 23-dic)

Código 88 y funcional 90 (ver `EVALUACIONES.md`).

- **Valores recomendados:** en un anillo, en horizontal recomienda Ø1 × 2,5 mm, difícil de imprimir.
- **Código:** `suggestCutConnectors`, `checkCutConnectorFit` y `cutConnectorCenters` solo las usan las pruebas; el botón «Reparar malla» está escrito tres veces (Corte, Simplificar, Detallar); `qa29-corte-pesado` y `planeCutHeavy.perf` buscan los modelos en una ruta fija de este equipo y en otro se omiten.
- **Foco:** si la operación termina sola con la pregunta «¿Cancelar?» abierta, el foco no vuelve al control que la lanzó (no se pierde en la página). Visto con Ahuecar.
- **Visto de paso:** `qa-interfaz-2` se omite entero porque faltan sus archivos de muestra; «Proyecto sin selección: Esc vuelve al botón» de `qa29-foco-dialogos` falló una vez en Clásico y no se repitió.

### Lote O, lo que quedó fuera (unido el 23-dic)

Código 86 y funcional 88 (ver `EVALUACIONES.md`).

- **Para Codex:** la tecla X con el foco en el panel de Vista de corte (necesita el despachador de atajos) y dos menciones a «Ver detalles» en `src/components/foco/` (un comentario y el título de una prueba): el rótulo ahora es «Ver detalle».
- **`qa29-corte-pesado`, malla abierta:** exige el motivo a la vista en 3 000 ms y el busto tarda de 2,8 a 3,3 s. Medido seis veces con el código de `main` y seis con el del lote: 3 038 y 3 034 ms de media, con 4 y 3 sobre el límite. Es un umbral sin holgura; decidir si se sube o se acelera la primera conversión.

### Lote P, lo que quedó fuera (unido el 23-dic)

Código 88 y funcional 87 (ver `EVALUACIONES.md`).

- **«Aplicar 1 resta» cuando ningún negativo toca una pieza:** el botón se ve igual; la línea de al lado aclara que no restará nada.
- **Código:** hay tres formas de atar un fallo a su malla (`useOperationFailure`, Detallar y Simplificar) que se pueden unir en una.

### Lote T, lo que quedó fuera (24-dic)

Código 89 y funcional 87 (ver `EVALUACIONES.md`).

- **Girar varias piezas en X con un número:** con más de una elegida, el panel de Rotar solo ofrece Z; en X hay que usar el manipulador.
- **OBJ sin normales:** el de la app no lleva líneas `vn`; la orientación va en el orden de las caras, que es correcto. Ya era así.
- **Nombres:** los espacios vuelven como guion bajo al reimportar un OBJ, y el ZIP por pieza de un grupo repite el nombre (`Grupo_Grupo_-_Base.obj`). Ya era así.
- **Asistente de IA de la app:** sus herramientas no conocen el eje del OBJ.
- **Recorrido `qa24-iman` 10:** falla igual con el código de `049332eb` (2 de 2), como 02, 03, 04 y 08. Para el lote V.

### Lote U, lo que quedó fuera (24-dic)

- **Corte por plano, máximos en secciones muy detalladas:** se puede cortar apenas se sabe si los conectores caben (0,5 a 1,5 s), pero los tres máximos siguen calculándose y pueden tardar varios segundos más; mientras tanto no se muestran.
- **Menú del clic derecho en Linux y macOS:** ahí el sistema lo pide al apretar y no al soltar, así que arrastrar con el botón derecho todavía puede abrirlo. Va con los instaladores de esos sistemas (2027).
- **Suavizar un cono** se detiene por el tope de volumen (mueve un vértice y pierde 6 %); no es nuevo.
- **Módulo Detallar:** pregunta por los parámetros antes de calcular, también si el resultado no cambiara nada.
- **Elegir otra herramienta con el panel de Cortar abierto** (Mover, por ejemplo) no cierra el panel: ya era así.
- **Profundidad de los conectores:** la comprobación mira tres cortes a lo largo del conector, así que una cavidad más baja que ese paso puede no verse. No es nuevo.
- **Doble clic en un botón que abre un cuadro:** el tope es de 500 ms, el que trae Windows; no sigue la configuración del sistema.
- **Recorridos que fallan igual con el código de `main`** (para el lote V): `qa24-iman` 02, 03, 04 y 08 (el punto de la vista previa y el del hueco creado difieren 0,3 a 0,9 mm) y `qa27-herramientas:141` (la paleta sigue abierta tras Escape al recargar). Varios recorridos usan el ratón cuando la portada de carga todavía está encima: `ux6-vista-barra:82` ya la espera, y conviene hacerlo en la ayuda común (`abrir`).
- **Lo que pidió `eval-funcional` (nota 92):** con varias medidas del Corte pasadas a la vez, el motivo es genérico y no dice hasta cuánto bajar cada una; soltar un arrastre derecho fuera del visor (inspector o barra) puede abrir el menú del navegador; un doble clic todavía abre y cierra los cuadros chicos del pie (mensajes, unidad e impresora) y los menús; y «No hay vértices que suavizar… (8 fijos)» podría decirlo sin términos técnicos.

### Lote S, lo que quedó fuera (24-dic)

- **Campo numérico con el foco puesto, en el resto de la app:** solo las medidas del Corte por plano muestran el valor nuevo que llega (`followsValue` en `PrecisionNumberInput`). En los demás, salir del campo sin escribir confirma el valor viejo, como antes; no se cambió para no alterar otros usos.
- **Aviso sobre el visor:** su texto ya no se puede seleccionar con el ratón (el clic va al visor); se puede leer y copiar desde Mensajes.
- **Medida escrita en Corte al mover el plano o la pieza:** se vuelve a la recomendada sin decirlo (Ø3 pasa a Ø8). Es a propósito, porque en otro lugar puede no caber; se podría conservar si cabe, o avisar.
- **Mejoras que pidió `eval-funcional`:** botón «Desbloquear» en el aviso de pieza bloqueada; que Mensajes diga también qué hacer cuando Reparar no pudo; que la etiqueta de una medida no tape el texto del aviso; copiar una pieza espejada acumula marcas («Cubo 1 (espejo) (copia)»).
- **Agregado en cara con la pieza elegida oculta:** igual que antes, se crea en la única otra pieza que sirve, sin decirlo (`addonFaceHost`, `AddonFacePlacer.tsx`). El lote solo corrigió la bloqueada.
- **Medida escrita y recomendaciones:** las demás medidas se recomiendan sin contar la escrita, así que una mezcla puede no caber aunque otra profundidad sí cabría; el panel lo dice.
- **Código:** hay dos textos casi iguales para «Reparar no pudo cerrar la malla» (`repair.leftOpen` y `dialog.cut.check.repairFailed`); `PrecisionNumberInput.tsx` pasa de 680 líneas y combina varias banderas de edición; el aviso mide su posición en cada movimiento del ratón (`usePointerOver.ts`).

### Lote R, lo que quedó fuera (unido el 24-dic)

Código 85 y funcional 91 (ver `EVALUACIONES.md`). Lo primero es lo que más se nota.

- **Mensajes vaciados antes de reparar:** al deshacer no vuelve ningún aviso; queda el botón del inspector.
- **Nombres:** al cambiar de idioma se mezclan las marcas de copia («X (copia)» y «X (copy)»).
- **Código:** el botón «Reparar malla» sigue escrito tres veces (Corte, Simplificar, Detallar).

### Foco 19 a 22, lo que quedó fuera (unido el 23-dic)

Código 86 y funcional 90 en la segunda ronda (ver `EVALUACIONES.md`). Todo es de Codex (`CLAUDE-015`).

- **Esc dentro de un grupo con la lista abierta con clic** (los dos evaluadores): sale del grupo antes de cerrar la lista; desde el contador, el segundo Esc ya no la cierra. `takesEscape` en `useFocoPanelKeys.ts` solo exceptúa el árbol.
- **Foco que se pierde:** al cerrar la lista con O estando en el árbol, y al abrir la ficha con el ratón desde la tarjeta (`useFocoWorkspace.ts`); el lápiz de renombrar devuelve el foco a la barra y no a la tarjeta (`FocoDock.tsx:83`).
- **Proyecto caducado, lectores que faltan:** `ContextPanel.tsx:135` y `FloatingActionBar.tsx:126` leen `projectPanelPin` sin `isProjectPinned`; en la vista de impresión, abrir Proyecto con una pieza en Clásico, deseleccionar y pulsar F8 muestra Proyecto en vez de Placas. Deducido del código.
- **F8 no responde en todos los campos numéricos:** quedan fuera los del grupo en Clásico (`GroupTransformCard.tsx`), `FitCheckPanel.tsx` y `OrientPanel.tsx`; el aviso de valor inválido usa otro criterio que el que admite la tecla.
- **Recientes:** «1/2» se puede leer como número de versión y dos homónimos del mismo peso solo se distinguen por la hora; `preferenceFailed` es un booleano aparte del estado, y un fallo de consulta puede pisar un guardado o borrado en curso; sin prueba de componente para el foco al quitar filas. La demora de 23,6 s al abrir Recientes con `llaveros.3mf` (medida por Codex) sigue sin aislar.
- **Rótulos:** con la lista abierta, la pestaña «Ocultar la escena» tapa el borde derecho de **Escalar**; a 1024 px con lista e inspector abiertos la tarjeta de la cama pierde el nombre de la impresora (también en Clásico); el ajuste de la barra depende de siete cortes de ancho fijos en `foco.css`, y entre 1024 y 1110 px el texto baja a 11 px.
- **Cambio de disposición:** la explicación de la primera vez se posterga si hay otro aviso a la vista; el anuncio visible solo aparece con el foco o el puntero en el selector.
- **Clásico, visto de paso:** con el cursor en un campo numérico, Esc necesita dos pulsaciones para cerrar Mover.
- **Sin correr sobre la unión:** el resto de los 98 recorridos que usan `e2e/ux-escena-helpers.ts`, que ahora pliega el aviso de recuperación en vez de descartar el borrador.

### Lote 8, defectos vistos al documentar (23-dic)

El lote 8 no cambia el comportamiento de la app. El lote O (23-dic) corrigió la vista de corte tras Ahuecar, los avisos al restar y el resumen de Patrón; queda esto:

- **Tecla X con el foco en el panel de Vista de corte (visto por `qa` el 23-dic):** con el foco en una opción de orientación o en el deslizador, **X** no apaga ni enciende la vista; sí lo hace el botón **Vista de corte**, y **X** vuelve a responder con el foco fuera de un control. La guía ya lo dice. Evidencia: `.eval-tmp/qa-lote-8/r2/vc-ahuecar-xx.png`.
- **Modelos recientes:** solo guarda lo importado estando en Foco (`ioSlice.ts`); lo importado en Clásico no aparece al cambiar. La guía lo dice; el autor decide si es lo que quiere.
- **Tecla O:** no hace nada con el foco en la casilla «Aplicar automáticamente» de Foco.
- **Exportar:** el diálogo dice que Bambu Studio abre cada placa por separado; no se comprobó con el programa.
- **Foco:** la cama se ve cortada de golpe a los lados porque el lienzo no llega bajo los paneles flotantes. Para Codex, si no es a propósito.
- **Capturas:** `capturas-exportar-placas` se omite sin el 3MF de ejemplo (`KURA_SLICER_SAMPLE`), así que `exportar-04-laminador.png` no se regenera con el resto.

### Versión 0.6.0, lo que quedó anotado (23-dic)

- **`rustc` 1.96.0 se cae al compilar el instalador.** `STATUS_ACCESS_VIOLATION` al optimizar el crate `kura3d` en release, tres veces seguidas y también con un solo hilo; `cargo check` pasa. El mismo código compiló a las 10:55 con el número 0.5.0. Causa sin encontrar (puede depender del número de versión, que cambia los nombres internos, o del equipo). Se esquiva con `--config "profile.release.package.kura3d.codegen-units=1"`. Desde el lote O el valor está en `src-tauri/Cargo.toml` y no hace falta el parámetro. Falta probar con una versión más nueva de Rust y, si ya no se cae, quitarlo.
- **Instaladores 0.5.0** del 23-dic a las 10:55 siguen en `src-tauri/target/release/bundle/`, junto a los 0.6.0.

### Verificación final del 24-dic (lote Q)

Sobre `main` `1ba617e9`. Ningún bloqueo duro; corrieron los 237 archivos de recorridos (ver `EVALUACIONES.md`). Por gravedad:

- **Vista desde abajo (idea):** la cama opaca tapa la pieza y el visor se ve negro; con «Sin cama» (B) se ve, como dice la guía. Se podría aclarar la cama al mirar desde abajo.
- **Primera letra al renombrar: resuelto, no es del producto** (lote V, 25-dic). «ola» en vez de «hola» solo pasa en el servidor de desarrollo: ahí el campo se selecciona dos veces, con 1 a 10 ms de diferencia, y la segunda puede borrar la primera letra. En el build de producción se selecciona una sola vez y 10 de 10 dieron «hola». Calza con `React.StrictMode`, que repite los efectos solo en desarrollo. La prueba (`qa22-ajustes:212`) ahora espera 10 cuadros.
- **Arrastre de un modelo pesado:** sigue lento, 6,0 y 7,8 s con `Spiral+Phoenix` (`qa23-arrastrar-asistentes:417`), igual que lo ya anotado.
- **Rendimiento:** `meshRepairOpenModel`, `splitShellUnion` y `surfaceNormalDense` superan su tope de tiempo en `npm run test:perf` y no a solas, porque la suite corre varios archivos a la vez: conviene correrla de a un archivo. `splitShellUnion` y `simplifyMeshopt`, diagnosticadas en el lote V (más abajo).
- **Pruebas:** `rediseno-panel-contexto:151` pide rótulos en la barra de vista a 1280 px (decidir si deben verse); `qa23:74` y `qa24-iman` apuntan mientras la cámara todavía se mueve; `npm run test:e2e` corre también las capturas de `e2e/docs/`, porque el `testIgnore` del proyecto `chromium` reemplaza al general en `playwright.config.ts`.

### Lote 3b, lo que quedó fuera (26-dic)

Código 90 y funcional 87, unido en la tercera ronda (ver `EVALUACIONES.md`). Nada de esto es bloqueo.

- **`kura_mirror_object` puede reflejar otra pieza (lo más importante; ya estaba en `main`):** con `ids: [A]`, `axis: 'x'` y sin `plane`, la app refleja la pieza **seleccionada** y responde éxito. `ids` solo se lee en el espejo por plano. Sin la app responde `not-found ''`, que tampoco es el motivo. Con `objectId` y otro `ids`, `ids` se ignora. Arreglo: usar esas piezas o rechazar `ids` nombrándolo, y el mismo motivo en los dos modos cuando falta la pieza.
- **La misma pieza dos veces en la lista (`[A, A]`):** con la app responde `invalid-params`; sin ella es un éxito en `kura_convex_hull`, `kura_align_objects`, `kura_set_object_role`, `kura_check_fit` y `kura_fit_to_bed`. En `kura_validate_assembly` cambia el código.
- **Medidas que no hacen nada:** `bevel` del texto se acepta y ninguna función del motor lo lee (el parámetro ya existía); `depth` con `height` en un texto y `radius` con `outerRadius` en un tubo se tapan sin aviso; `kura_update_primitive_params` con `params: {}` responde éxito; `kura_hollow_object` ignora `drainHoleRadius` si no se pide `drainHole`.
- **Nombres por defecto que siguen distintos con la app y sin ella:** mitades del corte («·» y «—») y roscas («Thread M8×1.25» y «Threaded hole M8x1.25»).
- **`kura_combine_objects` con un sólido y un negativo** responde `failed`; debería ser `precondition`.
- **Recipiente con tapa y acople sin la app:** la primera pieza va al centro, encima de lo que haya; con la app busca un lugar libre.
- **Exportar con un negativo lejos de la pieza:** la app aconseja restarlo, y esa resta no tendría efecto.
- **Éxitos y motivos:** `separate_bodies` sobre un solo cuerpo responde éxito (sin la app, con una nota); `check_fit` y repartir en placas dan el error genérico si la escena cambió mientras corrían; un grupo con una sola pieza bloqueada dice que el bloqueado es el grupo; el bus directo ignora parámetros desconocidos (las herramientas MCP no).
- **Avisos del motor compartidos:** dos comandos a la vez pueden quitarse uno al otro un aviso como `THREAD_LOW_GRIP`.
- **`kura_transform_object`:** `dropToBed`, `centerOnBed` y `role` se rechazan; agregarlos necesita decisión. Enviar la misma posición suma un paso de deshacer vacío.
- **Contenido exportado:** se acepta un archivo con triángulos de más; del 3MF no se revisan los índices de color `p1`, `p2`, `p3` y `pindex`, un color que no es un color, una pieza repetida ni coordenadas absurdas (1e300), y del STL no se detecta un número cambiado por otro número.
- **Costo de revisar archivos grandes:** entre 3 y 4 s con un millón de triángulos, sin atender otras llamadas mientras tanto.
- **`.mtl` de un OBJ ajeno:** se leen completos todos los `.obj` de la carpeta en cada exportación; un `mtllib` con continuación `\`, solo CR, mayúsculas distintas o UTF-16 no se reconoce y su `.mtl` puede quedar reemplazado. Si falla el reemplazo del OBJ, el `.mtl` anterior se repone con una escritura que no es de una sola vez.
- **Rol negativo por comando** sobre una pieza creada en la app con otra seleccionada: puede moverla sin decirlo. Cortar un negativo devuelve mitades sólidas.
- **Diálogo Exportar:** avisa del negativo sin aplicar después de exportar, no antes. En hindi y chino el texto usa el singular aunque sean varios.
- **Orden del código:** dividir `headlessEngine.ts` y `tools.ts`; pasar a `src/core/bus` las reglas que el servidor toma de `src/store`; `reportNegatives` reconoce sus avisos comparando listas.
- **Sin probar:** laminador real, corte de energía, disco lleno, dos servidores MCP sobre la misma carpeta y el aviso con `reason: "unsure"` en una malla abierta importada.

### Lote 3 de correcciones, lo que quedó fuera (26-dic)

Código 90 y funcional 90 (ver `EVALUACIONES.md`). Nada de esto es bloqueo. Salvo donde se dice, ya pasaba antes del lote.

- **Comprobar encaje entre dos curvas depende de los segmentos:** dos cilindros o dos esferas iguales que se tocan salen «Bien» con 32 segmentos y «Justo» con 64. La guía lo dice; mejor que el motor dé lo mismo con cualquier cantidad. En los contactos curvos aconseja «agranda el hueco» aunque no haya hueco.
- **Botón «Enderezar» del aviso a la vista** sigue activo cuando ya se giró todo a mano; al pulsarlo dice que no queda nada. En Mensajes sale apagado, con «la escena cambió» como motivo.
- **Reparar, una aleta pegada por una sola arista** se informa como «suelta o pegada a su reverso» (texto del lote).
- **Código, menores (del lote):** `mergeHoleWarnings` reconoce los avisos por sus campos y no por su código; `sameRotation` y `sameWatched` comparan lo mismo; y no hay una prueba fija de que la malla reparada sea idéntica a la de antes (se comprobó con mallas al azar).

### Lote 3d, lo que quedó fuera (26-dic, SIN UNIR)

Roscas, rama `fix/lote-3d-roscas` (ver `EVALUACIONES.md`). Los tres primeros son los que bajaron la nota y hay que cerrarlos antes de unir Comprobar enroscado.

- **La tolerancia de contacto tapa choques reales (la introduce la ronda 2; lo más grave):** `contactMm3` en `checkScrewFitMeshes` (`src/engine/screwFit.ts`) crece con la caja completa de la hembra. Perno M3×0,5 y placa de 100×100×4 con el agujero restado (holgura 0,2): con `leadMm: 1.5` responde `ok` con 0,49 mm³ cruzados; corrida medio paso, `loose` en vez de choque. Con placa de 30 mm sale bien. Arreglo: aplicar la tolerancia solo a la franja del asiento, o acotarla con la sección común, y medir la holgura en toda posición con volumen sobre 0,001 mm³.
- **«Enrosca» falso con una tuerca junto a una pared (viene de `main` por lectura: ya eran 6 posiciones por vuelta):** cada 60° un hexágono se ve igual y las esquinas nunca se prueban. Perno M8×25 unido a una base de 30×3×30 y a un poste de 6×30×3 con su cara interior a 6,6 mm del eje, tuerca con 0,35 de holgura en y = 10. Con `samples: 7` lo detecta. Arreglo: un número de posiciones que no calce con la simetría, o el volumen barrido.
- **«Invertidas» falso con el perno dentro de una caja (del lote):** caja abierta de 40×40 con pared de 2 y el perno M8 al centro, unidos, con su tuerca puesta. La pared cuenta como contorno del macho en `screwGrip.ts`; una pared a 9 mm del eje da `unchecked`. Arreglo: mirar solo cerca de la rosca.
- **Una hembra con ranura, corrida hacia un lado, sale «Enrosca» (del lote):** bloque con agujero M8 de 0,85 mm de holgura y ranura radial de 1,5 mm, corrido 0,3 mm. `centered()` no corrige si falta una sola de las 36 direcciones. Arreglo: ajustar la onda solo con las direcciones que hay.
- **El eje no se puede indicar:** se prueban los centros de las dos cajas. Un macho y una hembra asimétricos los dos, o un conjunto inclinado, salen como choque.
- **Solo se mide lo que se pide desenroscar (una vuelta por defecto):** una tuerca atrapada entre dos topes sale «Enrosca». La descripción de la herramienta lo dice; el mensaje no.
- **Consejo que no sirve («Sube la holgura»):** en pasos de 0,25 mm o menos, donde con más ya no agarra; y en una tuerca buena corrida 0,1 a 0,2 mm, donde lo que falta es centrarla.
- **M3×0,5 con todo por defecto sale «Sin holgura suficiente»** (0,078 mm; ya pasaba en `main`). Con 0,2 a 0,27 mm queda bien.
- **Pasos de 0,26 a 0,29 mm:** la holgura por defecto (0,15) casi no agarra. El encargo pedía no cambiar nada sobre 0,25; la guía dice que se baje a 0,1.
- **Roscas finas guardadas sin holgura escrita:** toman el valor por defecto nuevo aunque su malla se hizo con 0,15. Arreglo: guardar la holgura usada en `parametricOrigin`.
- **`kura_run_recipe` con `dryRun: true`** no trae `THREAD_LOW_GRIP` (no genera la pieza).
- **Costo:** `crossings` recorre todo el contorno por cada una de 36 direcciones; un cilindro de 4.096 segmentos y 80 mm tarda 15,9 s. En recipientes normales suma 0,3 a 0,5 s.
- **Código, menores:** los intentos de `checkScrewFitMeshes` serían más claros como lista; lo no medido se informa como 0 en vez de `null`; `kura_create_thread_pair` sin la app arma la pareja por su cuenta.

### Lote 3c, lo que quedó fuera (26-dic)

Restos del orificio de drenaje (ver `EVALUACIONES.md`). Nada de esto es bloqueo.

- **El radio se elige porque el orificio quepa más abajo, no por cuánto vacía (ya pasa en `main`, medido en tres piezas; lo más útil que sigue):** en un tallo con canal fino, el radio ofrecido puede llegar al fondo del canal y dejar lleno el sombrero, habiendo uno mayor que vacía casi todo. Dos hongos, 2/18,7/10/14,6 y 2,1/20,3/10,9/16,9 (tallo, alto, sombrero, alto), pared 1,8 y radio 4,5: ofrece 1 y no mejora; con 2 a 3 quedan 2 mm³ de 5.671. El aviso siguiente dice la verdad sobre lo que queda, pero no sugiere otro radio.
- **Con el orificio «más arriba» no se avisa lo que queda detrás de un paso angosto (misma línea en `main`, sin ejecutarlo ahí; lo más grave para quien imprime):** solo dice que no se vacía lo de abajo. Cuatro patas r2,6×8,5 en ±6, caja 20×20×16 desde z = 8, tallo r2,2 desde 23 y caja 30×30×26 desde 38; pared 2 y radio 3,5: quedan 14.904 de 18.040 mm³ y los 14.754 de la caja de arriba no se nombran. `poolsOf` en `hollowDrain.ts` salta los orificios `raised`; contar los charcos que quedan sobre el orificio.
- **Un hueco sin radio aunque haya uno (de este lote, reproducido por el evaluador de código):** `bestOffer` prueba un radio por objetivo; si ese vacía menos, no sigue bajando dentro del mismo objetivo, y no prueba lo que sirvió para el otro aviso. Pared 2, radio 4: un hueco sale sin radio y el otro ofrece 1,3, que resuelve los dos. Huecos: caja 5×5×10 en (−40, 0, 14); y caja 13×13×2 en (−4, 0, 10) + poste r0,3×5 en (0, 0, 11,5) + caja 36×26×16 en (0, 0, 16) + poste r0,9×15 en (14, 0, 2). Exterior: poste r1×12,5 en (−40, 0, 0), caja 9×9×14 en (−40, 0, 12), caja 44×4×2 en (−20, 0, 23), poste r1,5×8,5 en (−4, 0, 0), caja 17×17×6,5 en (−4, 0, 8), caja 40×30×20 en (0, 0, 14) y poste r2×14,5 en (14, 0, 0) (z de la base).
- **Tiempo con tres huecos o más:** la búsqueda del radio prueba cada hueco y después todos juntos. Con uno y dos huecos cumple el tope de 1,5 veces `main`; con tres difíciles el evaluador midió 4,2 veces ahuecar sin orificio (7 s), contra 1,8 en `main`.
- **Pérdida del piso en cajas altas:** el umbral del 80 % se mide sobre la sección completa, con paredes. Una caja de 130×50×60 con radio 20 pierde el mismo piso que una baja y no avisa. Medirla contra el piso.
- **Hueco en forma de anillo con aire arriba:** el aviso cuenta 6.370 mm³ y quedan 4.533, porque no considera que la resina se nivela entre brazos comunicados (igual en `main`).
- **Lo que queda dentro de una lámina delgada** que toca la zona vaciada no se cuenta (igual en `main`).
- **Código, menores:** `joinedParts` nota que `offset` perdió una parte solo si baja el área total, y los otros `offset` de la medición no tienen ese resguardo; `drainsLess` vuelve a perforar lo que ya se probó; la búsqueda de radio merece archivo propio (`hollowDrain.ts` tiene unas 320 líneas); probar los bordes de «piso o barra»; partir `poolsAt` (recorrido, unión de zonas y conteo) y `barLeft`; el «0.8 mm» está escrito a mano en la descripción de `kura_hollow_object` (los textos de la app sí se comparan con la constante); los topes de tiempo salen de medidas de `main` anotadas en la prueba.

### Lote Drenaje, lo que quedó fuera (25-dic)

Código 88 y funcional 87 (ver `EVALUACIONES.md`). Reemplaza la sección del lote W: sus puntos quedaron corregidos. Nada de esto es bloqueo. La rendija delgada, el radio con varios huecos, el texto del piso y las astillas se corrigieron en el lote 3c.

- **Un orificio por zona baja (mejora):** hoy va uno por hueco y se avisa cuántas zonas quedan sin vaciar; perforar cada pata sería lo que más ayuda a quien imprime en resina.
- **Huecos de menos de 1 mm de alto:** la rejilla del ahuecado los deja con columnitas o partidos en restos cerrados (trofeo de base 5,4 y columna r3: cinco). Se avisa cuántos quedan, pero lo mejor sería que el ahuecado no los dejara; ya pasa en `main`.
- **El panel no explica por qué no ofrece radio** cuando no se supo o cuando uno menor vaciaría menos; `docs/MCP.md` sí lo dice.
- **Costo:** cada intento recorre toda la malla; en piezas densas con varios huecos y búsqueda de radio el evaluador midió hasta 2,5 veces ahuecar sin orificio. Las pruebas del área toman unos 2,5 min de `npm test`; varias podrían llamar a `drillDrains` directamente.
- **Código, menores:** partir `drainClearance.ts` (`drainStart` y `FloorMap`) y `PieceSections.effectOf`; una sola constante para el radio mínimo del panel (está en `drainDrill.ts` y en `HollowPanel.tsx`; el motor acepta desde 0,3).
- **La nota del orificio se pierde al recargar:** queda en el panel si se ahueca desde la app; guardarla con la pieza pide un campo nuevo en el proyecto.
- **Suite completa:** el proceso de `engineMemoryFailure`, que agota memoria a propósito, se cayó una vez con el equipo cargado; pasó 5 de 5 solo y la suite entera se repitió limpia. Sin causa confirmada; mirarlo si se repite.

### Lote W2, lo que quedó fuera (25-dic)

Código 88 y funcional 90 (ver `EVALUACIONES.md`). Nada de esto es bloqueo.

- **Volumen aproximado muy alejado:** con más de 1 000 huecos ligados no se reparte y se da la suma: 2 × 512 huecos muestran 1 236 816 mm³ y son 656 015. Convendría una cota mejor, o decir que puede estar muy por encima.
- **Volumen, huecos cruzados en una parte que además cruza a otra (cambia respecto de `main`):** antes daba la unión, 107 500, y ahora la suma, 122 000, marcada como aproximada.
- **Volumen, un hueco que se sale de su única parte** no se marca como aproximado (56 000 en vez de 58 000). Ya era así.
- **Volumen, menores:** Separar cuerpos no avisa cuando el reparto quedó sin decidir; `anyCross` une los huecos fuera del tope, una vez por parte.
- **Dividir por zonas con huecos que se cruzan dentro de una parte:** se detiene y pide reparar, igual que antes; Dividir por rejilla sí corta y avisa que el volumen es aproximado.
- **Comprobar encaje, piezas cóncavas:** si solo comparten una arista pero sus envolventes convexas se cruzan (un cubo girado dentro de una caja, una L y un cubo en su rincón), siguen «Justo». Es a propósito: no se puede descartar que una trabe a la otra.
- **Comprobar encaje, menores:** que el contacto en arista sea un campo del resultado y no se deduzca del texto; la etiqueta «Bien» junto a «no encajan entre sí» confunde; `separateContacts` barre solo en X.

### Lote Y, lo que quedó fuera (25-dic)

Código 93 y funcional 88 (ver `EVALUACIONES.md`). Nada de esto es bloqueo.

Los avisos y códigos que se perdían por MCP, el informe que se ocultaba, «Estudio libre», `split`, el contenido vacío al exportar y «Error: undefined» se corrigieron en el lote Y2.

- **Informe de imprimibilidad:** con partes que se cruzan, volumen y peso usan la suma.
- **Mensajes, menores:** con huecos cruzados ya confirmados el volumen dice «se cruzan o no se alcanzaron a comprobar».
- **Otros mensajes con volumen siguen en mm³** aunque se elija otra unidad: fragmentos y piezas de Dividir (`SPLIT_FRAGMENT_*`), interferencia del armado, moldes, Comprobar encaje, Detallar y Dividir por zonas.
- **Imagen a 3D:** el ancho y el radio iniciales del diálogo no son los del motor (70 y 42 mm contra 60 y 30). Base y relieve se resuelven en tres lugares del motor; falta una sola función. No hay comando ni herramienta MCP de imagen a 3D.
- **Exportar OBJ por MCP:** dos servidores MCP sobre la misma carpeta no ven los nombres que apartó el otro.
- **Informe de imprimibilidad:** un selector único para `PrintCheckPanel.tsx` y `SceneContent.tsx`, que arman el mismo estado a mano; y una prueba de componente del aviso y su botón (hoy la cubre el recorrido `qa38`). `printerProfileId` del MCP sigue siendo la impresora del proyecto aunque la placa tenga cama propia: la cama medida está en `bed`.
- **Ajustar a la impresora:** los motivos de una alternativa no disponible son textos sueltos, sin tipo (`fitOperations.ts`).

### Lote Y2, lo que quedó fuera (25-dic)

Código 89 y funcional 87 (ver `EVALUACIONES.md`). Nada de esto es bloqueo.

Las respuestas equivocadas por MCP, los códigos que faltaban, el 3MF dañado y el aviso del negativo sin aplicar se corrigieron en la rama del lote 3b.

- **Informe de imprimibilidad:** una vez quedó oculto tras borrar una placa, deshacer, pintar y deshacer; no se pudo repetir por separado. Al elegir otra pieza y volver, el panel queda cerrado y parece que el informe se perdió. `samePiece` es una lista a mano de lo que se mide.
- **«Estudio 3D Libre» en `kura_fit_to_bed`** sigue midiendo contra 400 mm. La regla «sin cama» está en tres lugares (`isUnlimitedBed`, `viewportHelpers.ts`, `FitToBedDialog.tsx`), y `fitsInBed: true` no dice que no se comprobó.
- **`split` por MCP** nombra la herramienta de la app y no `kura_split_for_bed`, que solo está en la descripción.
- **`String(err)` sigue en otros caminos** que muestran texto: `documentSlice.ts`, `modelIoActions.ts`, `storeContext.ts`, `simplifyPreviewSlice.ts`, `smoothSlice.ts`, `AiChatDrawer.tsx` y `toolDispatch.ts`.
- **Visto de paso, sin investigar:** el 3MF de una esfera vaciada exportado sin la app se vuelve a abrir con «triángulos con orientación mezclada», aunque su STL sale bien.

### Lote V, lo que quedó anotado (25-dic)

- **`simplifyMeshopt.perf.test.ts` no se cuelga: es larga.** Son 10 modelos con 13 simplificaciones cada uno. Sumando las mediciones que la propia prueba guarda en `.eval-tmp/medicion-simplificar/`, solo simplificar toma unos 75 minutos: tinker 23, tinker crudo 23, anubis 10, frieren 10, fénix 5 y el resto 3. El 12-dic llegó hasta el último modelo; el 24-dic se cortó a los 38 min, con tinker recién terminado. Conviene correrla por modelo (`KURA_MODELS=tinker`) y darle unos 90 minutos si va completa.
- **Simplificar tinker por tolerancia, al borde de su tope:** «0,5 mm» con la versión segura toma 244 s (183 mil triángulos) y la prueba admite 300. Es tiempo del producto, no de la prueba; se midió en Node, no en la app.
- **`splitShellUnion` queda justo (9,0 de 10 s con 3,8 millones de triángulos) por el producto, no por la prueba.** El tiempo crece en proporción a los triángulos. Medido con 1,9 millones (4,1 s): separar la malla en partes 1,05 s, comprobar que se cruzan 1,2 s, unirlas 2,0 s y el resto 0,04 s. Idea sin probar: con dos partes, unir primero y sacar el cruce de la diferencia de volúmenes ahorraría la comprobación, casi un tercio.

### Lote X, lo que quedó fuera (25-dic)

Lo que encontraron los evaluadores tras la segunda y última ronda. Todo es de gravedad media o baja.

- **«Enderezar» visible fuera de Imprimir:** si se importa en Imprimir y se pasa a Armado con el aviso abierto, el botón sigue; al pulsarlo dice «Disponible en la vista Imprimir», el aviso se cierra y la acción queda disponible en Mensajes.
- **Girar a mano varias piezas en X:** el aviso manual lo pide, pero con más de una pieza elegida el panel de Rotar solo ofrece Z; en X hay que usar el manipulador. La guía lo explica; el aviso no.
- **Reemplazar una geometría ya girada:** la pieza conserva su giro, así que «−90° en X» no siempre la deja parada. Razonado por el evaluador, sin probar.
- **Foco a la vista:** si la disposición cambia con el botón del ratón apretado, el panel todavía se desplaza (visto en jsdom; en navegador no se comprobó que se pierda el clic). Sin medir en Dividir para la cama, Texto 3D y Patrones.
- **Rehacer Ahuecar encuadra la pieza** si estaba fuera de la vista; es el encuadre general de deshacer y rehacer.
- **Repartir en placas** se alcanza completo, pero el contenido mide cerca del doble del alto visible: se podría compactar.
- **Aviso informativo de caras reorientadas:** en un OBJ sin eje declarado queda en Mensajes, porque a la vista caben dos avisos y tiene prioridad el de «Enderezar».
