/**
 * @file src/store/__tests__/sceneSnapshot.ts
 * @description Foto de la escena del store para las pruebas de ida y vuelta por 3MF (bandejas centradas): por cada
 * objeto, su caja de mundo, la ruta de grupos con su estado, visibilidad, bloqueo, rol, color y la clave de la otra
 * parte de su pieza. La clave de cada objeto es única aunque se repitan nombres: nombre, rol, visibilidad y el número de
 * aparición entre los que comparten esos tres (el 3MF de escena conserva ese orden relativo al escribir y al reabrir).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { expect } from 'vitest';
import { applyTransformToMesh } from '../../engine/primitives';
import type { SceneObject } from '../../types/kura';
import { store } from './storeTestUtils';

export interface ObjectSnapshot {
  box: number[];
  group: string;
  visible: boolean;
  locked: boolean;
  role: SceneObject['role'];
  color: string;
  partners: string[];
}

/** Caja de mundo [mín X, Y, Z, máx X, Y, Z] del objeto. */
export function worldBoxOf(o: SceneObject): number[] {
  const p = applyTransformToMesh(o.mesh, o.position, o.rotation, o.scale).positions;
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 3) for (let a = 0; a < 3; a++) {
    box[a] = Math.min(box[a], p[i + a]);
    box[a + 3] = Math.max(box[a + 3], p[i + a]);
  }
  return box;
}

/** Foto de la escena actual del store, por clave única de objeto. */
export function sceneSnapshot(): Map<string, ObjectSnapshot> {
  const { objects, groups } = store();
  const byId = new Map(groups.map((g) => [g.id, g]));
  const path = (id?: string, depth = 0): string => {
    const g = id && depth <= groups.length ? byId.get(id) : undefined;
    return g ? `${path(g.parentId, depth + 1)}/${g.name}(${g.visible ? 'v' : 'h'}${g.locked ? 'l' : ''}${g.collapsed ? 'c' : ''})` : '';
  };
  const seen = new Map<string, number>();
  const keyOf = new Map(objects.map((o) => {
    const base = `${o.name}|${o.role}|${o.visible}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return [o.id, `${base}#${n}`];
  }));
  return new Map(objects.map((o) => [keyOf.get(o.id)!, {
    box: worldBoxOf(o),
    group: path(o.groupRef),
    visible: o.visible,
    locked: o.locked,
    role: o.role,
    color: o.color,
    partners: o.pieceRef ? objects.filter((x) => x.id !== o.id && x.pieceRef === o.pieceRef).map((x) => keyOf.get(x.id)!).sort() : [],
  }]));
}

/** Misma escena: mismas claves y, por objeto, mismo estado y caja de mundo con tolerancia `tolMm`. */
export function expectSameScene(after: Map<string, ObjectSnapshot>, before: Map<string, ObjectSnapshot>, tolMm: number): void {
  expect([...after.keys()].sort()).toEqual([...before.keys()].sort());
  for (const [key, b] of before) {
    const a = after.get(key)!;
    expect({ ...a, box: null }, key).toEqual({ ...b, box: null });
    a.box.forEach((v, k) => expect(Math.abs(v - b.box[k]), `${key} ${k}`).toBeLessThan(tolMm));
  }
}
