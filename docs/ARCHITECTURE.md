# Arquitectura de Kurra Studio

Guía breve de capas y dependencias. La prueba `src/__tests__/dependencyRules.test.ts` hace cumplir la regla de dependencias.

## Capas

| Capa | Ruta | Responsabilidad |
|---|---|---|
| Motor | `src/engine/` | Geometría pura sobre Manifold WASM: primitivas, CSG, corte, ahuecado, moldes, roscas, análisis, formatos de archivo. Errores (`engineErrors.ts`) y límites (`primitiveLimits.ts`, `operationLimits.ts`) propios del motor. Texto 3D en `src/engine/text/`: fuente real (Roboto Bold, OFL) leída con opentype.js y cargada en diferido; `fontRegistry.ts` es el punto de extensión para más fuentes, `textOutlines.ts` maqueta y aplana contornos, `textCrossSection.ts` los pasa a Manifold (lo comparten la primitiva y la proyección). |
| Escena | `src/core/scene/` | Modelo de escena sin interfaz: construir objetos (`sceneObjects.ts`, con `ObjectBuildPolicy` para app y headless), reglas de bloqueo, vigencia y selección de objetivos (`sceneRules.ts`), nombres de resultados (`resultNames.ts`), resumen serializable (`sceneSummary.ts`). |
| Operaciones | `src/core/operations/` | Una función pura por operación: recibe objetos y opciones, llama al motor y devuelve un `SceneChange` (agregar, quitar, parchar + avisos). Sin `set`, sin toasts, sin i18n salvo claves. |
| Comandos | `src/core/commands/` | Contrato del Command Bus compartido por app y servidor MCP: nombres de comando y política lectura/escritura (`commandPolicy.ts`). |
| Store | `src/store/` | Zustand. `useKuraStore.ts` solo compone slices de `src/store/slices/` (documento, historial, selección/transformación, interfaz/preferencias, IA/MCP, importación/exportación, creación, geometría, piezas). `storeContext.ts` da a los slices historial, bloqueo, puerta exclusiva, avisos y el puente a `core/operations`. `commandBus.ts` traduce comandos a acciones. |
| Componentes | `src/components/` | React y react-three-fiber. Solo leen y llaman al store. |
| Servidor MCP | `mcp-server/` | stdio + puente WebSocket. En modo headless (`headlessEngine.ts`) usa las mismas funciones de `src/core/operations` con `HEADLESS_BUILD_POLICY` y sus nombres fijos (`headlessNaming.ts`). |
| Escritorio | `src-tauri/` | Rust/Tauri: archivos nativos, llavero, proxy IA. Habla con la web por comandos Tauri, no importa TypeScript. |

## Ejes: interno y del usuario

Hay dos sistemas y **una sola capa** que convierte entre ellos: `src/core/scene/displayAxes.ts`.

| | X | Y | Z |
|---|---|---|---|
| **Interno** (three.js, motor, `.kura`, geometría guardada) | derecha | arriba | hacia el frente |
| **Usuario** (interfaz, chat, Command Bus, herramientas de IA, MCP en puente) | derecha | hacia el fondo | arriba (altura) |

- Posición: usuario `(X, Y, Z)` = interno `(x, −z, y)`. Tamaños y escalas permutan Y↔Z sin signo. Cajas: `toUserBox`/`fromUserBox`.
- Rotación: Euler XYZ en ambos lados; se convierte conjugando la matriz (`R_u = C·R_i·Cᵀ`), así que "girar en Z" del usuario es girar alrededor de la vertical. Ida y vuelta probada en `displayAxes.test.ts`.
- Direcciones y caras: `'+z'` del usuario es arriba (cara superior), `'-y'` es el frente. Los selectores guardan el valor interno y muestran el rótulo del usuario.
- **Contrato externo:** el Command Bus recibe y devuelve coordenadas en ejes del usuario; convierte en el borde (`src/store/commandAxes.ts`) y el núcleo sigue igual. Los modos de alineación del bus (`minZ` = abajo, `minY` = frente) también son del usuario. El chat local trabaja sobre el bus, por eso "sube 10 mm en Z" se interpreta tal cual.
- La interfaz guarda en el estado los valores internos; los componentes solo convierten para mostrar y al recibir lo que escribe el usuario. No escribas `position[1]` como "altura" en un rótulo: pasa por `displayAxes`.
- Importar/exportar STL y 3MF (Z arriba) ya convierte a Y arriba en `src/engine/io/`; no cambia.
- Códigos de pieza al dividir: letra = columna en X, número = nivel en altura (Z del usuario), minúscula = fila en profundidad (Y del usuario). Los planos se rotulan `X1`, `Y2`, `Z1` con el eje del usuario (Z = horizontal).

## Regla de dependencias

Una capa solo importa de las que están a su derecha:

```
components → store → core/operations → core/scene → engine
                  ↘ core/commands      ↘ types, i18n (solo claves)
mcp-server → core/*, engine, types, i18n
```

- `src/core/**` y `src/engine/**` no importan `src/store`, `src/components`, `react`, `zustand` ni `@react-three/*`.
- `src/core/**` tampoco importa `src/utils` ni `src/ai` (utilidades de interfaz). Lo que dependa del idioma activo entra como función (ver `createKeyedNaming`).
- `src/core/commands` no importa el motor ni la escena: es un contrato puro.
- Nada en `src/` importa de `mcp-server/`. El servidor importa de `src/`, nunca al revés.
- Las diferencias entre app y headless (estadísticas locales o de mundo, posición por defecto, nombres) se expresan con `ObjectBuildPolicy` y `ResultNaming`, no con copias de la lógica.

## Agregar una operación nueva

1. **Motor** (si hace falta geometría nueva): función en `src/engine/` que reciba `SceneObject`/`MeshData` y devuelva malla(s) y posición. Errores con `EngineError` y un código de `engineErrors.ts`; límites en `operationLimits.ts`. Pruebas en `src/engine/__tests__/` (manifold, volumen y dimensiones).
2. **Operación pura**: función en el archivo de `src/core/operations/` que corresponda (`csg`, `mesh`, `part` o `creation`; uno nuevo si no encaja y el archivo pasaría de ~400 líneas). Firma `(ctx: OperationContext, obj, options) → SceneChange` (o `{ result, change }`). Usa `buildWith` para objetos nuevos, `meshPatch` para reemplazar mallas y `ctx.naming` para nombres (agrega el método a `ResultNaming` e impleméntalo en `createKeyedNaming` y en `mcp-server/src/headlessNaming.ts`). Prueba en `src/core/__tests__/`.
3. **Store**: acción en el slice que corresponda de `src/store/slices/`, declarada en `KuraStoreState` (`src/store/storeTypes.ts`). Patrón: validar bloqueo (`editable`, `rejectWhileLocked`) → `runExclusive(nombre, valorSiFalla, async () => { … })` → operación → `assertCurrent(entradas)` → `commitChange(change, { select, spawned })` → toast con clave i18n (6 idiomas) → `reportEngineWarnings(change.warnings)`.
4. **Command Bus**: nombre en `src/core/commands/commandNames.ts`, acceso en `COMMAND_ACCESS` (y `TOOL_COMMANDS` si hay herramienta MCP), esquema en `src/store/commandSchemas.ts` y manejador en `src/store/commandBus.ts`.
5. **Servidor MCP**: herramienta en `mcp-server/src/tools.ts` con esquema Zod; en headless, método en `headlessEngine.ts` que llame a la misma operación de `src/core/operations` y aplique el cambio con `apply`.
6. Corre `npx tsc -b`, `npx vitest run`, `npm --prefix mcp-server run build` y `npm --prefix mcp-server run test`.

## Agregar un módulo

Desde el 30-nov-2026 toda funcionalidad nueva nace como **módulo**: se puede apagar desde Ajustes › Módulos. Un módulo es un manifiesto de datos puros más un archivo por capa donde tenga comportamiento. El menú «Acciones», la paleta, la barra de vista, las teclas y su ayuda, el Command Bus, la política de acceso y el servidor MCP recorren el registro, así que no se les agrega una línea a mano. Diseño y motivos en `docs/diseno/REGISTRO_DE_MODULOS.md`. El primer módulo es la Vista de corte (`kura.section-view`, que reemplazó a «Rayos X» en el mismo botón y la tecla X); úsalo de ejemplo: manifiesto, esquema, comportamiento y estado de sesión en `store/modules/sectionView/`, cálculo puro en `engine/section/`, control, panel y capa del visor en `components/modules/sectionView/` y dos herramientas MCP. Para una acción del menú «Acciones» con panel de escena, el ejemplo es Comprobar encaje (`kura.fit-check`, migrado el 2-dic-2026).

**Todavía a mano** (pendiente del registro, 30-nov): una tecla de módulo debe sumarse a `SINGLE_KEY_SHORTCUTS` (`src/store/singleKeyShortcuts.ts`) para que reciba `preventDefault`; la ayuda emergente de un control de vista vive en `CONTROL_HELP` (`src/components/shell/controlHelp.ts`); y si el núcleo gana una tecla sola, hay que sumarla a `CORE_SINGLE_KEYS` (`keyboardShortcuts.ts`) para que la paridad detecte un choque con un módulo.

1. **Manifiesto** en `src/core/modules/<módulo>/manifest.ts`, como `as const satisfies ModuleManifest` (`moduleTypes.ts`), y su entrada en `MODULES` de `src/core/modules/registry.ts`. Lleva id `autor.nombre`, nombre y descripción por clave i18n (6 idiomas), `version`, `status` (`experimental` ⇒ `defaultEnabled: false`), `requires` y `contributes`: `actions` (grupo y posición `after` en el menú, panel, `tip` para el tooltip, `keywords` para la búsqueda en la paleta y `shortcut` con su tecla, solo `Shift+<letra>` fuera de `CORE_SHIFT_KEYS`: el teclado la resuelve desde el manifiesto y `helpLabel` la lista en la ayuda de atajos), `commands` (acceso y `sceneWrite`), `mcpTools`, `viewControls` (rótulo, tecla y texto de ayuda), `splitForms` (formas del selector de Dividir: `{ id, label, order }`) y `commandOptions` (compuerta por parámetro: `{ command, option, value? }`; con el módulo apagado, ese parámetro de ese comando responde `module-disabled` nombrándolo, en el bus y en la compuerta del servidor MCP). Solo datos: no importa el motor, la escena ni nada de interfaz (`dependencyRules.test.ts`). `KuraCommandName` y `ActionId` suman los ids del registro y siguen siendo uniones exactas.
2. **Esquemas** de sus comandos en `src/core/bus/<módulo>Schema.ts`, enlazados por nombre de comando.
3. **Comportamiento** en `src/store/modules/<módulo>/` (`ModuleBehavior`): disponibilidad y ejecutor de cada acción, qué hace cada control de vista, manejador de cada comando y qué se cierra al apagarlo. Un parámetro que el módulo cierra (`commandOptions`) lo sigue leyendo el comando como siempre; su enlace en la app es la prueba `store/modules/__tests__/commandOptionReads.ts`, que pasa el parámetro por el lector real del comando y exige que cambie el pedido. Se enlaza en `MODULE_BEHAVIORS` y `MODULE_HANDLERS` (`src/store/modules/moduleBehaviors.ts`); un comando sin manejador no compila.
4. **Interfaz** en `src/components/modules/<módulo>/`: control de la barra de vista, panel e iconos, enlazados por id en `MODULE_COMPONENTS` (`src/components/modules/moduleComponents.tsx`), con la vista de cada forma de dividir (`splitForms`: `compute` dice cómo se calcula, una estrategia del planificador de `SPLIT_PLANNER_STRATEGIES` que se elige en «Cómo cortar» o el editor de cortes a mano que se elige en su grupo; más ayuda y resumen). El panel arma las formas una vez y se las pasa al selector; calcula con el `compute` de la forma elegida y, si su módulo se apaga, la elegida pasa a ser la primera del selector; una forma sin vista no se ofrece. Si el módulo dibuja algo en la escena 3D, su `viewportLayer` se monta dentro del Canvas mientras está activo (`ModuleViewportLayers.tsx`; la tapa de la Vista de corte).
5. **Herramientas MCP** en `mcp-server/src/modules/<módulo>Tools.ts` (esquema Zod y llamada al bus o al motor sin interfaz), enlazadas en `MODULE_TOOL_REGISTRARS` (`mcp-server/src/modules/index.ts`).
6. **Paridad:** `moduleParity.test.ts` (app) y `moduleTools.test.ts` (servidor) fallan si el manifiesto declara un comando, herramienta, acción, icono, panel, control de vista, forma de dividir o compuerta por parámetro sin su enlace, o al revés, y si su tecla (suelta en un control de vista, `Shift+<letra>` en una acción) no tiene esa forma o choca con un atajo del núcleo o de otro módulo; una vista de forma sin `compute` también la rechaza; `commandOptionReads.test.ts` comprueba que el comando de la app lea cada compuerta y `splitModuleTools.test.ts`, que exista en el esquema de la herramienta de su comando.

Dividir es el módulo `kura.split` (acción, Shift+C, panel, `split_for_bed`; con el módulo apagado, `fit_to_bed`, en la app y en el servidor MCP sin la app, devuelve su alternativa «Dividir» no disponible con el motivo `moduleDisabled`); sus formas experimentales «Cortes a mano» (`kura.split-manual`), «Por las partes de la figura» (`kura.split-natural`) y «Dividir por zonas» (`kura.split-zones`) lo requieren. Los recorridos e2e de una forma experimental corren con su módulo encendido desde la configuración de Playwright (`EXPERIMENTAL_SPECS` y `e2e/modulesStorageState.ts`), sin tocar el spec.

Comportamiento de un módulo apagado:

- No aparece en menú, paleta, barra de vista ni ayuda de atajos; su tecla no hace nada; si su panel o su vista estaban activos, se cierran.
- Quien ofrece una acción de módulo desde otra funcionalidad (un aviso, un acceso del inspector) pregunta antes `isModuleActionEnabled(acción)` (`src/store/modules/moduleStore.ts`). Si un acceso quedó a la vista de antes de apagarlo, `openActionPanel` y `runAction` (`actionRunners.ts`) no abren la acción y avisan que el módulo está apagado.
- Sus comandos responden `ok: false` con `errorCode: 'module-disabled'` y un mensaje que nombra el módulo (`src/core/bus/moduleErrors.ts`).
- Su herramienta MCP sale de la lista (el servidor avisa `list_changed`) y, si un cliente la llama igual, la compuerta del transporte (`mcp-server/src/modules/moduleGateTransport.ts`) responde `module-disabled` sin pasar por el SDK.
- Apagar un módulo apaga los que lo declaran en `requires`; Ajustes muestra cuál los bloquea.
- **Dónde se guarda:** preferencias (`localStorage`, clave `kura3d-modules`, solo las diferencias respecto de `defaultEnabled`), sincronizadas entre pestañas. Nunca en el `.kura`: los proyectos abren igual con cualquier combinación.
- **Servidor MCP:** con la app conectada, la app envía por el puente la lista de apagados al conectar y en cada cambio. Sin la app valen los `defaultEnabled` (estables activos, experimentales apagados), y la variable `KURA_MODULES` los cambia (`kura.section-view=off,otro.id=on`).

Para migrar una funcionalidad que ya existe, sigue la receta de la sección 5 del diseño («Comprobar encaje», ya migrado): se le quita su línea a cada lista compartida y sus archivos pasan a ser los enlaces del módulo, sin cambiar textos, lugar en el menú ni nombre de comando. Esa sección lista lo que la receta no decía (icono, tooltip y palabras de la paleta, capa del visor, quien la ofrece y los ayudantes de los recorridos).

## Dividir para imprimir: uniones, marcas y arreglos

Código en `src/engine/split/`. Reglas que la interfaz y el MCP deben respetar:

- **Corte liso para pegar.** Una isla de la cara de unión más delgada que `minWallForConnectorMm` (8 mm) no lleva conector: queda lisa para pegar, sin deformar. Cada unión informa `islands: [{ kind, areaMm2, minWidthMm }]` (`kind` = `connector`, `lap` o `glue`); si en una misma cara unas islas llevan conector o solape y otras no, se avisa `SPLIT_JOINT_PARTIAL_GLUE` (`glued` de `total`, pared más delgada en `width`).
- **Malla que no cierra.** Si tras la limpieza (`closeSplitMesh`) una pieza no cierra, sus uniones pasan a pegar (sin conector ni solape, `SPLIT_JOINT_MESH_OPEN`) y se rehacen las piezas (`splitFinish.ts`); si aún queda abierta, `SPLIT_PART_NOT_CLOSED`. Nunca se entrega una pieza abierta sin aviso.
- **Marca de pareja siempre.** Orden: texto en la cara de unión → texto por fuera junto al borde → marca mínima de puntos por fuera (`labelPlacement: 'dots'`, aviso `SPLIT_LABEL_DOTS`). Se omite (`SPLIT_LABEL_SKIPPED`) solo si ni los puntos caben o si se pidió `labelPlacement: 'joint'`.
- **Cómo se lee la marca de puntos** (`splitDotCode.ts`): una columna que parte en el borde de la unión y se aleja de él. Cada dígito decimal es un grupo: d puntos seguidos para 1–9 y una raya corta para el 0; entre grupos queda un hueco mayor. "1" = •, "12" = • ••, "30" = ••• —. Ambas piezas llevan el mismo código, cada una leyendo desde su borde. Punto de 1 mm, paso 1,6 mm, hueco entre grupos 2,6 mm, raya de 0,8 × 2,2 mm.
- **Firmeza activa.** Si el conector queda bajo el radio recomendado (`recommendedConnectorRadius`), se agranda o se agrega uno y se avisa `SPLIT_CONNECTOR_REINFORCED` (pedido `requested`×`requestedCount`, aplicado `size`×`count`). Tope (`reinforcementCap`): el radio no pasa de max(pedido, min(`maxRecommendedRadiusMm`, `maxReinforceWidthFraction` · ancho de la isla más ancha)); con 0,25 un tubo de pared 12 no pasa de 3 mm. Además debe caber con la pared mínima (lo verifica `layoutForCut`).
- **Cambio de tipo por armado.** El arreglo automático solo pega uniones o cambia a tipos que no alteran la superficie exterior (cola de milano → espiga). La cola de milano que entra deslizando necesita una ranura pasante que abre la pieza: queda en `assembly.suggestions` (`change-type:dovetail`) y solo se aplica con `assemblyAllowSurfaceChange: true` (`allowSurfaceChange` en `validateAssembly`).
- **Nombres de tarugos.** La app usa el separador decimal del idioma (`localeShortMm`: "Tarugo Ø8×11,6 ×6"); el modo sin interfaz, punto (`shortMm`).
