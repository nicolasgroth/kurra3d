/**
 * @file src/store/storeTypes.ts
 * @description Tipos públicos del store de Kurra Studio: estado completo (`KuraStoreState`), diálogos,
 * pestañas, origen de comandos, modo de pincel, presets de cámara y toasts. `useKuraStore.ts` los
 * reexporta para que los componentes no cambien sus imports.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { PrintabilityPlacement } from './printabilityTarget';
import type { ActionId } from './actionsCatalog';
import type * as engine from '../engine';
import type { ObjUpAxis } from '../engine/io/objUpAxis';
import type { EngineError } from '../engine/engineErrors';
import type { ParametricEdit } from '../core/operations/creationOperations';
import type { SplitForBedOutcome, SplitForBedRequest } from './splitCommandSchemas';
import type { openProjectFile } from '../project/projectFiles';
import type { RecoveryDraftInfo } from '../project/projectRecoveryStorage';
import type { HistoryLimits } from '../project/historyBudget';
import type { ProjectDocument, ProjectSceneSnapshot } from '../project/projectSchema';
import type { ProjectInfo } from '../project/projectInfo';
import type { HistoryStep } from './historySteps';
import type { BrushView } from '../engine/paint/brushSelect';
import type { ParamsLossDetail, ParamsLossSliceState } from './parametricLossGuard';
import type { QuickActionsSliceState } from './quickActionsTypes';
import type { MenuIdeasSliceState } from './menuIdeasTypes';
import type { GroupsSliceState } from './groupsTypes';
import type { PlatesSliceState } from './platesTypes';
import type { RepairSliceState } from './repairTypes';
import type { ViewPrefsSliceState } from './slices/viewPrefsSlice';
import type { ViewModeSliceState } from './slices/viewModeSlice';
import type {
  ActiveTool,
  AiChatMessage,
  AiConfig,
  AiProviderType,
  AlignMode,
  BooleanOpType,
  ColorSchemePreference,
  CutPreviewState,
  HollowOptions,
  ImageTo3DOptions,
  KuraCommandResponse,
  LanguageCode,
  MaterialPresetId,
  McpConfig,
  MeshData,
  MoldOptions,
  ObjectSourceType,
  PlaneCutOptions,
  PrimitiveParams,
  PrimitiveType,
  PrintabilityReport,
  PrinterProfile,
  SceneObject,
  SlicerTarget,
  StructuralSegmentationResult,
  SurfaceProjectionOptions,
  SvgImportOptions,
  TextureOptions,
  ThemePresetId,
  ThreadOptions,
  TransformMode,
  UiDensityMode,
  UnitSystem,
  Vec3,
} from '../types/kura';
import type { ObjectRole, SegmentationOptions } from '../types/kura';
import type { PlacementMode } from '../core/bus/commandSchemas';
import type { BusCommandRequest } from './modules/moduleBehaviorTypes';
import type { ExportRequest, ModelImportOptions, ModelImportSource } from './modelIoActions';
import type { PreviewSliceState } from './slices/previewSlice';
import type { SmoothSliceState } from './slices/smoothSlice';
import type { SimplifyPreviewSliceState } from './slices/simplifyPreviewSlice';
import type { SplitSliceState } from './slices/splitSlice';
import type { SplitJointsSliceState } from './slices/splitJointsSlice';
import type { SplitPrefsSliceState } from './slices/splitPrefsSlice';
import type { FitToBedSliceState } from './slices/fitToBedSlice';
import type { FitCheckSliceState } from './slices/fitCheckSlice';
import type { ConnectorCheckSliceState } from './slices/connectorCheckSlice';
import type { OrientSliceState } from './slices/orientSlice';
import type { PlateArrangeSliceState } from './slices/plateArrangeSlice';
import type { PatternSliceState } from './slices/patternSlice';
import type { RecipesSliceState } from './slices/recipesSlice';
import type { BedProfilesSliceState } from './slices/bedProfilesSlice';
import type { MagnetSliceState } from './slices/magnetSlice';
import type { ScrewBossSliceState } from './slices/screwBossSlice';
import type { KeyholeSliceState } from './slices/keyholeSlice';
import type { ScrewFitSliceState } from './slices/screwFitSlice';
import type { CablePassSliceState } from './slices/cablePassSlice';
import type { ImportedPose } from './straightenImport';

export type ActiveDialogType =
  | 'svg'
  | 'image'
  | 'cut'
  | 'splitForBed'
  | 'mold'
  | 'project'
  | 'thread'
  | 'export3mf'
  | 'export'
  | 'settings'
  | 'shortcuts'
  | 'about'
  | null;
export type SettingsTabType = 'appearance' | 'project' | 'ai' | 'mcp' | 'modules' | 'about';
export type MeasuresFocus = 'unit' | 'printer';
export type CommandSourceType = 'ui' | 'mcp' | 'ai';
export type PaintBrushMode = 'brush' | 'smart_fill' | 'whole';
/**
 * 'fit': selección o escena; 'scene': toda la escena (abrir/recuperar); 'ensure': mostrar `ids` solo
 * si no están a la vista; 'focus': encuadrar siempre `ids` desde una vista que otros objetos no tapen.
 */
/** `plates`: encuadra las camas de placa visibles y sus piezas; `activePlate`: deja a la vista la cama activa si no lo está. */
export type CameraPresetType = 'iso' | 'top' | 'bottom' | 'front' | 'back' | 'left' | 'right' | 'fit' | 'scene' | 'ensure' | 'focus' | 'plates' | 'activePlate' | 'activePlateFit';

/** Qué regiones entrega la detección de estructuras. */
export type StructureLimits = Partial<Pick<SegmentationOptions, 'minRegionPercent' | 'maxRegions'>>;

export interface AddToastOptions {
  historyOnly?: boolean;
  secondaryAction?: ToastAction;
  objectIds?: readonly string[];
  /**
   * El aviso es el resultado de un cambio registrado en el historial: lleva «Deshacer» atado a su paso (como acción
   * principal o, si ya trae una, como secundaria). Un aviso sin esta marca nunca lo lleva solo.
   */
  undoable?: boolean;
  /**
   * Paso propio del resultado (`pushHistory`/`commitChange` lo devuelven). `null`: la operación no registró paso (no
   * lleva «Deshacer»). Sin dar: el paso registrado en este mismo turno, sin `await` de por medio (`freshHistoryStep`).
   * En todos los casos solo vale si ese paso sigue siendo el último del historial.
   */
  step?: HistoryStep | null;
  /**
   * Respuesta inmediata a un gesto del usuario («Operación cancelada»): sale siempre, aunque haya cerrado antes el mismo
   * aviso. Como todo aviso nuevo, convive con el que siga pidiendo atención (a lo más dos a la vista).
   */
  direct?: boolean;
}

export interface ToastMessage {
  id: string;
  text: string;
  kind: 'info' | 'success' | 'warning' | 'error';
  /** Acción opcional del aviso (p. ej. «Deshacer»); al ejecutarla el aviso se cierra. */
  action?: ToastAction;
  /** Segunda acción, secundaria (p. ej. «Otra unidad…»); también cierra el aviso. */
  secondaryAction?: ToastAction;
  /** Piezas a las que está ligado el mensaje: si se borran, el mensaje sale del histórico. */
  objectIds?: readonly string[];
}

/** Entrada del historial corto de avisos (consultable desde la barra de estado). */
export interface ToastHistoryEntry {
  id: string;
  text: string;
  kind: ToastMessage['kind'];
  at: number;
  /** Acciones del aviso: siguen operables desde el historial mientras sean válidas. */
  actions?: ToastAction[];
  /** La acción ya se ejecutó (desde el aviso o el historial). */
  applied?: boolean;
  /** Piezas ligadas al mensaje (ver `ToastMessage.objectIds`). */
  objectIds?: readonly string[];
}

export interface ToastAction {
  label: string;
  /** Nombre accesible propio cuando el texto visible es corto y se repetiría en otro control (p. ej. «Deshacer»). */
  ariaLabel?: string;
  /** `false` = no se hizo (pieza bloqueada, motor ocupado): en Mensajes la acción sigue disponible. */
  run: () => void | boolean;
  /** Selector del control que recibe el foco tras ejecutar la acción (el aviso, y su botón, desaparecen). */
  focusAfter?: string;
  /** Objetos sobre los que actúa: si ya no existe ninguno, la acción deja de ser aplicable. */
  targetIds?: readonly string[];
  /**
   * Deja de aplicar cuando cambia la malla (reparar, simplificar, separar), la escala (unidades) o el giro de todos los
   * `targetIds`: `addToast` guarda el valor de partida en `watched`.
   */
  watch?: 'mesh' | 'scale' | 'rotation';
  watched?: ReadonlyMap<string, unknown>;
  /** «Reparar malla» de sus `targetIds`: deja de ofrecerse si ya se probó con esas mallas y no las cerró (`repairLeftOpen.ts`). */
  repairs?: boolean;
  /** Validez propia además de `targetIds` (p. ej. Deshacer: nada cambió desde el aviso). */
  applicable?: () => boolean;
  /** Acción de conveniencia (Deshacer): el aviso caduca solo como uno informativo. */
  transient?: boolean;
  /**
   * «Ver detalle» propio (informe, estadísticas). Si el aviso sale resumido no se dibuja en él: «Ver detalle» abre el
   * texto completo en Mensajes, donde esta acción sigue disponible. Así no hay dos botones con el mismo rótulo.
   */
  detail?: boolean;
  /** Deshacer: si se deshace por otra vía (Ctrl+Z, informe) y la acción deja de aplicar, el aviso se cierra. */
  closeOnUndo?: boolean;
}

export type SceneSnapshot = ProjectSceneSnapshot;
export type { HistoryStep } from './historySteps';

/**
 * Avance de la operación en curso que dibuja el cuadro común (`OperationProgressBar`). Contrato:
 * - `name` da el nombre visible (`progress.op.<name>`, ver `progressPhaseLabels.ts`); `phase`, la fase en palabras.
 * - `done/total` es avance contable real (cortes, pasadas, piezas, porcentaje del guardado): el cuadro lo muestra como
 *   porcentaje y nunca retrocede (`progressPatchForPhase`). Si una fase reinicia su conteo se usa `step`, no porcentaje.
 * - `step` es «paso n de m» cuando hay fases conocidas sin conteo parejo (Reparar, intentos de Simplificar, Encaje).
 * - `estimateMs` es el tiempo estimado total cuando hay un modelo honesto (Simplificar lo da por `simplify`); si no hay
 *   modelo no se inventa: el cuadro muestra fase y transcurrido.
 * - `cancellable` dice si Cancelar (botón o Esc) corta la tarea ahora; `cancelBlocked` es la clave i18n del motivo
 *   cuando el tramo actual no se puede interrumpir sin riesgo (escribir el archivo): el botón queda apagado con ese texto.
 */
export interface BusyProgress {
  /** Nombre de la operación (igual a `busyOperation`; en `backgroundProgress`, el del análisis). */
  name: string;
  /** Fase informada por el motor (`init`, `compute`…) o null si no se conoce. */
  phase: string | null;
  /** `Date.now()` al empezar; el tiempo transcurrido lo da `selectBusyElapsedMs`. */
  startedAt: number;
  /** true mientras una tarea del motor puede cancelarse con `cancelBusyOperation`. */
  cancellable: boolean;
  /** Avance contable si se conoce (p. ej. pieza 7 de 19 al construir lo importado). */
  done?: number;
  total?: number;
  /** Paso n de m (1-based) cuando la operación tiene fases conocidas. */
  step?: { index: number; count: number };
  /** Tiempo estimado total en ms, solo con un modelo de estimación honesto. */
  estimateMs?: number;
  /** Clave i18n del motivo por el que Cancelar está apagado en este tramo (con `cancellable: false`). */
  cancelBlocked?: string;
  /** Simplificar: modo y triángulos del pedido en curso, para el tiempo estimado de la barra. */
  simplify?: { mode: 'lossless' | 'tolerance' | 'target'; triangles: number };
}

/** Vista previa de operaciones (declarada en `slices/previewSlice.ts`), fusionada al estado. */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface KuraStoreState extends PreviewSliceState, SplitSliceState, SplitJointsSliceState, SplitPrefsSliceState, FitToBedSliceState, FitCheckSliceState, ConnectorCheckSliceState, OrientSliceState, RecipesSliceState, BedProfilesSliceState, MagnetSliceState, QuickActionsSliceState, MenuIdeasSliceState, GroupsSliceState, PlatesSliceState, RepairSliceState, ViewPrefsSliceState, ViewModeSliceState, SmoothSliceState, ScrewBossSliceState, KeyholeSliceState, PatternSliceState, ScrewFitSliceState, CablePassSliceState, PlateArrangeSliceState, SimplifyPreviewSliceState, ParamsLossSliceState {}

export interface KuraStoreState {
  // Estado del motor geométrico
  engineReady: boolean;
  engineError: string | null;
  busyOperation: string | null;
  busyProgress: BusyProgress | null;
  /**
   * Avance de un análisis que no bloquea la escena (Comprobar encaje, Orientar, Ajustar, Exportar): el cuadro común lo
   * muestra cuando no hay `busyProgress`. No toca `busyOperation` ni bloquea el historial.
   */
  backgroundProgress: BusyProgress | null;
  /** Cancela la tarea del motor en curso (descarta su resultado). false si no hay nada cancelable. */
  cancelBusyOperation: () => boolean;
  /** Cancelar desde la interfaz (botón, Esc): pregunta «¿Cancelar <operación>?» salvo que el ajuste esté apagado; `cancelBusyOperation` corta directo. */
  requestCancelBusyOperation: () => boolean;
  /** Mensaje del último fallo de una operación (los diálogos lo muestran sin cerrarse). */
  lastOperationError: string | null;
  /** Error del motor de ese fallo; `null` si no hay fallo o no vino del motor. */
  lastOperationEngineError: EngineError | null;

  // Escena y selección
  objects: SceneObject[];
  selectedIds: string[];
  /**
   * La selección vigente la armó el usuario (clic, Mayús/Ctrl+clic, Ctrl+A, lista de escena, menú contextual): solo la
   * marcan `selectObject`, `selectAll` y `setUserSelection`. Cualquier otro cambio de `selectedIds` (asistente, patrón,
   * división, Ajustar a la cama, autoselección…) la apaga (`storeContext.set`). La barra de booleanas la exige.
   */
  selectionByUser: boolean;
  /** Pasos de deshacer/rehacer: instantáneas o deltas de pintura (ver `historySteps.ts`). */
  past: HistoryStep[];
  future: HistoryStep[];
  projectName: string | null;
  projectLocation?: string;
  projectDraftId: string;
  projectRecovered: boolean;
  /** El nombre cambió desde el último guardado (no se guarda en el `.kura`: es el nombre del archivo). */
  projectRenamed: boolean;
  /** Cambia el nombre del proyecto (se usa al guardar); vacío no se acepta. Marca cambios sin guardar. */
  renameProject: (name: string) => boolean;
  /**
   * Datos del proyecto (descripción, notas, autor, fechas); `workSeconds` va aparte en `projectWorkSeconds` para que
   * el reloj de trabajo no marque cambios. No entran al historial de deshacer (igual que el nombre del proyecto).
   */
  projectInfo: Omit<ProjectInfo, 'workSeconds'>;
  projectWorkSeconds: number;
  /** Edita descripción, notas o autor (texto plano, con sus topes); `true` si algo cambió. Marca cambios sin guardar. */
  setProjectInfo: (patch: Partial<Pick<ProjectInfo, 'description' | 'notes' | 'author'>>) => boolean;
  /** Suma segundos de trabajo (lo llama el reloj de `useWorkTimer`); no marca cambios sin guardar. */
  addProjectWorkSeconds: (seconds: number) => void;
  savedProject: ProjectDocument | null;
  projectBusy: boolean;
  newProject: () => boolean;
  openProject: (loadFile?: typeof openProjectFile) => Promise<boolean>;
  recoverProject: (draft: RecoveryDraftInfo) => Promise<boolean>;
  saveProject: (saveAs?: boolean) => Promise<boolean>;
  /** Descarga de `.kura` iniciada sin confirmación del navegador; el proyecto sigue con cambios pendientes. */
  pendingDownloadSave: { name: string; document: ProjectDocument } | null;
  /** El usuario confirma que el archivo descargado se guardó: limpia la marca de cambios. */
  acknowledgeDownloadSave: () => void;

  // Densidad adaptativa de interfaz y visibilidad de paneles
  uiDensity: UiDensityMode;
  lastNonZenDensity: 'full' | 'compact';
  leftCollapsed: boolean;
  /** La lista de escena se plegó sola porque un panel de operación necesita el ancho (no es una preferencia: no se guarda). */
  leftAutoFolded: boolean;
  rightCollapsed: boolean;

  // Herramientas y viewport
  activeTool: ActiveTool;
  /** Acción del menú «Acciones» elegida en último lugar (`null` = ninguna; elegir una herramienta la limpia).
   * Junto con `activeTool` dice qué está activo (`activeContextOf` en `actionsCatalog.ts`). */
  activeAction: ActionId | null;
  transformMode: TransformMode;
  /** Mover, Rotar o Escalar elegidos a propósito en la barra o con su atajo (`null` = Seleccionar u otra
   * herramienta): el panel derecho pone arriba solo esa parte de la transformación (`panelContextOf`). */
  transformFocus: TransformMode | null;
  proportionalScale: boolean;
  snapGridMm: number;
  paintColor: string;
  paintRadiusMm: number;
  paintMode: PaintBrushMode;
  /** El pincel subdivide los triángulos del borde del trazo para que el color siga el círculo. */
  paintRefineEdge: boolean;
  eraseRadiusMm: number;
  cameraRequest: { preset: CameraPresetType; nonce: number; ids?: string[]; box?: { min: [number, number, number]; max: [number, number, number] } } | null;

  // Plano de corte visual (Rayos X / Sección), Validador y Segmentación Estructural Local
  sectionPlane: { enabled: boolean; heightMm: number };
  activePrintReport: PrintabilityReport | null;
  /** Objeto exacto analizado: si la pieza cambia (editar, deshacer), el informe deja de valer. */
  printReportSource: SceneObject | null;
  /** Cama y lugar en ella con que se midió: si cambian, el informe queda desactualizado. */
  printReportPlacement: PrintabilityPlacement | null;
  showOverhangs: boolean;
  activeSegmentation: StructuralSegmentationResult | null;
  segmentationCreaseDeg: number;
  /** Estructura bajo el cursor o foco en la lista (resaltado temporal en el visor). */
  hoveredRegionId: string | null;
  /** Estructura elegida en la lista o con clic en el visor. */
  selectedRegionId: string | null;

  // Preferencias globales
  unitSystem: UnitSystem;
  language: LanguageCode;
  colorScheme: ColorSchemePreference;
  themePreset: ThemePresetId;
  previewThemePreset: ThemePresetId | null;
  printerProfile: PrinterProfile;
  customBedDimensions: { width: number; depth: number; height: number } | null;

  // Puente MCP & Chat IA
  mcpConnected: boolean;
  mcpConfig: McpConfig;
  aiDrawerOpen: boolean;
  aiConfig: AiConfig;
  aiMessages: AiChatMessage[];
  aiBusy: boolean;

  // UI auxiliar, vista previa de corte y animaciones de creación
  activeDialog: ActiveDialogType;
  settingsTab: SettingsTabType;
  /** Petición de abrir el popover de unidad e impresora de la barra de estado (paleta de comandos). */
  measuresRequest: { nonce: number; focus: MeasuresFocus } | null;
  commandPaletteOpen: boolean;
  cutPreview: CutPreviewState;
  spawnedAtById: Record<string, number>;
  toasts: ToastMessage[];
  /** Últimos avisos y errores (aunque ya se hayan cerrado o se hayan mostrado dentro de un diálogo). */
  toastHistory: ToastHistoryEntry[];
  /** Petición de abrir el centro de mensajes en un tipo y resaltar un mensaje (botón «Ver detalle» de un aviso resumido). */
  toastCenterRequest: { bucket: 'error' | 'warning' | 'info'; entryId: string; nonce: number } | null;
  /** Panel «Proyecto» fijado desde la barra superior sin tocar la selección; vale mientras no cambie el contexto. */
  projectPanelPin: import('./panelContext').ProjectPanelPin | null;

  // Acciones de inicialización, densidad y preferencias
  initEngine: () => Promise<void>;
  setUiDensity: (mode: UiDensityMode) => void;
  cycleUiDensity: () => void;
  toggleZenMode: () => void;
  toggleLeftSidebar: () => void;
  toggleRightInspector: () => void;
  /** Muestra el contexto «Proyecto» del panel derecho: lo fija sin quitar la selección ni la herramienta y abre el panel. */
  showProjectPanel: () => void;
  /** Suelta el panel «Proyecto» fijado (Esc) y lo pliega si estaba plegado al abrirlo. */
  closeProjectPanel: () => void;
  setSectionPlane: (patch: Partial<{ enabled: boolean; heightMm: number }>) => void;
  setShowOverhangs: (show: boolean) => void;
  clearPrintReport: () => void;
  setLanguage: (lang: LanguageCode) => void;
  setUnitSystem: (unit: UnitSystem) => void;
  setColorScheme: (scheme: ColorSchemePreference) => void;
  setThemePreset: (preset: ThemePresetId) => void;
  setPreviewThemePreset: (preset: ThemePresetId | null) => void;
  syncColorSchemeFromDom: () => void;
  setPrinterProfile: (profileId: string) => void;
  setActiveTool: (tool: ActiveTool) => void;
  setActiveAction: (action: ActionId | null) => void;
  setTransformMode: (mode: TransformMode) => void;
  setTransformFocus: (mode: TransformMode | null) => void;
  setProportionalScale: (locked: boolean) => void;
  toggleProportionalScale: () => void;
  setSnapGridMm: (snapMm: number) => void;
  setSegmentationCreaseDeg: (deg: number) => void;
  clearSegmentation: () => void;
  setHoveredRegionId: (id: string | null) => void;
  setSelectedRegionId: (id: string | null) => void;
  setPaintSettings: (
    patch: Partial<{ paintColor: string; paintRadiusMm: number; paintMode: PaintBrushMode; paintRefineEdge: boolean }>,
  ) => void;
  setEraseRadiusMm: (radiusMm: number) => void;
  requestCameraPreset: (preset: CameraPresetType, ids?: string[]) => void;
  /** Deja la caja entera a la vista: solo aleja la cámara (nunca la acerca) y no se mueve si ya entra. */
  requestCameraContain: (box: { min: [number, number, number]; max: [number, number, number] }) => void;
  setActiveDialog: (dialog: ActiveDialogType) => void;
  setSettingsTab: (tab: SettingsTabType) => void;
  openSettings: (tab?: SettingsTabType) => void;
  requestMeasuresPopover: (focus?: MeasuresFocus) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setCutPreview: (patch: Partial<CutPreviewState>) => void;
  setAiDrawerOpen: (open: boolean) => void;
  setAiConfig: (patch: Partial<AiConfig>) => void;
  setMcpConfig: (patch: Partial<McpConfig>) => void;
  regenerateMcpToken: () => void;
  addAiMessage: (msg: Omit<AiChatMessage, 'id' | 'timestamp'>) => void;
  clearAiMessages: () => void;
  setAiBusy: (busy: boolean) => void;
  setMcpConnected: (connected: boolean) => void;
  /** Muestra un aviso y devuelve su id; null si no quedó a la vista (solo historial o descartado para siempre). */
  addToast: (text: string, kind?: ToastMessage['kind'], action?: ToastAction, options?: AddToastOptions) => string | null;
  /**
   * Aviso de resultado de una operación: lleva «Deshacer» atado a su propio paso (`step`, o el registrado en este mismo
   * turno) y solo si ese paso existe y es el último; `step: null` = la operación no cambió nada (sin «Deshacer»).
   */
  addResultToast: (text: string, kind?: 'success' | 'info', action?: ToastAction, step?: HistoryStep | null) => string | null;
  /** Vacía el histórico (o solo el de un tipo). */
  clearToastHistory: (bucket?: 'error' | 'warning' | 'info') => void;
  /** Quita un mensaje del histórico (y del emergente si está a la vista). */
  removeToastHistoryEntry: (id: string) => void;
  dismissErrorToasts: () => void;
  /** Abre el centro de mensajes en el tipo del aviso dado y resalta ese mensaje. */
  openToastDetail: (id: string) => void;
  /** Cierre explícito del usuario (X, Escape): el aviso queda vetado si no vuelve por otra causa. */
  dismissToast: (id: string) => void;
  /** Cierre automático (caducó o ya no aplica): igual que cerrar, pero sin vetar el aviso. */
  expireToast: (id: string) => void;
  /** Cierra el emergente a la vista (el histórico no se toca). */
  /** Vacía emergentes, histórico y el veto de avisos descartados: abrir o crear un proyecto parte limpio. */
  resetMessages: () => void;
  dismissAllToasts: () => void;
  /** Ejecuta una acción de un aviso (visible o del historial): lo cierra y la marca como aplicada. */
  runToastAction: (id: string, action: ToastAction) => void;

  // Selección e historial
  selectObject: (id: string, additive?: boolean) => void;
  /** Reemplaza la selección desde un flujo de la app (no el usuario: no ofrece la barra de booleanas); ignora IDs que no existen. */
  setSelection: (ids: string[]) => void;
  /** Selección armada por el usuario (lista de escena, menú contextual…): la marca como suya (`selectionByUser`). */
  setUserSelection: (ids: string[]) => void;
  selectAll: () => void;
  clearSelection: () => void;
  undo: () => void;
  redo: () => void;
  /** Vuelve a la posición `position` del historial (0 = inicio, `past.length` = actual) en un solo cambio. */
  jumpToHistory: (position: number) => void;
  /** Límites del historial de deshacer (presupuesto de memoria y máximo de pasos); preferencia global. */
  historyLimits: HistoryLimits;
  setHistoryLimits: (limits: Partial<HistoryLimits>) => void;
  /** Descarta todos los pasos de deshacer y rehacer (la escena actual no cambia). */
  clearHistory: () => void;

  // Operaciones sobre escena y geometría
  createPrimitive: (
    type: PrimitiveType,
    params?: PrimitiveParams,
    options?: {
      name?: string;
      /** Etiqueta del tipo cuando no es la de `type` (p. ej. «Disco»): se numera igual («Disco 3»). */
      label?: string;
      color?: string;
      position?: Vec3;
      /** Giro (radianes, Euler XYZ) y escala en ejes internos; el bus los convierte desde los del usuario. */
      rotation?: Vec3;
      scale?: Vec3;
      role?: ObjectRole;
      materialPreset?: MaterialPresetId;
      /** `free`: primer hueco libre de la cama; `origin` (por defecto): centro de la cama. */
      placement?: 'free' | 'origin';
      /** Un negativo sin posición va sobre el sólido seleccionado (por defecto sí). */
      overSelection?: boolean;
    },
  ) => Promise<SceneObject | null>;
  /** Regenera una primitiva o rosca con parámetros nuevos (un paso de deshacer). */
  updatePrimitiveParams: (id: string, edit: ParametricEdit) => Promise<SceneObject | null>;
  addSubtractHelperPrimitive: (
    type: 'sphere' | 'cylinder' | 'box',
    targetId?: string,
  ) => Promise<SceneObject | null>;
  addModularPrimitive: (
    type: PrimitiveType,
    mode: 'positive' | 'negative',
    targetId?: string,
  ) => Promise<SceneObject | null>;
  importModelAsModule: (
    file: { name: string; buffer: ArrayBuffer },
    mode: 'positive' | 'negative',
    targetId?: string,
  ) => Promise<SceneObject | null>;
  importModelAsModuleFromDialog: (
    mode: 'positive' | 'negative',
    targetId?: string,
  ) => Promise<SceneObject | null>;
  createStarterCube: () => Promise<void>;
  clearScene: () => void;
  updateObjectMeta: (
    id: string,
    patch: Partial<
      Pick<SceneObject, 'name' | 'color' | 'role' | 'referenceOpacity' | 'visible' | 'locked' | 'materialPreset'>
    >,
  ) => void;
  /**
   * Cambia metadatos de varios objetos en UN solo paso de deshacer. `recordHistory: false` aplica sin guardar paso
   * (vista en vivo mientras se arrastra un selector; el primer cambio del gesto sí lo guarda). Devuelve si aplicó
   * algún cambio (false: nada que cambiar, piezas bloqueadas para el color u operación en curso).
   */
  updateObjectsMeta: (
    ids: readonly string[],
    patch: Partial<Pick<SceneObject, 'color' | 'name' | 'role' | 'visible' | 'locked'>>,
    recordHistory?: boolean,
  ) => boolean;
  /**
   * Mayús+H en el visor: oculta la selección (o la muestra si ya estaba toda oculta); sin selección,
   * muestra todo lo oculto. Un solo paso de deshacer; devuelve los ids cambiados.
   */
  toggleSelectionVisibility: () => string[];
  setObjectMaterial: (id: string, materialPreset: MaterialPresetId) => void;
  setObjectTransform: (
    id: string,
    patch: Partial<Pick<SceneObject, 'position' | 'rotation' | 'scale'>>,
    recordHistory?: boolean,
  ) => void;
  setObjectTransforms: (
    changes: ReadonlyMap<SceneObject, Partial<Pick<SceneObject, 'position' | 'rotation' | 'scale'>>>,
  ) => boolean;
  commitTransformSnapshot: () => void;
  /** Cancela un arrastre en curso: restaura la escena previa y no deja paso en el historial. */
  cancelTransformSnapshot: () => void;
  /** `recordHistory: false`: dentro de un paso de deshacer ya abierto (por defecto registra el suyo). */
  dropObjectToBed: (id: string, recordHistory?: boolean) => void;
  /** Apoya varias piezas en la cama con un solo paso de deshacer; devuelve los ids movidos (los bloqueados se omiten). */
  dropObjectsToBed: (ids: string[]) => string[];
  centerObjectOnBed: (id: string, recordHistory?: boolean) => void;
  resetObjectOrientation: (id: string) => void;
  nudgeSelectedObjects: (deltaMm: Vec3) => void;
  altCloneForDrag: (id: string) => SceneObject | null;
  /** false también cuando pregunta por los parámetros de la pieza: se refleja al aceptar. */
  mirrorObject: (id: string, axis: 'x' | 'y' | 'z') => boolean;
  duplicateObjects: (ids?: string[]) => SceneObject[];
  deleteObjects: (ids?: string[]) => void;

  // Operaciones Manifold, Pro Maker & Pintado
  runBooleanOnSelection: (
    op: BooleanOpType,
    targetId?: string,
    toolId?: string | string[],
    /**
     * `detail` se antepone al mensaje si hay que preguntar por los parámetros de las piezas. `keepTools` deja las piezas
     * de partida en la escena y `name` nombra el resultado.
     */
    options?: ParamsLossDetail & { keepTools?: boolean; name?: string },
  ) => Promise<SceneObject | null>;
  /**
   * true si las restas se aplicaron; false si no había alcance, contacto, el motor estaba ocupado o el usuario canceló.
   * `detail` se antepone al mensaje si hay que preguntar por los parámetros de las piezas.
   */
  applyHolesOnSolids: (options?: ParamsLossDetail) => Promise<boolean>;
  hollowObject: (id: string, options: HollowOptions) => Promise<boolean>;
  planeCutObject: (id: string, options: PlaneCutOptions) => Promise<SceneObject[]>;
  /**
   * Dividir para imprimir: plan por cama y, salvo `dryRun` o si ya cabe, ejecución que reemplaza el
   * objeto por sus piezas armadas en su lugar (`metadata.split`). `null` si falló o está bloqueado.
   */
  splitObjectForBed: (id: string, request: Omit<SplitForBedRequest, 'target'>) => Promise<SplitForBedOutcome | null>;
  splitDisconnectedObject: (id: string) => Promise<SceneObject[]>;
  /** Revalida el armado de piezas divididas (solo lectura, en el Worker); `null` si falló. */
  validateSplitAssembly: (targets: SceneObject[]) => Promise<ReturnType<typeof import('../engine').storedAssemblyResponse> | null>;
  /** Separa por colores en sólidos cerrados; `depthMm` es la capa que toma cada color hacia adentro. */
  splitObjectByColor: (id: string, options?: { depthMm?: number }) => Promise<SceneObject[]>;
  /** false también cuando pregunta por los parámetros de la pieza: se aplica al aceptar. */
  applyTextureToObject: (id: string, options: TextureOptions) => boolean;
  paintObjectSurface: (
    id: string,
    localPoint: Vec3 | null,
    faceIndex: number | null,
    modeOverride?: PaintBrushMode,
    /** Cámara o dirección de vista del pincel; sin ella se usa la normal de la cara más cercana. */
    view?: BrushView,
    /** Pincel fijo de un comando; sin él, el que la persona dejó en el panel. */
    brush?: { radiusMm: number; refineEdge: boolean },
  ) => void;
  /** Abre un trazo de pincel: las muestras siguientes comparten un único paso de historial. */
  beginPaintStroke: () => void;
  endPaintStroke: () => void;
  /** true mientras haya un trazo de pincel abierto (entre beginPaintStroke y endPaintStroke). */
  isPaintStrokeOpen: () => boolean;
  /**
   * Trazo en vivo del visor: deja la malla lista para pintar (con colores por cara, sin historial)
   * y devuelve esa malla; `null` si el objeto no se puede pintar ahora.
   */
  preparePaintStroke: (id: string) => MeshData | null;
  /** Cierra el trazo en vivo: guarda la malla final y UN paso de historial (delta); `null` lo descarta. */
  commitPaintStroke: (id: string, result: import('../engine/paint/strokeSession').StrokeResult | null) => void;
  eraseSphereOnObject: (id: string, worldCenter: Vec3, radiusMm?: number) => Promise<void>;

  // Nuevas capacidades
  generateMoldForObject: (id: string, options: MoldOptions, placement?: PlacementMode) => Promise<SceneObject[]>;
  projectOnObjectSurface: (
    id: string,
    options: SurfaceProjectionOptions,
  ) => Promise<SceneObject | null>;
  runPrintabilityCheck: (
    id: string,
    infillPercent?: number,
    overhangAngleDeg?: number,
    minWallMm?: number,
    /** Material del cálculo; sin él, el de la pieza. */
    materialPreset?: MaterialPresetId,
  ) => Promise<PrintabilityReport | null>;
  /**
   * Simplifica con verificación: un número es «Por tolerancia» (mm); si no, la petición con su modo. `true` si se
   * aplicó (un paso de deshacer). `onReport` recibe el informe aunque no se aplique (sin reducción o «Sin pérdida»
   * rechazado). Con `inPanel` (el panel de Simplificar está abierto) el resultado se informa en el panel y el
   * aviso es uno solo y corto; sin él (MCP, paleta sin panel) va el aviso completo. `onFailure` recibe un fallo del
   * motor antes que el aviso de error: devolver true lo da por atendido (el panel lo muestra en su sitio).
   */
  simplifySelectedMesh: (
    id: string,
    request: number | engine.SimplifyRequest,
    options?: { onReport?: (report: engine.SimplifyReport) => void; inPanel?: boolean; onFailure?: (err: unknown) => boolean },
  ) => Promise<boolean>;
  refineSelectedMesh: (
    id: string,
    targetEdgeLengthMm: number,
    smooth?: boolean,
  ) => Promise<boolean>;
  runConvexHull: (ids?: string[], name?: string) => Promise<SceneObject | null>;
  /**
   * Crea una pieza roscada. Un agujero (`kind: 'hole'`) con `targetId` (o con un único objeto
   * seleccionado) se coloca centrado en la cara superior de ese objeto, entrando hacia abajo, y queda
   * agrupado con él; sin objeto, va a un hueco libre.
   */
  createThreadObject: (options: ThreadOptions, extra?: { targetId?: string; name?: string; placement?: PlacementMode }) => Promise<SceneObject | null>;
  alignSelectedObjects: (mode: AlignMode) => { moved: number; fitsBed: boolean } | null;

  // Detección estructural local y separación de sub-partes
  detectObjectStructures: (
    id?: string,
    creaseAngleDeg?: number,
    limits?: StructureLimits,
  ) => Promise<StructuralSegmentationResult | null>;
  colorizeDetectedStructures: (id?: string, creaseAngleDeg?: number) => Promise<boolean>;
  extractDetectedStructure: (
    regionId: string,
    removeFromSource?: boolean,
  ) => Promise<SceneObject | null>;
  splitAllDetectedObjectStructures: (id?: string) => Promise<SceneObject[]>;

  // Importación / Exportación
  importSvgModel: (options: SvgImportOptions, placement?: PlacementMode) => Promise<SceneObject | null>;
  generateImageRelief: (options: ImageTo3DOptions) => Promise<SceneObject | null>;
  /** Colocación de importaciones: conjunto apoyado en la cama o posición original del archivo. */
  importPlacementMode: engine.ImportPlacementMode;
  setImportPlacementMode: (mode: engine.ImportPlacementMode) => void;
  /** `asReference`: lo importado entra como referencia (se ve y se mide, no se imprime). */
  importMeshFromDialog: (placement?: engine.ImportPlacementMode, options?: { asReference?: boolean }) => Promise<void>;
  importModelFiles: (files: ModelImportSource[], options?: ModelImportOptions) => Promise<boolean>;
  /** Reescala unos objetos ×factor como bloque, en un paso deshacible (corrección de unidades al importar). */
  rescaleObjects: (ids: readonly string[], factor: number) => boolean;
  /** Endereza lo importado de cada OBJ (sus piezas, con el giro que tenían al importarse; las que ya se giraron a mano no se tocan): −90° en X como bloque y apoyado en la cama, en un paso deshacible. */
  straightenImported: (files: readonly (readonly ImportedPose[])[]) => boolean;
  /** Exportación única (STL, 3MF, OBJ+MTL, GLB, PLY) de la selección o la escena. */
  exportModel: (request: ExportRequest) => Promise<boolean>;
  /** Con piezas de varias placas, un ZIP con un archivo por placa; `plateId` = solo esa placa (lote P6). */
  exportSceneStl: (onlySelected?: boolean, plateId?: string) => Promise<boolean>;
  /** Con piezas de varias placas, un 3MF con todas las placas; `plateId` = solo esa placa (lote P6). */
  /** `piecesAsObjects` en falso: cada parte de una pieza como un objeto suelto (por defecto, la pieza con sus partes). */
  exportScene3mf: (onlySelected?: boolean, plateId?: string, piecesAsObjects?: boolean) => Promise<boolean>;
  /** OBJ + MTL con el eje hacia arriba pedido (por defecto Z); con piezas de varias placas, un ZIP con un OBJ por placa. */
  exportSceneObj: (onlySelected?: boolean, plateId?: string, upAxis?: ObjUpAxis, fileName?: string) => Promise<boolean>;

  // Command Bus Unificado (UI, MCP y Chat IA)
  executeCommand: (
    req: BusCommandRequest,
    source?: CommandSourceType,
  ) => Promise<KuraCommandResponse>;
}
