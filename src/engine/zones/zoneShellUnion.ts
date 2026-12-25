/**
 * @file src/engine/zones/zoneShellUnion.ts
 * @description Dividir por zonas con cáscaras que se cruzan: une las cáscaras del sólido de zonas antes de cortar, igual
 * que Dividir por cama (`../split/splitShellUnion.ts`). La unión de Manifold conserva `runOriginalID`, así que cada
 * triángulo sigue en su zona. Si dos árboles de zonas (zonas unidas por fronteras) quedan en un mismo cuerpo, pasan a ser
 * un solo árbol: el corte de cada frontera se hace sobre ese cuerpo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { EngineWarning } from '../engineErrors';
import { assignCavities } from '../cavityAssignment';
import { uniteCrossedShells, type ShellUnionOptions } from '../split/splitShellUnion';
import { zoneAreas, type ZoneSolid } from './zoneSolid';

export interface ZoneShellUnion {
  zs: ZoneSolid;
  /** Árbol de cada zona tras la unión (dos árboles en un mismo cuerpo comparten raíz). */
  tree: Int32Array;
  originalVolume: number;
  /** Volumen del sólido unido, solo si se unió. */
  realVolume?: number;
  warning?: EngineWarning;
  /** `CAVITIES_CROSSED`: huecos que se cruzan dentro de una misma parte; el volumen es aproximado. */
  cavitiesWarning?: EngineWarning;
}

/** Junta los árboles cuyas zonas quedaron en un mismo cuerpo de `solid`. */
function treesByBody(wasm: ManifoldToplevel, solid: Manifold, zs: ZoneSolid, tree: Int32Array): Int32Array {
  const parent = new Map<number, number>();
  const find = (x: number): number => {
    const p = parent.get(x) ?? x;
    if (p === x) return x;
    const r = find(p);
    parent.set(x, r);
    return r;
  };
  const comps = solid.decompose();
  try {
    const { host } = assignCavities(wasm, comps);
    comps.forEach((c, i) => {
      if (host[i] !== i) return;
      const { byZone } = zoneAreas(c, zs);
      const roots = [...new Set(Array.from(byZone.keys()).filter((k) => byZone[k] > 0).map((k) => find(tree[k])))];
      for (const r of roots.slice(1)) parent.set(r, roots[0]);
    });
  } finally {
    for (const c of comps) c.delete();
  }
  return Int32Array.from(tree, (r) => find(r));
}

/**
 * Une las cáscaras que se cruzan del sólido de zonas. Se queda con `zs.solid`: si se unió, lo libera y devuelve el
 * sólido unido en `zs`.
 */
export function uniteZoneShells(wasm: ManifoldToplevel, zs: ZoneSolid, tree: Int32Array, opts: ShellUnionOptions): ZoneShellUnion {
  let r: ReturnType<typeof uniteCrossedShells>;
  try {
    r = uniteCrossedShells(wasm, zs.solid, opts);
  } catch (err) {
    zs.solid.delete();
    throw err;
  }
  const info = {
    originalVolume: r.originalVolume,
    ...(r.warning ? { warning: r.warning } : {}),
    ...(r.cavitiesWarning ? { cavitiesWarning: r.cavitiesWarning } : {}),
  };
  if (r.solid === zs.solid) return { zs, tree, ...info };
  zs.solid.delete();
  const united = { ...zs, solid: r.solid };
  try {
    return { zs: united, tree: treesByBody(wasm, r.solid, united, tree), realVolume: r.realVolume, ...info };
  } catch (err) {
    r.solid.delete();
    throw err;
  }
}
