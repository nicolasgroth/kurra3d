# Diseño: registro de módulos y Vista de corte

Estado: **aprobado por el autor el 30-nov-2026**, con las tres decisiones de la sección 9. Desarrolla las secciones 4 y 6 de `CARRILES_MODULOS_Y_DIVIDIR.md`. Carril funcional. No hay nada programado.

## 1. Lo que ya existe y condiciona el diseño

- **Ya hay una vista de sección.** Botón «Rayos X» en la barra de vista, tecla X y entrada en la paleta: un plano solo horizontal con un deslizador de altura, sin tapa (se ve el interior hueco). Vive en `sectionPlane` del store y se guarda en el proyecto. «Ver interior» de Ahuecar la usa (`previewSlice.ts`).
- **Ya existe una acción llamada «Módulos (sumar o restar)…»** en el menú Preparar. Es otra cosa y comparte nombre con «Ajustes › Módulos» (decisión 3: conviven hasta el carril de interfaz).
- Una funcionalidad se inscribe hoy en estas listas: `ACTION_GROUPS`, `ACTION_SHORTCUTS`, `PANEL_ACTIONS` y la regla de disponibilidad (`src/store/actionsCatalog.ts`); `actionRunners.ts`; `panelRegistry.tsx`; `commandNames.ts`; `COMMAND_ACCESS` y `TOOL_COMMANDS` (`commandPolicy.ts`); esquema en `src/core/bus/`; `HANDLERS` de `commandBus.ts`; `mcp-server/src/tools.ts`; y, si es de vista, a mano en `CommandPalette.tsx`, `ViewBar.tsx` y `keyboardShortcuts.ts`.

## 2. Manifiesto de un módulo

Datos puros, sin funciones ni componentes:

```ts
interface ModuleManifest {
  id: string;                    // 'kura.section-view' (forma autor.nombre de EXTENSIONES.md)
  name: TranslationKey;          // textos por i18n, 6 idiomas
  description: TranslationKey;
  version: string;               // semver, por paridad con las extensiones
  status: 'stable' | 'experimental';
  defaultEnabled: boolean;       // experimental ⇒ false
  requires?: readonly string[];  // módulos de los que depende
  contributes: {
    actions?:  { id: string; group: ActionGroupId; after?: string; label: TranslationKey;
                 shortcut?: { label: string; keys: string };
                 panel?: { title: TranslationKey; scope: 'object' | 'scene' }; engine?: boolean }[];
    commands?: { name: string; access: 'read' | 'write'; sceneWrite: boolean }[];
    mcpTools?: { name: `kura_${string}`; command: string }[];
    viewControls?: { id: string; label: TranslationKey; shortcut?: string; keywords: string }[];
  };
}
```

Dónde vive cada parte (la regla de dependencias no cambia):

| Parte | Ruta | Contenido |
|---|---|---|
| Manifiesto y registro | `src/core/modules/` (`moduleTypes.ts`, `registry.ts`, `<módulo>/manifest.ts`) | Solo datos y consultas puras: `moduleOfCommand`, `moduleOfTool`, `actionGroups(apagados)` |
| Esquemas de sus comandos | `src/core/bus/<módulo>Schema.ts` | Como hoy; se enlazan por nombre de comando |
| Estado y comportamiento | `src/store/modules/` | Qué módulos están apagados (preferencias), y por módulo: disponibilidad, qué hace cada acción y manejadores del bus |
| Panel, icono y capa del visor | `src/components/modules/` | Se enlazan por id; el panel contextual los busca ahí |
| Herramientas MCP | `mcp-server/src/modules/` | Esquema Zod y método sin interfaz por herramienta |

`ActionId` y `KuraCommandName` siguen siendo uniones exactas: se suman los ids que salen del registro, así no se pierde la comprobación en compilación. Una **prueba de paridad** falla si un manifiesto declara algo sin su enlace en alguna capa, o al revés. Agregar una funcionalidad pasa a ser: un manifiesto más un archivo por capa donde tenga comportamiento; no se edita ninguna lista compartida.

Respecto de `docs/EXTENSIONES.md`: mismos campos de identidad y la misma clave `contributes`. Diferencias: los textos van por clave i18n (no en línea) y se agregan `actions`, `mcpTools` y `viewControls`; al cerrar el lote 1 se anotan en ese documento. Una extensión de terceros agregará `entry`, `permissions` y aislamiento (EXT-01, fuera de alcance).

## 3. Quién lee el registro

| Lector | Hoy | Con el registro |
|---|---|---|
| Menú Acciones (`ActionGroupMenus.tsx`) | Recorre `ACTION_GROUPS` | Recorre `actionGroups(apagados)`: la lista base más las acciones de módulos activos, cada una en su grupo y posición (`after`) |
| Paleta (`actionPaletteItems.tsx`, `CommandPalette.tsx`) | Deriva del catálogo; las de vista están escritas a mano | Igual, más los `viewControls` de módulos activos |
| Panel contextual (`panelRegistry.tsx`) | Mapa fijo | Si la acción no está en el mapa, busca el panel del módulo |
| Barra de vista y atajos | Botón y tecla escritos a mano | Los `viewControls` de módulos activos |
| Bus (`commandBus.ts`) | `HANDLERS` fijo | Suma los manejadores de módulos; antes de ejecutar comprueba que el módulo dueño esté activo |
| Servidor MCP (`tools.ts`) | Una llamada a `registerTool` por herramienta | Registra las de cada módulo y las habilita o deshabilita; el SDK avisa solo el cambio de lista |

## 4. Módulo apagado

- No aparece en menú, paleta, barra de vista ni ayuda de atajos; su tecla no hace nada. Si su panel o su vista estaban activos, se cierran al apagarlo.
- Sus comandos responden `ok: false` con el código nuevo `module-disabled` (se agrega a `CommandErrorCode`) y un mensaje traducido que nombra el módulo.
- Su herramienta MCP no se lista; si un cliente la llama igual, recibe el mismo código.
- Los proyectos abren igual: un módulo no guarda nada propio en el `.kura`.
- Apagar un módulo apaga los que lo declaran en `requires`, con aviso.
- **Dónde se guarda:** preferencias (`localStorage`, clave `kura3d-modules`, por `preferencesStorage.ts`), solo las diferencias respecto de `defaultEnabled`. Nunca en el proyecto.
- **Servidor MCP (propuesta):** con la app conectada, la app envía por el puente la lista de apagados al conectar y en cada cambio. Sin la app, valen los `defaultEnabled` (estables activos, experimentales apagados) y una variable de entorno permite cambiarlo.
- Interfaz: una pestaña nueva en Ajustes con nombre, descripción, etiqueta «Experimental» e interruptor por módulo.

## 5. Migrar una funcionalidad existente: ejemplo con «Comprobar encaje»

Se eligió porque es acotada: una acción, un panel de escena, un comando de lectura y una herramienta. **Migración hecha el 2-dic-2026** (rama `refactor/modulo-comprobar-encaje`, módulo `kura.fit-check`), sin cambio de comportamiento encendido.

- Nuevo: `src/core/modules/fitCheck/manifest.ts` (acción `fitCheck` en el grupo `analyze`, `after: 'detect'`, misma clave de texto).
- Se le quita su línea a: `src/store/actionsCatalog.ts` (grupo, `PANEL_ACTIONS`, `SCENE_PANEL_ACTIONS`, regla de disponibilidad), `src/components/shell/actionRunners.ts`, `src/components/contextPanel/panelRegistry.tsx`, `src/core/commands/commandNames.ts`, `src/core/commands/commandPolicy.ts` y `mcp-server/src/tools.ts`.
- Pasan a ser los enlaces del módulo, casi sin cambios: `fitCheckCommands.ts` (movido de `src/store/` a `src/store/modules/fitCheck/`), `FitCheckPanel.tsx` y `mcp-server/src/fitCheckTools.ts` (estos dos quedaron en su lugar; ver punto 5).
- No se tocan: `src/engine/fitCheck/`, `fitCheckSlice.ts` ni los recorridos de la funcionalidad. Textos: solo se agrega la descripción del módulo (`modules.fitCheck.description`); el nombre reutiliza `fitCheck.ui.title`.
- Comprobación: mismos textos, mismo lugar en el menú y mismo nombre de comando, así que pasan sin editar `e2e/encaje-ui`, `qa20-encaje-pesado`, `qa20-ver-encaje`, `placas-armado`, `qa23-arrastrar-asistentes` y las pruebas `fitCheckBus`, `fitCheckPanel`, `checkFitTool`, `qa22PaletaSubmenu`, `fitCheckAfterFit`, `fitCheckText` y `security`. `qa22-ajustes` y el ayudante `e2e/acciones-helpers.ts` sí se editaron, solo en cómo leen la lista de acciones (punto 4).

Lo que resultó distinto de la receta (para la próxima migración):

1. **Tres listas más que no estaban en la receta:** el icono (`ICONS` de `ActionGroupMenus.tsx`, que no compila con una acción de módulo), el tooltip (`ACTION_TIP_KEY` de `actionLabels.ts`) y las palabras de búsqueda de la paleta (`EXTRA_KEYWORDS` de `actionPaletteItems.tsx`). El icono va a `actionIcons` del módulo; para los otros dos se agregaron campos genéricos a la acción del manifiesto: `tip` y `keywords`.
2. **Una capa del visor en el núcleo:** el resaltado del par (`FitCheckHighlight`) estaba fijo en `SceneContent.tsx`; pasó a `viewportLayer` del módulo, así se desmonta al apagarlo.
3. **Quien la ofrece desde otra funcionalidad:** el aviso «Ver encaje» tras «Ajustar a la impresora» (`offerFitCheck.ts`). Se agregaron `isModuleActionEnabled(acción)` (`store/modules/moduleStore.ts`) y una guarda genérica en `openActionPanel` y `runAction`: la acción de un módulo apagado no se abre y un aviso informativo dice por qué. Antes de migrar, busca quién llama a `openActionPanel('<acción>')` o al comando.
4. **Ayudantes de recorridos que leían la lista base:** `e2e/acciones-helpers.ts` y `e2e/qa22-ajustes.spec.ts` buscaban la acción en `ACTION_GROUPS`; ahora leen `actionGroupsFor(...)`, que suma las acciones de módulos. Sin ese cambio los recorridos de la funcionalidad no encuentran su acción, aunque el menú la muestre igual.
5. **Archivos que se quedaron donde estaban:** `mcp-server/src/fitCheckTools.ts` sigue en su lugar (la prueba `checkFitTool` lo importa por ruta) y solo devuelve sus herramientas registradas; `components/fitCheck/` tampoco se movió (lo usan sus pruebas). `fitCheckCommands.ts` sí pasó a `src/store/modules/fitCheck/` (solo lo importaba el bus). El esquema de `check_fit` sigue en ese archivo: no había `src/core/bus/fitCheckSchema.ts`.
6. **Pasos de más:** `moduleReaders.test.tsx` buscaba el texto «Activo» en toda la pestaña de Ajustes; con dos módulos se busca en la fila de cada uno. El módulo apagado también cancela una comprobación en curso y quita el resaltado (`onDisable`).
7. **Para la próxima migración** (observaciones de la evaluación de código, 86): llevar la herramienta MCP a `mcp-server/src/modules/` y los componentes a `src/components/modules/<módulo>/` actualizando las importaciones de las pruebas, en vez de dejarlos donde estaban; si el bus y el MCP validan la misma forma, crear `src/core/bus/<módulo>Schema.ts` y compartirlo; reutilizar los ayudantes de prueba de `sectionViewModule.test.ts` y `moduleTools.test.ts` en vez de copiarlos.

## 6. Vista de corte

Qué ve el usuario (decisión 2: reemplaza a «Rayos X» en el mismo botón y la misma tecla):

```
Barra de vista:  … [Cama] [Vista de corte ●] ├───●────┤ 32,5 mm

Visor                                Panel «Vista de corte»
      ░░░░ plano translúcido ░░░░    Orientación: (•) Horizontal  ( ) Vertical de frente
        ___________                               ( ) Vertical de lado  ( ) Inclinado
       /▒▒▒▒▒▒▒▒▒▒/|                 Posición     [ 32,5 ] mm  ├────●────┤
      /▒▒/    /▒▒/ |  ← sección      Inclinación  [ 30 ] °     ├──●──────┤
     /▒▒▒▒▒▒▒▒▒▒/  |    rellena      Giro         [ 45 ] °     ├────●────┤
     |          |  /    y con borde  [Invertir lado] [Centrar en la selección]
     |  pieza   | /                  [x] Rellenar la sección
     |__________|/                   Sección: 2 contornos · 144,0 mm² · cerrada
```

- El plano se mueve con «Posición» (a lo largo de su normal, de un extremo al otro de lo visible) y gira con «Inclinación» (0 a 90°) y «Giro» (0 a 359°). Valores en ejes del usuario. Sin manipulador 3D sobre el visor: eso es del carril de interfaz.
- La parte de un lado del plano no se dibuja; la sección se ve rellena, con borde y un color distinto del de la pieza. Los huecos interiores quedan vacíos.
- **No cambia la geometría:** no agrega pasos a deshacer y exportar con la vista activa da el mismo archivo.
- El recorte en sí (los planos de recorte de los materiales en `SceneContent.tsx` y `SceneMeshItem.tsx`) queda en el núcleo, porque «Ver interior» de Ahuecar lo necesita aunque el módulo esté apagado. El módulo aporta controles, tapa, comandos y herramientas.
- La orientación, los ángulos y la tapa son estado de la sesión y no se guardan. `sectionPlane` sigue en el proyecto como hoy (activo y altura): así no cambia el formato `.kura` ni sus cerca de 20 pruebas.
- Aporta al bus y al MCP: `set_section_view` (cambia la vista; exige la app conectada) y `measure_section` (lectura; por pieza: área, perímetro, contornos y si la sección cierra; funciona sin la app).

Dos caminos para dibujar la tapa:

| | A. En la tarjeta gráfica (búfer de plantilla) | **B. Contorno calculado (recomendado)** |
|---|---|---|
| Cómo | Cada pieza se dibuja dos veces más para contar caras y un plano se pinta donde la cuenta no cierra | Se cruza cada triángulo con el plano, los segmentos se encadenan en contornos y se rellenan |
| Costo de desarrollo | Cerca de 1 punto; solo componentes del visor | 2 a 3 puntos; función pura en `src/engine/section/` más una capa en el visor |
| Costo al usar | Cada pieza se dibuja 3 veces mientras la vista está activa; la tapa sigue al plano al instante | El recorte sigue al deslizador; la tapa se recalcula al soltar (lineal en triángulos; `three-mesh-bvh` ya es dependencia si hace falta acelerar) |
| Malla abierta o piezas solapadas | Mancha que cubre todo el plano, sin aviso | Detecta el contorno abierto y avisa; cada pieza se rellena por separado |
| Cómo se prueba | Solo comparando píxeles en navegador | Pruebas de geometría con números (área, contornos), lo que pide el carril funcional |
| Sirve al MCP y sin la app | No | Sí |
| Riesgo | Hay que activar el búfer de plantilla del visor (three 0.187 lo trae apagado) y ordenar el dibujado con piezas translúcidas y huecos | Más código; en modelos de millones de triángulos la tapa llega con retraso |

Elegido B (decisión 1): es el único que se puede medir con números y que entrega datos al MCP, y no falla en silencio con mallas abiertas, que son justo las que el usuario quiere inspeccionar.

## 7. Lotes

Cada lote por su rama, uno a la vez. Ninguno lleva guía ni capturas (el tablero anota «guía pendiente»).

### Lote 1: registro mínimo, con «Rayos X» como primer módulo (sin cambiar lo que hace)

`dev-motor`, 40 min (tope 75), **3 puntos**; `eval-codigo` porque cambia arquitectura, **1 punto**. Rutas: `src/core/modules/`, `src/store/modules/`, `src/components/modules/`, `src/components/settings/`, `mcp-server/src/modules/`, y los lectores de la sección 3.

Criterios de aceptación:

1. Con el módulo activo (por defecto), menú Acciones, paleta, barra de vista y tecla X muestran y hacen lo mismo que hoy, con los mismos textos y el mismo orden.
2. Ajustes tiene la pestaña nueva con el módulo: nombre, descripción, estado e interruptor.
3. Al apagarlo desaparecen su botón y su entrada de la paleta, la tecla X no hace nada y, si la vista estaba activa, se apaga.
4. Apagado, `set_section_view` responde `ok: false` con `errorCode: 'module-disabled'` y un mensaje que nombra el módulo; los demás comandos siguen respondiendo.
5. Apagado, `kura_set_section_view` no está en la lista de herramientas y llamarla da `module-disabled`; al encenderlo vuelve a la lista sin reiniciar el servidor.
6. El estado sobrevive a recargar la página, no aparece en el `.kura`, y abrir un proyecto con el módulo apagado no falla ni cambia el interruptor.
7. «Ver interior» de Ahuecar funciona con el módulo apagado.
8. La prueba de paridad falla si un manifiesto declara un comando, herramienta, acción o panel sin su enlace, o al revés.
9. `dependencyRules.test.ts` pasa con una regla nueva: los manifiestos de `src/core/modules/**` no importan el motor ni la escena (los lee `core/commands`, que es contrato puro), además de la regla general de `src/core`.
10. Sin la app conectada, el servidor MCP deja activos los módulos estables y apagados los experimentales.

### Lote 2: Vista de corte (orientación, tapa y medición)

`dev-motor`, 40 min (tope 75), **3 puntos**; `eval-funcional` contra esta lista, **1 punto**. Rutas: `src/engine/section/` (nuevo), `src/core/modules/sectionView/`, `src/core/bus/sectionViewSchema.ts`, `src/store/modules/`, `src/components/modules/sectionView/`, `src/components/viewport/` (capa de la tapa, `SectionPlaneIndicator.tsx`), `mcp-server/src/modules/`.

Criterios de aceptación:

1. Cuatro orientaciones: horizontal, vertical de frente, vertical de lado e inclinado. En cada una se oculta el lado correcto y «Invertir lado» muestra la otra mitad.
2. «Posición» recorre todo lo visible a lo largo de la normal, con deslizador y campo en mm, en ejes del usuario y con coma decimal.
3. Inclinado con inclinación 0° da la misma sección que horizontal, y con 90° la misma que vertical (diferencia de área menor que 0,01 mm²).
4. La sección se ve rellena, con borde y color distinto del de la pieza; en una pieza ahuecada el hueco queda vacío.
5. Números: cubo de 20 mm por la mitad, 400 mm² y 1 contorno; el mismo cubo ahuecado con pared de 2 mm, 144 mm² y 2 contornos; esfera de radio 10 por el centro, 314,16 mm² ± 1 %; cilindro de radio 10 y altura 40 con el plano a 45° por su centro, 444,29 mm² ± 1 %.
6. Malla abierta: esa pieza no se rellena, se dibuja su contorno y el panel avisa que la sección no cierra.
7. Varias piezas visibles: se cortan todas y cada una informa su sección.
8. No cambia la geometría: tras activar, mover, inclinar y apagar, `get_scene_state` es idéntico, no hay pasos nuevos en deshacer y el STL exportado con la vista activa es igual al exportado sin ella.
9. Con el modelo de 2,4 millones de triángulos, el recorte sigue al deslizador y la tapa aparece en menos de 2 s tras soltar (prueba en `npm run test:perf`; el dev confirma el umbral en su primer commit y avisa antes de evaluar si no se sostiene).
10. `kura_measure_section` devuelve los números del criterio 5 con y sin la app; `kura_set_section_view` cambia la vista con la app conectada y sin ella responde un error claro.
11. Apagar el módulo cumple los criterios 3 a 5 del lote 1 para los dos comandos y las dos herramientas.
12. Textos en los 6 idiomas y panel básico usable a 1024 px.

Total estimado: **8 puntos** (6 de desarrollo y 2 de evaluación).

Fuera de alcance: migrar funcionalidades existentes, apagar por defecto «cortes a mano» (va con Dividir como módulo), manipulador 3D del plano, cortar solo la selección, y el cargador de extensiones.

## 8. Pruebas y recorridos que toca (regla 10)

- **Tecla X y sección actual:** `e2e/qa25g-repartir-atajos.spec.ts:216` (único recorrido que la usa), `src/store/__tests__/keyboardShortcuts.test.ts`.
- **Paleta y catálogo de acciones:** `CommandPalette.test.tsx`, `CommandPaletteBedActions.test.tsx`, `qa22PaletaSubmenu.test.tsx`, `contextPanel.test.tsx`, `ObjectContextMenu.test.tsx`, `FloatingActionBar.test.tsx`, `actionLabels.test.ts`, `src/i18n/panelTitles.test.ts`.
- **Ajustes:** `e2e/qa22-ajustes.spec.ts` (pestañas; la línea 771 busca «Módulos» en la paleta y espera «Módulos (sumar o restar)…»: se rompe si la paleta gana otra entrada con ese nombre).
- **Bus y MCP:** `commandBus.test.ts` (códigos de error), `mcp-server/src/__tests__/security.test.ts:213` (herramientas igual a `TOOL_COMMANDS`), `mcp.test.ts`, `toolRangeParity.test.ts:98` y `mcpThreadsExport3mf.test.ts:195` (conteos de herramientas).
- **Arquitectura y textos:** `src/__tests__/dependencyRules.test.ts`, `src/i18n/translations.test.ts`.
- **Proyecto:** las cerca de 20 pruebas con `sectionPlane` en `src/project/` no se tocan, porque el formato no cambia; deben pasar sin editar.
- **Documentos:** `docs/ARCHITECTURE.md` (sección «Agregar un módulo»), `docs/EXTENSIONES.md`, `docs/MCP.md` (generado), `README.md`, `docs/FUNCIONALIDADES.md`, `docs/TABLERO.md`, `CHANGELOG.md`. `docs/guia/primeros-pasos.md` nombra «Rayos X»: si el botón cambia de nombre (decisión 2), esa guía y su captura se actualizan en el mismo lote.

## 9. Decisiones del autor

Tomadas el 30-nov-2026; en cada una el autor eligió la opción recomendada.

1. **Tapa del corte: contorno calculado (B).** Descartado: dibujarla en la tarjeta gráfica (A), que costaba cerca de 1 punto menos pero solo se prueba comparando píxeles y falla sin aviso con mallas abiertas.
2. **«Rayos X»: Vista de corte la reemplaza** en el mismo botón y la tecla X, con el nombre nuevo. Cuesta actualizar una guía y su captura. Descartado: que convivan como dos entradas casi iguales.
3. **Nombre en Ajustes: pestaña «Módulos»** ahora; la acción vieja «Módulos (sumar o restar)…» se renombra cuando se abra el carril de interfaz, y mientras tanto conviven los dos usos en lugares distintos. Descartado: renombrar la acción ya (cambia un menú de algo no migrado, 6 idiomas y `qa22-ajustes`) y llamar «Funciones» a la pestaña.

Queda como propuesta del orquestador, sin revisar por el autor: el estado de los módulos en el servidor MCP sin la app conectada (sección 4) y el umbral de 2 s del criterio 9 del lote 2, que no está medido.
