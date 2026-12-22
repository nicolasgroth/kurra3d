/**
 * @file src/store/historyLabels.ts
 * @description Nombres legibles de los pasos del historial de deshacer. Un paso se nombra con la acción
 * repetible (F4) que lo registró, guardada aparte en un `WeakMap` (no cambia el contenido del paso ni retiene
 * memoria: muere con él); si no tiene nombre, se deduce comparando el estado antes y después (agregar,
 * eliminar, mover, rotar, escalar, editar malla, pintar…). `historyTimeline` arma la lista que muestra el
 * desplegable del historial: «Inicio» y cada acción con su posición, la actual marcada.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { t, type TranslationKey } from '../i18n';
import type { LanguageCode, SceneObject } from '../types/kura';
import type { ScenePlate } from '../types/plates';
import type { ProjectSceneSnapshot } from '../project/projectSchema';
import { isPaintDeltaStep, type HistoryStep } from './historySteps';
import { describePlateChange } from './plateHistoryLabels';
import { repeatLabel } from './repeatLabel';
import type { RepeatRecord } from './quickActionsTypes';

// Una importación tiene nombre en Deshacer, sin convertirla en una orden repetible con F4.
type ImportLabel = { kind: 'modelImport'; name: string; count: number };
// Un paso con nombre propio que no es una orden repetible (p. ej. «Patrón de A ×3»): el texto ya resuelto o una clave.
type NamedLabel = { kind: 'named'; text: string } | { kind: 'named'; key: TranslationKey };
const tags = new WeakMap<object, RepeatRecord | ImportLabel | NamedLabel>();

export function tagModelImport(step: HistoryStep, name: string, count: number) {
  tags.set(step, { kind: 'modelImport', name, count });
}

/** Nombra un paso con un texto propio (ya en el idioma de la escena, como un nombre de grupo) o una clave i18n. */
export function tagStepLabel(step: HistoryStep, label: { text: string } | { key: TranslationKey }) {
  tags.set(step, { kind: 'named', ...label });
}

/** Último paso empujado y cuándo: `record` (F4) lo nombra si llega enseguida. */
let lastPushed: { step: WeakRef<object>; at: number } | null = null;
/** Ventana para asociar el registro F4 al paso recién empujado (operaciones asíncronas incluidas). */
const TAG_WINDOW_MS = 15_000;

export function notePushedStep(step: HistoryStep): void {
  lastPushed = { step: new WeakRef(step), at: Date.now() };
}

/** Nombra el último paso empujado con la acción que lo registró, si es el último del pasado y no tiene nombre. */
export function tagLastPushedStep(rec: RepeatRecord, past: readonly HistoryStep[]): void {
  const step = lastPushed?.step.deref();
  if (!step || !lastPushed || Date.now() - lastPushed.at > TAG_WINDOW_MS) return;
  if (past[past.length - 1] !== step || tags.has(step)) return;
  tags.set(step, rec);
}

/** Pasos que volvieron explícita la placa implícita al editarla (lápiz de la tira): se llaman «Editar placa». */
const implicitPlateEdits = new WeakSet<object>();

/** Marca el último paso empujado como edición de la placa implícita (sin marca, de 0 a 1 placa es «Crear placa»). */
export function markImplicitPlateEdit(past: readonly HistoryStep[]): void {
  const step = past[past.length - 1];
  if (step) implicitPlateEdits.add(step);
}

/** Pasa el nombre de un paso a la instantánea que lo reemplaza al deshacer o rehacer. */
export function carryStepLabel(from: HistoryStep, to: HistoryStep): void {
  if (from === to) return;
  const rec = tags.get(from);
  if (rec) tags.set(to, rec);
  if (implicitPlateEdits.has(from)) implicitPlateEdits.add(to);
}

/**
 * Los trazos solo cambian colores. La instantánea completa más cercana del mismo
 * lado conserva las placas y sus piezas. En el límite se usa la escena actual.
 */
function plateNeighbor(steps: readonly HistoryStep[], index: number, direction: 1 | -1): ProjectSceneSnapshot | undefined {
  for (let n = index; n >= 0 && n < steps.length; n += direction) {
    const step = steps[n];
    if (!isPaintDeltaStep(step)) return step;
  }
  return undefined;
}

/** Grupos de un paso como texto comparable (las instantáneas copian los grupos: no sirve comparar referencias). */
const groupsOf = (step: HistoryStep | undefined, current: unknown): string =>
  JSON.stringify(step === undefined ? current ?? [] : isPaintDeltaStep(step) ? null : (step as ProjectSceneSnapshot).groups ?? []);

/** Placas de un paso (o las vigentes si no hay paso). */
const platesOf = (step: HistoryStep | undefined, current: readonly ScenePlate[] | undefined): readonly ScenePlate[] =>
  step === undefined ? current ?? [] : isPaintDeltaStep(step) ? [] : (step as ProjectSceneSnapshot).plates ?? [];

const differs = (a: readonly number[], b: readonly number[]) => a.some((v, i) => Math.abs(v - b[i]) > 1e-9);

/** Campos que ya se comparan aparte (o que solo derivan de la malla). */
const SKIP_KEYS = new Set(['mesh', 'position', 'rotation', 'scale', 'stats']);

/** Cambió algo más que la malla y la transformación (nombre, color, tipo, visibilidad…). Las instantáneas copian
 * los objetos, así que se compara campo a campo. */
function propsDiffer(a: SceneObject, b: SceneObject): boolean {
  const ra = a as unknown as Record<string, unknown>;
  const rb = b as unknown as Record<string, unknown>;
  for (const key of new Set([...Object.keys(ra), ...Object.keys(rb)])) {
    if (SKIP_KEYS.has(key)) continue;
    const va = ra[key];
    const vb = rb[key];
    if (va === vb) continue;
    if (typeof va === 'object' && typeof vb === 'object' && JSON.stringify(va) === JSON.stringify(vb)) continue;
    if (va === undefined && vb === undefined) continue;
    return true;
  }
  return false;
}

/** Deduce el nombre de una acción comparando los objetos antes y después. */
export function describeChange(
  language: LanguageCode,
  before: readonly SceneObject[],
  after: readonly SceneObject[],
  groupsChanged: boolean,
): string {
  const beforeById = new Map(before.map((o) => [o.id, o]));
  const afterIds = new Set(after.map((o) => o.id));
  const added = after.filter((o) => !beforeById.has(o.id));
  const removed = before.filter((o) => !afterIds.has(o.id));
  const many = (count: number) => t(language, 'ux7.menu.objects', { count });
  if (added.length > 0 && removed.length > 0) {
    return t(language, 'rediseno.history.step.replace', { name: removed.length === 1 ? removed[0].name : many(removed.length) });
  }
  if (added.length > 0) {
    return added.length === 1
      ? t(language, 'rediseno.history.step.add', { name: added[0].name })
      : t(language, 'rediseno.history.step.addMany', { count: added.length });
  }
  if (removed.length > 0) {
    return removed.length === 1
      ? t(language, 'rediseno.history.step.remove', { name: removed[0].name })
      : t(language, 'rediseno.history.step.removeMany', { count: removed.length });
  }
  const kinds = new Set<string>();
  let changed: SceneObject[] = [];
  for (const o of after) {
    const prev = beforeById.get(o.id);
    if (!prev || prev === o) continue;
    const kind = specificPropKind(prev, o) ?? (prev.mesh !== o.mesh
      ? 'mesh'
      : differs(prev.position, o.position)
        ? 'move'
        : differs(prev.rotation, o.rotation)
          ? 'rotate'
          : differs(prev.scale, o.scale)
            ? 'scale'
            : propsDiffer(prev, o)
              ? 'props'
              : null);
    if (!kind) continue;
    changed = [...changed, o];
    kinds.add(kind);
  }
  if (changed.length === 0) {
    return t(language, groupsChanged ? 'rediseno.history.step.groups' : 'rediseno.history.step.other');
  }
  const name = changed.length === 1 ? changed[0].name : many(changed.length);
  if (kinds.size === 1) {
    const [kind] = [...kinds];
    if (kind.startsWith('param:')) {
      const field = t(language, `inspector.params.field.${kind.slice(6)}` as TranslationKey);
      return changed.length === 1
        ? t(language, 'ux9.history.param', { param: lowerForSentence(language, field), name })
        : t(language, 'ux9.history.paramsMany', { count: changed.length });
    }
    if (kind in SPECIFIC_KEYS) {
      const keys = SPECIFIC_KEYS[kind as keyof typeof SPECIFIC_KEYS];
      return changed.length === 1
        ? t(language, keys.one, { name: changed[0].name })
        : t(language, keys.many, { count: changed.length });
    }
    return t(language, `rediseno.history.step.${kind}` as 'rediseno.history.step.move', { name });
  }
  return t(language, 'rediseno.history.step.many', { count: changed.length });
}

/** Rótulos de los cambios que dicen su acción real (uno o varios objetos). */
const SPECIFIC_KEYS = {
  rename: { one: 'ux9.history.rename', many: 'ux9.history.renameMany' },
  hide: { one: 'ux9.history.hide', many: 'ux9.history.hideMany' },
  show: { one: 'ux9.history.show', many: 'ux9.history.showMany' },
  lock: { one: 'ux9.history.lock', many: 'ux9.history.lockMany' },
  unlock: { one: 'ux9.history.unlock', many: 'ux9.history.unlockMany' },
  group: { one: 'ux9.history.groupOne', many: 'ux9.history.groupMany' },
  ungroup: { one: 'ux9.history.ungroupOne', many: 'ux9.history.ungroupMany' },
  color: { one: 'ux9.history.color', many: 'ux9.history.colorMany' },
  param: { one: 'ux9.history.params', many: 'ux9.history.paramsMany' },
} as const satisfies Record<string, { one: TranslationKey; many: TranslationKey }>;

/** En español, inglés y francés los nombres de campo van en minúscula dentro de la frase («Cambiar ancho de…»). */
const lowerForSentence = (language: LanguageCode, text: string) => (language === 'es' || language === 'en' || language === 'fr' ? text.toLocaleLowerCase(language) : text);

/** Parámetros de primitiva con rótulo propio en el inspector (`inspector.params.field.*`). */
const PARAM_LABELLED: ReadonlySet<string> = new Set(['width', 'height', 'depth', 'radius', 'outerRadius', 'innerRadius', 'tubeRadius', 'segments', 'sides', 'text', 'fontSize', 'letterSpacing', 'textAlign']);

const sameJson = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/**
 * Cambio con nombre propio entre dos versiones del mismo objeto: parámetro de primitiva, nombre, visibilidad,
 * bloqueo, pertenencia a un grupo o color. `null` si no es ninguno de ellos (o si cambiaron varias cosas a la vez).
 */
function specificPropKind(a: SceneObject, b: SceneObject): string | null {
  if (!sameJson(a.primitiveParams, b.primitiveParams)) {
    const keys = [...new Set([...Object.keys(a.primitiveParams ?? {}), ...Object.keys(b.primitiveParams ?? {})])] as Array<keyof NonNullable<SceneObject['primitiveParams']>>;
    const diffKeys = keys.filter((k) => !sameJson(a.primitiveParams?.[k], b.primitiveParams?.[k]));
    return diffKeys.length === 1 && PARAM_LABELLED.has(diffKeys[0]) ? `param:${diffKeys[0]}` : 'param';
  }
  if (a.mesh !== b.mesh || differs(a.position, b.position) || differs(a.rotation, b.rotation) || differs(a.scale, b.scale)) return null;
  const rest = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !SKIP_KEYS.has(k) && !sameJson((a as unknown as Record<string, unknown>)[k], (b as unknown as Record<string, unknown>)[k]));
  if (rest.length === 0) return null;
  if (rest.length === 1 || (rest.length === 2 && rest.includes('color') && rest.includes('materialPreset'))) {
    const key = rest[0];
    if (key === 'name') return 'rename';
    if (key === 'visible') return b.visible ? 'show' : 'hide';
    if (key === 'locked') return b.locked ? 'lock' : 'unlock';
    if (key === 'groupRef') return b.groupRef ? 'group' : 'ungroup';
    if (key === 'color' || key === 'materialPreset') return 'color';
  }
  return null;
}

export interface HistoryTimelineEntry {
  /** Posición a la que se vuelve al elegirla: 0 = inicio, `past.length` = estado actual. */
  position: number;
  label: string;
  /** Deshecha (se puede rehacer). */
  undone: boolean;
  current: boolean;
}

/**
 * Lista del historial para el desplegable: «Inicio» y cada acción, de la más antigua a la más nueva.
 * Muestra como mucho `max` acciones (las más cercanas al final); `hidden` dice cuántas quedaron fuera.
 */
export function historyTimeline(
  language: LanguageCode,
  state: { past: readonly HistoryStep[]; future: readonly HistoryStep[]; objects: readonly SceneObject[]; groups: unknown; plates?: readonly ScenePlate[] },
  max = 50,
  // Página opcional de la línea de tiempo. Calcular solo las etiquetas de esta página
  // evita comparar hasta 2000 instantáneas cada vez que se abre el historial.
  page?: number,
): { entries: HistoryTimelineEntry[]; hidden: number } {
  const { past, future, objects } = state;
  const total = past.length + future.length;
  const current = past.length;
  const label = (i: number): string => {
    // Acción i (1..total): de la posición i-1 a la i.
    const inPast = i <= past.length;
    const owner = inPast ? past[i - 1] : future[i - past.length - 1];
    const tag = tags.get(owner);
    if (tag?.kind === 'named') return 'text' in tag ? tag.text : t(language, tag.key);
    if (tag && tag.kind !== 'modelImport') return repeatLabel(language, tag);
    if (isPaintDeltaStep(owner)) {
      const name = objects.find((o) => o.id === owner.objectId)?.name ?? '';
      return t(language, 'rediseno.history.step.paint', { name });
    }
    const steps = inPast ? past : future;
    const adjacent = inPast ? i : i - past.length - 2;
    const neighbor = plateNeighbor(steps, adjacent, inPast ? 1 : -1);
    const beforeStep = inPast ? owner : neighbor;
    const afterStep = inPast ? neighbor : owner;
    const before = beforeStep?.objects ?? objects;
    const after = afterStep?.objects ?? objects;
    const beforePlates = platesOf(beforeStep, state.plates);
    const afterPlates = platesOf(afterStep, state.plates);
    // Crear, borrar o renombrar placas y mover piezas entre placas tienen nombre propio (sin placas, nunca entra).
    if (beforePlates.length > 0 || afterPlates.length > 0) {
      const plateLabel = describePlateChange(
        language, { plates: beforePlates, objects: before }, { plates: afterPlates, objects: after }, implicitPlateEdits.has(owner),
      );
      if (plateLabel) return plateLabel;
    }
    // Un 3MF que crea placas se identifica por el cambio de placa. En las demás
    // importaciones se conserva el nombre del archivo o el tamaño del lote.
    if (tag?.kind === 'modelImport') {
      return tag.count === 1 ? t(language, 'foco.history.import', { name: tag.name })
        : t(language, 'foco.history.importMany', { count: tag.count });
    }
    // No deducir otros cambios de geometría o color saltando trazos intermedios.
    if (steps[adjacent] && isPaintDeltaStep(steps[adjacent])) return t(language, 'rediseno.history.step.other');
    const groupsChanged = groupsOf(beforeStep, state.groups) !== groupsOf(afterStep, state.groups);
    return describeChange(language, before, after, groupsChanged);
  };
  const first = page === undefined ? Math.max(1, Math.min(current, total - max + 1)) : page * max + 1;
  const last = page === undefined ? total : Math.min(total, first + max - 1);
  const entries: HistoryTimelineEntry[] = [];
  if (first === 1) entries.push({ position: 0, label: t(language, 'rediseno.history.start'), undone: false, current: current === 0 });
  for (let i = first; i <= last; i += 1) {
    entries.push({ position: i, label: label(i), undone: i > current, current: i === current });
  }
  return { entries, hidden: first - 1 };
}
