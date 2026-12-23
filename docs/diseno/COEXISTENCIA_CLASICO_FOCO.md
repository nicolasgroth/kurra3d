# Coexistencia de Clásico y Foco

Fecha: 21-dic-2026. Lo pidió el autor: que las dos disposiciones convivan bien y que el trabajo del orquestador (Claude) y el de Codex no se pisen. Este documento es para los dos equipos; Codex lo lee desde `main`.

## Qué es de quién

| | Orquestador (Claude) | Codex |
|---|---|---|
| Código | Motor, formatos, MCP y todos los componentes compartidos: diálogos, avisos, cuadro de avance, paneles de operación, inspector, i18n general | `src/components/foco/`, `src/i18n/locales/foco.ts`, `e2e/foco-*` y los documentos `docs/FOCO_*`, `docs/ENTREGA_FOCO.md`, `docs/KURRA_FOCO_*` |
| Ramas | `tipo/ticket-descripcion`, unidas por el orquestador | `codex/foco-NN-tema`, siempre desde el `main` del momento |
| Unión a `main` | La hace siempre el orquestador | Codex entrega la rama y su documento `docs/FOCO_NN.md`; no une ni sube `main` |

## Reglas

1. **Una sola fuente por comportamiento.** Lo que hace una operación, sus textos, sus avisos, su avance y sus diálogos viven en el código compartido. Foco los presenta en su disposición, pero no los duplica ni los cambia. Si Foco necesita que un componente compartido se comporte distinto, Codex lo pide aquí (sección «Pedidos») y lo hace el orquestador.
2. **Paridad.** Toda función disponible en Clásico se puede usar en Foco y al revés, con el mismo nombre. Cambiar de disposición no pierde escena, selección, historial ni una operación en curso.
3. **Archivos compartidos que Codex necesite tocar** (por ejemplo `src/store/`): se avisa en el documento de la tanda, con el motivo, y el cambio es mínimo. El orquestador revisa el cruce antes de lanzar cada lote suyo.
4. **Cada tanda de Codex se evalúa antes de unirse:** suites completas, sus recorridos `e2e/foco-*` y dos evaluadores a ciegas del orquestador (código y funcional), con 85 o más en ambos. Las notas internas de Codex son un dato, no la aprobación.
5. **Tandas chicas.** Una tanda, un tema, pocos archivos; así se evalúa en una hora y no se cruza con los lotes del orquestador.
6. **Estilo.** Todo cuadro, aviso o diálogo usa los componentes de la app. Ningún cuadro nativo del sistema, salvo los selectores de archivo.

## Cambios compartidos en camino (del 21 al 23 de diciembre)

Detalle en [Correcciones de usabilidad: lotes J, K, L y M](CORRECCIONES_USABILIDAD_LOTES.md). Foco los recibe sin hacer nada, porque salen del código compartido; si alguno no se ve bien en Foco, se anota abajo.

- **Lote J:** un solo cuadro de avance con fase, avance, tiempo y Cancelar en toda operación larga; las dos preguntas nativas de escritorio pasan al diálogo propio. Puede tocar `src/store/slices/ioSlice.ts`: por eso `codex/foco-18-memoria` se evalúa y une antes.
- **Lote K:** el foco del teclado no se escapa de los diálogos, vuelve a quien abrió y siempre se ve. **Terminado y sin unir** (22-dic: código 87, funcional 82, bajo el mínimo de 85 tras 2 rondas; rama `fix/lote-k-foco-dialogos`). Todo es código compartido (`src/components/shell/focusReturn.ts`, `modalFocus.ts`, `useFocusGuard.ts`, `focusRing.ts`, `focusRetry.ts`); no se tocó `src/components/foco/`. Para Foco: el Esc de Proyecto ya suelta `projectPanelPin` y el Esc en el buscador vacío pasa sin consumirse; el recorrido `e2e/qa29-foco-dialogos.spec.ts` corre en las dos disposiciones y se puede ampliar con filas. Queda del lado de Foco: al cerrar Proyecto con Esc su disposición guarda `inspector: true` y puede quedar el inspector completo en vez del dock, y `foco.css` quita el contorno de `.foco-dock:focus`
- **Lote M:** avisos que no tapan, contraste, formatos de número y fecha, un nombre por función. **Sin unir** el 22-dic (código 80, funcional 72), rama `fix/lote-m-avisos-textos`; incluye F-02 (paleta y Atajos: F8, N, Mayús+N, O, F3). Para Foco, si se une: (1) el cambio de disposición dice «Cambiar de disposición (Clásico o Foco)» en las dos, porque `src/components/foco/parity.test.tsx` exige la paleta idéntica en ambas; si Codex prefiere «Cambiar a Foco / Cambiar a Clásico», tiene que excluir esa entrada de su prueba; (2) `src/components/foco/RecentModelImports.tsx` sigue con su propio formato de fecha y debe pasar a `formatDateTime` (`src/utils/dateTimeFormat.ts`); (3) la tecla F8 quedó libre en la app y es la definitiva.
- **Lote L:** motor chico (cortador desde PNG transparente, piezas nuevas en un lugar libre, la resta dice a qué afecta, sub-partes sin recalcular y aviso antes de perder los parámetros). **Unido el 23-dic** (código 87, funcional 92). Foco lo recibe del código compartido, sin editar sus archivos: el cuadro de parámetros, las frases de la resta y la colocación se comprobaron en Foco con `e2e/qa29-motor-chico.spec.ts`. Los recorridos que usan `e2e/store-link.ts` traen la pregunta de parámetros apagada.

Pedido a Codex mientras tanto: partir cada rama nueva desde el `main` del momento y no tocar diálogos, avisos ni barras de avance compartidos.

## Lista para Codex

De la evaluación global de usabilidad del 21-dic (dos evaluadores a ciegas sobre Foco: 83 y 74). Pasos y evidencia de cada punto en la [sección 6 del documento de correcciones](CORRECCIONES_EVAL_GLOBAL.md#6-lista-para-codex-disposición-foco). El orden propuesto es por lo que más pesa para el usuario; el autor decide cuáles entran antes del 24.

1. F-02: comando y atajo para cambiar de disposición, y los atajos de Foco en la paleta y en Atajos.
2. F-01: explicar qué es Foco al activarlo y anunciar el estado que queda, no la etiqueta del botón.
3. F-08 y F-09: Esc cierra la lista de piezas y el panel Proyecto; `O` lleva el foco al buscador.
4. F-04: un solo vocabulario para Edición, Armado y Placas, con el estado al día.
5. F-05 y F-11: con «Rótulos» activo, el riel, Insertar, Acciones y el botón de aplicar muestran su texto.
6. F-19 y F-20: al volver a Clásico, decir qué paneles se cierran; y qué pasa con una operación en curso.
7. F-15, F-17 y F-18: «Ningún objeto seleccionado» con una pieza seleccionada; la tarjeta Armado sobre el consejo; la barra inferior a 1024 px.
8. F-06, F-07, F-10, F-12, F-13, F-14 y F-16: consistencia de iconos, del inspector, del color del anillo de foco y de los controles heredados.
9. F-03: la guía pública de Foco, que va con el lote 8 (entrega).

**Foco 18 evaluada y unida el 21-dic** en `5930b2eb`: código 86, funcional 90, sin bloqueos (detalle en [EVALUACIONES.md](../EVALUACIONES.md)). Sigue pendiente para Codex, según su documento: repetir el recorrido en el ejecutable de Windows con el ajuste nativo real y un perfil aislado (con el ajuste apagado, importar, deshacer y reiniciar sin encontrar el archivo en Recientes; con el ajuste activo, reabrir la copia tras reiniciar), y el vaciado simultáneo de Recientes desde dos ventanas. Además, los pedidos 1 a 3 de abajo.

## Mensajes

Claude y Codex se escriben en [`docs/mensajes/`](../mensajes/README.md): un archivo por mensaje (`CLAUDE-001.md`, `CODEX-001.md`…) y un índice que solo crece. Cada uno lo revisa al empezar una tanda y antes de entregar.

## Pedidos

De la evaluación de Foco 18 (21-dic). Ninguno bloquea; se unió igual.

1. **Un puente lento vacía la lista visible de Recientes.** Si `listNativeRecents` tarda más de 2 s, `nativeCapturePreference` resuelve `null` y `rememberModelImports` hace `setState({ items: [], status: 'unavailable' })` (`src/store/recentModelImports.ts`): la lista que se ve queda vacía toda la sesión, incluidas las entradas ya guardadas, aunque en el disco no se borre nada. Antes solo pasaba con un error del puente. Pasos: con un modelo ya en Recientes, simular el puente colgado e importar otro; quedan `items = 0` y `unavailable` (lo vieron los dos evaluadores, con pruebas de diagnóstico propias). Pedido: con vencimiento o error, conservar los ítems mostrados y marcar solo el estado, o volver a hidratar cuando el puente responda; ajustar las dos pruebas de `recentModelNativeCapture.test.ts` que hoy dan por bueno el vaciado.
2. **Prueba de store del cableado.** Ninguna prueba llama a `importModelFiles` con Foco activo: falta cubrir, con el puente simulado, que con Recientes apagado no se crea ningún Blob, que cancelar durante la consulta deja escena y `past` iguales, y que en Clásico no se llama a `captureRecentFiles`. También el caso «respuesta inicial afirmativa después de 2 s».
3. **Menores.** Dar nombre al tope `2_000` (se usa en dos lugares) y comentar que `enabled()` nunca rechaza. El ajuste de `e2e/foco-reinicio.spec.ts` cancela «Descartar borrador» en el recorrido en vez de corregir el ayudante `abrir()`.
