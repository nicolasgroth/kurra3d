# Correcciones de usabilidad antes del 24-dic: lotes J, K, L y M

Fecha: 21-dic-2026. Origen: la [evaluación global de usabilidad](CORRECCIONES_EVAL_GLOBAL.md) (14 evaluadores, notas de 73 a 84) y la medición con ventana de esa misma madrugada.

**Aprobación.** El autor aprobó la línea general el 21-dic en la mañana («me gusta lo que planteas… sigamos con eso, a tratar de avanzar lo que más podamos») y agregó tres indicaciones propias, que mandan sobre los hallazgos:

1. Un proceso puede tardar, incluso varios minutos. Lo que no puede faltar es un cuadro que diga en qué va, cuánto lleva y que permita cancelar; y cancelar tiene que cancelar de verdad.
2. Los cuadros y avisos son siempre los de la app, con su estilo. Ningún mensaje de Windows «a la antigua».
3. La interfaz importa y debe ser pareja en todas partes, también entre Clásico y Foco.

Las funcionalidades que quedaron en torno a 70 se aceptan por ahora: no se persigue el 85 en cada una. Los criterios numerados de abajo los escribió el orquestador con esas indicaciones; las dudas que dejan están al final y se le preguntan al autor. Lo que no entra en estos lotes va a `docs/ANEXO_DESPUES_DEL_24.md`.

Reglas comunes a los cuatro lotes:

- Sin funcionalidades nuevas y sin cambiar el resultado de ninguna operación: las suites quedan en verde sin tocar valores esperados de geometría.
- Textos por i18n en los 6 idiomas. Pantalla mínima 1024 px. Tema claro y oscuro.
- Lo que se cambia es código compartido por Clásico y Foco. No se edita `src/components/foco/` (es de Codex): si Foco necesita un ajuste propio, se anota en [Coexistencia de Clásico y Foco](COEXISTENCIA_CLASICO_FOCO.md).
- Cada lote deja un recorrido automático reutilizable por patrón (`e2e/qa29-*`), y se cierra con `eval-codigo` sobre el diff y `eval-funcional` sobre el patrón, 85 o más en ambos.
- Los tiempos se miden en un navegador con ventana, nunca sin ella.

Orden: primero se evalúa y une la tanda de Codex `codex/foco-18-memoria` (toca `src/store/slices/ioSlice.ts`, que el lote J también puede tocar); después J, K, M y L, uno a la vez.

---

## Lote J. Avance y cancelar en toda operación larga, y cuadros propios en escritorio

Hoy cada operación avisa a su manera: Simplificar da tiempo estimado y Cancelar; Ahuecar, Detectar y Dividir dan un contador de segundos y Cancelar; Reparar dice «Procesando…»; Guardar, Exportar, Litofanía, Orientar, Comprobar encaje, Ajustar y el corte por plano pueden pasar varios segundos sin nada. En escritorio quedan dos preguntas con el cuadro nativo de Windows: al cerrar con cambios sin guardar (`src/App.tsx`) y al recuperar un borrador (`src/project/useProjectRecovery.ts`).

Criterios:

1. **Inventario.** El lote parte por listar, en este documento, toda operación que puede pasar de 2 segundos con un modelo mediano (motor, importar, exportar, guardar y abrir, generadores, análisis), con lo que muestra hoy y si se puede cancelar.
2. **Un solo cuadro de avance.** Toda operación del inventario que pasa de 1 segundo muestra el mismo cuadro, con el estilo de la app: nombre de la operación (nunca «Procesando…»), la fase en que va en palabras, el avance, el tiempo transcurrido y el botón Cancelar.
3. **Avance honesto.** Porcentaje real cuando la operación tiene pasos contables (piezas, mallas, placas, etapas). Cuando es un solo cálculo que no se puede partir, «paso n de m» si hay fases, tiempo transcurrido y tiempo estimado como hace hoy Simplificar. Nunca un porcentaje inventado, y nunca retrocede.
4. **Cancelar cancela, tras preguntar.** Al pulsar Cancelar, Esc o el Cancelar de un diálogo que corta una operación en curso, sale el diálogo propio «¿Cancelar <operación>?» con «Sí, cancelar» y «Seguir» («Seguir» parte con el foco; Esc en la pregunta equivale a «Seguir»). La operación sigue mientras se pregunta; si termina sola, la pregunta se cierra sin aviso. Un ajuste, «Confirmar antes de cancelar una operación» (encendido por defecto), permite cortar directo. Confirmado el cancelar: el cuadro se cierra en 2 segundos o menos (contados desde la confirmación), sale «Operación cancelada», la escena, la selección y el historial quedan idénticos a como estaban, no queda trabajo corriendo por detrás y la operación siguiente funciona. Si alguna operación no se puede interrumpir a medias sin riesgo (por ejemplo, la escritura final de un archivo), el cuadro lo dice y el botón queda apagado con su motivo solo en ese tramo, sin pregunta. *(Cambiado por el autor el 21-dic, 18:00: antes cancelaba sin preguntar.)*
5. **Teclado y lectores.** Esc cancela igual que el botón. El cuadro se anuncia (región de estado y barra con su valor), se llega a Cancelar con Tab, y al cerrarse el foco vuelve a donde estaba.
6. **La interfaz no se traba.** Mientras corre una operación del inventario, un reloj de 100 ms dentro de la página no se atrasa más de 1 segundo. Lo que no lo cumpla se lista con su medición; mover más trabajo fuera del hilo de la interfaz solo entra si es un cambio chico, y si no, va al anexo.
7. **Sin cuadros de Windows.** Las dos preguntas de escritorio pasan al diálogo propio (`src/utils/confirmDialog.ts`), con los mismos textos y las mismas opciones. Una búsqueda en `src/` y `src-tauri/` no deja ningún `ask`, `message`, `confirm` ni `alert` nativo. Los selectores de archivo del sistema (abrir, guardar como) se quedan como están.
8. **Igual en Clásico y en Foco.** El cuadro sale del componente compartido y se ve en las dos disposiciones sin editar `src/components/foco/`.
9. **Recorrido reutilizable.** `e2e/qa29-avance-cancelar.spec.ts` recorre el inventario: aparece el cuadro con nombre, fase, avance y Cancelar, y cancelar deja la escena igual. A 1024 px el cuadro no tapa los botones del panel activo ni se parte.

Fuera del lote: hacer más rápidas las operaciones. Tamaño estimado: 3 horas, 4 a 5 puntos.

### Inventario

Levantado el 21-dic sobre `main` en `fb7d6690`. «Cuadro común» es la barra de `OperationProgressBar.tsx`, que lee `busyProgress` (operaciones que bloquean la escena con `runExclusive`) y, desde este lote, `backgroundProgress` (análisis que no la bloquean). «Hoy» describe lo que había antes del lote; «Tras el lote», lo que queda. Avance: **%** = porcentaje real de pasos contables; **n de m** = paso n de m de fases conocidas; **fase** = fase en palabras y tiempo transcurrido (un solo cálculo sin modelo de estimación honesto); **estimado** = tiempo estimado con modelo propio (solo Simplificar). La columna «atraso máx.» es el atraso del reloj de 100 ms en la página, medido con ventana (ver más abajo).

| Operación | Ruta | Hoy | Cancelar hoy | Tras el lote | Atraso máx. |
|---|---|---|---|---|---|
| Unión, resta, intersección, aplicar restas | `geometrySlice.ts` (`boolean:*`, `apply_holes`) | nombre + transcurrido | sí (Worker) | nombre, fase; Cancelar sí | — |
| Ahuecar | `geometrySlice.ts` (`hollow`) | nombre + transcurrido | sí | nombre, fase; Cancelar sí | 688 ms (10 s) |
| Simplificar | `geometrySlice.ts` (`simplify`) | nombre, fase, estimado | sí | igual (estimado, n de m en ajuste) | — (ver `e2e/simplificar-reloj-cancelar.spec.ts`) |
| Refinar, envolvente, borrar volumen, proyectar | `geometrySlice.ts` | nombre + transcurrido | sí | nombre, fase; Cancelar sí | — |
| Reparar (una y todas) | `repairSlice.ts` (`repair`) | «Procesando» | sí | «Reparar malla», fase (soldar, piezas, verificar); Cancelar sí | 71 ms (2,6 s) |
| Suavizar | `smoothSlice.ts` (`smooth`) | «Procesando» | sí | «Suavizar», n de m pasadas, fase; Cancelar sí | 534 ms (1,8 s) |
| Orientar (aplicar) | `orientSlice.ts` (`orient`) | «Procesando» | **no** (`runEngineDetached`) | «Orientar para imprimir»; Cancelar sí (pasa a `runEngine`) | — |
| Orientar (análisis de candidatas) | `orientSlice.ts` `analyzeOrient` | solo en su panel | solo en su panel | cuadro común (`backgroundProgress`), fase; Cancelar sí | 90 ms (0,4 s) |
| Comprobar encaje | `fitCheckSlice.ts` `checkFit` | solo en su panel (fase) | solo en su panel | cuadro común, fase; Cancelar sí | 12 ms (0,7 s) |
| Ajustar a la impresora (análisis) | `fitToBedSlice.ts` `analyzeFitToBed` | nada | **no** | cuadro común, fase; Cancelar sí | 0 ms (11 ms) |
| Ajustar a la impresora (aplicar) | `fitToBedSlice.ts` (`fit_to_bed`) | «Procesando» | sí | «Ajustar a la impresora»; Cancelar sí | — |
| Corte por plano | `partsSlice.ts` (`plane_cut`) | nombre + transcurrido | sí | nombre, fase; Cancelar sí | 128 ms (1,0 s) |
| Corte por plano: comprobación de conectores (al abrir el panel y antes de cortar) | `PlaneCutModal.tsx`, en el hilo de la interfaz | nada | no | cuadro común, «Comprobando que los conectores caben en el corte»; Cancelar apagado con motivo (no se puede interrumpir a medias) | **2,4 s** (no cumple el criterio 6; al anexo) |
| Dividir para la cama | `partsSlice.ts` (`split_for_bed`) | nombre, «corte n de m» (%) | sí | igual | — |
| Separar piezas, por colores, molde | `partsSlice.ts` | nombre + transcurrido | sí | nombre, fase; Cancelar sí | — |
| Detectar, extraer y dividir estructuras | `partsSlice.ts` | nombre, fase de zonas sin texto | sí | nombre, fase en palabras; Cancelar sí | 81 ms (2,0 s, detectar) |
| Imán, tornillo, rosca, ojal, paso de cable | `magnetSlice.ts`, `screwBossSlice.ts`, `creationSlice.ts`, `screwFitSlice.ts`, `keyholeSlice.ts`, `cablePassSlice.ts` | «Procesando» salvo rosca | sí | nombre propio; Cancelar sí | — |
| Litofanía / relieve (Imagen a 3D) | `ioSlice.ts` (`image_to_3d`) | nombre + transcurrido | sí | nombre, fase; Cancelar sí | no medida |
| Texto 3D, primitivas paramétricas, piezas modulares | `creationSlice.ts`, `quickActionsSlice.ts` | «Procesando» | sí si pasa por el motor | nombre de la familia; Cancelar sí | — |
| Recetas, menú de ideas | `recipesSlice.ts`, `menuIdeasSlice.ts` | nombre | sí | igual | — |
| Importar modelo | `ioSlice.ts` (`import_mesh`), `importPhase.ts` | «Procesando», fases, «pieza n de m» (%) | sí (lectura, interpretación y entrada por tandas) | «Importar modelo», fases, %; Cancelar sí | 530 ms (1,7 s) |
| Reemplazar malla, importar como módulo, SVG | `ioSlice.ts` | «Procesando» (reemplazar, módulo) | no | nombre propio; Cancelar no (lectura en el hilo, corta) | — |
| Guardar proyecto | `documentSlice.ts`, `saveProgress.ts` | nombre, fase, % real | **no** | %; Cancelar sí al preparar, codificar y comprimir; apagado al escribir («se está escribiendo el archivo») | 123 ms (0,7 s) |
| Abrir proyecto | `documentSlice.ts` `openProject` | nada | **no** | «Abrir proyecto», paso 1 de 2 (leer) y 2 de 2 (armar la escena); Cancelar sí al leer, apagado al armar | 278 ms (1,2 s) |
| Exportar (STL, 3MF, OBJ, ZIP) | `modelIoActions.ts` `exportModel` | nada | **no** | cuadro común, «Exportar», fase; Cancelar sí al generar; apagado al escribir (web); en escritorio el avance se retira mientras el selector nativo está abierto | 12 ms (0,8 s, 3MF) |
| Vista previa de Simplificar, Suavizar, recetas | `simplifyPreviewSlice.ts`, `smoothSlice.ts`, `recipesSlice.ts` | su panel (Simplificar también en el cuadro) | sí en su panel | segunda tanda | — |
| Repartir en placas, plan de Dividir, diagnóstico de Reparar, imprimibilidad, validar armado, encaje de rosca, vistas previas del visor | `plateArrangeSlice.ts`, `splitSlice.ts`, `repairSlice.ts`, `geometrySlice.ts`, `partsSlice.ts`, `screwFitSlice.ts`, `previewSlice.ts` | su panel o nada | en su panel o no | segunda tanda (análisis que se rehacen solos; suelen bajar de 2 s) | — |

### Contrato de datos del cuadro

- El cuadro lee `busyProgress ?? backgroundProgress` (`OperationProgressBar.tsx`). `busyProgress` es la operación que bloquea (con `busyOperation`, o guardar y abrir con `projectBusy`); `backgroundProgress` es un análisis que no bloquea (Comprobar encaje, buscar orientaciones, analizar el ajuste, exportar), sin tocar `busyOperation` ni el historial. Cancelar (botón o Esc) llama a `cancelBusyOperation`: con un tramo `cancelBlocked` no corta nada; si no, primero la tarea cancelable, después la vista previa de Simplificar y, solo sin `busyProgress`, el análisis, con la misma cancelación de su panel. Toda cancelación pedida desde el cuadro dice «Operación cancelada» (aviso `direct`, que no tapa otro aviso ni veta un cierre anterior); la que hace un panel por su cuenta (cerrar, reemplazar) calla. Relanzar en el mismo turno espera a que la cancelada suelte el bloqueo (`cancelRelease`) y corre.
- Campos de `BusyProgress` (comentario en `src/store/storeTypes.ts`): `done/total` avance contable real (nunca retrocede: `progressPatchForPhase` en `src/store/progressPhase.ts`); `step` paso n de m; `estimateMs` solo con modelo honesto (hoy ninguno además de Simplificar, que sigue por `simplify`); `cancelBlocked` clave i18n del motivo con `cancellable: false` (guardar y exportar al escribir: `progress.blocked.write`).
- Textos: `src/components/viewport/progressPhaseLabels.ts` (`operationLabel`, `progressPhaseText`, `progressStepText`, `cancelBlockedText`); claves nuevas en `src/i18n/locales/avanceCancelar.ts`.

### Medición del reloj

21-dic, Chromium con ventana (`--headed`), `Spiral+Phoenix+12cm+STL.stl` (253 248 triángulos), servidor propio en 5291. Guion: `.eval-tmp/lote-j/reloj.spec.ts` (un `setInterval` de 100 ms dentro de la página anota el atraso máximo; cada operación con tope de 90 s, que cancela si lo pasa). Dos corridas; la tabla da el peor atraso y, entre paréntesis, la duración. **Ninguna operación medida pasa de 1 s de atraso**: el peor es Ahuecar (688 ms en 10 s de cálculo), luego Suavizar (534 ms) e Importar (530 ms, al entrar las piezas a la escena). Sin cambios de hilo en este lote. **Única excepción declarada:** la comprobación de conectores del Corte por plano corre en el hilo de la interfaz y lo traba unos 2,4 s con este modelo (medida por la evaluación funcional de la ronda 2); no cumple el criterio 6 y sacarla del hilo no es un cambio chico: queda en `docs/ANEXO_DESPUES_DEL_24.md`. No medidas: Litofanía (pide una imagen), booleanas, Simplificar (tiene su recorrido propio), Dividir para la cama y exportar en ZIP. El corte por plano de la medición devolvió cero piezas con las opciones del guion: el atraso corresponde al cálculo del motor, no a la entrada de piezas.

### Cuadros nativos

Búsqueda del 21-dic en `src/` y `src-tauri/` (`ask`, `message`, `confirm`, `alert`, `window.confirm/alert/prompt`, `@tauri-apps/plugin-dialog`):

- Cerrar con cambios sin guardar (`src/App.tsx`) pasa a `src/project/closeProtection.ts`: el pedido de cierre se frena siempre, pregunta con `askDecision` (título «Proyecto», mismo mensaje, «Descartar» / «Cancelar») y recién al descartar limpia el borrador y cierra con `destroy`; un segundo pedido con el diálogo abierto no abre otro.
- Descartar un borrador (`src/project/useProjectRecovery.ts`) usa en escritorio el mismo `askDecision` que la web.
- Desde la webview ya no se llama `ask`, `message` ni `confirm` del plugin: se quitó `dialog:allow-message` de `src-tauri/capabilities/default.json` (la webview pierde la facultad de abrir cuadros nativos). Quedan `dialog:allow-open` y `dialog:allow-save`.
- Excepciones que se quedan: los selectores de archivo del sistema (`src/utils/platformBridge.ts` y `src-tauri/src/project_files.rs`) y las dos confirmaciones de seguridad que abre Rust, que no dependen de permisos de la webview y existen para que una webview comprometida no se apruebe sola: `ai_allowed_hosts_set` en `src-tauri/src/ai_proxy.rs` y `NativeConfirmer` en `src-tauri/src/save_confirmation.rs`.
- Sin probar en el ejecutable: lo nativo se probó con Tauri simulado (`src/project/__tests__/closeProtection.native.test.ts`, `useProjectRecoveryDiscard.native.test.tsx`) y `cargo check`.

### Estado al 21-dic, 17:10 (sin unir)

Rama `fix/lote-j-avance-cancelar`. Una ronda de corrección hecha (tras QA y la primera revisión de código). Evaluación a ciegas: código 85 en la ronda 1 y 86 en la 2; funcional **66 con un bloqueo duro**. Se detuvo por el tope de tiempo del lote; falta la ronda 2 de corrección y una evaluación funcional nueva.

Pendiente para la ronda 2 (evaluación funcional, Chromium con ventana, Spiral Phoenix de 253 mil triángulos):

1. **Bloqueo duro. Exportar no se puede cancelar desde la interfaz.** El cuadro queda debajo del diálogo modal de Exportar (el centro de Cancelar cae sobre `.kura-export-option-hint`), Esc lo toma el diálogo, y el Cancelar del diálogo lo cierra pero la exportación termina y descarga. Arreglo: el cuadro por encima del modal (o cerrar el diálogo al empezar) y que Esc y el Cancelar del diálogo corten la exportación.
2. **Corte por plano:** entre abrir el panel y que el corte parta pasan 4 a 5 s sin cuadro y el reloj de 100 ms se atrasa 2,1 a 2,7 s (el botón espera la comprobación de conectores). Mostrar esa fase en el cuadro; si sacarla del hilo de la interfaz no es un cambio chico, va al anexo con su medición.
3. **El panel de Corte se cierra al cancelar** (`PlaneCutModal.tsx`, `if (!failed) onClose()`): debe quedar como estaba.
4. **El foco no vuelve** al control que lanzó la operación (tras cancelar quedó en «Volver» o en `BODY`), y llegar a Cancelar toma 52 Tab desde el panel.
5. **Esc no cancela con el foco en un `<input type="file">`** (u otro `input` que no es de texto): la exclusión de `OperationProgressBar.tsx` (~l. 80) toma cualquier `input`; debe excluir solo los campos de escritura.
6. Importar avisa «Importación cancelada: no se agregó nada…» en vez de «Operación cancelada».
7. Fase poco informativa en Ahuecar y Corte («Calculando»); Foco a 1024 px con una operación real quedó sin evaluar.

Menores de la revisión de código (pueden ir al anexo): exportaciones simultáneas comparten el rastreo de `exportTracking.ts` y las exportaciones del bus (`exportSceneStl`, `exportScene3mf`, `exportSelectedObj`) no salen en el cuadro; `cancelRelease.wait` sin tope ni dueño explícito; el guardado se marca cancelable aunque `claimCancel` no haya quedado registrado; la medición de la barra flotante en cada tic del reloj; la cola del códec deja un guardado esperando tras un autoguardado; comentarios y JSDoc por limpiar.

### Estado al 21-dic, 19:55, tras la ronda 2 (sin unir)

Segunda y última ronda de corrección hecha; evaluación a ciegas nueva (Opus, Chromium con ventana, Spiral Phoenix de 253 mil triángulos): **funcional 84, código 84, sin bloqueos duros**. Bajo el mínimo de 85 en los dos: según las reglas no hay tercera ronda y la rama `fix/lote-j-avance-cancelar` queda sin unir, para que decidan el orquestador y el autor.

Hecho en la ronda 2:

1. **Exportar se cancela desde la interfaz** (era el bloqueo duro): el diálogo se cierra al empezar, el cuadro queda a la vista, Cancelar y Esc cortan sin descarga (evaluación: 0 descargas con 5 copias del modelo, en 3MF y STL). Ajustar a la impresora (aplicar) cierra su diálogo igual. Un segundo Enter en «Exportar» ya no deja una segunda exportación en cola.
2. Corte por plano: la comprobación de conectores sale en el cuadro con su fase y Cancelar apagado con su motivo (no se puede interrumpir a medias). Sigue en el hilo de la interfaz: ver pendientes.
3. Cancelar el corte deja el panel de Corte abierto con sus valores.
4. Al aparecer el cuadro de una operación lanzada por el usuario, el foco pasa a su contenedor (`tabindex="-1"`, sin acción con Enter) y un Tab llega a Cancelar; al cerrar vuelve al lanzador (Corte, Exportar, Importar comprobados).
5. Esc cancela también con el foco en casillas, deslizadores y selector de archivo; no en campos de texto ajenos al panel.
6. Importar cancelado: «Operación cancelada. No se agregó nada a la escena.», 6 idiomas.
7. Fases en palabras en Ahuecar («Vaciando la pieza») y Corte («Cortando la pieza y ajustando los conectores»); toda operación del motor parte con «Preparando el motor» en vez de quedar sin fase. Foco a 1024 px con Ahuecar real: sin controles tapados.
8. **Decisión del autor (21-dic, 18:00):** Cancelar pregunta antes («¿Cancelar <operación>?», «Sí, cancelar» / «Seguir»), con el ajuste «Confirmar antes de cancelar una operación» (Ajustes › Proyecto, encendido por defecto); el estimado dice «(puede variar)».
9. Menores: guardar y abrir solo se marcan cancelables si su cancelación quedó registrada; la espera a que una cancelada suelte el bloqueo tiene tope (5 s).

Pendiente (lo que pidieron los evaluadores para llegar a 100):

- Funcional: la comprobación de conectores del Corte traba la interfaz 2,4 s al abrir el panel y el reloj del cuadro queda en «0,0 s» (sin declarar en la documentación); «Ejecutar Corte» lanzado durante la comprobación atrasa 1,05 s y pierde el foco; tras Ahuecar el foco va a «Volver» y no a «Aplicar ahuecado» (el botón se apaga mientras corre); el título de la pregunta de Guardar dice «¿Cancelar Guardando el proyecto?»; falta una prueba que fuerce el tramo de escritura con Cancelar apagado.
- Código: las exportaciones por comando o MCP (`exportSceneStl`, `exportScene3mf`) comparten el rastreo de `exportTracking.ts` con la de la interfaz y no salen en el cuadro; un segundo Exportar se rechaza sin aviso; `backgroundProgress` guarda un solo análisis (uno nuevo tapa al anterior, que sigue sin cuadro); `cancelPrompt` cierra la pregunta vigente sin comparar su `token` y devuelve el foco con una espera adivinada desde el store (ciclo de imports `useKuraStore` → `documentSlice` → `cancelPrompt`); el Esc de captura de `ExportDialog` no mira si hay otro modal; el «no retrocede» y la lectura de fases están duplicados entre store y componente; comentarios mal ubicados (`storeContext.ts` 48-50, `storeTypes.ts` 164, `exportTracking.ts` 24); medición de la barra flotante en cada render; `waitForTimeout` en el e2e.
- Recorrido: en `e2e/qa29-avance-cancelar.spec.ts` dos casos de Exportar con pregunta quedan frágiles (la exportación del modelo solo termina antes de que salga la pregunta); no se corrió el spec completo tras el último cambio, ni la tanda larga (`reales-ui-progreso`, `simplificar-reloj-cancelar`, guardar/importar/exportar, `qa22-ajustes`, `foco-*`, `qa-foco-clasico`), ni `npm test` completo, `npm run build`, `mcp:test` y `cargo check` sobre la rama final. Vitest de `src/store` (1453), `src/i18n`, `src/__tests__` y lo tocado, y `tsc -b`, pasaron.
- Sin probar en el ejecutable: lo nativo (cerrar con cambios, descartar borrador), solo con Tauri simulado.


### Estado al 22-dic, 00:45, tras la ronda 3 (sin unir)

Tercera ronda, aprobada por el autor el 21-dic a las 21:15 como excepción al tope de dos. Evaluación a ciegas con evaluadores nuevos (Opus; la funcional con Chromium con ventana y modelos reales): **código 82, funcional 74**. Bajo 85 en los dos: no hay más rondas y la rama `fix/lote-j-avance-cancelar` queda sin unir, para que decidan el orquestador y el autor.

Hecho en la ronda 3:

1. **La pregunta de cancelar ya no se cierra entre dos tareas del motor** (era el defecto que dejó la ronda 2 sin que lo vieran los evaluadores). Causa confirmada: `runEngine` dejaba `cancellable: false` al terminar cada tarea y `cancelPrompt` cerraba la pregunta por ese instante. Ahora Cancelar sigue encendido entre tareas; si se confirma sin tarea viva, la cancelación queda pendiente para esa operación (`src/store/pendingCancel.ts`) y se aplica al arrancar la tarea siguiente; si la operación termina antes, avisa «La operación terminó antes de poder cancelarse.» (nunca «Operación cancelada»). La pregunta se cierra solo si su operación terminó, si otra tomó el cuadro o si entró en el tramo de escritura. `settleDecision` compara el `token` de su propia decisión; el foco vuelve en el evento `close` real del diálogo (sin la espera de 30 × 50 ms); el store se inyecta en `requestCancelBusyOperation` y se rompió el ciclo de imports. La vista previa de Simplificar también pregunta. 10 pruebas de store en `cancelBetweenTasks.store.test.ts`.
2. Caso «R2 Corte: la comprobación de conectores…»: era del recorrido (leía el cuadro en pasos separados y Cancelar se apaga con `aria-disabled`).
3. Pedidos chicos: «¿Cancelar el guardado del proyecto?» con formas nominales `progress.cancelOp.*` en 6 idiomas y una prueba que impide gerundios en los títulos; un segundo Exportar avisa «Ya hay una exportación en curso…», y con una exportación en curso abrir Exportar avisa en vez de reabrir el diálogo encima del cuadro (el segundo Enter de un doble Enter caía en el botón de la barra y lo reabría: lo encontró esta sesión con una sonda); tras Ahuecar el foco vuelve a «Aplicar ahuecado»; el reloj del cuadro se calcula al pintar; prueba del tramo de escritura con Cancelar apagado (vitest); en qa29 Exportar con 6 copias seleccionadas y capturas después de cancelar, dos `waitForTimeout` menos; comentarios reubicados.
4. Al anexo: la comprobación de conectores en el hilo de la interfaz (2,4 s, declarada también en el inventario), las exportaciones del bus fuera del cuadro y con rastreo compartido, `backgroundProgress` con un solo análisis y la lógica duplicada de «no retrocede».

Suites sobre `f5e03331`: vitest completo 6469 (2 omitidas), `tsc -b` limpio; `e2e/qa29-avance-cancelar.spec.ts` y `e2e/simplificar-reloj-cancelar.spec.ts` con ventana: 41 pasan, 9 omitidos por tiempo (operaciones que terminan antes de poder observarlas), 0 en rojo. No se corrieron esta ronda `mcp:test`, `npm run build`, `cargo check` ni la tanda larga (solo se corren al unir).

Lo que pidieron los evaluadores (sin corregir):

- Funcional (74), **bloqueo duro probable**: Corte por plano con `busto_anubis_gotico.stl` (325 650 triángulos) y el conector por defecto: el panel queda más de 4 min en «Calculando lo que cabe en esta pieza…», «Ejecutar Corte» apagado, sin cuadro común ni Cancelar, y el reloj atrasado 1,1 s una y otra vez (cálculos de conectores de `PlaneCutModal.tsx`). Sin comprobar si ya pasaba en `main` (el anexo ya registra que Dividir no se habilitó en 240 s con el mismo busto). Además: el corte del Phoenix (~2,3 s) traba la página al final y «Sí, cancelar» no responde a tiempo; atraso del reloj de 1 063 ms en el Corte y 1 530 ms al abrir un proyecto de 5,6 millones de triángulos (el «Paso 2 de 2» de Abrir no llega a verse); Comprobar encaje sin % aunque cuenta pasos y el foco vuelve a «Volver». El tramo de escritura con Cancelar apagado no se pudo ver en la web.
- Código (82): el Esc de captura de `ExportDialog.tsx` queda activo toda la exportación y se salta la cadena de Esc (abre la pregunta encima de otro modal o con el foco en un campo); `exportSceneStl` y `exportScene3mf` sin `exportTracking.run` y el rastreo con estado de módulo compartido; un análisis nuevo le quita el cuadro y el Cancelar a una exportación en curso (`backgroundProgress.ts`); Abrir en «armar la escena» sin `cancelBlocked` (el botón desaparece) y `defer` que deja pendiente aunque la operación nunca fue cancelable (aviso «terminó antes» en una operación sin Cancelar); el diálogo de Exportar se cierra antes de exportar y si falla se pierden los valores; `captureProjectAsync` sin `signal`; `previous` obsoleto en `runEngine`; estado de módulo en `ExportDialog` y `cancelPrompt`; `test.skip` por tiempo y `waitForTimeout` en qa29.

---

## Lote K. Foco del teclado en diálogos y paneles

Hallazgos G-08, G-09, G-10, G-23 y G-25 de la evaluación global.

1. **El foco no se escapa.** En todo diálogo modal, Tab y Mayús+Tab dan la vuelta dentro del diálogo; los avisos quedan fuera del orden de Tab mientras hay un modal abierto (G-08).
2. **El foco vuelve.** Al cerrar un diálogo o panel, el foco vuelve a quien lo abrió; si ese control ya no existe, al siguiente con sentido. Al aplicar o deshacer queda en el botón o en el resultado. Nunca en `BODY` (G-09).
3. **Foco inicial útil.** Al abrir «Otra unidad…», Ajustar a la impresora, Orientar para imprimir y Exportar, el foco parte en la opción propuesta o en la lista de resultados, no en «Cerrar»; las flechas recorren la lista (G-10).
4. **Anillo visible.** Todo control o contenedor que recibe foco muestra su anillo: campos numéricos, primer botón de la barra flotante, «Cerrar» de los diálogos, lista del historial, árbol de Escena e interruptores de Módulos, que además miden 24 px o más (G-25).
5. **Orden de Tab.** Desde el inicio de la página: enlaces de salto, barra superior y lo demás; sin parada en `BODY` y con los botones del cubo de vistas como un grupo (G-23).
6. **Recorrido reutilizable.** `e2e/qa29-foco-dialogos.spec.ts` aplica las cinco reglas a todos los diálogos y paneles, en Clásico y en Foco (sin editar los archivos de Foco).

Tamaño estimado: 2 horas, 3 puntos.

### Superficies y reglas del lote K

Levantado el 22-dic sobre `main` en `33dbed09`. La corrección va por patrón: una regla en el componente común, no un arreglo por diálogo.

| Superficie | Componentes |
|---|---|
| Diálogos modales (11) | sobre `NativeModal`: Acerca de, decisión (`ConfirmDialogHost`), Ajustes, Atajos, Importar SVG, Otra unidad, Exportar, Ajustar a la impresora, Cama de la placa (`PlateBedPicker`), Detalles de la placa (`PlateDetailsDialog`). Con `<dialog>` propio: Paleta de comandos |
| Paneles de operación (no modales, `OperationPanel`) | Corte por plano, Dividir para la cama, Molde, Proyectar, Rosca, Imagen a 3D, Texto 3D, Imán, Torreta, Ojal, Paso de cable, Patrón, Repartir en placas, Asistentes, Medir |
| Paneles de acción y contexto (`ContextPanel`, `ActionPanel`) | Proyecto y las acciones del inspector (Ahuecar, Simplificar, Suavizar, Orientar, Reparar, Comprobar encaje y demás) |
| Emergentes | Historial, Mensajes, colores de la paleta, menús |

1. **Encierro.** Un solo mecanismo para los dos `<dialog>` modales: Tab y Mayús+Tab dan la vuelta entre el primer y el último control del diálogo de más arriba. Con un modal abierto los botones de los avisos no son parada de Tab (siguen con ratón, y el mensaje queda en Mensajes).
2. **Retorno.** Un solo ayudante. Orden: quien abrió, si sigue a la vista y habilitado; el selector propio de la superficie; el título del panel que sigue abierto; el visor. Una guarda única en la aplicación cubre el caso en que el control con foco desaparece o se apaga (aplicar, deshacer, duplicar): actúa solo si nadie más movió el foco, nunca por un clic en un área vacía, y nunca deja el foco en un botón que cree o destruya, para que un segundo Enter no repita nada.
3. **Foco inicial.** `NativeModal` recibe `initialFocus`, igual que `OperationPanel`; si la lista llega tarde (Ajustar, Orientar), el foco entra cuando está lista, salvo que el usuario ya se haya movido. Enter sobre una opción de esas listas no aplica ni exporta: eso lo hace el botón.
4. **Anillo.** `:focus-visible` con `--accent-cyan` en todas partes. Cuando es la aplicación la que mueve el foco y el navegador no lo considera de teclado (abrir con ratón, Alt+.), el ayudante marca el control para que el anillo se vea igual. Los campos numéricos lo muestran en su caja.
5. **Orden.** Enlaces de salto, barra superior y lo demás; los botones del cubo de vistas son un solo tope con flechas, después de la barra. Al final de la página Tab sale a la barra del navegador, como en cualquier página: encerrarlo dejaría a quien usa solo teclado sin poder salir (WCAG 2.1.2).
6. **Esc en paneles compartidos.** Proyecto se cierra con Esc por la cadena común, suelta `projectPanelPin` y devuelve el foco a su botón. El buscador de Escena usa Esc solo si tiene texto; en vacío lo deja pasar intacto.

---

## Lote M. Avisos, contraste y textos parejos

Hallazgos G-11 a G-15, G-17, G-18, G-20, G-21 y G-24.

1. **Los avisos no tapan.** Ningún aviso queda encima de un diálogo abierto ni de los botones del panel activo; un aviso largo sale resumido con el detalle en Mensajes; a 1024 px no se parte palabra por palabra (G-11, G-12).
2. **La barra de booleanas no aparece sola** tras un asistente, un patrón o una división, y no tapa las pastillas del visor (G-13).
3. **Contraste.** Enlaces y avisos con 4,5:1 o más en los dos temas; un éxito nunca sale en rojo de error; las muestras de color llevan contorno (G-14).
4. **Números y fechas.** Un solo formato de fecha y hora, y todo número visible en la interfaz y en el historial con el formato del idioma. Los nombres de las piezas no se cambian (G-15).
5. **Deshacer a mano y avisos al día.** Todo aviso de resultado trae «Deshacer»; al deshacer, el aviso o el resultado del panel que quedó viejo se retira o se actualiza (G-17, G-18).
6. **Apagado con motivo.** Toda opción apagada dice por qué, con la misma regla del resto del menú (G-24).
7. **Un nombre por función** en menú, título, botón, paleta y guía, en minúscula de oración, para la lista de G-20; y los nombres de color de filamento correctos y sin fichas repetidas (G-21).

Tamaño estimado: 2 a 3 horas, 3 puntos.

**Tabla de nombres del criterio 7** (armada por la sesión del lote M el 22-dic, sin el autor; regla: gana el nombre del menú salvo que sea el que está mal; minúscula de oración; solo cambia el texto visible, nunca identificadores ni herramientas `kura_*`):

| Función | Nombre elegido (es) | Textos que se alinean |
| --- | --- | --- |
| Ahuecar | Ahuecar | botón «Aplicar ahuecado» → «Ahuecar» (el aviso ya dice «pulsa «Ahuecar»») |
| Imprimibilidad | Revisar si se puede imprimir | «Validar imprimibilidad» (inspector) y el aviso «Validación 3D: {score}/100» → «Revisión de impresión: {score}/100» |
| Proyectar | Proyectar texto o SVG en la superficie | inspector «Proyectar Texto/SVG en Superficie», título «Proyectar en superficie 3D»; botón «Proyectar sobre Modelo» → «Proyectar» |
| Molde | Generar molde | inspector «Generar Molde / Silicona», título «Molde, silicona y velas», botón «Generar Molde 3D» → «Generar molde» (silicona y velas pasan a la descripción) |
| Colgar en el muro | Colgar en el muro | el objeto creado «Ojo de cerradura {size} mm» → «Colgador de muro {size} mm» |
| Preajustes y holgura | Preajuste · Holgura de impresión | «Preset Métrico ISO» → «Preajuste métrico ISO»; «Holgura impresión 3D (mm)» → «Holgura de impresión (mm)»; el paso de la rosca con el mismo rango en panel e inspector (el que valida el comando) |
| Partes de la figura | Detectar estructuras | título «Detección de Estructuras» → «Detectar estructuras»; «Colorear estructuras (3MF)» → «Colorear estructuras»; «100 % Local» → «En tu equipo» |
| Pintura | Pintar caras | «pintar caras 3MF» → «pintar caras» |
| Importar | Importar | «Importar 3D» → «Importar»; formatos siempre «STL, 3MF, OBJ o PLY» (sin «OBJ/PLY»), y la barra de estado solo nombra lo que el selector acepta |
| Sumar o restar piezas | Piezas: sumar o restar | «Módulos (sumar o restar)…» y «Módulos: sumar o restar» chocan con Ajustes › Módulos → «Piezas: sumar o restar» (el panel suma o resta formas y modelos importados, no accesorios; ajustado por el dev-b del lote M) |
| Rótulos | Rótulos | «Alternar Modo Compacto» → «Mostrar u ocultar rótulos»; la ayuda no promete un ciclo Expandido → Compacto → Zen: Ctrl+Mayús+Enter es «Modo zen» |

Los otros cinco idiomas siguen la misma regla con su traducción. Las guías de `docs/guia/` que nombren lo viejo se actualizan en el lote 8 (capturas).

---

## Lote L. Motor, chico

1. **Cortador desde PNG transparente:** en Silueta y Cortador la transparencia cuenta como fondo; la estrella de prueba sale sin marco (G-07).
2. **Las piezas nuevas caen en un lugar libre** respecto de todas las piezas de la escena y quedan a la vista; las mitades de un molde quedan a un lado del original (G-19).
3. **La resta dice a qué afecta** antes de aplicarse («Restará Cilindro de Texto 3D») y avisa si alguna pieza está fuera de la vista (G-06).
4. **Detectar sub-partes no corre dos veces:** si el panel ya detectó al abrirse, el botón no repite el cálculo mientras la malla no cambie.
5. **Aviso antes de perder los parámetros,** el mismo que hoy usa Pintar, en toda operación que deja la pieza sin edición por parámetros (G-26).

Tamaño estimado: 2 a 3 horas, 3 puntos.

### Análisis de impacto (22-dic, antes de programar)

Causas medidas sobre `main` `8503ce78`:

1. **Cortador.** El motor ya toma lo transparente como fondo; el marco sale con `invert` encendido. El diálogo lo enciende solo al pasar por «Cilíndrica» y no lo apaga al salir, y con fondo transparente `detectForeground` invierte también el alfa. Se corrige en los dos lados: en Silueta y Cortador lo transparente nunca es figura, con o sin `invert`, y el encendido automático dura solo mientras se está en Cilíndrica. Litofanía y Relieve no cambian.
2. **Colocación.** Las cajas no se cruzan en ningún caso medido (texto y cilindro, cubo con texto y esfera, molde con vecinas): lo que se vio encimado son piezas a 5 mm miradas en perspectiva. Los defectos reales son dos: al pasar a Negativo una pieza recién creada, salta sobre su sólido y la cámara no la sigue (es lo que pasó en G-06), y las mitades del molde quedan a 5 mm del original. **Regla única:** cuentan todas las piezas visibles, también los negativos y las de otras placas; no cuentan las ocultas ni las referencias (como hoy).
3. **Resta.** El alcance ya se calcula en `resolveHoleScope` y `touchingHoleScope`; falta decirlo. El texto sale de `src/store/holeScopeLabel.ts`, compartido por el botón del visor, el inspector, Módulos y el resumen.
4. **Sub-partes.** `activeSegmentation` ya guarda la malla de origen (`segmentationMatchesMesh`); el botón no la consulta.
5. **Parámetros.** El aviso va en las acciones del store, no en cada botón: así vale igual en Clásico, Foco, paleta, menús y atajos sin editar los archivos de Foco. Los comandos y MCP no preguntan: ejecutan y devuelven un aviso `PARAMETERS_LOST`. Si la resta deja una pieza sin parámetros, la pregunta y el texto del criterio 3 van en el mismo cuadro.

Pruebas que pueden cambiar: los recorridos que preparan la escena por el store y aplican operaciones sobre primitivas (`enlazarStores` apaga la pregunta en esa preparación), las capturas de `e2e/docs/`, `ux7-negativo`, `ux3-edicion-resta`, `gen-ui-colocacion`, `gen-ui-molde`, `gen-ui-imagen-svg` y las pruebas de `imageShapes` con `invert`.

---

## Dudas para el autor

1. **Porcentaje.** Varias operaciones son un solo cálculo del motor y no pueden dar un porcentaje verdadero. El criterio J-3 muestra ahí fase, tiempo transcurrido y tiempo estimado. La alternativa es un porcentaje calculado por el tiempo estimado, que se ve mejor pero puede quedarse pegado en 99 %. **Decidido por el autor (21-dic):** «déjalo por ahora como está… si tenemos un tiempo, sería bueno colocarlo… siempre hay que poner que es un estimado y podría cambiar». Queda fase, transcurrido y estimado; el estimado dice que puede variar.
2. **Confirmar al cancelar.** El criterio J-4 cancela de inmediato, sin preguntar «¿seguro?», porque cancelar no pierde nada. Si el autor quería una confirmación previa, se agrega. **Decidido por el autor (21-dic):** «necesito que pregunte antes de cancelar… me interesa que haya una consulta para poder abortar acciones… Si no, por último, dejarlo como una opción dentro de la configuración, que los cancelar no pregunten y cancelen directamente». Cancelar pregunta, con un ajuste para cortar directo (criterio J-4).
3. **Selectores de archivo.** Abrir y Guardar como siguen usando el cuadro del sistema (criterio J-7); reemplazarlos no cabe antes del 24.
