<!--
 * @file docs/FOCO_08.md
 * @description Foco 08 · Inspector según la selección
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
-->
# Foco 08 · Inspector según la selección

**17 de diciembre de 2026** · Rama local `codex/foco-08` · [Foco 07](FOCO_07.md) · [Plan de cierre](PLAN_CIERRE_24_DIC.md)

La terminación visual y el cierre de los servidores antiguos se registran en [Foco 09](FOCO_09.md).

## Qué probar

En [la vista previa del puerto 5193](http://127.0.0.1:5193/?foco=1), importar `NeroBlackClover_SeparatePlate.3mf`. Se reproduce el caso de la captura del usuario con 11 piezas y 271 652 triángulos. Al cierre de este lote se conservó temporalmente el puerto 5290. Foco 09 lo cerró por indicación de Nicolás.

| Contexto en Foco de escritorio | Qué se muestra | Comprobación |
| --- | --- | --- |
| Placas, con modelo y sin selección | Una ficha de la cama activa con nombre, impresora o cama propia, dimensiones, cantidad y advertencia si corresponde | Al pulsar la ficha inferior se deseleccionan las piezas. Al principio hay 11 en la cama, fuera de volumen. |
| Una pieza | Nombre, atajos y filamentos de esa pieza en la vista rápida | En el árbol, el grupo de una pieza «Placa 2» da la pieza roja. |
| Varias piezas | Cantidad, nombre de grupo si corresponde y colores de la selección. Las herramientas aparecen plegadas | «Placa 1» en el árbol es un **grupo** de siete piezas negras. La ficha inferior representa la **cama**. |
| Herramienta elegida | Una sola sección abierta. Las operaciones booleanas y la alineación también se abren con dos iconos sobre el modelo | Abrir una sección conserva el historial. Para ejecutar hay que elegir una acción. M, R y S muestran el control de grupo correspondiente. |
| Conversión explícita a placas | Las fichas inferiores cambian la información de la cama activa | La muestra quedó distribuida en 7, 1 y 3 piezas. La conversión se hizo solo en una sesión de prueba. |

Los ajustes del proyecto siguen disponibles desde Proyecto. La consulta de la cama respeta las herramientas activas. La escena inicial vacía mantiene la bienvenida. Clásico sigue siendo el diseño inicial y conserva sus tarjetas. El modo Zen y las hojas de ventanas de 900 px o menos conservan la presentación común.

## Alcance y responsables

Partimos del cierre `b603ce82` de Foco 07. Incorporamos a esta rama los cambios de main hasta `e7791b83`, incluidos Reparar, la regla para el largo de roscas y el diseño aprobado de Importar sin pausa. Las pruebas de este lote cubren la presentación. El perfil de cargas grandes de [Foco 07](FOCO_07.md) sigue pendiente de repetición cuando llegue la implementación de importación.

| Lote | Responsable y archivos | Estado |
| --- | --- | --- |
| F08-01 | Desarrollo de placa. `src/components/foco/FocoPlateSummary.tsx`, estilos, pruebas de ficha y `e2e/foco-inspector.spec.ts` | Hecho. Reutiliza las dimensiones, el origen y la validación del visor. |
| F08-02 | Integración. `foco/useFocoWorkspace.ts`, `foco/FocoDock.tsx`, `foco/FocoSelectionSection.tsx`, `foco/focoSelection.css`, `src/store/focoLayout.ts` y `src/i18n/locales/foco.ts` | Hecho. Estado de interfaz temporal, secciones exclusivas y textos en los seis idiomas. |
| F08-03 | Archivos comunes bajo `src/components`. `contextPanel/{ContextPanel,ProjectSummary,ToolPanel}.tsx`, `inspector/{InspectorMulti,GroupTransformCard,FilamentLegendCard}.tsx` | Hecho. Elegir la ficha correcta, filtrar filamentos y reutilizar las acciones de Clásico. |
| F08-04 | `plates/PlateStrip.tsx`, `viewport/FloatingActionBar.tsx`, `viewport/floatingBarActions.ts` | Hecho. Poder consultar una cama única y abrir controles de varias piezas desde el visor. |
| F08-05 | QA independiente del cambio, pruebas de `foco/selectionContext.test.tsx` y revisión posterior | Corregido. Se libera la ficha de Proyecto al cambiar el contexto, las pestañas del grupo conservan el borrador individual y Escape vuelve al botón Más actual. El aviso «Ver detalles» abre Uniones aunque esté plegada. |

El cambio de orden de una misma selección conserva la sección al invertir la base de una resta. Cambiar sus miembros la pliega. El lote no cambia el motor, el proyecto, el formato, MCP, CommandPalette ni storeTypes. La diferencia acumulada de tres líneas de storeTypes frente a main proviene de lotes anteriores. La versión 8 de notas se mantiene aparte.

## Verificación

- `node scripts/comprobar-foco.mjs interfaz` pasó tipos y 280 pruebas de 23 archivos. Incluye seis casos de ficha y contexto. Tras aislar el desmontaje de las pruebas, se repitieron esos seis sin avisos de React.
- Vitest pasó 89 pruebas de nueve archivos comunes en `src/components/__tests__`. Se incluyeron contextPanel, FloatingActionBar, plateStripArrange, toolPanelBack, toolPanelEscapeFocus, operationPanelFocus, plateBedPickerFocus, plateRenameTaken y SplitJointFirmnessInspector.
- Con `KURA_URL=http://127.0.0.1:5193/?foco=1`, Playwright pasó `e2e/foco-inspector.spec.ts` y `e2e/foco-espejar.spec.ts` en Chromium, un trabajador. Se comprobó el paso por Clásico, los colores, la exclusividad de los controles, Deshacer y el espejo por eje.
- Chrome aislado, muestra 3MF original leída sin modificar. Se verificaron los estados de la tabla y M/R/S a 1186 × 900. A 1024 × 768 se probaron las tres secciones y la placa en español, inglés, alemán, francés, hindi y chino, sin desbordamiento de contenido. El asa lateral compartida amplía su zona táctil con un pseudoelemento. Las capturas están solo en `output/playwright/foco08` de esta copia.
- `npm run build` pasó TypeScript, Vite y la comprobación de 22 archivos de producción sin ganchos de desarrollo. Queda la advertencia de Vite por paquetes minificados de más de 500 kB. En las pruebas también aparece un aviso por el uso de la versión CommonJS de Three.

## Evaluación y pendientes

Después del QA, otro agente revisó el cambio, las capturas y los resultados comunicados. Funcionalidad observada 96, usabilidad 92, diseño 94, código 88 y comentarios 92. Media simple **92,4/100**. La evaluación interna se limita al inspector. La aceptación del producto corresponde a los evaluadores del proyecto. Se usaron encargos acotados y no se dispone de consumo medido por agente.

Queda probar la navegación con lector de pantalla, zoom y el paquete nativo. Conviene observar si los iconos nuevos se reconocen sin ayuda y comprobar la transferencia de foco bajo carga, que actualmente busca el título de la sección en el siguiente fotograma. Sigue vigente el resto del plan de paridad y rendimiento de Foco 07. No se integró esta rama en main.
