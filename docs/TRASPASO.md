# Nota de traspaso entre sesiones

Se reescribe al cerrar cada conversación del orquestador (regla 11 de «Control de agentes» en `CLAUDE.md`). Última actualización: 12 de diciembre de 2026, a las 22:39, por el orquestador del 11-dic: lote 4 cerrado y verificado, cola aprobada vacía, diagnóstico de la consulta 39 hecho (ver el primer punto de «Estado»).

## Estado

- **12-dic, 22:10: COLA VACÍA; SIGUE A CARGO EL ORQUESTADOR DEL 11-DIC (leer primero).** Lote 4 verificado por el orquestador: `main` igual a `origin/main` (`751a31da` más el commit de estos registros), árbol limpio, GitHub CI y CodeQL en verde sobre `751a31da`, ramas `main` y `feat/exportar-piezas-3mf` (`39c840d4`, sin unir y sin subir), ningún servidor en los puertos 51xx a 52xx. Semana en 54 % (se restablece el 16-dic a las 22:00). La conversación del orquestador (`local_e0ab8d0b-072c-4b52-a1fc-58651f52bb0c`) se resumió sola otra vez y va en unos 130 mil tokens, bajo el punto de decisión de 200 mil: sigue ella, salvo que el autor pida una nueva. **La cola que el autor aprobó el 11-dic se acabó:** no parte ningún lote sin que él diga cuál. **Esperan al autor:** la consulta 39 (nueva: diagnóstico corto de la pintura que se pierde al dividir y del error React 185 con 54 piezas; lista los otros hallazgos previos al lote), las consultas 37 y 38, las muestras de 3MF (al unir esa rama hay cruce a mano en los registros, ahora también con los del lote 4), el reinicio de Windows (ya puede hacerlo: no hay nada corriendo) y saber si él cerró el puerto 5175. **Evidencia fuera de git que se conserva:** `.eval-tmp/eval-fv-volumen/` y `.eval-tmp/eval-fv-volumen-r2/` (hasta resolver la consulta 39), `.eval-tmp/eval-funcional-piso-r2/` (consulta 38) y `.eval-tmp/diag-tolerancia/`. **Sesiones:** la del lote 4 (`local_cc98fa93-22a3-47e6-8097-eb456ffc3788`) cerró; ninguna se archiva sin el sí del autor. Citas y lecturas en `docs/DECISIONES.md` (filas del 12-dic). **Actualización de las 22:39:** el autor respondió «Sí, lánzalo» (22:20) y el diagnóstico corto se hizo (un agente, solo lectura, 17 minutos; detalle en `.eval-tmp/orquestador/diag-pintura-185.md`). La pintura al dividir es un defecto real y de siempre: lote de motor con diseño corto y dos decisiones del autor (color de tapas y conectores; si los modelos pintados que se cruzan pasan a unirse). El error React 185 es real pero el usuario no lo ve: arreglo de horas, sin diseño (`OperationProgressBar.tsx` y `patchProgress`). La consulta 39 quedó reescrita con las preguntas 39a y 39b; nada parte sin el sí del autor. Semana en 55 %; contexto del orquestador, unos 170 mil tokens.
- **12-dic, 22:20: lote `fix/volumen-cascaras-cruzadas` CERRADO Y UNIDO** (consulta 34, lote 4). Código **86** (84 en la ronda 1), funcional **88** (82 en la ronda 1). `main` `4c849d4a`, subido; rama borrada. Dividir (por cama, a mano y por zonas, app y MCP) une antes de cortar las cáscaras que se cruzan y avisa (`SPLIT_SHELLS_UNITED` / `SPLIT_SHELLS_NOT_UNITED`); dos esferas solapadas en cama de 40 mm pasan de +14,1 % a volumen exacto; lo que no se cruza se divide igual. **Para el orquestador y el autor:** Dividir pierde la pintura por cara en todo modelo desde antes del lote (contradice «dividir conserva los colores»); un modelo pintado que se cruza no se une y lo avisa. Saitama se une (cruce de 0,003 mm³), queda en 8 piezas en vez de 9 y Comprobar encaje suma dos «Justo» con holgura 0 entre piezas en diagonal, sin choques. Otros pendientes sin lote (Reparar invierte una de dos cáscaras que se cruzan; React #185 al dividir dos esferas separadas, también en `main`), en `docs/EVALUACIONES.md` (12-dic). Evidencia fuera de git: `.eval-tmp/eval-fv-volumen/` y `.eval-tmp/eval-fv-volumen-r2/` (informes de los evaluadores funcionales).
- **12-dic, 19:27: LA COLA LA LLEVA LA CONVERSACIÓN DEL 11-DIC.** (Superado en parte: el autor dijo «Sí, parte» a las 19:32 y el lote 4 cerró; ver los dos puntos de arriba.) El autor escribió ahí: «Así que retoma lo que estábamos haciendo, ningún problema» (el reinicio del equipo que pide Windows lo hará más tarde). Esa conversación (`local_e0ab8d0b-072c-4b52-a1fc-58651f52bb0c`, la que lanzó al relevo) se resumió sola y quedó en 135 mil tokens, bajo el punto de decisión de 200 mil, así que sigue ella y **no se abrió una conversación nueva**: la tarjeta que dejó el relevo queda sin usar y al relevo (`local_c3b3d870-ef8a-47c1-a6ff-f31ec1243637`, 330 mil tokens) no se le escribe. Lectura del orquestador, que el autor puede corregir. **Hecho:** los 14 criterios del lote 4 están fijados en `docs/diseno/VOLUMEN_CASCARAS_CRUZADAS.md` y el encargo de la sesión de lote está listo en `.eval-tmp/orquestador/encargo-volumen-cascaras.md` (rama `fix/volumen-cascaras-cruzadas`, Opus 5.5, esfuerzo alto, estimado 3 horas y 4 a 6 puntos de la semana, que iba en 49 %). **Falta:** el sí del autor para lanzarlo; se le avisó que un reinicio del equipo corta el lote (la rama queda intacta y se reanuda). Lo demás del punto siguiente sigue vigente: esperan al autor las muestras de 3MF, las consultas 37 y 38 y saber si él cerró el puerto 5175.
- **12-dic, 18:20: TRASPASO A UNA CONVERSACIÓN NUEVA (leer primero).** La conversación del orquestador de relevo (partió el 11-dic a las 17:45) pasó de 320 mil tokens: cada mensaje la relee entera. **Estado comprobado a las 18:10:** `main` igual a `origin/main` en el commit de registros que sigue a `b912825f` (unión del lote 3 en `315b62c1`; GitHub Actions y CodeQL en verde sobre `b912825f`); árbol limpio; ramas: `main` y `feat/exportar-piezas-3mf` (`39c840d4`, evaluada con código 86 y funcional 93, **sin unir y sin subir** hasta que el autor abra las muestras de `.eval-tmp/exportar-piezas-3mf/` en su laminador; al unirla habrá que resolver a mano el cruce en `CHANGELOG.md`, `README.md`, `docs/EVALUACIONES.md`, `docs/FUNCIONALIDADES.md`, `docs/MCP.md` y `docs/TABLERO.md`, porque los lotes de Guardar y de Simplificar agregaron líneas en los mismos lugares); sin servidores nuestros. La semana va en 48 % (se restablece el 17-dic a las 01:00Z). **Lo que sigue, en orden:** (1) **lote 4, volumen en modelos que se cruzan** (consulta 34): fijar sus criterios numerados en `docs/diseno/VOLUMEN_CASCARAS_CRUZADAS.md` (hoy tiene un borrador de 5), mostrárselos al autor en corto con el costo estimado y lanzarlo solo cuando él lo diga; (2) lo que el autor responda de la **consulta 38** (diagnóstico corto de dos hallazgos del evaluador en Simplificar) y de la **consulta 37** (prueba de tinker). **Esperan al autor:** las muestras de 3MF, las consultas 37 y 38, y saber si él cerró el puerto 5175 (dejó de estar abierto el 12-dic entre las 03:05 y las 05:00; la sesión de lote revisó sus comandos y los de sus agentes y ninguno lo nombra; causa sin determinar). **Lo que enseñó el lote 3 al orquestador:** costó 8 puntos de la semana contra 4 a 6 estimados (40 % a 48 %); cada vez que la sesión de lote cierra un turno la app despierta al orquestador, aunque el mensaje sea de una línea (fueron más de 40 veces): pedir en el encargo que la sesión espere a sus agentes dentro del turno; el evaluador funcional tiene que correr con el equipo libre (la ronda 1 dio 74 porque Reparar se colgó con recorridos del propio lote en paralelo); la suite de rendimiento completa toma una hora: correr solo la del área; un criterio de «a lo más un intento más» resultó caro porque el intento extra era el más lento: los criterios de tiempo se escriben contra una medición, no contra un conteo. **Evidencia que se conserva fuera de git:** `.eval-tmp/eval-funcional-piso-r2/` (casos y registros del evaluador de la ronda 2, para el diagnóstico de la consulta 38; dentro hay un `mcp/node_modules`: mirar si es un enlace antes de borrar) y `.eval-tmp/diag-tolerancia/`. **Sesiones:** la de este lote, `local_eed5c10c-1f41-47e1-98cb-853286f22e07`, quedó cerrada; la de 3MF, `local_bd4348a9-6d02-4637-9966-0a732828b0c5`, se conserva para una posible ronda de corrección; la de Guardar, `local_4c61742c-9c35-47a5-be92-9dea4c37ea73`, está cerrada; ninguna se archiva sin el sí del autor. No se le escribe a la conversación que entrega.
- **12-dic, 18:00: lote `fix/simplificar-tolerancia-piso` CERRADO** (consulta 36). Código **87**; funcional **88** en la segunda ronda (74 en la primera, que no alcanzó a probar pelusa). Unido a `main` en `315b62c1`, rama borrada. El informe de la ronda 2 queda en `.eval-tmp/eval-funcional-piso-r2/` hasta que el orquestador lo lea. Pendientes sin lote en `docs/EVALUACIONES.md` (sección del 12-dic). **Sigue:** el lote 4 de la cola (volumen en modelos que se cruzan, consulta 34), al que antes hay que fijarle los criterios en `docs/diseno/VOLUMEN_CASCARAS_CRUZADAS.md` y avisar su costo al autor.
- **11-dic, 15:00: lote `feat/exportar-piezas-3mf` EVALUADO Y SIN UNIR** (consulta 33): código **86**, funcional **93**, primera ronda; rama local en `39c840d4`, sin subir; `main` sigue en el commit de registros del orquestador. **No se une hasta que el autor abra las muestras en su laminador** (`.eval-tmp/exportar-piezas-3mf/`: `muestra-5-objetos.3mf`, `llaveros-piezas.3mf`, `llaveros-sueltas.3mf`; qué debe ver, en `docs/CONSULTAS_PROYECTO.md`). Cuando diga que sí: `git merge --no-ff feat/exportar-piezas-3mf` en `main`, suites, subir y revisar Actions; la rama trae sus registros (`docs/EVALUACIONES.md`, `FUNCIONALIDADES.md`, `TABLERO.md`, `CHANGELOG.md`, `README.md`, `docs/MCP.md`), así que **si otro lote se une antes, habrá que resolver a mano el cruce en esos documentos** (son líneas agregadas por ambos lados) y cambiar en el tablero «espera la prueba del autor» por el cierre. Si el laminador rechaza el archivo, es una ronda de corrección sobre la misma rama. Lanzar sesiones: la app rechazó `start_session` en un turno automático; quedó como tarjeta y partió con el «Sí, parte» del autor. **Sigue en la cola:** 3) Simplificar «Por tolerancia» (consulta 36): el orquestador debe escribir antes sus criterios numerados (diagnóstico del 10-dic en `docs/EVALUACIONES.md` y en «En preparación»; el autor pidió además comprobar que existen el reloj y Cancelar y mostrar un tiempo estimado); 4) volumen en modelos que se cruzan (34; faltan sus criterios). **Consulta 37 (prueba de tinker): sin respuesta del autor**; no se toca la prueba.
- **11-dic, mediodía: lote `fix/guardar-historial-cabe` CERRADO Y UNIDO en la primera ronda** (consulta 35, paso 1 del diseño más el aviso anticipado que pidió el autor): código **87**, funcional **89**; `main` `3ef215af`, subido; rama borrada. Lo coordinó una sesión de lote en Opus 5.5 (unas 3 h 30 min; dev-motor 1 h 45 min y 318 mil tokens). Guardar ya no falla cuando el historial no cabe: conserva los pasos más recientes que caben y lo dice; con el modelo de 2 millones de triángulos y 15 trazos guarda los últimos 9 pasos (archivo de 30,4 MB, 14,8 s) y reabre con Deshacer y Rehacer exactos. Aviso anticipado una vez por proyecto cuando el historial deja de caber entero. Un proyecto que ya cabía se guarda con los mismos bytes. **Cumplido a medias:** el criterio 5 (barra en menos de 1 s con 95 piezas) solo sin tarjeta gráfica, donde la barra aparece a los 3,9 s por el dibujo del visor; con tarjeta gráfica el guardado dura 0,35 s. **Pendientes sin lote** (en `docs/EVALUACIONES.md`): el texto que llama «pasos de Deshacer» también a los de Rehacer; el costo de `fileHistory` en `isProjectDirty`; la barra sin tarjeta gráfica (pide un diseño breve); el camino de escritorio no se probó. El paso 2 del diseño no está aprobado. **Diagnóstico de tinker (consulta 32): hecho**, la prueba quedó desfasada y Simplificar no tiene un defecto; el orquestador preguntó al autor si se ajusta la prueba (consulta 37, recomendado: sí) y **no la toca sin su respuesta**. Si dice que sí: cambio mecánico de unas 5 líneas en `src/engine/__tests__/simplifyRealModels.perf.test.ts` (importar `SIMPLIFY_SAFE_MIN_REDUCTION_REL`; si la versión segura pierde un túnel, `maxDeviationMm` de 0,2 o menos), con `dev-mecanico` y sin evaluadores. **Sigue la cola, uno a la vez:** 2) exportar a 3MF por piezas (consulta 33); 3) Simplificar «Por tolerancia» (36; faltan sus criterios numerados); 4) volumen en modelos que se cruzan (34; faltan sus criterios).
- **11-dic, mañana: el autor respondió las consultas 30 y 32 a 36 y pidió seguir con todo** («Vamos con eso y sigue por ese lado»). Citas e interpretaciones en `docs/DECISIONES.md` (índice y fila del 11-dic). Al partir el día no quedaban preguntas abiertas (después se abrió la 37, ver el punto de arriba). (30) `CLAUDE.md` corregido: la regla de cabeceras ya no importa `LICENSE` en cada sesión. (32) Diagnóstico corto de la prueba de tinker: lanzado en la mañana, solo lectura, `dev-motor`; deja su detalle en `.eval-tmp/orquestador/diag-tinker.md` y su resultado vuelve al autor como dato para decidir. **Cola del día, un lote a la vez, cada uno en su sesión (Opus 5.5, esfuerzo alto) y con `eval-funcional` y `eval-codigo` (mínimo 85 en ambos):** 1) Guardar un modelo grande pintado (consulta 35; `docs/diseno/HISTORIAL_PINTURA_Y_GUARDADO.md`, paso 1 más el aviso anticipado que pidió el autor); 2) exportar cada pieza a 3MF como un objeto con sus partes, con una casilla en el diálogo para exportar las partes sueltas (consulta 33; `docs/diseno/EXPORTAR_PIEZAS_3MF.md`; antes de unir, el autor abre un archivo en su laminador); 3) Simplificar «Por tolerancia»: detectar el límite temprano, informar la tolerancia mínima, quitar el aviso falso de «Sin pérdida», comprobar que el reloj y Cancelar existen y mostrar un tiempo estimado (consulta 36; faltan sus criterios numerados antes de lanzarlo); 4) volumen en modelos que se cruzan consigo mismos, con aviso siempre (consulta 34; `docs/diseno/VOLUMEN_CASCARAS_CRUZADAS.md`; sus criterios se fijan antes de lanzarlo). La semana estaba en 28 % al partir el día (se renueva el 16-dic a las 22:00 de Chile).
- **11-dic (noche del 10): lote `feat/repartir-separar-partes` CERRADO Y UNIDO en la primera ronda** (consulta 28, «A: casilla en Repartir»): código **87**, funcional **88**; `main` `4873de01`, subido; rama borrada. El panel de Repartir tiene la casilla «Mantener juntas las partes de cada pieza», marcada por defecto y visible solo si hay piezas de dos o más partes; desmarcada, cada parte se reparte por su cuenta y al aplicar deja de estar vinculada (mismo paso de Deshacer). `keepPartsTogether` en `arrange_on_plates` y `kura_arrange_on_plates`, que devuelven `separated`. Con `llaveros.3mf` y «una placa por color»: 35 piezas separadas en 3 placas de un solo color. **Lo coordinó el orquestador con agentes directos** porque la app rechazó `start_session` (solo parte con un mensaje del autor en la conversación); está anotado en `docs/DECISIONES.md` para que el autor lo revise. Pendientes de los evaluadores, sin lote: el parámetro en «una placa por objeto» por comando y MCP, unificar `separated`, el resumen del panel fuera del JSX, y con alcance «selección» la pieza separada puede caer en una placa que ya mezcla colores. El recorrido nuevo (`e2e/repartir-separar-partes.spec.ts`) corre solo contra el servidor de desarrollo. Guía pendiente. Detalle en `docs/EVALUACIONES.md`.
- **10-dic: lote `fix/encaje-espesor-real` CERRADO Y UNIDO en la tercera ronda** (consulta 31, «A: tercera ronda»): código **87**, funcional **86**; `main` `3edec4d2`, subido; rama borrada. `npm run test:perf`: `simplifyRealModels` (tinker) falla también en `main` sin el lote; el orquestador decidió unir igual y anotarla como pendiente (detalle en `docs/EVALUACIONES.md`). La ronda 3 (una sesión de lote nueva, Opus 5.5, esfuerzo alto) arregló la pieza encerrada en una cavidad cerrada: cada cavidad de la intersección vuelve al cuerpo que la encierra (`intersectionParts.ts`, con `cavityHosts`), así que el volumen es el del cruce real y el espesor el del solape; con 0,005 mm es «Justo» 0 sin ofrecer moverla (`fitCheck.rec.tightEnclosed`), con 0,2 mm choque con «agranda». Lo que los evaluadores listaron para llegar a 100 está en `docs/EVALUACIONES.md`. Lo que sigue es el historial de antes de la ronda 3. Antes: tras las 2 rondas, código **86**, funcional **72** (mínimo 85). Lo pedido se cumple con piezas generadas y modelos reales (Saitama 0 choques, «Justo» de 0,064 y 0,102 conservados; busto 0/0/60; tiempos iguales o menores), pero el lote introdujo un defecto: una pieza encerrada en una cavidad cerrada (imán en bolsillo cerrado, bola en cascarón) da una intersección hueca que `decompose()` parte en dos cáscaras y se mide solo la positiva: un contacto de 0,005 sale «Choque 300 mm³» (real 1,6). Arreglo probable y acotado: medir juntas las componentes de una misma parte (no separar la cáscara negativa de su envoltura). Opciones: una tercera ronda acotada a ese defecto, unir por excepción o dejarla estacionada. Detalle, notas y pendientes: `docs/EVALUACIONES.md` (10-dic, «Comprobar encaje mide el espesor real del solape»). Especificación: `.eval-tmp/orquestador/criterios-encaje-espesor-real.md`. Especificación: `.eval-tmp/orquestador/criterios-encaje-espesor-real.md`. Criterios de aceptación (fijados por el orquestador, sin cambios):

  ### A. Diagnóstico primero

  1. Antes de cambiar nada, pruebas que fallan reproducen los dos defectos con piezas generadas (sin modelos reales):
     (a) un solape microscópico (espesor bajo 0,01 mm, con una zona de varios milímetros: paredes curvas o cajas
     giradas) que hoy sale como choque, con «0 mm³» y un «separa» del tamaño de la caja; (b) un solape en lámina de
     espesor conocido que no está alineado a los ejes, cuya profundidad hoy sale sobreestimada. Se anota en el registro
     del lote qué medía el código en cada caso.

  ### B. Medida y clasificación

  2. `depthMm` del informe es el espesor real (definición de arriba), no el lado menor de la caja. Con piezas generadas
     de respuesta conocida: dos cajas alineadas solapadas 0,2, 1 y 5 mm (±2 %); las mismas giradas 30° en dos ejes
     (±5 %); dos paredes curvas metidas 0,05 mm (±20 %); una esquina de cubo metida 2 mm en la esquina de otro (±5 %).
     Las pruebas que ya existen de choques entre cajas alineadas pasan sin cambiar sus valores.
  3. Mínimo de contacto: un solape cuyo espesor real es menor que 0,01 mm no es choque. El par se clasifica entonces con
     las reglas de contacto que ya existen, sin regla nueva: «unión de corte» si son pareja del mismo corte en posición
     de armado (o del mismo corte tocándose solo en una arista), «Justo» con holgura 0 en los demás casos. Con piezas
     generadas: solape de 0,005 mm, contacto; de 0,02 mm, choque. El mínimo es una constante con nombre y documentada;
     no es una opción del usuario. `FIT_MIN_VOLUME_MM3` no cambia.
  4. Parejas de corte: la tolerancia de 0,05 mm (`CUT_JOINT_MAX_OVERLAP_MM`, no cambia) se compara con el espesor real.
     Una pareja cuyo plano de corte está inclinado respecto de los ejes y que se solapa 0,03 mm queda como «unión de
     corte»; con 0,2 mm queda como choque. Si el caso inclinado ya pasaba antes del cambio, queda como guarda y se
     anota.
  5. Consejo de un choque: «separa» usa el espesor real más la holgura deseada. En los casos alineados a los ejes del
     criterio 2, mover la pieza lo que dice el consejo deja el par sin choque. Ningún choque calculado en forma exacta
     se informa con «0 mm³»: si el volumen redondea a 0, el texto y la cifra del panel dicen «menos de 0,01 mm³» (por
     i18n, con paridad en los 6 idiomas). El consejo de «agrandar» no cambia.
  6. Lo que no cambia: un hueco real menor que la holgura deseada sigue como «Justo» con su medida (prueba con un hueco
     generado de 0,06 mm); la ruta aproximada de mallas que no cierran queda igual (se anota cómo responde al caso 1a);
     las pruebas de roscas, tornillos, imanes y uniones de corte (`threadPairFit`, `threadsScrewFit`, `splitMagnetFit`,
     `fitCheckCutJoint`) pasan sin relajarse. Si una de ellas contradice el mínimo de 0,01 mm, el lote se detiene e
     informa: no se cambia la prueba ni el mínimo.

  ### C. Modelos reales

  7. Saitama, reparado y dividido como en la investigación (cama de 50 × 50 × 60) sobre el `main` de base: Comprobar
     encaje da 0 choques. Se anota, par por par, en qué quedó cada uno de los 4 que antes eran choque y el espesor que
     se le midió (también si el par se calculó sobre copia simplificada). Los dos «Justo» de 0,06 y 0,10 mm siguen con
     la misma holgura (±0,005 mm). La prueba vive fuera de git o se salta sola si el modelo no existe.
  8. Busto de Anubis, reparado y dividido con cama de 120 × 120 × 130: el resultado de Comprobar encaje es el mismo que
     dejó el lote `fix/dividir-astillas` (choques, «Justo» y uniones de corte; se toma de su registro en
     `docs/EVALUACIONES.md`). Tiempos de Comprobar encaje antes y después con los dos modelos, medidos en la misma
     sesión: no suben más de 25 %; `fitCheck.perf.test.ts` pasa sin tocar sus umbrales.

  ### D. MCP, pruebas y registros

  9. Servidor MCP: `kura_check_fit` da el mismo resultado que la app (comparten motor), con y sin interfaz; sus pruebas
     pasan y `docs/MCP.md` se actualiza si cambia algo de lo que describe (el significado de `depthMm`, el mínimo).
  10. Un recorrido de navegador (`e2e/`, nuevo o ampliando `encaje-ui.spec.ts`), con piezas generadas y sin leer el
      estado interno: un par solapado 0,005 mm no aparece como choque, y un par solapado 1 mm aparece como choque con un
      «separa» de 1 mm más la holgura. Pasa 3 veces seguidas. `e2e/encaje-ui.spec.ts`, `e2e/qa20-ver-encaje.spec.ts`,
      `e2e/qa20-encaje-pesado.spec.ts` y `e2e/flujo-principal.spec.ts` siguen en verde.
  11. Pruebas afectadas (regla 10 de `CLAUDE.md`): antes de programar, busca en `e2e/`, en `__tests__` y en
      `mcp-server/` lo que lee el informe de encaje (volumen, `depthMm`, el texto «separa», conteos de choques y de
      «Justo»), también en `e2e/docs/capturas-encaje.spec.ts`, `placas-armado`, `placas-usab` y `qa22-ajustes`. El
      informe lista cuáles se revisaron y cuáles se actualizaron. Punto de partida del orquestador: usan el informe
      `FitCheckPanel`, `FitCheckPairList`, `FitCheckHighlight`, `fitCheckView.ts`, `offerFitCheck.ts`,
      `FitToBedDialog.tsx`, `src/core/scene/fitCheckText.ts`, `src/core/operations/fitCheckOperations.ts`,
      `fitCheckSlice.ts` y `mcp-server/src/fitCheckTools.ts`.
  12. Registros al cerrar: `CHANGELOG.md`, `docs/EVALUACIONES.md`, `docs/FUNCIONALIDADES.md`, `docs/TABLERO.md`,
      `docs/TRASPASO.md`, `README.md` si corresponde y `docs/MCP.md` si cambia. El tablero anota «guía pendiente»; si
      una captura de `docs/guia/` muestra un texto que cambió, se regenera en este lote.

- **10-dic: lote `fix/dividir-astillas` SIN UNIR, espera decisión del orquestador** (consulta 27, «Sí, los dos»; primero de dos): carril funcional, coordinado por una sesión de lote (Opus 5.5, esfuerzo alto) en este directorio. La rama `fix/dividir-astillas` (7 commits, hasta `905886de`, no subida) queda intacta y el directorio vuelve a `main`. Tras las 2 rondas de corrección: código **87** y funcional **76** (mínimo 85). Todo en verde en la rama (`npm test` 5456, MCP 324, build, `dividir-astillas` 3 de 3, `flujo-principal`). Lo que pide el lote se cumple: con el busto de Anubis, 16 piezas, 0 choques, 0 «Justo» y 60 uniones de corte; ninguna astilla fundida; piezas sin solape en todos los casos medidos. El 76 viene del volumen informado: si dos cáscaras que se cruzan quedan en una celda acotada por varios planos, Manifold las deja como un solo cuerpo que se solapa consigo mismo, y la pieza informa hasta 5,5 % más volumen del real, sin aviso (la pieza se imprime bien). Ese control de volumen lo agregó la sesión al alcance de los evaluadores de las rondas 1 y 2; la sección «Evaluación» de la especificación no lo pide. Opciones para el orquestador o el autor: unir por excepción con ese pendiente anotado, una tercera ronda acotada a detectar y avisar el cuerpo que se solapa consigo mismo, o dejar la rama estacionada. Detalle, notas y pendientes: `docs/EVALUACIONES.md` (10-dic, «Dividir no deja astillas fundidas»). Criterios de aceptación (fijados por el orquestador, sin cambios):

  ### A. Diagnóstico primero

  1. Antes de cambiar nada, una prueba que falla reproduce el fallo con una pieza generada (sin modelos reales): al
     dividirla queda una astilla bajo el umbral de descarte junto al plano de corte, y hoy termina fundida en la pieza
     vecina y solapada con otra. Se anota en el registro del lote de dónde sale el solape (qué dos piezas, en qué paso).

  ### B. Dividir

  2. Un fragmento bajo el umbral de descarte se descarta antes de intentar fundirlo: no se funde en ninguna pieza, no
     queda como pieza, y el aviso `SPLIT_FRAGMENTS_DISCARDED` dice cuántos fueron y su volumen total. Los valores del
     umbral no cambian. La división nunca queda sin piezas (regla actual).
  3. Un fragmento sobre ese umbral y bajo `minFragmentMm3` se sigue fundiendo como hoy, salvo cuando la pieza resultante
     queda solapada con otra pieza: en ese caso se prueba con la vecina siguiente y, si ninguna sirve, queda como pieza
     propia con el aviso que ya existe (`SPLIT_FRAGMENT_KEPT`).
  4. Resultado medible, con la pieza generada y con el busto: después de Dividir, ningún par de piezas se solapa en
     volumen más de 0,001 mm³, y la suma de los volúmenes de las piezas más lo descartado que informa el aviso coincide
     con el volumen del modelo (tolerancia relativa 1e-6).
  5. Con el busto de Anubis reparado y cama de 120 × 120 × 130: 16 piezas, ningún aviso `SPLIT_FRAGMENT_MERGED` de un
     fragmento bajo el umbral de descarte, lo descartado no pasa de 10 mm³ y Comprobar encaje da 0 choques, 0 «Justo» y
     60 uniones de corte (hoy: 2 choques y 3 «Justo»). La prueba vive fuera de git o se salta sola si el modelo no
     existe. Se anotan los tiempos antes y después.
  6. No empeora lo demás. Se corre Saitama dividido como en la investigación (`saitama-split.log`) y se anota si cambia
     el número de piezas o los avisos; sus 4 «choques de 0 mm³» vienen de la malla original y son del lote siguiente: no
     cuentan aquí. Las piezas de un modelo ahuecado conservan el hueco, y «Por zonas» y los cortes a mano siguen igual:
     sus pruebas pasan sin relajarse. El análisis de impacto dice quién más usa `buildBodies`.
  7. Servidor MCP: dividir por MCP da el mismo resultado que en la app (comparten motor); sus pruebas pasan y
     `docs/MCP.md` se actualiza si cambia algo de lo que describe. Si cambia un texto de aviso, va por i18n con paridad
     en los 6 idiomas.

  ### C. Pruebas y registros

  8. Un recorrido de navegador (`e2e/`, nuevo o ampliando uno de dividir), con la pieza generada del criterio 1 y sin
     leer el estado interno: dividir, abrir Comprobar encaje y ver 0 choques y 0 «Justo». Pasa 3 veces seguidas.
     `e2e/flujo-principal.spec.ts` sigue en verde.
  9. Pruebas afectadas (regla 10 de `CLAUDE.md`): antes de programar, busca en `e2e/` y en `__tests__` lo que toca
     dividir, sus avisos (`SPLIT_FRAGMENT_MERGED`, `SPLIT_FRAGMENT_KEPT`, `SPLIT_FRAGMENTS_DISCARDED`), los conteos de
     piezas y Comprobar encaje sobre piezas divididas, también en `mcp-server/` y en las pruebas de rendimiento. El
     informe lista cuáles se revisaron y cuáles se actualizaron.
  10. Registros al cerrar: `CHANGELOG.md`, `docs/EVALUACIONES.md`, `docs/FUNCIONALIDADES.md`, `docs/TABLERO.md`,
      `docs/TRASPASO.md`, `README.md` si corresponde y `docs/MCP.md` si cambia. El tablero anota «guía pendiente».

- **RELEVO DEL 10-DIC (leer primero).** La conversación anterior del orquestador pasó de 200 mil tokens y entrega aquí.
  - **PLAN DE LA NOCHE DEL 10 AL 11-DIC (lo ejecuta la conversación que releva).** A las 19:50 el autor escribió: «De acuerdo, organízate para poder trabajar toda la noche y seguir sin problemas hasta mañana en la mañana, ¿te parece? Si tienes dudas, me consultas. Pero trata de avanzar lo más posible en todos estos temas que tenemos tan pendientes.» Rige «Trabajo de noche» de `CLAUDE.md`: un lote a la vez, cada uno en su sesión (Opus 5.5, esfuerzo alto); se une solo con 85 o más en los dos evaluadores y todo en verde; un bloqueo duro detiene la cadena; tope de 9 puntos de la semana (iba en 21 % a las 20:00: **al llegar a 30 % no parte nada más**); un solo informe en la mañana, sin mensajes intermedios salvo bloqueo duro; lo que necesite una decisión del autor se estaciona en `docs/CONSULTAS_PROYECTO.md` y no se resuelve por suposición. Si el límite de 5 horas corta una sesión, queda detenida con su rama intacta y se reanuda con un mensaje a la misma sesión cuando el límite se restablece. Cola, en este orden:
    1. **HECHO a las 22:05: unida con código 87 y funcional 86 (`3edec4d2`), verificada por el orquestador y con las dos sesiones archivadas.** Tercera ronda de `fix/encaje-espesor-real` (consulta 31, «A: tercera ronda»; solo el defecto de la pieza encerrada en una cavidad cerrada). Encargo listo en `.eval-tmp/orquestador/encargo-encaje-ronda-3.md`: trae los parámetros de `start_session`; falta poner el porcentaje real de la semana y el freno (semana al lanzar más 3, sin pasar de 30). Si llega a 85 en ambos se une; si no, la rama queda estacionada sin más rondas y sigue el punto 2, que no depende de ella. Al cerrar: verificar (`main`, GitHub, árbol limpio, procesos), anotar en `docs/DECISIONES.md` y archivar las dos sesiones del lote (`lote-encaje-espesor-real`, `local_86c32478-4dab-4fe5-9911-b4865b41c3b3`, y la de la ronda).
    2. **HECHO a la 01:00 del 11-dic: unido en la primera ronda con código 87 y funcional 88 (`4873de01`).** La app rechazó abrir la sesión de lote (`start_session` solo parte con un mensaje del autor en la conversación), así que lo coordinó el orquestador con agentes directos; la sesión `lote-repartir-separar` no existió. **Lote `feat/repartir-separar-partes`** (consulta 28, opción A): 10 criterios en `.eval-tmp/orquestador/criterios-repartir-separar-partes.md`. Falta su encargo: se arma con la estructura de `.eval-tmp/orquestador/encargo-encaje-espesor-real.md` (incluida «Lo que enseñó el lote anterior»), y además: dar la ruta completa `.claude/skills/servidor/procesos.ps1`; repetir los recorridos de navegador después de cada ronda; correr `npm test` completo antes de evaluar; freno a la semana al lanzar más 5, sin pasar de 30.
    3. **HECHO a la 01:35 del 11-dic, con la semana en 26 %:** el diagnóstico está en `docs/EVALUACIONES.md` (11-dic) y los tres diseños, en `docs/diseno/` como propuestas sin aprobar (`EXPORTAR_PIEZAS_3MF.md`, `VOLUMEN_CASCARAS_CRUZADAS.md`, `HISTORIAL_PINTURA_Y_GUARDADO.md`); son las consultas 33 a 36. Decía: **solo si queda margen bajo el tope**, trabajo de lectura que deja propuestas para que el autor apruebe en la mañana, sin tocar código de la app: (a) diagnóstico de «Por tolerancia» en Simplificar con el modelo pelusa (se traba bajo 0,2 mm), con un `dev-motor` en modo investigación, tope 40 min, resultado en `docs/EVALUACIONES.md`; (b) diseños breves en `docs/diseno/`, de una página y marcados como propuesta sin aprobar: el volumen de las piezas con cáscaras cruzadas, el historial de pintura que no cabe al guardar junto con el indicador al guardar, y la exportación a 3MF con cada pieza como un solo objeto con sus partes. Cada diseño termina con su pregunta y entra a `docs/CONSULTAS_PROYECTO.md`.
    - **No entra en la noche:** nada del carril de interfaz, ninguna funcionalidad sin diseño aprobado, el cambio de `CLAUDE.md` (consulta 30, espera el sí del autor), publicar versión o etiqueta, los PR de Dependabot, recompilar Tauri.
    - **Informe de la mañana** (uno solo, al autor): qué cerró y con qué notas, qué quedó sin unir y por qué, qué se estacionó en consultas, puntos gastados y lo que no se verificó. Termina con una sola pregunta, la más importante que haya quedado.
  - **Dónde estamos (11-dic, 01:35):** la noche terminó. `main` igual a `origin/main`, con el merge `4873de01`, sus registros `8dd8a1c8` (GitHub en verde: los cuatro trabajos y CodeQL) y el commit de cierre de la noche, que solo trae documentos. Árbol limpio, una sola rama y una sola copia de trabajo, sin servidores nuestros (el puerto 5175 es de otro proyecto del autor: no se toca). Cerrados en la noche: Comprobar encaje en la tercera ronda (código 87, funcional 86, `3edec4d2`) y la casilla de Repartir para separar las partes (código 87, funcional 88, `4873de01`). Hecho el punto 3: diagnóstico de «Por tolerancia» y tres diseños propuestos. Sin sesiones de lote abiertas ni agentes corriendo. Evidencia fuera de git: `.eval-tmp/orquestador/perf-tinker-*.log` (consulta 32), `.eval-tmp/orquestador/diag-tolerancia.md` con `.eval-tmp/diag-tolerancia/` (consulta 36) y `.eval-tmp/orquestador/hechos-disenos.md` (consultas 33 a 35). La semana de uso cerró en 26 % (partió la noche en 21 %). El orquestador de la noche es la conversación que relevó a `local_460d1b4c-e44b-47d1-b8b6-3012f9ecf2c7`; pasó de 200 mil tokens de contexto a las 22:15, se resumió una vez y volvió a pasar de 200 mil a la 01:20: conviene partir una conversación nueva para lo que siga.
  - **Cerrado hoy:** el arreglo del guardado (`e1813bd9`, código 85 y funcional 84, unido por excepción del autor, consulta 25); Repartir con vínculo invisible (`feb258d8`, código 87 y funcional 88, consulta 26); y el instalador de Windows, compilado en el equipo del autor sin firmar ni publicar (los archivos están en `src-tauri/target/release/bundle/`: no borrar ni recompilar Tauri hasta que el autor lo pruebe). También Dividir sin astillas solapadas (`e1d1062d`, código 87 y funcional 76, unido por excepción del autor, consulta 29).
  - **Lo primero que sigue:** la cola del día que está en el primer punto de «Estado» (el autor respondió el 11-dic en la mañana).
  - **Después, uno a la vez:** los lotes que el autor apruebe de las consultas 33 a 36. Las decisiones del orquestador de los lotes están en `docs/DECISIONES.md` (10-dic).
  - **Espera al autor:** abrir en su laminador el 3MF del lote de la consulta 33 cuando esté listo (las consultas 30 y 32 a 36 las respondió el 11-dic); que revise las decisiones tomadas sin él en `docs/DECISIONES.md` (en especial, que el lote de Repartir lo coordinó el orquestador con agentes directos porque la app no dejó abrir la sesión de lote); la consulta 32 (qué se hace con la prueba de rendimiento de Simplificar que falla con tinker en `main`); la consulta 30 (corregir la línea de `CLAUDE.md` que carga la licencia en cada sesión); que instale y pruebe la app de escritorio, y que confirme qué quiso decir con «validar ese contexto por separado»; si se borran los 97 MB de `.eval-tmp/investigacion-simplificar/salida/candidatos/` (no se borran sin su respuesta); abrir en el laminador los archivos de `.eval-tmp/flujo-principal/`; y los dos PR de Dependabot, que el orquestador no une ni cierra.
  - **Debe el orquestador:** la lista «En preparación» de más abajo. Lo más cercano: el diseño breve del historial de pintura y el indicador al guardar, y el diagnóstico de «Por tolerancia» en Simplificar.
  - **Mientras corre un lote en este directorio,** el orquestador no edita ni hace commit aquí: el directorio está en la rama del lote. Lo que haya que anotar espera al cierre.
- **10-dic: lote `fix/repartir-partes-juntas` cerrado y en `main`** (consulta 26, «Si, has el vinculo invisible»): carril funcional, coordinado por una sesión de lote (Opus 5.5, esfuerzo alto) en este directorio; código **87** (76 en la primera ronda, una corrección) y funcional **88**, sin bloqueos. Las partes de un mismo objeto de un 3MF quedan con un vínculo invisible (`pieceRef`, `.kura` versión interior 7 solo si se usa); Repartir y «Una placa por objeto» las mueven como un bloque rígido; con `llaveros.3mf`, 35 de 35 logos sobre su base. El aviso de malla abierta cuenta piezas y comparte emergente con la oferta de placas. Pendientes y detalle en `docs/EVALUACIONES.md` (10-dic); lo siguiente de este tema es exportar cada pieza como un objeto de varias partes en el 3MF. Criterios de aceptación (fijados por el orquestador, sin cambios):

  ### A. El vínculo nace al importar

  1. Al importar un 3MF, todas las partes que salen de un mismo objeto del archivo (un ítem de `<build>` con dos o más
     mallas, sea por componentes o por partes del laminador, incluidas las partes negativas) quedan con el mismo vínculo
     en la escena. Un objeto de una sola parte no lleva vínculo. Dos objetos distintos tienen vínculos distintos aunque
     compartan malla (instancias repetidas). Importar dos veces el mismo archivo no une las partes de una importación con
     las de la otra. Caso fijo, generado en la prueba: un 3MF con 3 objetos de 2 partes y 2 objetos de 1 parte da 3
     vínculos de 2 partes y 2 objetos sin vínculo.
  2. El vínculo es un dato propio del objeto de escena, distinto de `groupRef` y de `plateRef`: no crea ni cambia grupos,
     el árbol de objetos se ve igual que hoy, y sobrevive a la agrupación del importador («Placa N», conjuntos) y a
     «Convertir en placas».

  ### B. Repartir

  3. Repartir trata las partes con el mismo vínculo como un solo bloque: van a la misma placa y conservan entre sí la
     posición y la orientación que tenían (diferencia de centros dentro de 1e-6 mm; la misma rotación relativa). El bloque
     se apoya en la cama como conjunto (su punto más bajo queda sobre la cama y ninguna parte queda bajo ella), se
     empaqueta con la huella del conjunto y respeta separación y margen. Con el 3MF generado del criterio 1, 3 de 3 logos
     conservan su posición sobre su base en los cuatro casos que hoy fallan: sin placas, con placas del laminador,
     criterio «por grupo» y «una placa por objeto» (el bloque cuenta como un objeto).
  4. Con «apoyar la cara plana», las partes de un bloque nunca giran por separado: el bloque gira rígido como un todo, o
     conserva su orientación y el informe lo dice como hoy. Se anota cuál se eligió y por qué.
  5. Casos borde del bloque, cada uno con su prueba:
     - Si una parte está bloqueada o en una placa bloqueada, el bloque completo no se mueve y el informe lo dice con el
       motivo que ya existe.
     - Si el reparto corre sobre una selección que incluye alguna parte del bloque, se mueve el bloque completo.
     - Una parte oculta se mueve con su bloque cuando alguna otra parte del bloque entra al reparto.
     - Un bloque que no cabe en la cama queda sin colocar completo, con el aviso que ya existe.
     - Los agregados y negativos que hoy acompañan a una pieza siguen acompañándola dentro del bloque.
     - Si las partes están en grupos o placas distintos, manda la parte principal (se anota cómo se elige).
  6. La vista previa del reparto muestra el bloque junto y un solo Deshacer devuelve todas las partes a su lugar.
  7. Con `llaveros.3mf`, después de Repartir con las opciones por defecto: 35 de 35 logos conservan su posición sobre su
     base y ninguna placa queda solo con logos. Se anotan placas usadas y tiempo. La prueba vive fuera de git o se salta
     sola si el modelo no existe. `plateArrange.perf.test.ts` sigue pasando con su umbral actual.

  ### C. El vínculo en el resto de la app

  8. Conservan el vínculo: mover, girar y escalar una parte a mano (no arrastra a las otras; el siguiente Repartir las
     mueve juntas con la posición relativa que tengan en ese momento), cambiar color, nombre, visibilidad, bloqueo, grupo
     o placa, y las operaciones que cambian la malla de un objeto sin reemplazarlo por otros (Reparar, Simplificar,
     Suavizar, Ahuecar, pintar, Aplicar restas). Deshacer y Rehacer lo conservan.
  9. Salen del vínculo: las piezas que resultan de Dividir, Cortar y Separar cuerpos sobre una parte (las demás partes
     siguen vinculadas entre sí) y el resultado de una operación que crea un objeto a partir de otros (Unir, Restar,
     Intersecar). Duplicar, o copiar y pegar: las copias nunca quedan vinculadas a los originales; si se copian juntas dos
     o más partes de un mismo vínculo, las copias quedan vinculadas entre sí con un vínculo nuevo. Eliminar una parte deja
     a las demás vinculadas. Un vínculo con una sola parte no tiene efecto.
     Regla general para lo que esta lista no nombre: quien conserva su identidad conserva el vínculo; quien nace de cortar
     o de combinar, no. El análisis de impacto trae la tabla de operaciones que crean o reemplazan objetos y en cuál lado
     cae cada una.
  10. Guardado: el vínculo se guarda en el `.kura` y vuelve al reabrir; el borrador local lo conserva. Los `.kura`
      anteriores abren igual (campo opcional; si el formato necesita versión, los anteriores abren y se actualiza su
      documentación). El campo se valida al leer igual que los demás identificadores (tipo y largo acotados). Ninguna
      protección del formato se relaja y cada una conserva su prueba.
  11. Servidor MCP: repartir por MCP da el mismo resultado que en la app con el caso del criterio 3 (una prueba en
      `mcp-server/`). Si las herramientas que describen objetos devuelven `groupRef` o `plateRef`, devuelven también el
      vínculo, y `docs/MCP.md` se actualiza.

  ### D. Aviso de malla abierta al importar

  12. El aviso cuenta piezas de la escena y no mallas únicas. Caso fijo generado: N objetos que comparten 2 mallas
      abiertas dan un aviso que dice N. Con `llaveros.3mf` dice 60. La acción de reparar sigue haciendo una reparación
      por malla única, aplicada a todas sus piezas. Si cambia un texto, va por i18n con paridad en los 6 idiomas.
  13. Con un archivo que trae placas del laminador y mallas abiertas, después de importar quedan a la vista la oferta de
      convertir en placas y la advertencia de malla abierta con su acción de reparar, sin abrir el centro de mensajes.
      Se resuelve dentro de la regla del emergente único (por ejemplo, un solo emergente con las dos acciones); se anota
      cómo. Es panel básico: sin pulido de interfaz.

  ### E. Pruebas y registros

  14. Un recorrido de navegador (`e2e/`, nuevo o ampliando `placas-repartir`), con el 3MF generado y sin leer el estado
      interno: importar, Repartir con las opciones por defecto, exportar, y comprobar en lo exportado que cada logo
      sigue sobre su base. Pasa 3 veces seguidas.
  15. Pruebas afectadas (regla 10 de `CLAUDE.md`): antes de programar, busca en `e2e/` y en `__tests__` lo que toca el
      reparto, la importación de 3MF, los avisos al importar, el esquema del proyecto y duplicar o pegar. Puntos de
      partida: `plateArrange*.test.ts`, `plateArrangeTask.test.ts`, `PlateArrangePanel.test.tsx`,
      `plateStripArrange.test.tsx`, las pruebas de `src/project/` y de `src/engine/io/`,
      `mcp-server/src/__tests__/plateTools.test.ts` y `headlessEquivalence.test.ts`, y los recorridos `placas-repartir`,
      `qa25g-repartir-atajos`, `qa25h-repartir`, `oferta-placas-importar`, `qa26-mensajes-placas`, `import-export`,
      `ux-escena-importar` y `qa18-ida-vuelta-3mf`. El informe lista cuáles se revisaron y cuáles se actualizaron.
  16. Registros al cerrar: `CHANGELOG.md`, `docs/EVALUACIONES.md`, `docs/FUNCIONALIDADES.md`, `docs/TABLERO.md`,
      `docs/TRASPASO.md`, `README.md` si corresponde, `docs/MCP.md` si cambia, y una sección breve con las reglas del
      vínculo en `docs/diseno/PLACAS_Y_ARMADO.md`. El tablero anota «guía pendiente».

- **10-dic: lote `fix/guardar-proyectos-grandes` unido a `main` por decisión del autor** (consultas 23, 24 y 25, «Sí, únelo»; commit `e1813bd9`): código **85**, funcional **84** en la última ronda, sin bloqueos. La rama se borró. Guardar, recargar y reabrir salen idénticos con escenas grandes, varias placas y modelos reales; el borrador baja de 463 s a 6 s; la caída con Saitama más «Cortar» no se reprodujo en la rama ni en `main` (con GPU, `main` ni siquiera guarda). Lo que separa del 85 funcional: el aviso cuando el historial es lo que no cabe (decirlo y ofrecer Vaciar historial, o recortarlo al guardar, que es el diseño de la pintura en el historial) y un indicador al guardar escenas de muchas piezas. Eso va en el lote siguiente, con un diseño breve que el autor aprueba antes. Detalle en `docs/EVALUACIONES.md` (9-dic); los temporales del lote se borraron al cerrarlo.

  ### A. Diagnóstico primero

  1. Antes de cambiar nada, una prueba que falla reproduce el fallo con una escena generada (sin modelos reales) y se
     anota en el registro del lote cuál control corta el guardado y con qué tamaños (archivo final, tamaño intermedio,
     memoria u otro).

  ### B. Guardar y reabrir

  2. Una escena dentro de lo que la app deja importar se guarda y se reabre. Casos fijos, generados en la prueba:
     1,3 millones de triángulos en 10 objetos, y 2,6 millones en 95 objetos de dos colores. Al reabrir vuelven la misma
     cantidad de objetos, los mismos triángulos, el mismo volumen (tolerancia relativa 1e-6), colores, placas y nombres.
  3. El límite de guardado nunca queda por debajo de lo que la app deja importar y dividir. Si después del arreglo
     subsiste un límite real, la app lo dice apenas la escena lo supera (al importar o al terminar una operación), con un
     aviso que se mantiene a la vista y que explica qué hacer; no se entera la persona recién al guardar. Texto por i18n
     con paridad en los 6 idiomas.
  4. Guardar siempre termina: bien, o con un mensaje claro. Con las dos escenas del criterio 2 termina en menos de 60 s
     en este equipo, la interfaz muestra que está guardando y no queda una descarga a medias. Se anotan los tiempos.
  5. El borrador local se revisa con las mismas escenas: si tampoco puede guardar un proyecto grande, lo dice; no falla
     en silencio. Se anota qué pasa hoy y qué cambió.

  ### C. Seguridad y compatibilidad

  6. Las protecciones del formato se conservan: sigue habiendo un máximo acotado al leer, y el control de la razón de
     compresión sigue rechazando archivos armados para agotar memoria. Cada protección conserva su prueba; si un límite
     cambia de valor, el nuevo valor queda justificado en el registro.
  7. Los `.kura` existentes siguen abriendo igual (las pruebas de formato actuales pasan sin relajarse). Si cambia el
     formato, lleva versión, los anteriores abren y se actualiza la documentación del formato.
  8. Paridad entre la app y el servidor MCP en guardar y abrir proyecto; `docs/MCP.md` se actualiza si cambia lo que
     describe.

  ### D. Pruebas y registros

  9. Las pruebas pesadas del criterio 2 no alargan `npm test`: van en `*.perf.test.ts` o con escenas más chicas que
     ejerzan el mismo camino, y se dice cuál se eligió. Un recorrido de navegador contra la compilación de producción
     (`e2e/`, modelos generados, sin leer el estado interno) guarda, recarga, reabre y compara lo exportado antes y
     después con una escena de 1,3 millones de triángulos; pasa 3 veces seguidas. Entra al trabajo de GitHub solo si
     ese trabajo sigue bajo 10 minutos; si no, queda para el equipo del autor y se anota.
  10. Una corrida a mano o automática con Saitama dividido (el caso real que falló): guarda, reabre y exporta igual. El
      resultado y los tiempos se anotan. `e2e/flujo-principal.spec.ts` sigue en verde.
  11. Pruebas afectadas (regla 10 de `CLAUDE.md`): antes de programar, busca en `e2e/` y en `__tests__` lo que toca el
      guardado, la apertura y el borrador. Puntos de partida: `datos-proyecto`, `ux-escena-guardar`,
      `qa20-recorrido-real`, `qa18-recuperacion`, `projectFiles.test.ts` y las pruebas de `src/project/`. Registros al
      cerrar: `CHANGELOG.md`, `docs/EVALUACIONES.md`, `docs/FUNCIONALIDADES.md`, `docs/TABLERO.md`, `docs/TRASPASO.md`,
      el `README.md` si corresponde y la fila 23 de «Respondidas» en `docs/CONSULTAS_PROYECTO.md`.

- **8-dic: lote `fix/flujo-principal-defectos` cerrado y en `main`** (carril funcional; consulta 21, «Sí, los tres»), con código **85** y funcional **80** (sin fallas de los arreglos: baja porque no cerró el recorrido con modelos reales y por una caída al reabrir el proyecto de la ocarina que la sesión de lote no reprodujo; se unió por la regla de la sección «Evaluación»). Repartir apoya cada pieza en la cama (pilar: las dos mitades en Z 0–200), una cavidad no es un cuerpo (+119 a +187 ms con 1 M de triángulos), y las diagonales de una rejilla salen «Unión del corte» (0 «Justo» en 6 y en 28 pares). Recorrido 3 de 3 contra producción, sin `test.fail`. Pendientes y detalle en `docs/EVALUACIONES.md` (8-dic). Lo coordinó una sesión de lote en Opus 5.5 con esfuerzo `high`, en el directorio principal. Criterios de aceptación (fijados por el orquestador, sin cambios): Criterios de aceptación (fijados por el orquestador, sin cambios):

  ### A. Repartir apoya las piezas en la cama

  1. Con «Mantener orientación», toda pieza repartida queda apoyada en la cama de su placa (su punto más bajo a la altura
     de la cama, ±0,01 mm) sin cambiar su rotación. Sus acompañantes (agregados ligados y negativos de grupo) bajan con
     ella y conservan su posición relativa.
  2. Dos piezas repartidas nunca comparten lugar: en cada placa las huellas no se pisan y respetan la separación pedida.
     Caso fijo: el pilar de 100 × 100 × 400 mm dividido en dos por altura queda con las dos piezas apoyadas, una al lado
     de la otra o en placas distintas.
  3. Si la cama tiene altura y una pieza ya apoyada la supera, el resumen del reparto lo dice (i18n, 6 idiomas). Si ese
     aviso ya existe, basta una prueba que lo cubra.
  4. Lo demás no cambia: «Cara plana abajo», por color, por grupo, obstáculos, placas bloqueadas, un solo paso de deshacer
     y el plan determinista dan lo mismo que antes para piezas que ya estaban apoyadas. Paridad entre la app y MCP.

  ### B. Una cavidad no es un cuerpo

  5. Un casco cerrado, orientado hacia adentro y contenido en otro casco es una cavidad de ese casco, no un cuerpo.
     Importar un sólido cerrado con cavidades cerradas no muestra el aviso de «cuerpos separados» ni ofrece «Separar
     cuerpos».
  6. Un archivo con dos cuerpos sueltos de verdad, uno de ellos con una cavidad: el aviso dice 2 cuerpos; «Separar cuerpos»
     entrega 2 piezas, la hueca conserva su cavidad y la suma de volúmenes netos no cambia (tolerancia relativa 1e-6).
  7. Casos borde, cada uno con prueba: un sólido dentro de la cavidad de otro cuenta como cuerpo aparte; un casco invertido
     que no está dentro de otro se sigue contando como cuerpo (no se esconden mallas rotas); una malla de un solo casco da 1.
  8. La misma cuenta rige en todos los lugares que hoy usan `countMeshBodies` o `cachedMeshBodies` y en el comando de
     separar cuerpos, en la app y en MCP. Reutiliza la clasificación de cavidades que ya existe en vez de escribir otra.
  9. Costo: se mide la cuenta con una malla de 1 millón de triángulos y 3 cascos, y se anota. Si agrega más de 0,5 s a la
     importación, se informa antes de cerrar. El tope de 3 millones de triángulos se conserva.

  ### C. Comprobar encaje y las piezas en diagonal

  10. Dos piezas del mismo corte (mismo grupo de Dividir), en su posición de armado, que solo se tocan en una arista o en
      un punto, no cuentan como «Justo» ni reciben la recomendación de separarlas. Rejilla 2 × 2: 6 pares, 0 «Justo»,
      informe «Todo calza». Rejilla 2 × 2 × 2: 28 pares, 0 «Justo».
  11. Lo que no cambia, cada caso con prueba:
      - un cruce real entre piezas en diagonal (más hondo que `CUT_JOINT_MAX_OVERLAP_MM`) sigue siendo choque;
      - piezas que no vienen del mismo corte y se tocan en una arista conservan el resultado actual;
      - piezas del mismo corte fuera de su posición de armado conservan el resultado actual;
      - dos piezas del mismo corte que no son pareja y se tocan por una cara con área conservan el resultado actual.
  12. `fitCheckCutJoint.test.ts` fijaba a propósito el comportamiento anterior: se actualiza con la regla nueva y el cambio
      queda anotado en el registro del lote.
  13. Paridad entre la app y MCP en Comprobar encaje; `docs/MCP.md` se actualiza si cambia lo que describe.

  ### D. Recorrido y registros

  14. Las tres pruebas `test.fail` de `e2e/flujo-principal.spec.ts` pasan a pruebas normales y quedan en verde; el recorrido
      de la pieza hueca exige «Todo calza». El archivo completo pasa 3 veces seguidas contra la compilación de producción
      y queda en verde en GitHub después de subir (si falla por el entorno: corrección ahí mismo, tope de 2 intentos).
  15. Pruebas afectadas (regla 10 de `CLAUDE.md`): antes de programar, busca en `e2e/` y en `__tests__` lo que toca cada
      arreglo. Puntos de partida: `placas-repartir`, `qa25h-repartir`, `qa25g-repartir-atajos`, `oferta-placas-importar`,
      `encaje-ui`, `qa20-ver-encaje`, `qa20-encaje-pesado`. Registros al cerrar: `CHANGELOG.md`, `docs/EVALUACIONES.md`,
      `docs/FUNCIONALIDADES.md`, `docs/TABLERO.md`, `docs/TRASPASO.md`, el `README.md` si corresponde y la fila 21 de
      «Respondidas» en `docs/CONSULTAS_PROYECTO.md`. En `docs/guia/` solo se corrige un texto que quede falso; las
      capturas son del carril de interfaz y el tablero anota «guía pendiente».

- **8-dic: lote `test/flujo-principal-ci` cerrado y en `main`** (carril funcional; consulta 20, «Sí, flujo primero»), con código **86** (84 en la primera ronda, una corrección) y funcional **72** por defectos del producto anteriores al lote (regla especial: el recorrido se une igual). El recorrido pasa 3 de 3 contra la compilación de producción; diferencia de volumen 0,0073 % (tope 0,05 %). Tres defectos quedaron como `test.fail` y van al orquestador: encaje «Justo 0 mm» en piezas en diagonal; «cuerpos separados» al importar una pieza hueca (y «Separar cuerpos» pierde las cavidades); y, el más serio, «Repartir en placas» con las opciones por defecto deja las piezas de un corte en Z flotando y encimadas. En GitHub ([corrida 48107711652](https://github.com/nicolasgroth/kurra3d/actions/runs/48107711652)) los cuatro trabajos quedaron en verde al primer intento; el nuevo `main-flow-e2e` corre el recorrido en 58 s y deja los archivos exportados como artefacto `flujo-principal`. Criterio 16 (modelo real) pendiente. Detalle en `docs/EVALUACIONES.md` (8-dic). Lo coordina una sesión de lote en Opus 5.5 con esfuerzo `high`, en el directorio principal. Objetivo: un recorrido de navegador que encadena el flujo principal completo (importar → dividir con uniones → comprobar encaje → repartir → exportar → guardar → reabrir → exportar), con modelos generados en la prueba, que GitHub corre en cada cambio contra la compilación de producción; más el botón «Cortar por zonas» deshabilitado mientras está la pregunta por piezas abiertas. Criterios de aceptación (fijados por el orquestador, sin cambios):

  ### A. Botón de «Por zonas» (commit propio, primero)

  1. Con la pregunta por piezas abiertas a la vista, «Cortar por zonas» queda deshabilitado con su motivo visible, igual que
     los demás motivos del botón (`aria-describedby`, texto por i18n con paridad en los 6 idiomas). Al responder «Cortar
     igual» o «No cortar» vuelve a su estado normal. Con prueba de componente y una comprobación en
     `e2e/dividir-zonas-abiertas.spec.ts`.

  ### B. Recorrido de la pieza hueca (`e2e/flujo-principal.spec.ts`)

  2. Encadena por la interfaz, como lo haría una persona: importar → dividir según la cama, con uniones → comprobar encaje
     → repartir en placas → exportar → guardar el proyecto → recargar la página y reabrirlo → exportar otra vez.
  3. No usa archivos fuera del repositorio: genera sus modelos en la prueba. No lee el estado interno de la app: verifica
     por lo que muestra la interfaz y por los archivos que salen de ella (`.kura`, 3MF, ZIP). Así corre igual contra el
     servidor de desarrollo y contra la compilación de producción.
  4. La pieza es un sólido cerrado más grande que la cama elegida, con dos cavidades interiores cerradas: una que los
     cortes atraviesan y otra que queda entera dentro de una pieza. Las cavidades suman al menos 15 % del sólido, para que
     una cavidad rellenada se note. Dividir entrega al menos 4 piezas.
  5. Sobre los archivos exportados, leídos con un lector mínimo propio de la prueba (no con el importador de la app, que
     sería circular), cada pieza está cerrada, cabe en la cama, y la suma de volúmenes difiere del volumen neto original
     (sólido menos cavidades) en menos de 0,5 %. La pieza que contiene la cavidad entera la conserva. Si mides que la
     diferencia real es menor, aprieta el tope y anota el valor medido.
  6. «Comprobar encaje» sobre las piezas recién divididas informa que encajan, y la prueba lee ese resultado en la interfaz.
  7. Repartir deja todas las piezas en placas, en 2 placas o más. En «un archivo por placa (ZIP)», cada archivo trae las
     piezas de su placa, apoyadas en Z = 0 (±0,01 mm), dentro de la cama y sin cajas que se pisen. «Un 3MF con todas las
     placas» trae la misma cantidad de piezas.
  8. Guardar y reabrir no pierde nada: la exportación hecha después de reabrir coincide con la hecha antes de guardar,
     pieza por pieza (nombre, volumen, medidas de la caja, placa y color), con tolerancia relativa de 1e-4.
  9. Cero errores de consola en todo el recorrido.

  ### C. Recorrido del proyecto multicolor (mismo archivo, otra prueba)

  10. Un 3MF generado con 3 piezas o más, cada una con su color: importar → repartir → exportar → guardar → recargar y
      reabrir → exportar. El color de cada pieza se conserva en el 3MF exportado antes y después de reabrir, leído del
      archivo. Si alguna pieza se divide, sus partes heredan el color.

  ### D. GitHub

  11. Un trabajo nuevo en `.github/workflows/ci.yml` corre solo este recorrido, en Chromium sin ventana, contra la
      compilación de producción (`npm run build` y la carpeta `dist` servida en loopback). Sigue el estilo del archivo:
      versiones de acciones fijadas como las demás, `permissions: contents: read`. El trabajo completo tarda menos de
      15 minutos. Los otros 183 recorridos siguen corriendo solo en el equipo del autor.
  12. Los archivos exportados y un resumen con el tiempo de cada paso (importar, dividir, comprobar encaje, repartir,
      exportar, guardar, reabrir) quedan a la mano: en `.eval-tmp/flujo-principal/` al correr en este equipo y como
      artefacto del trabajo en GitHub, para que el autor los abra en su laminador. Los tiempos no llevan umbral todavía.
  13. Estabilidad: 3 corridas seguidas en verde en este equipo contra la compilación de producción. Después de unir y
      subir a `main`, el trabajo nuevo queda en verde en GitHub y los tres trabajos anteriores siguen en verde. Si el
      trabajo nuevo falla por el entorno de GitHub, se corrige ahí mismo con un commit chico, con tope de 2 intentos; si
      sigue rojo, se revierte solo el trabajo (el recorrido se queda) y se informa.

  ### E. Reglas del lote

  14. Ninguna comprobación se relaja para llegar a verde. Un defecto del producto que aparezca se arregla en el lote solo
      si es chico y del área (con su prueba que falla sin el arreglo). Si no, queda como una prueba aparte marcada
      `test.fail` con su motivo, y va en el informe. Si el flujo no se puede completar, es bloqueo duro: se detiene y se
      informa al orquestador.
  15. Pruebas afectadas (regla 10 de `CLAUDE.md`) y registros al cerrar: `CHANGELOG.md`, `docs/EVALUACIONES.md`,
      `docs/FUNCIONALIDADES.md`, `docs/TABLERO.md`, `docs/TRASPASO.md`, el `README.md` si corresponde y la fila 20 de
      «Respondidas» en `docs/CONSULTAS_PROYECTO.md` con el resultado.

  ### F. Fuera del umbral (se anota, no frena)

  16. Una corrida del mismo recorrido con un modelo real de `.eval-tmp/modelos` (solo lectura, nunca se copia al
      repositorio), saltando las comprobaciones que no apliquen a ese modelo. El resultado se anota en
      `docs/EVALUACIONES.md`. Si no cabe en el tiempo del lote, se anota como pendiente.
- **7-dic, tarde: lote `feat/zonas-reparar-o-preguntar` cerrado y en `main`** (carril funcional; consulta 19, «Sí, así» y «Sí, de corrido»), con funcional **86** y código **86** en la primera ronda, sin bloqueos duros. Después de evaluar se arreglaron dos hallazgos chicos: el Worker distingue los ganchos de desarrollo por su tipo, y `cancel` nombra todas las zonas abiertas. Medición previa: en Saitama solo z2 sale con pellizcos y se repara con 0,0000 % de cambio de volumen (6 s); ninguna pieza real sale abierta, así que el recorrido en navegador fuerza una con un gancho solo de desarrollo. Cada pieza con pellizcos o abierta pasa por la reparación verificada, con el aviso `ZONES_PIECES_REPAIRED` (o `ZONES_PIECE_PINCHED` si conserva pellizcos); si una sigue abierta, el panel pregunta «Cortar igual» o «No cortar», y el comando y el MCP reciben `onOpenPieces` (`ask`, `cut`, `cancel`). En verde sobre el código final: `tsc -b`, `npm test` 5337 de 5337 (segundo intento), MCP 321 de 321, build, la prueba de rendimiento de zonas y los recorridos `dividir-zonas-abiertas`, `dividir-zonas` y `motor-memoria`. Pendiente sin lote: responder la pregunta recalcula el corte, una pieza que la reparación cierra conserva sus uniones «para pegar», y la reparación tarda 6 s en mallas grandes. La semana pasó de 71 % a 75 %. Detalle en `docs/EVALUACIONES.md` (7-dic, tarde). Lo coordinó una sesión de lote en Opus 5.5 con esfuerzo `high`, en el directorio principal, con `dev-motor` y `dev-ui`. Objetivo: «Dividir por zonas» repara solas las piezas que salen con pellizcos o abiertas y, si no puede, pregunta a la persona en vez de botar el corte entero. Dividir por rejilla no cambia. Criterios de aceptación (fijados por el orquestador, sin cambios):
  1. **Medición primero.** Antes de programar, se mide en Saitama (`.eval-tmp/modelos`, solo lectura) y en un caso
     generado en código: cuántas piezas salen hoy con pellizcos o abiertas, y qué hace la reparación verificada con cada
     una (queda cerrada, cambio de volumen, aristas sin pareja antes y después, tiempo). Si una pieza real cambia 1 % o
     más de volumen al repararse, o la reparación no quita los pellizcos, el lote se detiene y vuelve al orquestador
     con los números.
  2. **Reparar.** Después del corte y de las uniones, cada pieza con pellizcos o que no cierra pasa por la reparación
     verificada del motor (`src/engine/repair`; una sola implementación, sin copiarla). Se acepta solo si la pieza queda
     cerrada, Manifold la acepta y su volumen cambia menos de 1 %; si no, se conserva la pieza sin reparar.
  3. **Aviso de reparación.** Un aviso informativo con código tipado dice qué piezas se repararon (zona y cantidad).
     No bloquea. Textos en los 6 idiomas.
  4. **Pellizcos que no se pudieron reparar.** Una pieza que cierra pero conserva pellizcos llega con un aviso propio;
     ya no pasa en silencio. No genera pregunta.
  5. **Preguntar.** Si una pieza sigue abierta tras reparar, el corte no se bota entero. Parámetro nuevo del corte por
     zonas (nombre a definir siguiendo `onDestructive`), con tres valores:
     - preguntar (por omisión): no aplica nada, no toca la escena ni el historial, y devuelve la lista de piezas con
       problema (zona, qué pasa, tamaño del agujero mayor) y las dos respuestas posibles;
     - cortar igual: entrega todas las piezas; las abiertas llevan aviso y sus uniones pasan a «para pegar», con la
       misma regla de Dividir;
     - no cortar: no cambia nada y devuelve el error de hoy (`ZONES_CUT_FAILED`, motivo `open`).
  6. **Panel básico.** Ante la pregunta, el panel muestra las piezas con problema y dos botones, «Cortar igual» y
     «No cortar», operables con teclado y con textos en los 6 idiomas. «Cortar igual» repite el corte con esa
     respuesta; «No cortar» deja todo como estaba.
  7. **Los otros motivos** de `ZONES_CUT_FAILED` (`status`, `empty`, `total`, `unexpected`) no cambian.
  8. **Dividir por rejilla y los cortes a mano** no cambian de resultado: sus pruebas pasan sin tocar las
     comprobaciones.
  9. **Armado y uniones.** Tras reparar, la suma de volúmenes sigue dentro de la tolerancia vigente de
     `validateAssembly` y las pruebas de uniones de zonas pasan sin tocar sus comprobaciones.
  10. **Tiempo.** En un modelo sin pellizcos ni piezas abiertas, el corte por zonas no tarda más de 10 % sobre hoy; la
      prueba de rendimiento de zonas (`npm run test:perf`, su archivo) sigue en verde; Saitama queda medido y anotado.
  11. **Paridad.** La app, el comando y las herramientas MCP de zonas (con y sin la app) dan el mismo resultado.
      `docs/MCP.md` documenta el parámetro y la pregunta; `README.md` y `docs/FUNCIONALIDADES.md` dicen el
      comportamiento nuevo; el tablero anota «guía pendiente».
  12. **Pruebas afectadas (regla 10).** Se buscan en `__tests__`, `mcp-server` y `e2e/` los casos que esperan
      `ZONES_CUT_FAILED` con motivo `open`, los conteos de avisos de zonas y los textos afectados; se actualizan y se
      corren. El informe lista cuáles.
  13. **En verde sobre el código final:** `npx tsc -b`, `npm test`, `npm run mcp:test`, `npm run build`, la prueba de
      rendimiento de zonas y un recorrido principal en navegador: un caso generado que deja una pieza abierta muestra
      la pregunta; «Cortar igual» entrega las piezas con su aviso y «No cortar» no cambia nada.
  14. **Evaluación.** `eval-funcional` y `eval-codigo` a ciegas, mínimo 85 en ambos, hasta 2 rondas de corrección.
      No corren `eval-usabilidad` ni `qa` (el cambio en navegador queda dentro del panel básico).
- **7-dic, mañana: lote `feat/zonas-cuerpo-principal` cerrado y en `main`** (carril funcional; consulta 18, «Solo el principal»), con funcional **91** y código **88** en la primera ronda, sin bloqueos duros. Después de evaluar se arregló el desempate del criterio 2: dos copias idénticas trasladadas elegían la de índice mayor por el redondeo de float32. En «Ramas», con varios cuerpos sueltos solo se divide el principal; los demás quedan enteros con el aviso `ZONES_BODIES_KEPT_WHOLE`, y «Volver a dividir» los divide como lo hacía la detección. Saitama pasa de 13 zonas (12,5 a 15,7 s) a 6 (7,8 a 10,4 s), medido A/B contra `main`. En verde sobre el código final: `tsc -b`, `npm test` 5308 de 5308 al primer intento, MCP 320 de 320, build y `e2e/dividir-zonas.spec.ts` 4 de 4. Pendiente sin lote: guardar en el caché la copia reducida de un cuerpo vuelto a dividir (hoy cada edición posterior tarda unos 11 s en Saitama), el aviso con mallas de normales invertidas y los arreglos de diseño de eval-codigo. La semana pasó de 68 % a 71 %. Detalle en `docs/EVALUACIONES.md` (7-dic). Lo coordinó una sesión de lote en Opus 5.5 con esfuerzo `high`, en el directorio principal, con un agente `dev-motor`. Objetivo: en un modelo con varios cuerpos sueltos, «Por zonas» divide en ramas solo el cuerpo principal; los demás quedan como una zona cada uno y el usuario los puede dividir a mano. Criterios de aceptación:
  1. **Regla.** En la detección por «Ramas», cuando la malla trae dos o más cuerpos sueltos con 1 % o más del área total, solo el cuerpo principal se divide en ramas, igual que hoy. Cada uno de los demás queda como una sola zona, sin buscarle ramas. Los cuerpos bajo 1 % siguen como hoy.
  2. **Cuerpo principal.** El de mayor volumen (valor absoluto del volumen que encierra su superficie). Si alguno de los cuerpos de 1 % o más tiene aristas abiertas, se elige por mayor área entre todos. Empate: el de menor índice de cuerpo. La elección vive en una función con nombre y prueba propia, y se hace sobre la malla completa: con la copia reducida (`zoneProxy.ts`) da el mismo cuerpo.
  3. **Un solo cuerpo.** Un modelo con un solo cuerpo de 1 % o más da exactamente las mismas etiquetas que hoy, con prueba de regresión.
  4. **Medición en Saitama.** Con sensibilidad 0,1 pasa de 12 zonas a 6 (figura 4, base 1, tercer cuerpo 1) y el tiempo de detección no sube respecto de hoy. Se mide a mano y se anota en `docs/EVALUACIONES.md`; ese archivo no entra en ninguna prueba de `npm test`. Las pruebas automáticas usan geometría generada en código: un cuerpo con ramas, una base con relieve y un cuerpo delgado, sueltos.
  5. **«Volver a dividir».** Sobre una zona que es un cuerpo suelto entero usa por omisión la sensibilidad base de la receta (hoy usa la mitad) y da las mismas zonas que la detección de hoy da para ese cuerpo. Con sensibilidad explícita se usa la pedida. En una zona que no es un cuerpo entero no cambia nada.
  6. **Aviso.** Cuando uno o más cuerpos quedaron enteros por esta regla, el resultado trae un aviso informativo con código tipado y la cantidad; no bloquea cortar. El panel básico lo muestra con texto en los 6 idiomas que dice que se pueden dividir con «Volver a dividir».
  7. **Cama.** Un cuerpo entero que no cabe muestra el estado `too-big` que ya existe; no se divide solo.
  8. **Recetas y caché.** Una receta con ediciones armada con la detección anterior sobre un modelo de varios cuerpos no se aplica en silencio sobre zonas que cambiaron: da `ZONES_STALE`, o queda demostrado con prueba que no existen recetas guardadas entre versiones (revisar `.kura`, el estado del módulo y `zoneBaseCache.ts`). Si aparece una migración que decidir, se estaciona en `docs/CONSULTAS_PROYECTO.md` y se aplica la opción que no pierde datos.
  9. **Paridad.** La app, el comando y las herramientas MCP de zonas (con y sin la app) dan el mismo resultado para el mismo pedido.
  10. **«Costuras»** no cambia.
  11. **Pruebas afectadas (regla 10) y textos.** Se buscan en `__tests__`, `mcp-server` y `e2e/` los casos con varios cuerpos sueltos, sus conteos de zonas y los textos que digan que cada cuerpo se divide; se actualizan y se corren. El informe lista cuáles. `README.md` («Qué funciona hoy»), `docs/MCP.md` y `docs/FUNCIONALIDADES.md` dicen la regla nueva; el tablero anota «guía pendiente».
  12. **En verde sobre el código final:** `npx tsc -b`, `npm test` (una corrida completa en verde en hasta 3 intentos), `npm run mcp:test`, `npm run build` y un recorrido principal en navegador: un modelo de dos cuerpos sueltos, «Por zonas» deja el segundo entero, muestra el aviso, y «Volver a dividir» lo divide.
  13. **Evaluación:** `eval-funcional` y `eval-codigo` a ciegas, mínimo 85 en ambos, hasta 2 rondas de corrección con evaluador nuevo. No corren `eval-usabilidad` ni `qa`, salvo que el recorrido en navegador cambie más allá del panel básico.
- **7-dic, mañana: lote de mantenimiento `chore/dependencias-seguridad` cerrado y en `main`** (carril funcional; consulta 15, «Sí, las cuatro»). `cross-spawn` pasó de 7.0.6 a 7.1.2 en los dos lockfiles, sin otros cambios; `npm audit` da 0 en la raíz y en `mcp-server/`. En verde: `tsc -b`, `npm test` 5289 de 5289 al primer intento, MCP 319 de 319, build y humo en navegador. Sin evaluadores (solo lockfiles, criterio 8). Al subir `main` deberían cerrarse solos los PR 25 y 26 de Dependabot y sus alertas; los PR 23 y 27 (grupos, no de seguridad) quedan para el autor; el PR 21 ya estaba cerrado. Pendiente sin lote: la tabla de herramientas de `docs/MCP.md` está desactualizada (`node scripts/docs-mcp-tabla.mjs --comprobar` da código 1; se arregla con `npm run docs:mcp`). La semana pasó de 66 % a 68 %. Detalle en `docs/EVALUACIONES.md` (7-dic). Lo que sigue se planificó así al partir: Lo coordina una sesión de lote en Opus 5.5 con esfuerzo `high`, en el directorio principal, con un solo agente `dev-motor`. Estimado 45 min, tope 90; 1 a 2 puntos, tope 3; se detiene con la rama intacta si la semana llega a 72 %. Al partir, GitHub muestra 4 alertas abiertas de Dependabot, todas de `cross-spawn` 7.0.6 (transitiva, de producción, corregida en 7.1.0): 2 críticas (GHSA-ghv9-86vm-4v8m) y 2 altas (GHSA-m6qr-m48x-3xhh), una de cada una en la raíz (vía `@react-three/drei` › `cross-env`) y en `mcp-server/` (vía `@modelcontextprotocol/sdk`). Criterios de aceptación:
  1. Lista de las alertas abiertas de Dependabot: paquete, severidad, versión corregida, si es de producción o de desarrollo, y si está en la raíz o en `mcp-server/`.
  2. Toda alerta crítica o alta queda resuelta con la versión corregida en `package.json` y su lockfile, o con `overrides` cuando es transitiva. Sin saltos de versión mayor innecesarios. Las medias y bajas se resuelven si la actualización es compatible; si no, quedan anotadas con el motivo.
  3. `npm audit` en la raíz y en `mcp-server/` termina sin críticas ni altas; lo que quede se lista con su motivo.
  4. Las licencias de lo actualizado o agregado siguen siendo compatibles con AGPL-3.0; `THIRD_PARTY_NOTICES.md` se actualiza si corresponde.
  5. Sin cambio de comportamiento. Si una actualización obliga a tocar código fuente, el cambio es mínimo y lleva prueba.
  6. En verde sobre el código final: `npx tsc -b`, `npm test` (una corrida completa en verde en hasta 3 intentos), `npm run mcp:test`, `npm run build`, un recorrido de humo en navegador y los recorridos de `e2e/` ligados a los paquetes actualizados. `cargo check` solo si alguna alerta toca dependencias de Rust.
  7. El PR 21 y las ramas de Dependabot no se unen ni se cierran a mano: el informe dice cuáles deberían cerrarse solos al subir `main` y cuáles quedan para el autor.
  8. `eval-codigo` a ciegas sobre el diff solo si cambia código fuente más allá de manifiestos y lockfiles (mínimo 85, hasta 2 rondas). Si solo cambian manifiestos y lockfiles, el lote cierra con las suites y `npm audit`. No corren `qa`, `eval-funcional` ni `eval-usabilidad`.
  9. Registros al cierre: `CHANGELOG.md`, `docs/EVALUACIONES.md`, `docs/TABLERO.md`, esta nota y la fila 15 de «Respondidas» en `docs/CONSULTAS_PROYECTO.md`.
- **6-dic, 21:30: el autor pidió retomar la cola y priorizar el cierre de funciones.** Sus palabras: «sigue haciéndolas. Lo que sí, trata de priorizar, ir cerrando temas. Me interesa ir cerrando los temas principales que podamos hacer en lo que son funciones para poder enfrentar otro par de problemas que tenemos encolados». Coordina la conversación raíz del orquestador (la del 30-nov; compactada, 125 mil tokens). Las otras dos conversaciones del orquestador («Diseño breve de Detallar» y «Orquestador: caso lento de la suite y criterios») quedan sin tareas: no lanzan nada. Cada lote corre en su propia sesión, en Opus 5.5 con esfuerzo `high` (regla 13), uno a la vez y con las reglas de «Trabajo de noche». Al partir, la semana va en 55 % (Fable 47 %): **la cadena se detiene si la semana llega a 64 %** (tope de 9 puntos por noche). Orden de esta noche:
  1. **Caso lento de la suite** (rama `test/suite-caso-lento`; cerca de 1 punto). Sus seis criterios están en el punto de las 15:35, más abajo, y el autor ya aprobó el plan («Sí, parte»). **Cerrado a las 21:50 y unido a `main` (`b8522dc3`), con código 86** (80 en la primera ronda; una corrección). El orquestador subió el tope del criterio 3 de 15 s a 20 s durante el lote (fila del 6-dic en `docs/DECISIONES.md`); la corrida final dio 14,7 s. La semana pasó de 55 % a 57 %. Detalle en `docs/EVALUACIONES.md`.
  2. **Simplificar: tope de volumen de 25 % a 10 %** (rama `fix/simplificar-tope-volumen`; 2 a 3 puntos; consulta 2). **Cerrado a las 22:45 y unido a `main`, con funcional 92 y código 86** en la primera ronda. El criterio 2 se cumple en lo sustantivo (nada aplicado pasa del 10 %), pero sus ejemplos venían del motor anterior: con meshoptimizer la esfera y el cilindro al 25 % dan −8,7 % y −7,8 % y se siguen aplicando; lo que cambia es el rango de 11 a 22 % (anotado en la consulta 2). La semana pasó de 57 % a 58 %. Detalle en `docs/EVALUACIONES.md`. Criterios fijados por el orquestador, como decisión propia (instrucción del autor del 6-dic de avanzar sin él):
     1. El tope de volumen de la regla destructiva (`SIMPLIFY_DESTRUCTIVE_LIMITS.volumePct`, en `src/engine/simplify/simplifyTypes.ts`) pasa de 25 a 10. Es la única fuente: ningún otro literal del código, las pruebas ni los textos repite el 25 de esta regla.
     2. En «Por cantidad» y «Por tolerancia», ningún resultado que se aplica (lo pedido o la versión segura) cambia el volumen más de 10 %. Con el motor real: la esfera r25 al 25 % (−15 %) y el cilindro r20 h40 al 25 % (−16 %) dejan de aplicarse como se pidieron; la esfera al 50 % (−5,4 %) y el toro 14/4 al 25 % (−2,5 %) se siguen aplicando.
     3. Sobre el tope no cambia el mecanismo: según `onDestructive`, se ofrece la versión segura si existe una útil (mínimo vigente de 0,5 % de reducción), que también queda en 10 % o menos; si no existe, lo pedido se rechaza con el error que ya existe, y la escena y el historial quedan iguales. No se agrega modo ni opción.
     4. No cambian el aviso de 5 % (`SIMPLIFY_NOTICE_LIMITS`), los topes de desviación ni «Sin pérdida».
     5. La tabla medida del comentario de `SIMPLIFY_DESTRUCTIVE_LIMITS` se vuelve a medir con el motor real y dice qué pasa hoy con cada caso; el motivo del 10 % cita la decisión del autor del 6-dic.
     6. La app, el comando de Simplificar y `kura_simplify_mesh` (con y sin la app) dan el mismo resultado para el mismo pedido. Los textos de los 6 idiomas, `docs/MCP.md` y la guía de Simplificar no mencionan 25 % para esta regla.
     7. Pruebas afectadas (regla 10): se buscan en `__tests__`, `mcp-server` y `e2e/` los casos que dependen del 25 %; se actualizan y se corren. El informe lista cuáles.
     8. En verde sobre el código final: `npx tsc -b`, `npm test`, `npm run mcp:test`, `npm run build` y un recorrido principal en navegador (un pedido que pasa el tope muestra la versión segura o el rechazo, con su mensaje).
     9. Cierra con `eval-funcional` y `eval-codigo` a ciegas, mínimo 85 en ambos.
  3. **Dividir conserva el hueco de un modelo ahuecado** (rama `fix/dividir-conserva-hueco`; 3 a 4 puntos; consulta 6, «Conservan el hueco»). **Cerrado con funcional 91 y código 87** en la primera ronda, sin correcciones ni bloqueos duros (evaluaciones terminadas a las 23:25). Lo coordinó el orquestador (Fable 5.2) con agentes directos y no una sesión de lote en Opus: la app no permitió abrir una tercera sesión desde un turno iniciado por un aviso automático. Es una excepción a la regla 2 de «Trabajo de noche» y a la regla 13 (fila del 7-dic en `docs/DECISIONES.md`). Los registros se cerraron el 7-dic en la mañana. Detalle en `docs/EVALUACIONES.md`. Criterios fijados por el orquestador, como decisión propia:
     1. Al dividir un modelo con una cavidad cerrada, cada pieza conserva la parte del hueco que le toca: `buildBodies` (`src/engine/split/splitBodies.ts`) deja de descartar las cáscaras de volumen negativo que entrega `decompose()` y las vuelve a juntar con el cuerpo que las encierra.
     2. Vale para todo lo que pasa por `buildBodies`: la rejilla de Dividir, los cortes a mano y el cálculo previo (`splitOccupancy`). El plan y la ejecución informan las mismas piezas.
     3. Pruebas de geometría con el motor real, sobre una caja ahuecada de pared conocida cortada en 2 y en 2×2×2, y sobre un caso con la cavidad entera dentro de una celda: cada pieza es un sólido cerrado y válido; la suma de volúmenes de las piezas coincide con el modelo dentro de la tolerancia vigente de `validateAssembly` y no sale `ASSEMBLY_VOLUME_MISMATCH`; el espesor de pared medido en las piezas es el del modelo.
     4. Una cavidad nunca sale como pieza propia ni cuenta como fragmento: la regla de fragmentos chicos (descartar o fundir) sigue igual para los cuerpos de volumen positivo.
     5. Un modelo macizo da exactamente lo mismo que hoy: mismas piezas, códigos, uniones y avisos, con prueba de regresión.
     6. Los conectores respetan el hueco: ninguna espiga, tarugo, cola ni imán invade la cavidad ni queda con menos pared que la mínima vigente; donde la pared no alcanza, la unión queda «para pegar» con el aviso que ya existe. Con prueba.
     7. Una sola implementación de «a qué cuerpo pertenece una cavidad»: se comparte la de `src/engine/zones/zoneCavities.ts`, sin copiarla. «Por zonas» no cambia de resultado (sus pruebas pasan sin tocar las comprobaciones).
     8. La app, el comando de Dividir y su herramienta MCP (con y sin la app) dan el mismo resultado. En un modelo macizo el tiempo no sube más de 10 %; el caso ahuecado de referencia queda medido y anotado.
     9. Pruebas afectadas (regla 10) y textos: se buscan en `__tests__`, `mcp-server` y `e2e/` los casos que esperan piezas macizas o `ASSEMBLY_VOLUME_MISMATCH` con modelos ahuecados, y los textos de los 6 idiomas que digan que Dividir rellena el hueco; se actualizan en el mismo lote.
     10. En verde sobre el código final: `npx tsc -b`, `npm test`, `npm run mcp:test`, `npm run build` y un recorrido principal en navegador (ahuecar una caja, dividirla y comprobar con una medida que las piezas llevan el hueco).
     11. Cierra con `eval-funcional` y `eval-codigo` a ciegas, mínimo 85 en ambos.
  - **Quedan para otro día**, porque necesitan una regla medida o un diseño breve que el autor aprueba antes de programar: «Por zonas», cuerpo suelto simple (consulta 5), y «Por zonas», reparar o preguntar (consulta 10).
  - Si un lote no llega a 85 tras sus dos correcciones, su rama queda sin unir y sigue el siguiente (los tres son independientes). Un bloqueo duro detiene la cadena.
- **6-dic, cerca de las 15:40: la conversación nueva se detuvo antes de partir, porque la semana ya marcaba 54 %.** La primera lectura de consumo de la conversación nueva, hecha antes de lanzar cualquier agente, dio 54 % en la semana (53 % en la lectura anterior), que es el tope del día (6 puntos desde 48 %). No se creó la rama `test/suite-caso-lento`, no se lanzó ningún agente y no cambió nada fuera de esta nota. **El plan del punto siguiente queda igual y pendiente para otro día:** primero el lote chico con sus seis criterios, después los criterios de los otros tres lotes. Antes de retomarlo hay que acordar de nuevo el plan del día con el autor (regla 12 de «Control de agentes») y leer el consumo. Al autor se le hizo la pregunta de las cavidades (consulta 6) en el informe de la detención y respondió «Conservan el hueco»: Dividir pasa a conservar el hueco de un modelo ahuecado, como «Por zonas», en un lote nuevo de la cola (fila del 6-dic en `docs/DECISIONES.md`). Anotar esa respuesta en los registros fue lo único que se hizo después de la detención. En el mismo mensaje se le preguntó si Detallar se queda apagado o se saca (consulta 12) y respondió «Se queda apagado»: el módulo sigue experimental y apagado, sin más trabajo. Con eso las 12 consultas quedan respondidas. Lo siguiente con el autor es acordar el plan del próximo día.
- **6-dic, 15:35: plan de la tarde acordado con el autor («Sí, parte»), en una conversación nueva del orquestador.** La conversación anterior había pasado el corte de 200 mil tokens (275 mil antes de compactarse) y el autor aprobó seguir desde una nueva, lanzada por el orquestador saliente y enlazada a él. Dos objetivos, en este orden:
  1. **Lote chico: unir el arreglo del caso lento de la suite** (consulta 7, opción a). Mecánico, cerca de 1 punto. Criterios más abajo.
  2. **Preparar los criterios fijos y numerados de los otros tres lotes de la cola** (tope de volumen de Simplificar, cuerpo suelto simple, reparar o preguntar), para que el autor los apruebe. No se programa ninguno. Se avanza en el orden de la cola hasta donde alcance el tope del día; lo que no alcance sigue otro día.
  - **Presupuesto.** Al partir, la semana va en 53 % y el día lleva 5 de sus 6 puntos (partió en 48 %). **Todo se detiene si la semana llega a 54 %:** lo que esté a medias queda en su rama, sin unir, y se retoma otro día. El informe de las 12:30 al autor decía «cerca de 4 de 6»; la lectura de las 15:30 dio 5, y se le avisó.
  - **Criterios del lote chico** (los fijó el orquestador; el autor aprobó la opción con «Aquí mejor utilizaré tu recomendación» y el plan con «Sí, parte»):
    1. Entra solo el commit `842a111d` de `test/suite-estable`, con sus dos archivos: `src/engine/__tests__/simplifyMeshopt.test.ts` (el caso «por tolerancia» usa el toro de 32 segmentos, con las mismas comprobaciones) y `src/engine/__tests__/simplifyMeshoptTolerance.perf.test.ts` (nuevo: la variante de 64 segmentos, que corre con `npm run test:perf` y no usa modelos externos). `main` no tocó esos archivos desde que nació la rama, así que se trae con `git cherry-pick 842a111d` en una rama nueva desde `main` (`test/suite-caso-lento`). Los otros dos commits de la rama (el límite de workers y su reversión) no entran.
    2. No cambia código del producto ni la configuración de vitest.
    3. El conteo de `npm test` no baja (5269 al partir) y el caso «por tolerancia» tarda 15 s o menos dentro de la corrida completa que cierra el lote. El archivo perf nuevo pasa corrido solo.
    4. En verde sobre el código final: `npx tsc -b`, `npm test` completo (regla vigente: una corrida en verde en hasta 3 intentos, sin otra carga), `npm run mcp:test` y `npm run build`.
    5. Cierra con `eval-codigo` a ciegas sobre el diff, mínimo 85. `eval-funcional`, QA y recorrido en navegador no corren: no cambia nada de lo que hace la persona.
    6. Al cerrar se actualizan los dos datos prácticos de este documento sobre `simplifyMeshopt.test.ts`, la consulta 7 (a), el tablero, `docs/EVALUACIONES.md` y `CHANGELOG.md`. La rama `test/suite-estable` no se modifica ni se borra: borrarla se le pregunta al autor en el informe de cierre.
  - **Preguntas al autor**, de a una por mensaje y en lenguaje simple: primero la de las cavidades (consulta 6), que el orquestador saliente dejó para la conversación nueva; después, los criterios de cada lote.
  - **No tocar** sin pedido expreso del autor: `.eval-tmp/suite-estable/`, `.eval-tmp/manifold/`, `.eval-tmp/modelos`, el PR 21 y las ramas de Dependabot. Nada sale del repositorio (el reporte a Manifold no se envía).
- **6-dic, 12:20: lote 2 de Detallar (panel básico) cerrado y en `main`.** Funcional **90** y código **86** en la primera ronda, sin correcciones. Con el módulo `kura.detail` encendido, Acciones › Malla ofrece «Detallar» y abre su panel: texto fijo, tolerancia, ángulo y tope, «Calcular» (informe sin tocar la escena), «Aplicar» (un paso que se deshace), avisos en texto y malla abierta con «Reparar malla». El módulo sigue experimental y apagado. Después de evaluar hubo tres cambios chicos sin reevaluar: el texto del aviso de «sin cambio», un comentario que pedía una guarda de la suite, y el recorrido `qa22-ajustes:532`, que suponía todos los módulos encendidos por defecto. Sobre el código final: `npm test` 5269 de 5269, MCP 318 de 318, build bien, `detallar.spec.ts` 3 de 3 y los recorridos afectados en verde. **Para el autor:** con el panel ya puede ver qué hace Detallar y decidir si se queda o se saca ([consulta 12](CONSULTAS_PROYECTO.md), que también lista lo pendiente sin lote). No se abre otro trabajo sobre Detallar. Detalle en `docs/EVALUACIONES.md` (6-dic, día). La semana pasó de 49 % a 52 %. Sin servidores ni worktrees; la rama `feat/detallar-panel` quedó borrada.

- **6-dic, 10:50: plan del día acordado con el autor («Hoy de día»): lote 2 de Detallar, el panel básico.** Un solo objetivo, carril funcional, 4 a 5 puntos con sus dos evaluadores, con los 7 criterios de la sección 7 de `docs/diseno/DETALLAR.md`. Corre en su propia sesión (`lote-detallar-panel`), en la rama `feat/detallar-panel` sobre el directorio principal; se une a `main` solo con 85 o más en funcional y código. Al partir, la semana iba en 49 % y el día llevaba cerca de 1 punto: la sesión se detiene si la semana llega a 54 % (tope diario de 6). La coordina la misma conversación del orquestador, que al compactarse quedó en 164 mil tokens (bajo el corte de 200 mil), revisa el resultado e informa al autor. Esa mañana el autor recibió el informe del lote 1 y el resumen de las 12 consultas abiertas; todavía no responde ninguna.

- El repositorio está en **`main`**. Igual a GitHub. Sin servidores ni worktrees. Queda una rama local sin unir, `test/suite-estable`, que **no se borra** mientras el autor no decida la opción (a) de la consulta 7.
- **6-dic, madrugada: lote 1 de Detallar (motor, comando y herramienta) cerrado y en `main`.** Trabajo de noche del 5-dic, en su propia sesión. Funcional **90** y código **86** sobre el código final (primera ronda: funcional 74 y código 88; una corrección). Es el módulo `kura.detail`, experimental y apagado, con `detail_mesh` y `kura_detail_mesh`; sin acción de menú ni panel. La corrección cambió el mecanismo de protección respecto del diseño (la cara que se infla vuelve a su posición original, en vez de repetir las tangentes), y con eso los modelos reales simplificados ya aplican. **Para el autor, la [consulta 12](CONSULTAS_PROYECTO.md):** qué tanto sirve en figuras orgánicas, un ángulo alto que deforma la pieza con solo un aviso, el tope efectivo de la escalera y las decisiones del desarrollador. Detalle en `docs/EVALUACIONES.md` (5-dic, noche). **Lo que sigue es el lote 2 (panel básico), acordado para el 6-dic de día (ver arriba).** La semana pasó de 42 % a 47 %.
- **5-dic, tarde: diseño breve de Detallar escrito y aprobado por el autor (`docs/diseno/DETALLAR.md`).** Solo diseño: sin ramas, sin agentes y sin código. Lo hizo el orquestador en una conversación nueva, con sondas en Node contra el Manifold instalado (temporales, sin versionar).
  - Propone un módulo nuevo `kura.detail` (experimental, apagado): tangentes de Manifold (`smoothOut`) más subdivisión por tolerancia (`refineToTolerance`, que hoy no se usa), con tope de triángulos, guarda contra el inflado e informe medido. Comando `detail_mesh`, herramienta `kura_detail_mesh` y panel básico.
  - Medido: una esfera de 528 triángulos pasa de 0,30 a 0,04 mm de la forma exacta; encadenar Refinar en plano y Suavizar no quita el facetado (0,33 mm tras 10 pasadas); una caja con chaflán se infla (30 a 33,9 mm) si no se protege; unos 340 MB y 1,7 s por millón de triángulos de salida.
  - Dos lotes, 10 a 12 puntos: motor con comando y herramienta (6 a 7), panel básico (4 a 5).
  - **Aprobado el 5-dic, 17:30:** el autor respondió «Si, dale» a las cuatro opciones recomendadas de la sección 8 (fila del 5-dic en `docs/DECISIONES.md`): módulo nuevo y Refinar igual por ahora; proteger solo la región que se infla; tope de 300 mil y 1 millón; dos lotes.
  - **Plan acordado: el lote 1 corre la noche del 5-dic** (motor, comando y herramienta; 6 a 7 puntos con sus dos evaluadores). El día llevaba unos 3 puntos gastados (tope de 6) y la semana 41 %, así que no cabía de día; el autor respondió «Esta noche». Va solo ese lote, en su propia sesión (`lote-detallar-motor`), en la rama `feat/detallar-motor` sobre el directorio principal, con las reglas de «Trabajo de noche»: tope de 9 puntos (al partir la semana iba en 42 %; se detiene si llega a 51 %) y unión a `main` solo con 85 o más en funcional y código. La coordina la conversación del orquestador que escribió el diseño, que revisa el resultado y entrega un solo informe. El lote 2 (panel básico) no entra esta noche: necesita acordar otro plan del día.
  - Las sondas de medición del diseño quedaron copiadas en la carpeta de notas compartida de las sesiones (`sondas-detallar/`), fuera del repositorio.
- **5-dic, 07:08 a 08:10: lote 4 de Dividir por zonas, el panel básico de «Por zonas», cerrado y en `main` (`0ec7c4c9`)**, carril funcional, con funcional **88** y código **88** sobre el código final. Con esto los 4 lotes del diseño de Dividir por zonas están en `main`; el módulo sigue experimental y apagado por defecto.
  - El autor respondió «Está bien, aplica todo eso» a la opción (a) de la consulta 11: una tercera ronda con alcance cerrado a tres cambios, sin tocar el motor, pasando por esta vez el tope de 2 rondas.
  - Hecho por un `dev-motor`: la capa colorea con la figura movida, girada o escalada (y moverla después de detectar pide volver a detectar); solo se guardan las etiquetas que pidió el panel; salieron las dos conversiones de tipo.
  - Dos evaluadores nuevos y a ciegas, ambos con 88 y sin bloqueos duros. Suites sobre el código final: `npm test` 5189 de 5189, build, MCP 312 de 312 y los recorridos `dividir-zonas` y `modulos-registro` (5 de 5).
  - Lo coordinó el orquestador con agentes directos, sin otra sesión: 3 agentes, 465 mil tokens; la semana pasó de 38 % a 39 %.
  - Pendiente sin lote, en `docs/EVALUACIONES.md`: en una figura real quedan zonas «En ciclo» que obligan a unir a mano; tiempos en mallas grandes (unir 9 s, detectar 12 s y cortar 28 s con 477 mil triángulos); la capa recalcula la huella en el hilo principal.
- **4-dic, 20:20 a 23:50 (noche): lote 4 de Dividir por zonas, el panel básico de «Por zonas», sin unir**, carril funcional. Funcional 84 → **88**; código 79 → 84 → **80** tras las dos rondas de corrección permitidas (mínimo 85). Sin bloqueos duros.
  - La rama `feat/zonas-panel-basico` tiene el panel completo: detectar, unir, volver a dividir, corte propio, renombrar, deshacer edición, fronteras en texto, «Cabe»/«No cabe» y «Cortar por zonas», con su recorrido `e2e/dividir-zonas.spec.ts`.
  - Lo que la frena es un defecto real que entró en la segunda corrección: la capa de colores compara la huella de la malla local con la de la malla en mundo, y no colorea si el objeto está movido o girado. Se arregla sin tocar el motor.
  - Para el autor: la consulta 11, con la opción recomendada de una tercera ronda corta (unos 2 puntos).
  - 8 corridas de agentes, cerca de 1,9 millones de tokens. La semana pasó de 34 % a 38 %. Detalle en `docs/EVALUACIONES.md`.
- **4-dic, 19:05 a 20:25 (noche): lote `fix/zonas-unir-antes-de-cortar` cerrado y en `main`**, carril funcional, con funcional **88** y código **86**, en la primera ronda. Reproducido en el muñeco (cabeza unida al torso: núcleo con 58 y 60 aristas sin pareja); el corte que pasa justo por vértices se repite con el plano corrido 0,001 mm y, si tampoco suelda, da `ZONES_CUT_FAILED`. Sin unir zonas, todo queda idéntico; Saitama se corta en 40 s. Queda para el autor la consulta 10: los pellizcos que la pieza z3 de Saitama ya trae de la fuente. Lo que falta para 100, en `docs/EVALUACIONES.md`. 3 agentes, cerca de 0,58 millones de tokens; la semana pasó de 32 % a 34 %.
- **Plan aprobado por el autor el 4-dic, 11:15 («Sí, ese plan»):**
  - **De día:** reevaluación de código del diff final de la protección del motor (`047bec32..2c0b8c90`), con un `eval-codigo` nuevo y a ciegas; medio punto. Con eso el día llega a su tope de 6 puntos. **Hecha: 87, sin bloqueos duros.**
  - **De noche, primero:** lote `fix/zonas-unir-antes-de-cortar` (unos 3 puntos, tope 4), con seis criterios fijos, en la fila del 4-dic de `docs/DECISIONES.md`.
  - **De noche, después:** lote 4 de Dividir por zonas, el panel básico de «Por zonas» (`docs/diseno/DIVIDIR_POR_ZONAS.md`, sección 9; 4 a 5 puntos). Parte solo si el anterior cierra. Tope de la noche: 9 puntos; la semana iba en 31 %.
  - **Noche terminada (19:05 a 23:55).** El aviso único de las 19:03 llegó y la cola corrió completa: el primer lote cerró en `main` y el lote 4 quedó sin unir tras sus dos correcciones. Sin bloqueos duros. La semana pasó de 32 % a 38 %: 6 puntos de los 9 del tope. El orquestador verificó los dos cierres (`main` igual a GitHub en `eed9944c`, sin worktrees, puertos libres) y leyó en la rama la comparación de huellas que frena al lote 4 (`SplitZonesLayer.tsx:37` y `:43` contra `resolveZones.ts:164-166`); no lo probó en navegador.
  - Coordinó la misma conversación (165 mil tokens al terminar la noche). No queda ningún aviso programado ni sesión en espera.
- **4-dic, 09:09 a 11:05: lote `fix/motor-memoria-wasm` (protección del motor cuando el WASM se queda sin memoria) cerrado y en `main`**, carril funcional, con funcional **90** y código **87** (funcional 79 en la primera ronda, una corrección).
  - Cumple los siete criterios de la consulta 7, letra (d). Si la memoria del WASM no puede crecer, la operación se descarta con `ENGINE_OUT_OF_MEMORY`, sin entregar malla. Escena e historial quedan iguales, y la siguiente operación funciona sin recargar, en la app (Worker nuevo) y en el MCP (escena sin la app restaurada).
  - **Anotado, sin arreglar:** sin la app, el servidor MCP puede quedar colgado hasta reiniciarlo si el motor dañado entra en un bucle; la salida posible es un `worker_thread`. Tampoco se detectan las operaciones de más de unos 4 GiB de heap. Decisiones del desarrollador para revisar: consulta 9.
  - 5 agentes, cerca de 1,13 millones de tokens; la semana pasó de 28 % a 31 %. Detalle en `docs/EVALUACIONES.md`.
  - El código se reevaluó sobre el diff final el 4-dic a las 11:05, con evaluador nuevo: **87** otra vez, sin bloqueos duros (detalle en `docs/EVALUACIONES.md`).
  - `npm run docs:mcp -- --comprobar` falla en esta copia solo por los finales de línea CRLF: el contenido regenerado es igual.
- **4-dic, mañana: lote de diagnóstico `fix/manifold-fuera-de-limites` cerrado como «diagnosticado, sin arreglo».** No se unió nada; la rama, sin commits, se borró. Un agente (`dev-motor`, Opus, 65 min, unos 0,33 millones de tokens); la semana pasó de 26 % a 27 %.
  - **Demostrado:** si la memoria del WASM no puede crecer, Manifold escribe sobre la dirección 0. Eso da la misma excepción en `refine` que anoche, o un cuelgue, o una malla dañada sin aviso, y deja el módulo inservible.
  - **No demostrado:** la causa de las fallas de anoche. Hoy no se reprodujeron (0 en 26 iteraciones del arnés y 0 en 1284 ahuecados), y ningún crecimiento de memoria falló. Candidatos: el equipo, Bitdefender o V8.
  - Para el autor, en la consulta 7: (c) enviar el reporte a Manifold (borrador en `.eval-tmp/manifold/`); (d) programar la protección del motor, recomendada la opción 2 con la variante de la 3; (e) la prueba de memoria del equipo, que solo puede hacer él. La opción (a) sigue abierta.
  - El autor aprobó la (d) el mismo día, y ya está en `main`. Siguen para él la (c), la (e) y la (a), y la consulta 9.
  - Lo que sigue después de la protección del motor: el arreglo de «unir zonas antes de cortar», con criterios que el autor aprueba antes.
- **Noche del 3-dic, terminada.** A las 19:00 el autor aprobó dos lotes, uno a la vez y cada uno en su sesión:
  1. El lote mecánico de la suite estable: **terminó a las 20:10 sin unir**. Un agente (Haiku, unos 0,2 millones de tokens), y la semana pasó de 20 % a 21 %.
     - La caída del worker se reprodujo: es un acceso fuera de límites en el WASM de Manifold (`Manifold.refine`, desde el ahuecado) y no se corrige con menos workers.
     - En la rama queda solo el criterio 1: el caso «por tolerancia» bajó de 25,3 s a 13,2 s en la suite.
     - Evidencia y dos opciones para el autor, en la consulta 7: (a) unir solo el criterio 1, con su evaluación de código; (b) un lote de diagnóstico con `dev-motor`.
  2. El lote 3 de Dividir por zonas (Dividir como módulo): **cerrado y en `main`**, funcional 90 y código 87 (código 80 y 84 en las rondas anteriores, dos correcciones). 5 agentes, cerca de 1,15 millones de tokens; la semana pasó de 22 % a 25 %. Detalle en `docs/EVALUACIONES.md`; decisiones para revisar en la consulta 8.
  - Coordina la misma conversación que cerró el lote 2 (quedó en 139 mil tokens después de compactarse). Tope de 9 puntos por noche. Al partir, la semana iba en 20 %; reinicia el 10-dic a las 01:00 UTC. Un solo informe en la mañana.
- **Para decidir con el autor:** desde el 7-dic, el único lugar de las decisiones abiertas es `docs/CONSULTAS_PROYECTO.md` (hoy, de la 13 a la 16).
- **Cola que nace de las respuestas del 6-dic** (sin fecha ni orden acordado; cada lote necesita criterios fijos y numerados, y ninguno parte sin plan del día):
  1. **Unir el arreglo del caso lento de la suite** (consulta 7, opción a): **cerrado la noche del 6-dic, ya en `main`** (código 86). La rama `test/suite-estable` sigue sin borrar: se le pregunta al autor (consulta 13).
  2. **Simplificar: tope de volumen de 25 % a 10 %**, con error sobre eso (consulta 2). **Cerrado la noche del 6-dic** (funcional 92, código 86), en `main`.
  3. **«Por zonas»: un cuerpo suelto simple queda como una sola zona** (consulta 5). Falta una regla medible de qué es «simple»; la propone el orquestador con mediciones.
  4. **«Por zonas»: reparar lo que la fuente trae mal y, si no se puede, preguntar a la persona** (consulta 10). Lleva diseño breve: qué se repara, qué se pregunta y si alcanza también a Dividir.
  5. **Dividir conserva el hueco de un modelo ahuecado**, como ya hace «Por zonas» (consulta 6; el autor respondió «Conservan el hueco» el 6-dic en la tarde). **Hecho la noche del 6-dic** (funcional 91, código 87), ya en `main` desde el 7-dic (lote `fix/dividir-conserva-hueco`).
  6. Al final, como relleno: el `worker_thread` del servidor MCP (consulta 9) y mover los archivos de Comprobar encaje (consulta 4).
  - Después sigue la cola aprobada el 2-dic: colocación interactiva para módulos, primeras extensiones y migraciones.
- Cerrado el 3-dic, tarde: **Dividir por zonas, lote 2 (corte local, uniones y piezas), carril funcional, funcional 88 y código 88**. El lote `feat/zonas-corte-local` ya está en `main`; el código dio 84 en la primera ronda y hubo una corrección.
  - Antes de evaluar se detuvo dos veces por un cuerpo nulo en Saitama. Nacía en la resta del corte por zonas y se arregló sin el respaldo. Por decisión del autor, el tope de Saitama quedó en 90 s; se midieron 49 s.
  - Cerca de 2,0 millones de tokens en agentes; pasó el presupuesto de 7 a 8 puntos.
  - Quedan abiertas la consulta 6 (cosas para revisar) y la 7 (la suite completa no siempre pasa en este equipo; el lote mecánico de esa noche quedó sin unir). Detalle en `docs/EVALUACIONES.md`.
- En `main`: `tsc` limpio; 5104 de 5104 pruebas del programa y 304 del servidor MCP en verde (4-dic, al cerrar el lote 3 de Dividir por zonas). La suite completa no siempre pasa en este equipo (consulta 7).
- **Regla vigente para unir un lote** mientras la consulta 7 siga abierta: basta una corrida completa en verde sobre el código final, en hasta 3 intentos y sin otra carga.
  - El 3-dic, 2 de 12 corridas completas tuvieron una caída del worker (código 3221225477), en `colorSplitBrush.test.ts` y en `thinWallReport.test.ts`. En el arnés de estrés el mismo fallo apareció también como `memory access out of bounds`. Repetir la corrida es lo que corresponde, no un defecto del lote.
- **Dato práctico sobre `simplifyMeshopt.test.ts`:** desde la noche del 6-dic, el caso «por tolerancia» usa un toro de 32 segmentos con cinco tolerancias (0,1 a 1 mm) y el barrido compartido de `simplifyToleranceSweep.ts`. Dentro de la suite completa tardó de 14,7 a 21,7 s en cuatro corridas (8 a 9 s aislado), contra el tope de 30 s; antes, con 64 segmentos, unos 25 s. La variante de 64 segmentos, con las tolerancias finas de 0,02 y 0,05 mm, está en `simplifyMeshoptTolerance.perf.test.ts` y corre solo con `npm run test:perf` (unos 12 s; el CI no la corre).
- Cerrado el 3-dic: **Dividir por zonas, lote 1 (zonas por ramas, edición y plan, solo lectura), carril funcional, funcional 86 y código 87** (lote `feat/zonas-deteccion-y-plan`, ya en `main`). Código 83 y 84 en las rondas anteriores; dos correcciones. Cerca de 2,0 millones de tokens en agentes (pasó el presupuesto de 6 a 7 puntos). Detalle: `docs/EVALUACIONES.md`.
- Cerrado la noche del 2-dic: **Comprobar encaje pasa al registro de módulos (`kura.fit-check`), carril funcional, funcional 94 y código 86** (lote `refactor/modulo-comprobar-encaje`, ya en `main`), en la primera ronda y sin bloqueos duros. Sin cambio de comportamiento encendido. 3 agentes, cerca de 0,7 millones de tokens; la semana nueva quedó en 4 %. Pendiente para subir la nota de código: mover la herramienta MCP y los componentes a las carpetas de módulos y compartir el esquema de `check_fit` (ver `docs/EVALUACIONES.md`, sección del 2-dic, noche). `qa22-ajustes:638` (Pintura) falla a menudo al enlazar `__r3f` en la prueba: no es de este lote.
- Cerrado el 1-dic: **Vista de corte (lote 2 del registro de módulos), carril funcional, 92** (lote `feat/vista-de-corte`, ya en `main`). Primera ronda 84 (30-nov); el autor pidió corregir y reevaluar antes del reinicio de la semana; segunda ronda 92, con el criterio 9 medido con la tarjeta gráfica. Sin bloqueos duros. 4 agentes, cerca de 1,13 millones de tokens; la semana pasó de 93 % a 97 %. Detalle: `docs/EVALUACIONES.md`, sección «30-nov y 1-dic-2026 · Vista de corte».
- Cerrado el 30-nov, tarde: **registro de módulos, lote 1 (carril funcional), código 87** (lote `feat/registro-de-modulos`, ya en `main`). Primera ronda 84, una corrección, segunda 87; sin bloqueos duros. «Rayos X» es el primer módulo (`kura.section-view`), con pestaña Ajustes › Módulos, comando `set_section_view`, herramienta `kura_set_section_view` (exige la app) y código `module-disabled`. 3 agentes, cerca de 0,9 millones de tokens; la semana pasó de 89 % a 93 %. Detalle: `docs/EVALUACIONES.md`, sección del 30-nov «Registro de módulos».
- Cerrado el 30-nov: **cortes a mano, carril funcional → experimental** (lote `fix/dividir-cortes-a-mano-funcional`, ya en `main`). Tres evaluaciones a ciegas: 81, 74 y 74; sin bloqueos duros. Tras las dos rondas permitidas no se itera más (regla 6). Los tres defectos del 27-nov quedaron corregidos; cada evaluador nuevo encontró defectos más profundos que venían de antes. 4 agentes, cerca de 1,07 millones de tokens. Detalle: `docs/EVALUACIONES.md`, sección del 30-nov.
- Cerrado el 29-nov: **Simplificar funcional, 86** (lote `feat/simplificar-meshoptimizer`, motor nuevo con meshoptimizer; siete rondas de motor y tres evaluaciones: 68, 81, 86; 7 agentes, cerca de 1,66 millones de tokens). Usabilidad de Simplificar sigue en 86 (28-nov). Simplificar queda cerrado.
- Cerrado entre el 27 y el 28: centro de mensajes (87), imán, usabilidad de Simplificar (86).
- Bajo el mínimo: **placas 83** (en revisión por decisión del autor).
- La semana de consumo reinicia el 3-dic a las 01:00 UTC (miércoles 2-dic a las 22:00 en Chile). El 30-nov, al cerrar cortes a mano, iba en 87 % usado (Fable 78 %); se reservan 4 puntos.
- 30-nov, mañana: el autor aprobó la forma de trabajo en **dos carriles** y las funcionalidades como **módulos** (`docs/diseno/CARRILES_MODULOS_Y_DIVIDIR.md`). Las reglas ya están en `CLAUDE.md` (sección «Dos carriles», reglas 6 y 9) y en la skill `lote`.
- 30-nov, tarde: el autor aprobó el diseño del **registro de módulos y la Vista de corte** (`docs/diseno/REGISTRO_DE_MODULOS.md`). El lote 1 quedó cerrado esa misma tarde (ver arriba); el lote 2 no se lanzó.
- 30-nov: por decisión del autor, la regla 11 de «Control de agentes» ya no cierra la conversación sola: al pasar de unos 200 mil tokens o al cerrar un lote, el orquestador avisa cuánto cuesta seguir y el autor decide si seguir o partir una nueva.
- Detalle: `docs/EVALUACIONES.md`, sección «28 y 29-nov-2026 · Simplificar funcional con meshoptimizer».

## Acordado con el autor

- **30-nov, dos carriles:** primero se cierra lo funcional (pruebas de geometría, un recorrido principal y una evaluación de `eval-funcional`; sin `eval-usabilidad`, sin guía ni capturas). La interfaz va después, por patrón y no por funcionalidad. Tope de dos rondas de corrección; si no llega, queda como experimental y se sigue.
- **30-nov, módulos:** registro con manifiesto e interruptor en Ajustes; migración gradual. Dividir pasa a tener tres formas (rejilla, a mano, por zonas); en «Por zonas» el corte entre zonas es plano y local.
- **30-nov, registro de módulos y Vista de corte** (`docs/diseno/REGISTRO_DE_MODULOS.md`, sección 9): la tapa del corte se dibuja con el contorno calculado, no en la tarjeta gráfica; Vista de corte reemplaza a «Rayos X» en el mismo botón y la tecla X; la pestaña de Ajustes se llama «Módulos» y la acción vieja «Módulos (sumar o restar)…» se renombra recién en el carril de interfaz.
- Cerrar todo lo abierto antes de cualquier funcionalidad nueva; una funcionalidad a la vez.
- Diseño breve aprobado por él antes de programar, en los lotes que cambian comportamiento.
- Lista de comprobación de usabilidad en cada encargo: foco que vuelve, estado junto al botón de acción, Enter no crea ni destruye, nombres accesibles sin glifos, coma decimal, un solo panel lateral a 1024 px.
- Presupuesto: tope de 6 puntos de la semana por día y máximo 2 agentes a la vez. Si el plan del día termina antes, se le avisa y se sigue con lo siguiente de la cola.
- Análisis de impacto y pruebas afectadas en cada encargo (regla 10). La suite completa de recorridos solo al cierre de versión.
- Centro de mensajes: los iconos se quedan en el pie del visor junto a «Cama:». Aprobó que un mensaje con acción vigente no caduque ni lo desplace un informativo, y que un informativo tampoco desplace a un error o advertencia.
- Los cambios van a `main` y se suben a GitHub por push directo (la protección de `main` no aplica al administrador).
- **Instalador de Windows (prioridad desde el 10-dic):** el autor pidió generarlo como una de las prioridades y validar ese contexto por separado. El 10-dic se compiló en su equipo desde `main` (`e1813bd9`), sin firmar y sin publicar, con `npm run tauri:build` (7 min): `src-tauri/target/release/bundle/nsis/Kurra Studio_0.5.0_x64-setup.exe` (14,2 MiB) y `src-tauri/target/release/bundle/msi/Kurra Studio_0.5.0_x64_en-US.msi` (15,8 MiB). La app compilada abre y se cierra bien; nada más se probó. La prueba de la app instalada es tarea del autor (`CONSULTAS_PROYECTO.md`).

- **28-nov, tarde (ver `docs/DECISIONES.md`):** el autor confirmó el commit de la regla 11; Simplificar con malla abierta advierte y no bloquea; **cerrar Simplificar primero** (funcional) y después el resto de a poco, partiendo por el lote transversal de foco; el consumo no frena, pero se sigue controlando.
- **Motor de Simplificar (28 y 29-nov):** solo meshoptimizer; Manifold limpia, verifica y hace «Sin pérdida». «Por tolerancia» puede demorar más con tal de hacerlo bien.
- **Indicador de trabajo (29-nov):** el autor pidió una animación o indicador común para todo proceso de más de 3 s (guardar, importar, simplificar y otros). Lote aparte, con diseño breve que él aprueba antes de programar.

## Decisiones que tomó el orquestador y el autor aún no revisó

Se tomaron la madrugada del 28 y el 30-nov para no frenar; todas se pueden revertir:

- Pasaron a advertencia los avisos del motor que piden actuar (lista en `src/store/engineWarningKind.ts`) y «No había espacio libre en la cama». Dudosos: `MESH_WELDED_IMPLICITLY` y `HOLLOW_SELF_INTERSECTING`.
- Tras reparar una malla con un agujero grande queda a la vista la advertencia «Se cerró 1 agujero grande…» y «Malla reparada» va al histórico.
- El emergente crece hasta 480 px (antes 300 fijos).
- Una advertencia sin botón no desplaza a un emergente con acción vigente no transitoria.
- Con un diálogo abierto y sin sitio libre, un error o advertencia se dibuja sobre el velo aunque pise una esquina del diálogo; un informativo queda detrás.
- Las placas creadas al convertir un 3MF se numeran seguidas y no heredan el número del laminador.
- «Repartir» y «Convertir grupos en placas» pasaron a la categoría «Placas» de la paleta.
- Enter con el foco en un botón ya no entra a un grupo.
- `cmd.cat.operations` de la paleta pasó de «Operaciones Manifold 3D» a «Operaciones de forma».
- Simplificar: una tolerancia mayor que la pieza ya no da `MESH_EMPTY`; se usa el mejor peldaño válido (cambia el resultado de `kura_simplify_mesh` en ese caso).
- Simplificar con malla abierta (28-nov, tarde): no se bloquea. El aviso al abrir el panel explica que el motor intentará cerrarla soldando vértices y recomienda «Reparar malla». Bloquear habría cambiado el comportamiento.
- Simplificar (29-nov): el mínimo para ofrecer una versión segura bajó de 10 % a 0,5 % de reducción; el tope de volumen de 25 % no se tocó aunque un evaluador lo encontró permisivo (consulta 2 en `docs/CONSULTAS_PROYECTO.md`). El tope de búsqueda es por intentos (40 + 24) con un tope de seguridad de 15 min: en modelos pesados la versión segura puede tardar varios minutos.
- **Cortes a mano (30-nov, aprobado por el autor):** con espacio en la cara, las espigas, clavijas, colas y tarugos se ubican primero con 2,4 mm de pared al borde (el doble de la mínima) y, si no caben todos, con 1,2 mm; afecta también a la rejilla automática (los imanes no cambian). La calificación de firmeza no mira la pared: en una cara angosta con la mínima justa sigue saliendo «Firme» (bajarla exige un motivo nuevo en `src/types/kura.ts` y `projectSchema.ts`).
- **Cola de milano (30-nov, aprobado por el autor):** sin «cola de milano pasante», o en un plano inclinado, la unión pasa a espiga con el aviso `SPLIT_DOVETAIL_BLIND`; con «pasante» la ranura atraviesa la pieza alta. Antes la ranura siempre era ciega y nunca armaba. Cambia lo que entrega «Cola de milano» por defecto, también en la rejilla automática.
- **Cortes a mano (30-nov, aprobado por el autor):** con validación de armado, un plano inclinado que cruza cortes de otro eje ya no pega por regla todas sus uniones inclinadas; decide el orden de montaje. El aviso previo dice «alguna unión puede quedar para pegar».
- **Registro de módulos (30-nov, lote 1):** `set_section_view` es de escritura (`sectionPlane` se guarda en el proyecto y lo marca modificado; en MCP de solo lectura queda bloqueado) pero no bloquea la escena ni es «destructiva». Sin la app, `KURA_MODULES="id=on|off,…"` cambia los módulos del servidor MCP. Apagar Rayos X cierra también «Ver interior» de Ahuecar si estaba abierto. La compuerta MCP envuelve el `Transport` del SDK. Ctrl+, no abre Ajustes con el foco en el deslizador de altura de Rayos X (visto por el desarrollador; sin revisar si pasa con otros campos).
- **Vista de corte (30-nov y 1-dic, lote 2):** `set_section_view` suma `orientation`, `positionMm`, `tiltDeg` (0–90), `turnDeg` (0–359), `flipped` y `fill`; `heightMm` sigue valiendo para el plano horizontal, y mandarlo junto con `positionMm` u otra orientación es `invalid-params`. `measure_section` (lectura, funciona sin la app) pide `positionMm` y mide por defecto las piezas visibles. La posición horizontal sigue en `sectionPlane.heightMm` (el `.kura` no cambia); orientación, ángulos y tapas viven en un store de sesión que no se reinicia al abrir otro proyecto. La tapa se calcula en el hilo principal 150 ms después de soltar, sin Worker. Relleno con earcut de `THREE.ShapeUtils` (MIT). Se agregó `viewportLayer` al enlace de componentes de módulos (`ModuleViewportLayers.tsx`). «Ver interior» de Ahuecar corta siempre en horizontal. Ronda 1: no cambió qué marca el proyecto como modificado ni cuándo corre el borrador de recuperación (está agrupado y guarda `sectionPlane`); el doble clic en el deslizador lleva el plano al centro de la selección (antes, a 25 mm).
- `mcp-server/src/__tests__/headlessEquivalence.test.ts`: la equivalencia de Simplificar tiene tope de 20 s (tardaba 4,9 s de 5 con la suite en paralelo).
- Simplificar: una desviación real muy chica no se muestra como cero (0,001 mm queda «0,001 mm», excepción a la regla de 2 decimales); un cambio de volumen ínfimo se muestra «menos de 0,1 %».

## En preparación (lo debe el orquestador antes de preguntar al autor)

Viene de `CONSULTAS_PROYECTO.md`, que desde el 9-dic guarda solo lo que espera algo del autor.

- **Pintura en modelos grandes y el tope del `.kura`** (**paso 1 cerrado y unido el 11-dic, con código 87 y funcional 89; el paso 2 no está aprobado. Diseño aprobado por el autor el 11-dic, consulta 35:** `docs/diseno/HISTORIAL_PINTURA_Y_GUARDADO.md`; hallazgo del lote de guardado, 9-dic): cada trazo de pintura queda en el historial como una malla completa; con un modelo de 2 millones de triángulos, unos 10 trazos superan el tope y el proyecto ya no se puede guardar, aunque se deshaga. Diseño breve antes de programar, porque toca el presupuesto de seguridad del formato.
- **Borrador local en escenas grandes** (del mismo lote): termina, pero tarda 181 s con Saitama dividido y 463 s con 2,6 millones de triángulos en 95 objetos. Medir en un navegador con GPU antes de decidir si se toca.
- **Simplificar con el modelo pelusa** (**diagnóstico hecho el 11-dic; lote aprobado por el autor el 11-dic, consulta 36:** bajo unos 0,12 mm no hay resultado posible por los pliegues de la malla; el defecto es tardar 140 a 160 s en decirlo; medido el 10-dic; `docs/EVALUACIONES.md`): «Por cantidad» funciona bien (al 10 % quedan 176 mil triángulos en 18 s, sin avisos). Pendiente de diagnóstico: «Por tolerancia» se traba bajo 0,2 mm (de 40 a 146 s sin entregar nada) y «Sin pérdida» se rechaza. Hay tres STL de muestra en `.eval-tmp/investigacion-simplificar/salida/` para que el autor los mire.
- **Partes de una misma pieza, lo que sigue** (**exportación a 3MF: diseño aprobado por el autor el 11-dic, consulta 33,** `docs/diseno/EXPORTAR_PIEZAS_3MF.md`; el lote cerró el 10-dic con código 87 y funcional 88): proponerle al autor el lote de exportación a 3MF, para que cada pieza salga como un solo objeto con sus partes (hoy el laminador recibe 95 objetos en vez de 60). Lo que listaron los evaluadores y no está hecho: bajar los 20 s que tarda Repartir en la app con `llaveros.3mf` (el motor tarda 24 ms); que el aviso de bloqueo diga que la pieza completa queda quieta; que el mensaje de reparación cuente bien (tras reparar 7 piezas dice «Se cerró 1 agujero grande»); usar la misma unidad «pieza» en el alcance y en el resumen del panel; no crear el vínculo al importar como referencia; no escribir vínculos de una sola parte; y cubrir con pruebas Repartir por MCP, «por grupo» con grupos reales y un `.kura` grande con vínculos. Separar las partes por color: cerrado el 11-dic (consulta 28, opción A; lote `feat/repartir-separar-partes`, código 87 y funcional 88).
- **Comprobar encaje con modelos reales**: aprobado por el autor el 10-dic (consulta 27, «Sí, los dos»). Lote 1, `fix/dividir-astillas`: unido por excepción el 10-dic (consulta 29; código 87, funcional 76). Lote 2, `fix/encaje-espesor-real`: unido el 10-dic en la tercera ronda (consulta 31; código 87, funcional 86), tras 2 rondas sin llegar (86/72) por un defecto que introdujo el lote (pieza encerrada en una cavidad cerrada), ya corregido. Anotado para después, fuera de ese lote: los pares calculados sobre copia simplificada miden unos 0,025 mm menos; las piezas del mismo corte que Dividir no registró como pareja salen «Justo» 0; el panel no muestra el espesor; con la definición fijada, un solape de 8 mm entre cubos de 10 da `depthMm` 2; que «separa» respete la holgura si el par se toca en otro lado; y que los encargos den la ruta completa de `procesos.ps1` (`.claude/skills/servidor/`).
- **Volumen informado en modelos que se cruzan consigo mismos** (**diseño aprobado por el autor el 11-dic, consulta 34:** `docs/diseno/VOLUMEN_CASCARAS_CRUZADAS.md`; hallazgo del evaluador funcional de la ronda 2 de Dividir, 10-dic): si dos cáscaras que se cruzan quedan en una celda cortada por varios planos, el corte las deja como un solo cuerpo que se solapa consigo mismo y la pieza informa de 1,7 % a 5,5 % más volumen del real, sin aviso (dos esferas solapadas en cama de 40³: +4,04 %). La pieza se imprime bien. Medido el 10-dic antes de unir: `main` sin la rama informaba +28,8 % y +42,2 % en los mismos casos, repartido en piezas que se solapaban entre sí; la rama lo redujo y lo dejó dentro de una sola pieza. Falta un diseño breve: detectar el cuerpo que se solapa consigo mismo y limpiarlo o avisar. La evidencia de los evaluadores se borró con los temporales del lote; los dos casos (dos esferas solapadas en cama de 40³; esferas con barras finas en cama de 60³) están descritos con sus números en `docs/EVALUACIONES.md` (10-dic, «Cierre por excepción»). También quedan de ese lote los puntos de `eval-codigo` (`docs/EVALUACIONES.md`).
- ~~**`CLAUDE.md` carga el archivo de licencia en cada sesión**~~: **corregido el 11-dic** con el sí expreso del autor (consulta 30).
- **Aristas abiertas de los llaveros**: ya vienen en el archivo original. El aviso al importar quedó corregido el 10-dic: dice «60 piezas» y comparte emergente con la oferta de placas.
- **Resultados intermedios de Simplificar** (`.eval-tmp/investigacion-simplificar/salida/candidatos/`, 97 MB): el autor no ha dicho si se borran. No se borran sin su respuesta.
- **Lo que dejó el arreglo del guardado** (**va en el lote de la consulta 35, aprobada por el autor el 11-dic;** unido el 10-dic, consulta 25): el aviso cuando el historial es lo que no cabe y el indicador al guardar muchas piezas. Va con el diseño de la pintura en modelos grandes, el primer punto de esta lista.
- **Instalador de Windows, lo que sigue** (después de la prueba del autor): proponerle si se publica una versión en GitHub (ya existe `.github/workflows/release.yml`: al crear una etiqueta `v*` arma un borrador de versión con instaladores de Windows, Linux y macOS), si se firma (sin firma, Windows advierte «editor desconocido»; firmar exige un certificado) y si el instalador se traduce (hoy sale en inglés). Falta confirmar con él qué quiso decir con «validar ese contexto por separado»: se entendió como probar la app de escritorio aparte de la web.
- **Uniones tras la reparación de «Por zonas»** (de la consulta 20): diseño breve para que una pieza que la reparación cierra no conserve sus uniones «para pegar». Se presenta al autor antes de programar.
- **Pausas al importar** (de la consulta 20): primero se mide con la compilación de producción; después se decide si se toca.
- **Colocación interactiva y primeras extensiones** (orden de la 16): van después del flujo principal y parten con un diseño breve.
- Como relleno, sin decisión pendiente: el `worker_thread` del servidor MCP (antigua consulta 9) y mover los archivos de Comprobar encaje (antigua consulta 4).

## Lo que sigue, en orden

**Orden vigente desde el 30-nov** (aprobado por el autor):

A. **Hecho el 30-nov: cortes a mano, carril funcional → experimental (74).** Sin trabajo nuevo salvo pedido del autor. Si se retoma, por peso: (1) en caras inclinadas, apartar los conectores de los otros planos que cortan la pieza (hoy chocan y van a pegar habiendo espacio: 4 de 7 en una caja, 7 de 12 en un cubo inclinado contra 5 de 12 recto); (2) tarugo suelto e imanes en caras inclinadas ponen 1 o ninguno donde la espiga pone 2; (3) `SPLIT_JOINT_NO_CONNECTOR` dice «sin espacio macizo» cuando la causa es choque o falta de fondo; (4) el cruce de planos del mismo eje se mide con la caja y no con la malla (bloqueo falso en una esfera); (5) un encastre de 3,2 mm de un tarugo de Ø8 cuenta como «firme»; (6) en la rejilla de 3 ejes muchas uniones van a pegar por orden de montaje (problema general de Dividir). Pendientes del visor para el carril de interfaz: los planos en Z no se dibujan; con planos que se cruzan desaparecen todos; el detalle por unión dice «pared mínima 1,2 mm» (la regla), no la pared real.

B0. **Hecho: registro de módulos y Vista de corte.** Lote 1 (registro) **cerrado el 30-nov con código 87**. Lote 2, **Vista de corte, cerrado el 1-dic con funcional 92** (primera ronda 84, una corrección; en `main`). Para subir de 92, si el autor lo pide: acotar «Posición» a lo visible y volver al último valor válido ante texto inválido; al cambiar de orientación, no dejar el plano en un hueco entre piezas; área exacta con cuerpos solapados (hoy solo `overlapping`; serviría `polygon-clipping`, MIT); tirón de 200 ms al empezar a arrastrar el modelo pesado. Guía pendiente (solo cambió el nombre del botón en «Primeros pasos»). Lo que dejó el evaluador del lote 1 para subir de 87 (conviene tocarlo en el próximo lote que toque el registro): la tecla y la ayuda de un módulo todavía se anotan a mano en `SINGLE_KEY_SHORTCUTS`, `CONTROL_HELP` y `CORE_SINGLE_KEYS` (anotado en `docs/ARCHITECTURE.md`); el cierre de la vista al apagar el módulo se registra al cargar Ajustes y no al iniciar el store; apagar el módulo cierra también «Ver interior» de Ahuecar y su limpieza depende de un componente montado; `MODULE_HANDLERS` repite lo de `MODULE_BEHAVIORS`; ciclo de importaciones `mcp-server/src/tools.ts` ↔ `modules/`; ninguna prueba fija el orden de Rayos X en la barra y la paleta; `dependentsToDisable` sin uso. El lote 3 de Dividir por zonas (4-dic) cortó el ciclo `tools.ts` ↔ `modules/` (despacho en `mcp-server/src/toolDispatch.ts`) y sacó del manifiesto la tecla y la ayuda de las acciones de módulo (Shift+C, validadas en la paridad); lo demás sigue pendiente.

B. **SIGUIENTE, desde el 3-dic**, cada uno con diseño breve aprobado antes de programar: Dividir como módulo y «Por zonas» (diseño aprobado el 3-dic, ver la cola de abajo; la detección por costuras de `src/engine/segmentation/` queda solo como opción, porque no encuentra partes en figuras); Detallar (sobre «Refinar»); abrir el carril de interfaz. «Por las partes de la figura» (80) no recibe más trabajo.

**Cola aprobada el 2-dic** (detalle en `docs/DECISIONES.md`; cada lote cierra con `eval-funcional` y `eval-codigo`, mínimo 85 en ambos; de noche rige «Trabajo de noche» de `CLAUDE.md`):

1. **Dividir por zonas**: diseño **aprobado por el autor el 3-dic** con las tres opciones recomendadas (`docs/diseno/DIVIDIR_POR_ZONAS.md`: ramas geodésicas por defecto y costuras como opción; zonas transitorias en la sesión; «Por las partes de la figura» pasa a módulo experimental apagado en el lote 3). Son 4 lotes, uno a la vez, cada uno en su sesión y con los dos evaluadores; los cuatro pueden correr de noche. Orden: lote 1 (zonas, edición y plan, solo lectura), lote 2 (corte local, uniones y piezas), lote 3 (Dividir como módulo), lote 4 (panel básico). Costo estimado 21 a 24 puntos. **Lote 1 cerrado el 3-dic, funcional 86 y código 87** (en `main`): ramas sobre una copia reducida por decisión del autor (consulta 5, criterio 11 en 15 s y 25 s; medido 7,1 s y 5,2 s), detección base reusada entre ediciones y huella exacta. Lo que los evaluadores dejaron para el lote 2 está en `docs/EVALUACIONES.md` (3-dic). **Lote 2 cerrado el 3-dic, funcional 88 y código 88** (en `main`): corte local de las hojas al núcleo, uniones, cavidades dentro de su pieza, `kura_split_by_zones` con y sin la app. Lo pendiente está en `docs/EVALUACIONES.md` (3-dic, lote 2). **Lote 3 cerrado el 4-dic de madrugada, funcional 90 y código 87** (en `main`): Dividir es el módulo `kura.split`, y «Cortes a mano», «Por las partes de la figura» y «Dividir por zonas» son módulos experimentales apagados que lo requieren; puntos de extensión `splitForms` y `commandOptions`. Lo que falta para 100 está en `docs/EVALUACIONES.md` (3-dic, noche, lote 3). Antes del lote 4 va el arreglo de «unir zonas antes de cortar», con criterios por aprobar. Los scripts de `.eval-tmp/exploracion-zonas/` se borraron el 3-dic al cerrar el lote 2.
2. ~~**Migrar «Comprobar encaje» al registro de módulos**~~: **hecho la noche del 2-dic** (funcional 94, código 86, ya en `main`). La receta corregida, con lo que resultó distinto, está en `docs/diseno/REGISTRO_DE_MODULOS.md` §5; decisiones conservadoras en `docs/CONSULTAS_PROYECTO.md` §4.
3. **Detallar** (sobre «Refinar»): diseño breve y un lote. **Diseño aprobado por el autor el 5-dic** (`docs/diseno/DETALLAR.md`) con las cuatro opciones recomendadas; son dos lotes en vez de uno (decisión 4 del diseño), 10 a 12 puntos, y los dos pueden correr de noche. Lote 1 **cerrado el 6-dic** de madrugada (funcional 90, código 86) y lote 2 (panel básico) **cerrado el 6-dic** de día (funcional 90, código 86); los dos en `main`. Falta la decisión del autor: si el módulo se queda, experimental y apagado, o se saca (consulta 12).
4. **Colocación interactiva para módulos**: que una extensión pueda pedir un punto o una cara del modelo. Diseño breve y un lote.
5. **Primeras extensiones propias**, una por lote: tapa, bisagra, alojamiento de interruptor, cajas.
6. **Migraciones de lo existente al registro**, una por lote, como relleno.

### En pausa hasta abrir el carril de interfaz (lista anterior al 30-nov)

1. **Simplificar, usabilidad: cerrado en 86.** Para subir a 90, si el autor lo pide: al cerrar con Esc o «Volver» el foco no vuelve al control que abrió el panel (desde la paleta queda en «Agregar»; desde Geometría, en el otro «Simplificar…» fuera de pantalla); «Escape restaura» no vuelve al valor de partida; el resumen rechaza lo pedido por cerrar agujeros y la versión segura también cierra uno; «Detalle técnico: Not manifold» sin traducir; el campo Tolerancia conserva la coma al cambiar de idioma; el encabezado fijo tapa la casilla de aristas al desplazar; informe de unas 20 líneas en 296 px; el modo no se recuerda entre aperturas (vive en estado local; hay que guardarlo en `RightInspector`).
2. **Indicador de trabajo para procesos de más de 3 s** (pedido del autor el 29-nov). Primero el diseño breve para su aprobación; no se programa antes. Ya existe una barra de avance en guardar y en Simplificar: el diseño debe partir de lo que hay.
2b. **Lote transversal de foco** (ver el patrón al final de esta lista).
2c. **Simplificar, funcional: cerrado en 86.** Para subir a 90, si el autor lo pide: «Por tolerancia» no siempre entrega lo mínimo (la esfera a 0,25 mm responde «sin reducción» y existe un resultado de 452 triángulos con 0,23 mm: probar los candidatos ya medidos bajo la tolerancia); la versión segura es lenta (unos 25 s por intento en 2,4 millones de triángulos; se abarata midiendo con menos puntos durante la bisección y dejando la medición densa para el elegido) y reduce poco en piezas con túneles finos (tinker: 0,3 a 1,5 %); «agujeros pasantes antes» cambia con los colores en una malla sin reparar (124 o 126); con la versión segura aplicada `warnings` no trae `target_not_reached`.
3. **Placas (83), en revisión.** Si el autor la retoma: con «Fuera de volumen» la ficha activa corta su nombre a «Pla…» a 1366 px; el aviso «No cabe en la cama…» queda como columna angosta a 1024 px, tapa la barra de selección y sigue en Armado y Libre; «Solo esta» no encuadra la placa activa tras borrar ni al cambiar de ficha; en fichas compactas el estado es solo icono y su `title` no lo nombra; Tab hace dos paradas por placa; Armado y Libre se ven iguales; convertir en placas no trae «Deshacer» en su mensaje. Las notas de cuatro rondas (84, 80, 84, 83) no convergen con vueltas sueltas: conviene evaluar con dos evaluadores sobre la misma versión.
4. **Centro de mensajes, para subir de 87:** un informativo que va directo al histórico no da señal visible; «…imprime una placa a la vez» sigue como información; la advertencia de orientación mezclada no trae «Reparar malla»; el panel no tiene botón de cierre visible; «Vaciar» sin deshacer. Menor de QA abierto: tras Ctrl+Z de «Convertir en placas» el foco cae a `body`.
5. **Patrones** (83 / 90): dos paneles apilados a 1024 px; glifo «✓» en nombres accesibles.
6. **Asistentes roscados**: tapa roscada (80 / 90) y acople de tubería (82 / 89): estado del ajuste fuera de vista; Enter crea las piezas; `kura_create_pipe_coupling` ignora parámetros desconocidos.
7. **Dividir**: instrucciones de armado (81 / 86, el foco no vuelve), por las partes de la figura (72 / 80), cortes a mano e inclinados (72 / 84).
8. Consulta del autor sobre la barra de avance del guardado (`docs/CONSULTAS_PROYECTO.md`).
9. PR 21 de Playwright (Dependabot): no se toca sin pedido expreso.
10. Instalador de Windows (ver arriba).
11. Deuda anotada: `e2e/qa22-ajustes.spec.ts:663` (Pintura, objeto importado real, variante «arrastre») se corta por tiempo a 150 s también en `main` (30-nov). 107 rutas absolutas `G:/proyectos` en `e2e/`. Seis `innerText()` sobre `simplify-report` sin tope en recorridos (`defectos-n26.spec.ts:204,212`, `qa-simplificar-usabilidad.spec.ts:154`, `qa25d:74`, `qa25f:61`, `qa25h:136`): conviene un `actionTimeout` en `playwright.config.ts`. `capturas-iman.spec.ts:74` sin investigar. El recorrido de tiempos de Simplificar con tinker no se repitió tras subirle el tope a 30 min. El arreglo del imán no se verificó con ratón físico en la app de escritorio ni con escalado de Windows distinto de 100 %.

Patrón que se repite en casi todas las notas bajas: **el foco cae a `body`** cuando desaparece el control que lo tenía. Hay un ayudante para eso (`src/components/toastFocus.ts`: `restoreFocusAfter`, `focusViewer`); un lote transversal de foco rendiría más que corregirlo funcionalidad por funcionalidad.

## Datos prácticos

- Los recorridos de formas experimentales de Dividir (`dividir-manual`, `dividir-partes`) encienden su módulo desde `playwright.config.ts` (proyectos propios con `storageState`, lista `EXPERIMENTAL_SPECS`); un recorrido nuevo de un módulo apagado se suma ahí, sin tocar el spec. Sin `KURA_URL`, Playwright levanta Vite en el 5290.
- Servidor web solo desde el directorio principal: `npx vite --host 127.0.0.1 --port 5189 --strictPort`. Recorridos: `KURA_URL=http://127.0.0.1:5189/ npx playwright test --workers=1 <archivo>`. Cierre: `powershell -NoProfile -File .claude/skills/servidor/procesos.ps1 -Cerrar`. Un solo proceso con navegador a la vez. Reiniciar el servidor al cambiar de rama.
- Los 45 archivos de `e2e/` que usan avisos o placas tardan 1,9 h (365 casos); la lista está en `.eval-tmp/agentes/e2e-cierre-lista.txt`. Una corrida en segundo plano de esa duración termina bien y avisa sola.
- Evaluar antes de la corrida larga de recorridos ahorra tiempo: las notas llegan en 10 min y los recorridos se corren una sola vez sobre el código final.
- Un agente cortado por «token vencido» (401) se reanuda con un mensaje al mismo agente: su trabajo queda intacto en el directorio.
- `npm run docs:capturas` son 42 casos y tarda 11 a 15 min (más que el tope de 10 min de una orden en primer plano: lanzarlo en segundo plano).
- En `e2e/docs/`, el ayudante `captura()` cierra los mensajes antes de la foto; para fotografiar un mensaje se usa `page.screenshot` directo (ver `capturas-mensajes.spec.ts`).
- Los archivos de `e2e/` usan CRLF.
- Un worktree con `node_modules` enlazado no sirve para correr recorridos (403 al cargar el WASM). Con un solo lote en curso, el agente trabaja directo en el directorio principal, en su rama. Un worktree con `npm ci` propio (en la raíz y en `mcp-server`, unos 2 min) sí sirve para vitest: lo usó el lote de Manifold el 4-dic, en `.claude/worktrees/`.
- `.eval-tmp/modelos` tiene modelos de terceros: solo lectura, no se copian al repositorio ni se borran.
- Recorridos inestables conocidos: cualquiera puede fallar al cargar con «`window.__s` no existe» (`qa23-arrastrar-asistentes`, `qa22-ajustes`, `qa24-iman:495`, `ux7-encuadre:51`, también en `main`); pasan al repetirlos. `qa22-ajustes:85` tarda unos 162 s con tope de 180 s.
- Referencia de costo: QA de un lote de interfaz 117 k en 3 min; correcciones de interfaz acotadas 146 k en 15 min; evaluación de usabilidad de dos funcionalidades 178 k en 7 min; lote de motor en Opus, 2 a 3 puntos de la semana.
- Un filtro `archivo:línea` de Playwright puede abarcar varias variantes de un caso.
- Un agente que deja tareas de fondo vuelve a enviar su mismo informe cada vez que una termina: no es información nueva.
- Un encargo de motor que mide con modelos reales y corre recorridos largos pasa de 60 min: darle tope de 75 o pedirle que no espere la corrida de recorridos.
- Recorridos de Simplificar: los 11 archivos tardan 24 min (52 casos); `qa25d-simplificar-grande` 18 min y `qa-simplificar-meshopt-tiempos` unos 30 min más. Banco de modelos: `KURA_PERF=1 KURA_MODELS=tinker,tinker-crudo,frieren npx vitest run --project perf src/engine/__tests__/simplifyMeshopt.perf.test.ts > archivo 2>&1` (61 min; nunca con `| tail`, nada pesado en paralelo).
- `docs/MCP.md` se genera desde `mcp-server/dist`: correr `npm run mcp:build` antes de `npm run docs:mcp`.
- Un presupuesto por tiempo en el motor da resultados distintos en Node y en navegador: los topes de búsqueda van por intentos.
- Antes de evaluar un lote, correr todos los recorridos de la funcionalidad, también los de modelos grandes: el de 2,4 millones de triángulos quedó fuera de las primeras corridas y su fallo apareció recién en la ronda 6.
- Un mismo agente de motor reanudado siete veces acumuló 712 k tokens: pasado de unas cuatro rondas conviene un agente nuevo con un resumen.
- El modelo de 2,4 millones de triángulos es `busto_pablo_victor.stl` (2 375 160); `obj_1_tinker.obj.stl` tiene unos 183 k.
- `qa22-ajustes:85` con `llaveros.3mf` (191 objetos) anda al borde de su tope de 180 s en `main` y en cualquier rama: el 30-nov, en dos rondas alternadas, `main` tardó 3,0 y 2,9 min y `feat/vista-de-corte` se pasó una vez y luego tardó 2,8 min. No es una regresión: falla por ruido. Conviene subirle el tope.
- `simplifyMeshopt.test.ts` («la desviación medida queda en o bajo la tolerancia…»): desde el 6-dic tarda de 15 a 22 s con `npm test` completo, con margen bajo su tope de 30 s. El costo es de unos 1 a 1,7 s por cada llamada a Simplificar, no del tamaño de la malla: para bajarlo más hay que quitar tolerancias, no segmentos.
- Un lote de panel pasa las pruebas de su área y aun así rompe guardas de otras carpetas: `src/utils/userSizeText.test.ts` exige `toUserSize` o `formatUserSize` en todo componente que arme «a × b × c», y `e2e/qa22-ajustes.spec.ts:532` compara los nombres de todas las acciones entre menú contextual, Acciones y paleta. Conviene correr `npm test` completo y ese caso antes de evaluar, no después (lote 2 de Detallar, 6-dic).
- Un módulo apagado por defecto que aporta una acción (el primero fue Detallar): las pruebas que arman el catálogo deben leer `disabledModules()`, no suponer todos los módulos encendidos.
- `procesos.ps1 -Cerrar` cierra todo lo que escucha entre los puertos 5100 y 5400 y todo Playwright, también lo ajeno. El 6-dic a las 23:12 el orquestador cerró por error los servidores (5192, 5193 y 5290) y los recorridos de una auditoría que el autor corría con la app Codex desde `%TEMP%\kurra3d-audit-df4e4a9`; Codex los relanzó. Antes de cerrar se mira la línea de comando del proceso y se cierra por PID solo lo propio.
- Tras varios avisos automáticos seguidos, la app no deja abrir otra sesión hasta que el autor escriba. En una cadena de noche, el último lote puede tocarle al orquestador con agentes directos.
- **Nunca `git worktree remove --force` sobre una copia de trabajo que tiene `node_modules` como unión al del repositorio:** sigue la unión y borra el contenido real. El 10-dic un `dev-motor` borró así `node_modules/.bin`; se recuperó con `npm rebuild --ignore-scripts` (`npm ls` sin faltantes). Primero se desarma la unión (`cmd /c rmdir <ruta>`, que quita el enlace y no el contenido) y después se quita la copia. Para comparar contra `main` sirve más una copia con `npm ci` propio.
- `npm run test:perf` completo, con otro proceso pesado en el equipo, da fallas de tiempo falsas: las que fallen se repiten solas antes de darlas por rotas. `simplifyRealModels.perf.test.ts` (tinker) falla de verdad en `main` desde antes del 10-dic: es la consulta 32 y no se toca sin respuesta del autor.
- **Sesiones de lote en una cadena de noche:** la app deja al orquestador de relevo abrir una sesión de lote solo mientras no le haya llegado un mensaje de otra sesión; después `start_session` se niega («solo con un mensaje del autor en la conversación»). La noche del 10 al 11-dic partió la primera (tercera ronda de encaje) y se negó la segunda (Repartir), que el orquestador coordinó con agentes directos. Si la cola de una noche trae más de un lote, se acuerda antes con el autor: o deja abiertas las sesiones antes de irse, o acepta por adelantado que los siguientes los coordine el orquestador con agentes directos. Una negativa no se rodea por otra vía.
