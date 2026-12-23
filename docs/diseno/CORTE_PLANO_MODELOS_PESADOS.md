# Corte por plano con modelos pesados (lote N)

Estado: **aprobado por el orquestador el 23-dic-2026 con el arreglo completo**, sin el autor (`docs/DECISIONES.md`); **cerrado el mismo día**, código 88 y funcional 90 (`docs/EVALUACIONES.md`). Medido en Node 1 proceso, sobre `main` en `a4f0d50b`, con los modelos reales de `.eval-tmp/modelos`. Evidencia en `.eval-tmp/lote-n-evidencia/`. Las medidas de «Causa» y «Arreglo» son de antes del desarrollo; las del resultado están en «Medido al cerrar».

## Causa

**El busto no es lento: falla en medio segundo y el panel se traga el error.** Son dos defectos; el segundo queda tapado por el primero.

### 1. El error se pierde y el panel queda en «Calculando…» para siempre

- `busto_anubis_gotico.stl` trae la malla abierta: 8 bordes libres, 2 agujeros de 0,3 y 0,5 mm y 5 aristas compartidas por más de dos caras. La app lo avisa al importar.
- Manifold la rechaza. `suggestCutConnectors`, `checkCutConnectorFit` y `cutConnectorCenters` terminan con `MESH_INVALID` («Not manifold») en 506 a 543 ms.
- `PlaneCutModal.tsx` llama a las tres con `.then(...)` y sin rama de error (líneas 110, 141 y 164). El estado queda en `'checking'`, que apaga «Ejecutar Corte», y nada lo vuelve a cambiar.
- Por eso no hay cuadro de avance ni Cancelar: el cuadro del lote J se cierra a los 0,5 s, cuando la comprobación ya terminó (mal). Tampoco crece con los triángulos: le pasa a cualquier malla que Manifold no acepte, chica o grande.
- Aunque el botón se habilitara, el corte también fallaría con el mismo `MESH_INVALID` (510 ms). Con «Sin conector» no hay comprobación: el botón se habilita y el corte falla con su motivo.

### 2. Con la malla ya reparada, la comprobación es lenta y corre en el hilo de la interfaz

Reparar tarda 4,0 s y deja la malla cerrada (325 648 triángulos). Desde ahí:

| Etapa (eje Y interno, centro) | Busto 325 648 | Phoenix 253 248 | Ocarina 38 144 |
|---|---|---|---|
| Convertir la malla a Manifold | 952 ms | 493 ms | 65 ms |
| **Sugerencia de conectores** | **10 035 ms** | 2 668 ms | 840 ms |
| Comprobar cabida | 888 ms | 557 ms | 79 ms |
| Centros para el visor | 958 ms | 576 ms | 87 ms |
| Corte con conectores | 1 840 ms | 1 183 ms | 186 ms |

- La sugerencia prueba 34 combinaciones y en cada una repite todo el cálculo de la sección. En el busto son 170 contracciones de contorno (7,1 s de 9,5 s) y 136 secciones (1,1 s).
- Unos 3,1 s se van en conectores de 64 a 500 mm de radio sobre una sección que no los admite: el tope de la búsqueda es fijo, no el tamaño de la pieza.
- El costo depende del contorno de la sección más que de los triángulos: el Phoenix tarda 3,4 s en un eje y 16,1 s en otro.
- Las tres llamadas convierten la malla por separado y todas corren en el hilo de la interfaz, sin poder cancelarse.

### Dividir con el mismo busto

Comparte el origen (malla abierta), **no el defecto**. El plan con cama de 50 mm falla en 1,0 s con `MESH_INVALID`, corre en el Worker y su error sí se captura y se muestra como motivo. El botón apagado es correcto. Reparado, hacen falta unas 200 piezas y el tope es 64: sale `SPLIT_TOO_MANY_PIECES` en 1,2 s, y con tope automático el plan sale en 9,3 s. Leído en el código y medido en Node, no visto en navegador. **Queda fuera del lote**; se corrige la línea del anexo.

## Arreglo propuesto

1. **El error se muestra.** Si la comprobación falla, el panel sale de «Calculando…» y dice el motivo. Con `MESH_INVALID` ofrece **«Reparar malla»** ahí mismo, igual que Detallar y Simplificar; al terminar, la comprobación se repite sola. Se decide por el fallo real y no por `stats.isManifold`, porque Manifold acepta algunas mallas abiertas soldándolas y esas hoy se cortan.
2. **Al Worker.** Una tarea nueva del motor devuelve sugerencia, cabida y centros con una sola conversión de la malla. Usa el cuadro de avance y el Cancelar del lote J; un cambio de eje o desplazamiento cancela la anterior. Desaparece el caso especial «no se puede cancelar» de `connectorCheckProgress.ts`.
3. **Menos trabajo, mismo resultado.** Dentro de una comprobación se guardan la pieza girada, las secciones por cota y las contracciones por margen, y se descartan sin calcular los márgenes mayores que la mitad del lado menor de la sección.

El paso 3 se probó con un parche de medición, no con el código final. Resultado **idéntico** en los 9 casos (3 modelos × 3 ejes):

| | Eje Y | Eje X | Eje Z |
|---|---|---|---|
| Busto | 11,0 → 5,4 s | 11,8 → 5,0 s | 16,1 → 6,7 s |
| Phoenix | 3,4 → 1,3 s | 7,0 → 2,3 s | 16,1 → 5,3 s |
| Ocarina | 0,9 → 0,4 s | 0,6 → 0,2 s | 0,5 → 0,2 s |

**Descartado:** reparar en silencio al abrir el panel. Cambia la malla del usuario sin que lo pida.

## Qué no cambia

- `planeCutWithConnectors` y la ubicación de conectores (`layoutForCut`) dan lo mismo; Dividir y las uniones también la usan.
- `kura_plane_cut` y el comando `plane_cut` no usan la sugerencia: ya cortan en el motor y devuelven `MESH_INVALID` con su motivo. No se toca su contrato.
- Una malla abierta sigue sin poder cortarse hasta repararla.

## Riesgos

- **Medio:** cancelar al mover el desplazamiento. Reemplazar una comprobación usa la cancelación suave del cliente del motor (`engineClient.ts`): descarta el resultado y no toca el Worker, así que no corta otra operación. Solo si la descartada retiene más de 1,5 s a otro pedido, el cliente reinicia el Worker y reenvía lo pendiente. El botón Cancelar usa la misma cancelación suave: con la dura, cancelar la comprobación reiniciaba desde cero otro análisis en curso (Orientar). Se cubre con prueba.
- **Bajo:** `layoutForCut` es compartida. Lo guardado vive solo dentro de una comprobación, y las llamadas del corte y de Dividir quedan como están.
- **Bajo:** liberar memoria del WASM de lo guardado, también al fallar o cancelar.

## Criterios de aceptación

El criterio 1 pedido decía que el busto habilita el corte al abrir el panel. No es posible sin reparar la malla, así que se separa en 1 y 2.

1. Con el busto tal como se importa, a los **3 s** o menos de abrir el panel desaparece «Calculando…» y se ve el motivo con «Reparar malla». Ningún fallo de la comprobación deja el panel esperando.
2. Tras «Reparar malla» en el panel, «Ejecutar Corte» queda habilitado en **10 s** o menos desde que termina la reparación, en los tres ejes al centro, y el corte termina con dos piezas cerradas.
3. Mientras calcula, ninguna pausa del hilo principal pasa de **200 ms** por causa de este panel. Si la espera pasa de 1 s hay cuadro de avance con Cancelar activo, y cancelar deja el panel usable.
4. Mismas sugerencias, máximos y centros que hoy en busto reparado, Phoenix y ocarina en los tres ejes, y en los casos chicos existentes. Ningún valor esperado de las pruebas de geometría se toca.
5. Mover el desplazamiento varias veces seguidas deja solo el resultado del último valor y no interrumpe otra operación.
6. Comando y MCP: `plane_cut` sobre el busto abierto responde `MESH_INVALID`; reparado, corta igual que la app.
7. `*.perf.test.ts` del busto y Phoenix, y recorrido `e2e/qa29-corte-pesado.spec.ts` con ventana que cubra los criterios 1, 2, 3 y 5. Textos nuevos en los 6 idiomas.

## Medido al cerrar

Busto en Chromium con ventana a 1280×800, servidor de desarrollo, tres corridas de `qa29-corte-pesado` (23-dic; la última, sobre el código definitivo):

| Qué | Medido | Máximo |
|---|---|---|
| Motivo a la vista desde que se abre el panel | 2,6 a 2,9 s | 3 s |
| Corte habilitado desde que termina la reparación | 4,9 a 5,0 s | 10 s |
| Corte habilitado al cambiar de eje | 4,5 a 5,5 s | 10 s |
| Mayor pausa de la interfaz durante la comprobación | 56 a 66 ms | 200 ms |
| Ejecutar el corte, con conectores | 2,8 s | |

Al abrir el panel hay una pausa de 166 a 353 ms (724 ms la primera vez) que no es de la comprobación: Dividir da 195 a 256 ms y cerrar cualquiera de los dos, 196 a 265 ms, porque el visor cambia de tamaño y se vuelve a dibujar. Según el perfil de CPU, el código del panel de Corte aporta entre 40 y 75 ms, también la primera vez.

En Node, la comprobación completa da el mismo resultado con y sin lo guardado en los seis casos: busto 6,2 a 7,3 s → 3,9 a 4,8 s; Phoenix 2,3 a 5,7 s → 1,0 a 3,8 s.

## Pruebas afectadas

`PlaneCutModal.test.tsx`, `PlaneCutModalKeptHalf.test.tsx`, `SplitPrefs.test.tsx` (simulan las tres funciones), `connectorCheckProgress.test.ts`, `progressPhaseLabels.test.ts`, `OperationProgressBarFocus.test.tsx`, `cutConnectorSuggest.test.ts`, `connectorLayoutIndex.perf.test.ts`; en navegador `corte-mitad`, `qa6-ui`, `qa22-ajustes`, `qa26-dividir`, `qa27-preparar-malla`, `qa28-teclado-herramientas` y `qa29-avance-cancelar`.

## Tamaño

Desarrollo y pruebas del área: 1 a 1,5 h. Navegador, suites y evaluación: 1 a 1,5 h. Total **2 a 3 h**, dentro del tope de la fase B. Si hay que recortar, el paso 1 solo son unos 30 min de desarrollo y ya quita la espera infinita, pero deja la interfaz trabada unos 10 a 16 s con el busto reparado.
