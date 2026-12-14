/**
 * @file src/engine/repair/holeStitch.ts
 * @description Costura de grietas sin área (grietas en T): un bucle de borde cuyos vértices son todos colineales dentro de
 * la tolerancia no se tapa (la tapa solo podría tener área cero), se cose. Cada arista del bucle se parte en los vértices
 * del otro lado que caen dentro de ella, partiendo también su triángulo en abanico desde el vértice opuesto; así los dos
 * lados quedan con los mismos vértices y cada arista con sus dos caras, sin triángulos nuevos de área cero. Vértices de los
 * dos lados que coinciden a `CLOSURE_WELD_MM` a lo largo de la grieta se funden. La tolerancia solo mide cuánto puede
 * apartarse un vértice de la recta: así se cose también una grieta más corta que ella. Si el bucle no es una grieta simple (se dobla
 * sobre sí, un triángulo tiene dos aristas en él o fundir colapsaría un triángulo) no se toca y se tapa como siempre.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { CLOSURE_WELD_MM } from './meshTopology';
import type { RepairWork } from './repairShells';
import { VertexTriangles } from './vertexTriangles';

/** Triángulos de cada vértice, armados la primera vez que una costura funde vértices (una vez por ronda de `fillHoles`). */
export interface LazyVertexTriangles {
  index: VertexTriangles | null;
}

const pt = (p: ArrayLike<number>, v: number): [number, number, number] => [p[v * 3], p[v * 3 + 1], p[v * 3 + 2]];
const dist2 = (a: number[], b: number[]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/** Parámetro a lo largo de la grieta de cada vértice del bucle, o `null` si el bucle no es colineal dentro de `tolMm`. */
function crackParameters(p: ArrayLike<number>, loop: readonly number[], tolMm: number): Map<number, number> | null {
  const far = (from: number[]) => loop.reduce((best, v) => (dist2(pt(p, v), from) > dist2(pt(p, best), from) ? v : best), loop[0]);
  const a = pt(p, far(pt(p, loop[0])));
  const b = pt(p, far(a));
  const len = Math.sqrt(dist2(a, b));
  if (len <= CLOSURE_WELD_MM) return null;
  const dir = [0, 1, 2].map((k) => (b[k] - a[k]) / len);
  const t = new Map<number, number>();
  for (const v of loop) {
    const q = pt(p, v);
    const d = [0, 1, 2].map((k) => q[k] - a[k]);
    const s = d[0] * dir[0] + d[1] * dir[1] + d[2] * dir[2];
    const off = [0, 1, 2].map((k) => d[k] - s * dir[k]);
    if (off[0] ** 2 + off[1] ** 2 + off[2] ** 2 > tolMm * tolMm) return null;
    t.set(v, s);
  }
  return t;
}

/** El bucle sube una vez y baja una vez a lo largo de la grieta (no se dobla sobre sí). */
function isSimpleCrack(loop: readonly number[], t: Map<number, number>, tolMm: number): boolean {
  let changes = 0;
  let last = 0;
  for (let i = 0; i < loop.length; i++) {
    const dt = t.get(loop[(i + 1) % loop.length])! - t.get(loop[i])!;
    const sign = dt > tolMm ? 1 : dt < -tolMm ? -1 : 0;
    if (sign === 0) continue;
    if (last !== 0 && sign !== last) changes++;
    last = sign;
  }
  // El cambio entre la última arista y la primera cierra el ciclo.
  const firstSign = (() => {
    for (let i = 0; i < loop.length; i++) {
      const dt = t.get(loop[(i + 1) % loop.length])! - t.get(loop[i])!;
      if (Math.abs(dt) > tolMm) return Math.sign(dt);
    }
    return 0;
  })();
  if (firstSign !== 0 && firstSign !== last) changes++;
  return changes === 2;
}

/**
 * Cose el bucle `loop` (vértices en el sentido de sus semi-aristas de borde) si es una grieta sin área. `boundaryHe`: la
 * semi-arista de borde de cada arista abierta, con clave `"desde,hasta"`. `vt`: triángulos de cada vértice, compartidos en la
 * ronda; se arman solo si hay que fundir vértices y se mantienen al día (así fundir recorre los triángulos de los vértices
 * fundidos, no todos). Modifica `w` y devuelve los triángulos agregados, o `-1` si el bucle no es una grieta que se pueda
 * coser (entonces `w` no cambia).
 */
export function stitchCrack(
  w: RepairWork,
  loop: readonly number[],
  tolMm: number,
  boundaryHe: ReadonlyMap<string, number>,
  vt: LazyVertexTriangles,
): number {
  if (loop.length < 3) return -1;
  const t = crackParameters(w.p, loop, tolMm);
  if (!t || !isSimpleCrack(loop, t, CLOSURE_WELD_MM)) return -1;
  // Vértices en la misma posición a lo largo de la grieta (a `CLOSURE_WELD_MM`): uno solo (el de menor índice).
  const sorted = [...new Set(loop)].sort((x, y) => t.get(x)! - t.get(y)!);
  const rep = new Map<number, number>();
  const reps: number[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const v = sorted[i];
    if (i > 0 && t.get(v)! - t.get(sorted[i - 1])! <= CLOSURE_WELD_MM) {
      const r = rep.get(sorted[i - 1])!;
      if (v < r) {
        for (const [k, x] of rep) if (x === r) rep.set(k, v);
        reps[reps.length - 1] = v;
        rep.set(v, v);
      } else rep.set(v, r);
    } else {
      rep.set(v, v);
      reps.push(v);
    }
  }
  const R = (v: number) => rep.get(v) ?? v;
  // Triángulo dueño de cada arista del bucle (la semi-arista de borde misma); ninguno puede tener dos, ni colapsar al fundir.
  const next = (h: number) => h - (h % 3) + ((h % 3) + 1) % 3;
  const owner = loop.map((u, i) => {
    const v = loop[(i + 1) % loop.length];
    const h = boundaryHe.get(`${u},${v}`);
    return h !== undefined && w.tris[h] === u && w.tris[next(h)] === v ? h : -1;
  });
  if (owner.some((h) => h < 0) || new Set(owner.map((h) => (h / 3) | 0)).size < owner.length) return -1;
  const merged = new Set([...rep].filter(([k, v]) => k !== v).map(([k]) => k));
  if (merged.size > 0) {
    const index = (vt.index ??= new VertexTriangles(w.tris, w.p.length / 3));
    const near = [...new Set([...merged].flatMap((v) => index.of(v)))];
    for (const tri of near) {
      const vs = [w.tris[tri * 3], w.tris[tri * 3 + 1], w.tris[tri * 3 + 2]];
      if (vs.some((v) => merged.has(v)) && new Set(vs.map(R)).size < 3) return -1;
    }
    for (const tri of near) {
      for (let c = 0; c < 3; c++) {
        const v = w.tris[tri * 3 + c];
        if (!merged.has(v)) continue;
        w.tris[tri * 3 + c] = R(v);
        index.add(R(v), tri);
      }
    }
  }
  // Partir la arista `from→to` de cada dueño en los vértices de la grieta que caen dentro.
  let added = 0;
  for (const h of owner) {
    const tri = (h / 3) | 0;
    const c = h % 3;
    const from = w.tris[tri * 3 + c];
    const to = w.tris[tri * 3 + ((c + 1) % 3)];
    const apex = w.tris[tri * 3 + ((c + 2) % 3)];
    const [t0, t1] = [t.get(from)!, t.get(to)!];
    const inner = reps.filter((v) => v !== from && v !== to && Math.min(t0, t1) + CLOSURE_WELD_MM < t.get(v)! && t.get(v)! < Math.max(t0, t1) - CLOSURE_WELD_MM);
    if (inner.length === 0) continue;
    inner.sort((x, y) => (t0 < t1 ? t.get(x)! - t.get(y)! : t.get(y)! - t.get(x)!));
    const chain = [from, ...inner, to];
    w.tris[tri * 3] = chain[0];
    w.tris[tri * 3 + 1] = chain[1];
    w.tris[tri * 3 + 2] = apex;
    vt.index?.add(chain[1], tri);
    for (let k = 1; k + 1 < chain.length; k++) {
      const nt = w.src.length;
      w.tris.push(chain[k], chain[k + 1], apex);
      w.src.push(w.src[tri]);
      for (const v of [chain[k], chain[k + 1], apex]) vt.index?.add(v, nt);
      added++;
    }
  }
  return added;
}
