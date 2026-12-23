/**
 * @file src/store/holeScopeLabel.ts
 * @description Cuántas restas aplicará «Aplicar restas» y cómo rotular el botón. Usa la misma regla que la acción
 * (`resolveHoleScope` + `touchingHoleScope`): con 2 o más piezas seleccionadas solo cuentan las de la selección, y
 * solo los negativos que tocan algún sólido se consumen. Así el número del botón es lo que de verdad se aplica.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { addonPostHostId, withAddonPosts } from '../core/operations/addonPostMerge';
import { boxesOverlap } from '../core/scene/overlap';
import { resolveHoleScope, touchingHoleScope } from '../core/scene/sceneRules';
import { t, type TranslationKey } from '../i18n';
import type { LanguageCode, SceneObject } from '../types/kura';
import { tCount } from '../utils/plural';

export interface ApplyHolesInfo {
  /** Negativos que la acción consumirá (los que tocan un sólido del alcance); si ninguno toca, los del alcance. */
  count: number;
  /** El alcance es la selección y no toda la escena. */
  fromSelection: boolean;
}

export function applyHolesInfo(objects: readonly SceneObject[], selectedIds: readonly string[]): ApplyHolesInfo {
  const scope = resolveHoleScope([...objects], [...selectedIds]);
  const touching = touchingHoleScope(scope.solids, scope.holes).holes.length;
  return { count: touching > 0 ? touching : scope.holes.length, fromSelection: selectedIds.length >= 2 };
}

/** «Aplicar 3 restas» o, con una selección de 2+ piezas, «Aplicar 3 restas de la selección». */
export function applyHolesLabel(language: LanguageCode, objects: readonly SceneObject[], selectedIds: readonly string[]): string {
  const { count, fromSelection } = applyHolesInfo(objects, selectedIds);
  const keys: { one: TranslationKey; other: TranslationKey } = fromSelection
    ? { one: 'inspector.op.applyBooleansSel.one', other: 'inspector.op.applyBooleansSel.other' }
    : { one: 'inspector.op.applyBooleansN.one', other: 'inspector.op.applyBooleansN.other' };
  return tCount(language, keys, count);
}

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
  for (const hole of touching.holes) {
    const hit = new Set(solids.filter((s) => boxesOverlap(s, hole)).map((s) => {
      const host = addonPostHostId(s);
      return host && byId.has(host) ? host : s.id;
    }));
    const targets = solids.filter((s) => hit.has(s.id));
    const key = targets.map((s) => s.id).join('|');
    const group = groups.get(key) ?? { holes: [], targets };
    group.holes.push(hole);
    groups.set(key, group);
  }
  const lines: string[] = [];
  const list = [...groups.values()];
  const affected = [...new Set(list.flatMap((g) => [...g.holes, ...g.targets]))];
  if (list.length > MAX_GROUPS) {
    const targets = solids.filter((s) => affected.includes(s));
    lines.push(t(language, 'holeScope.many', { holes: nameList(language, touching.holes), solids: nameList(language, targets) }));
  } else if (list.length > 0) {
    const pairs = list
      .map((g) => t(language, 'holeScope.pair', { holes: nameList(language, g.holes), solids: nameList(language, g.targets) }))
      .reduce((a, b) => t(language, 'holeScope.join', { a, b }));
    lines.push(t(language, 'holeScope.will', { pairs }));
  }
  const idle = scope.holes.filter((h) => !touching.holes.includes(h));
  if (idle.length) lines.push(tCount(language, { one: 'holeScope.idle.one', other: 'holeScope.idle.other' }, idle.length, { names: nameList(language, idle) }));
  return [...lines, ...offscreenLine(language, affected, offscreen)];
}

/** Frases de Restar entre piezas elegidas (base y herramientas): qué se quita de la base, o que no se tocan. */
export function subtractScopeLines(
  language: LanguageCode, base: SceneObject, tools: readonly SceneObject[], offscreen: ReadonlySet<string> = NONE,
): string[] {
  const touching = tools.filter((tool) => boxesOverlap(base, tool));
  const idle = tools.filter((tool) => !touching.includes(tool));
  const lines: string[] = [];
  if (touching.length) lines.push(t(language, 'holeScope.subtract', { tools: nameList(language, touching), base: base.name }));
  if (idle.length) {
    const keys = { one: 'holeScope.subtractIdle.one', other: 'holeScope.subtractIdle.other' } as const;
    lines.push(tCount(language, keys, idle.length, { names: nameList(language, idle), base: base.name }));
  }
  return [...lines, ...offscreenLine(language, touching.length ? [base, ...touching] : [], offscreen)];
}
