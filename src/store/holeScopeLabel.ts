/**
 * @file src/store/holeScopeLabel.ts
 * @description Cuántas restas aplicará «Aplicar restas» y cómo rotular el botón. Usa la misma regla que la acción
 * (`resolveHoleScope` + `touchingHoleScope`): con 2 o más piezas seleccionadas solo cuentan las de la selección, y
 * solo los negativos que tocan algún sólido se consumen. Así el número del botón es lo que de verdad se aplica. Donde el
 * contacto solo se sabe al restar (`subtractContact` responde «maybe»), la frase lo dice en vez de afirmar el corte.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { addonPostHostId, withAddonPosts } from '../core/operations/addonPostMerge';
import { resolveHoleScope, touchingHoleScope } from '../core/scene/sceneRules';
import { t, type TranslationKey } from '../i18n';
import { subtractContact } from '../core/scene/subtractContact';
import type { LanguageCode, SceneObject } from '../types/kura';
import { tCount } from '../utils/plural';
import type { KuraStoreState } from './storeTypes';

export interface ApplyHolesInfo {
  /** Negativos que la acción consumirá (los que cortan, o podrían cortar, un sólido del alcance); si ninguno toca, los del alcance. */
  count: number;
  /** El alcance es la selección y no toda la escena. */
  fromSelection: boolean;
  /** Hay al menos una resta y una pieza en el alcance. Si no, los botones no se muestran: no harían nada. */
  available: boolean;
}

export function applyHolesInfo(objects: readonly SceneObject[], selectedIds: readonly string[]): ApplyHolesInfo {
  const scope = resolveHoleScope([...objects], [...selectedIds]);
  const touching = touchingHoleScope(scope.solids, scope.holes).holes.length;
  return {
    count: touching > 0 ? touching : scope.holes.length,
    fromSelection: selectedIds.length >= 2,
    available: scope.solids.length > 0 && scope.holes.length > 0,
  };
}

/** «Aplicar 3 restas» o, con una selección de 2+ piezas, «Aplicar 3 restas de la selección». */
export function applyHolesLabel(language: LanguageCode, objects: readonly SceneObject[], selectedIds: readonly string[]): string {
  const { count, fromSelection } = applyHolesInfo(objects, selectedIds);
  const keys: { one: TranslationKey; other: TranslationKey } = fromSelection
    ? { one: 'inspector.op.applyBooleansSel.one', other: 'inspector.op.applyBooleansSel.other' }
    : { one: 'inspector.op.applyBooleansN.one', other: 'inspector.op.applyBooleansN.other' };
  return tCount(language, keys, count);
}

/** El rótulo que muestra el botón del visor ahora mismo: los avisos lo nombran tal como se ve. */
export const applyHolesLabelNow = (s: Pick<KuraStoreState, 'language' | 'objects' | 'selectedIds'>): string =>
  applyHolesLabel(s.language, s.objects, s.selectedIds);

/** Aviso al agregar una pieza negativa. Nombra el botón solo si se ve; si no hay de qué restarla todavía, dice qué falta. */
export const negativeAddedText = (
  s: Pick<KuraStoreState, 'language' | 'objects' | 'selectedIds'>, key: TranslationKey, params: Record<string, string> = {},
): string =>
  applyHolesInfo(s.objects, s.selectedIds).available
    ? t(s.language, key, { ...params, button: applyHolesLabelNow(s) })
    : t(s.language, 'toast.negativeAddedNoPiece');

const NONE: ReadonlySet<string> = new Set();

/** «A», «A y B» o «A, B y 2 más». */
function nameList(language: LanguageCode, pieces: readonly SceneObject[]): string {
  const [a, b] = pieces.map((o) => o.name);
  if (pieces.length <= 1) return a ?? '';
  if (pieces.length === 2) return t(language, 'holeScope.listTwo', { a, b });
  return t(language, 'holeScope.listMore', { a, b, count: pieces.length - 2 });
}

function offscreenLine(language: LanguageCode, pieces: readonly SceneObject[], offscreen: ReadonlySet<string>): string[] {
  const hidden = pieces.filter((o) => offscreen.has(o.id));
  return hidden.length ? [t(language, 'holeScope.offscreen', { names: nameList(language, hidden) })] : [];
}

/** «Las cajas de X e Y se cruzan: se comprobará al aplicar», para lo que no se pudo demostrar. */
function maybeLine(language: LanguageCode, holes: readonly SceneObject[], solids: readonly SceneObject[]): string[] {
  return holes.length ? [t(language, 'holeScope.maybe', { holes: nameList(language, holes), solids: nameList(language, solids) })] : [];
}

/** Pares que se dicen uno por uno antes de resumirlos. */
const MAX_GROUPS = 3;

/**
 * Frases de «Aplicar restas», con el mismo alcance que la acción: qué negativos se restan de qué piezas, cuáles no
 * tocan ninguna y cuáles de las afectadas están fuera de la vista. Los negativos que cortan las mismas piezas se agrupan,
 * para no insinuar que todos cortan todas. Un poste de torreta se nombra por su pieza (se unen al restar).
 */
export function holeScopeLines(
  language: LanguageCode, objects: readonly SceneObject[], selectedIds: readonly string[], offscreen: ReadonlySet<string> = NONE,
): string[] {
  const scope = resolveHoleScope([...objects], [...selectedIds]);
  if (scope.solids.length === 0 || scope.holes.length === 0) return [];
  const touching = touchingHoleScope(scope.solids, scope.holes);
  const solids = withAddonPosts(scope.solids, touching.solids);
  const byId = new Map(solids.map((o) => [o.id, o]));
  const groups = new Map<string, { holes: SceneObject[]; targets: SceneObject[] }>();
  const named = (hole: SceneObject, sure: boolean) => {
    const hit = new Set(touching.pairs.filter((p) => p.hole === hole && p.sure === sure).map(({ solid }) => {
      const host = addonPostHostId(solid);
      return host && byId.has(host) ? host : solid.id;
    }));
    return solids.filter((s) => hit.has(s.id));
  };
  for (const hole of touching.holes) {
    const targets = named(hole, true);
    if (targets.length === 0) continue;
    const key = targets.map((s) => s.id).join('|');
    const group = groups.get(key) ?? { holes: [], targets };
    group.holes.push(hole);
    groups.set(key, group);
  }
  const lines: string[] = [];
  const list = [...groups.values()];
  // Una torreta puede cortarse seguro en su poste y no saberse en su pieza: ya está dicha.
  const unsure = (hole: SceneObject) => named(hole, false).filter((s) => !named(hole, true).includes(s));
  const doubtful = touching.holes.filter((h) => unsure(h).length > 0);
  const doubtfulSolids = solids.filter((s) => doubtful.some((h) => unsure(h).includes(s)));
  const affected = [...new Set([...list.flatMap((g) => [...g.holes, ...g.targets]), ...doubtful, ...doubtfulSolids])];
  if (list.length > MAX_GROUPS) {
    const holes = touching.holes.filter((h) => list.some((g) => g.holes.includes(h)));
    const targets = solids.filter((s) => list.some((g) => g.targets.includes(s)));
    lines.push(t(language, 'holeScope.many', { holes: nameList(language, holes), solids: nameList(language, targets) }));
  } else if (list.length > 0) {
    const pairs = list
      .map((g) => t(language, 'holeScope.pair', { holes: nameList(language, g.holes), solids: nameList(language, g.targets) }))
      .reduce((a, b) => t(language, 'holeScope.join', { a, b }));
    lines.push(t(language, 'holeScope.will', { pairs }));
  }
  lines.push(...maybeLine(language, doubtful, doubtfulSolids));
  const idle = scope.holes.filter((h) => !touching.holes.includes(h));
  if (idle.length) lines.push(tCount(language, { one: 'holeScope.idle.one', other: 'holeScope.idle.other' }, idle.length, { names: nameList(language, idle) }));
  return [...lines, ...offscreenLine(language, affected, offscreen)];
}

/** Frases de Restar entre piezas elegidas (base y herramientas): qué se quita de la base, o que no se tocan. */
export function subtractScopeLines(
  language: LanguageCode, base: SceneObject, tools: readonly SceneObject[], offscreen: ReadonlySet<string> = NONE,
): string[] {
  const by = (contact: ReturnType<typeof subtractContact>) => tools.filter((tool) => subtractContact(base, tool) === contact);
  const touching = by('cuts');
  const doubtful = by('maybe');
  const idle = by('none');
  const lines: string[] = [];
  if (touching.length) lines.push(t(language, 'holeScope.subtract', { tools: nameList(language, touching), base: base.name }));
  lines.push(...maybeLine(language, doubtful, [base]));
  if (idle.length) {
    const keys = { one: 'holeScope.subtractIdle.one', other: 'holeScope.subtractIdle.other' } as const;
    lines.push(tCount(language, keys, idle.length, { names: nameList(language, idle), base: base.name }));
  }
  return [...lines, ...offscreenLine(language, touching.length + doubtful.length ? [base, ...touching, ...doubtful] : [], offscreen)];
}
