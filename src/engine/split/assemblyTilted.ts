/**
 * @file src/engine/split/assemblyTilted.ts
 * @description Medidas de la validación de armado para uniones en planos a mano inclinados (`AssemblyJointInput.normal`):
 * hueco entre las caras a lo largo de la normal, extremos de la cápsula del conector a lo largo de la normal y
 * qué triángulos de una pieza son su propia cara de unión o el propio conector (no cuentan como pared exterior),
 * y el barrido de montaje de la pieza que entra por la cara inclinada (`tiltedShadows`: por la normal, no por el eje).
 * Las uniones rectas siguen con las medidas por eje de `validateAssembly.ts` y `assemblyConnectors.ts`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Vec3 } from '../../types/kura';
import type { AssemblyDirection, AssemblyJointInput, AssemblyStep } from './assemblyTypes';
import { sweepAlong, type VoxelGrid } from './assemblyVoxels';
import { protrusionBlockers, protrusionSamples } from './assemblyProtrusions';

const AXIS_INDEX = { x: 0, y: 1, z: 2 } as const;

/**
 * Sombras de barrido corregidas para las uniones inclinadas. El orden de montaje nombra la entrada por una cara
 * inclinada con su eje base (la baja entra a +eje, la alta a −eje), pero la pieza entra de verdad por la normal de
 * la cara, con macho y alojamiento coaxiales. Para esa pieza y esa dirección: (1) la vecina de la unión no cuenta
 * como obstáculo (el barrido por eje veía al conector inclinado atravesarla; las piezas están separadas por el
 * plano), y (2) se suman las piezas que topa el barrido real a lo largo de la normal (`sweepAlong`). Así el orden
 * solo acepta entrar por una cara inclinada si el camino por la normal está libre. Se conserva también el barrido por
 * el eje (conservador: vale si la pieza entra por el eje con la unión pegada). Devuelve una copia (la rejilla guardada
 * no cambia).
 */
export function tiltedShadows(
  shadows: Array<Map<AssemblyDirection, Set<number>>>, joints: AssemblyJointInput[], grid: VoxelGrid | null,
): Array<Map<AssemblyDirection, Set<number>>> {
  const tilted = joints.filter((j) => j.normal && j.normal[AXIS_INDEX[j.axis]] > 1e-9);
  if (tilted.length === 0 || shadows.length === 0) return shadows;
  const out = shadows.map((m) => new Map([...m].map(([d, s]) => [d, new Set(s)])));
  // Por pieza y dirección: movimiento real (normal con signo) y vecinas al otro lado de esa cara
  const entries = new Map<string, { p: number; dir: AssemblyDirection; move: Vec3; partners: Set<number> }>();
  for (const j of tilted) {
    const n = j.normal!;
    for (const [p, q, sign] of [[j.a.part, j.b.part, 1], [j.b.part, j.a.part, -1]] as const) {
      const dir = `${sign > 0 ? '+' : '-'}${j.axis}` as AssemblyDirection;
      const key = `${p}|${dir}`;
      const e = entries.get(key) ?? { p, dir, move: [n[0] * sign, n[1] * sign, n[2] * sign] as Vec3, partners: new Set<number>() };
      e.partners.add(q);
      entries.set(key, e);
    }
  }
  const samples = grid ? protrusionSamples(joints) : [];
  for (const e of entries.values()) {
    const s = out[e.p]?.get(e.dir);
    if (!s) continue;
    for (const q of e.partners) s.delete(q);
    if (!grid) continue;
    for (const q of sweepAlong(grid, e.p, e.move)) if (!e.partners.has(q)) s.add(q);
    // Machos que asoman de piezas puestas en el camino por la normal (la pareja coaxial ya está descartada)
    for (const q of protrusionBlockers(grid, samples, e.move).get(e.p) ?? []) s.add(q);
  }
  return out;
}

const dotAt = (w: ArrayLike<number>, o: number, n: readonly number[]) => w[o] * n[0] + w[o + 1] * n[1] + w[o + 2] * n[2];

/** Hueco (mm) entre la cara alta de `a` (sin el entorno de sus conectores, radio `r`) y la cara baja de `b`, a lo largo de `n`. */
export function tiltedGap(j: AssemblyJointInput, n: readonly number[], wa: Float64Array, wb: Float64Array, r: number): number | null {
  const centers = r > 0 ? j.connectorCenters : [];
  let top = -Infinity;
  for (let i = 0; i < wa.length; i += 3) {
    let inside = false;
    for (let c = 0; c < centers.length && !inside; c++) {
      const dx = wa[i] - centers[c][0], dy = wa[i + 1] - centers[c][1], dz = wa[i + 2] - centers[c][2];
      const along = dx * n[0] + dy * n[1] + dz * n[2];
      inside = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - along * along)) <= r;
    }
    if (!inside) top = Math.max(top, dotAt(wa, i, n));
  }
  let bottom = Infinity;
  for (let i = 0; i < wb.length; i += 3) bottom = Math.min(bottom, dotAt(wb, i, n));
  return Number.isFinite(top) && Number.isFinite(bottom) ? bottom - top : null;
}

/** Extremos de la cápsula de un conector a lo largo de la normal: `back` bajo la cara y `reach` sobre ella. */
export function tiltedCapsuleEnds(c: Vec3, n: readonly number[], back: number, reach: number): { p: Vec3; q: Vec3; plane: number } {
  return {
    p: [c[0] - n[0] * back, c[1] - n[1] * back, c[2] - n[2] * back],
    q: [c[0] + n[0] * reach, c[1] + n[1] * reach, c[2] + n[2] * reach],
    plane: c[0] * n[0] + c[1] * n[1] + c[2] * n[2],
  };
}

/** Predicados de la pared de una cápsula inclinada: vértice sobre la cara de unión y vértice del propio conector. */
export function tiltedWallTests(cap: { p: Vec3; q: Vec3; r: number; plane: number; normal: Vec3 }) {
  const n = cap.normal;
  const sp = dotAt(cap.p, 0, n);
  const sq = dotAt(cap.q, 0, n);
  const lo = Math.min(sp, sq) - 0.35;
  const hi = Math.max(sp, sq) + 0.35;
  return {
    onFace: (w: ArrayLike<number>, o: number) => Math.abs(dotAt(w, o, n) - cap.plane) < 0.05,
    own: (w: ArrayLike<number>, o: number) => {
      const dx = w[o] - cap.p[0], dy = w[o + 1] - cap.p[1], dz = w[o + 2] - cap.p[2];
      const along = dx * n[0] + dy * n[1] + dz * n[2];
      const radial = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - along * along));
      const s = along + sp;
      return radial <= cap.r + 0.35 && s >= lo && s <= hi;
    },
  };
}

/** Unión inclinada que obliga a entrar por la normal de su cara (con conector, salvo imán y cola de milano, o solape). */
const movesByNormal = (j: AssemblyJointInput) => Boolean(j.normal) && (j.kind === 'lap'
  || (j.kind === 'connector' && j.connector !== null && j.connector.type !== 'magnet' && j.connector.type !== 'dovetail'));

/**
 * Vector de entrada real de cada paso del orden (`AssemblyStep.vector`): la normal de la cara (con signo) si la pieza
 * entra por una unión inclinada no pegada hacia una pieza ya puesta; si no, el eje de su dirección. La base no lleva.
 */
export function withEntryVectors(order: AssemblyStep[], joints: AssemblyJointInput[], glued: ReadonlySet<string>): AssemblyStep[] {
  const placed = new Set<number>();
  return order.map((s, i) => {
    const prev = new Set(placed);
    placed.add(s.part);
    if (i === 0) return s;
    const j = joints.find((x) => movesByNormal(x) && !glued.has(x.label)
      && ((x.a.part === s.part && prev.has(x.b.part)) || (x.b.part === s.part && prev.has(x.a.part))));
    const v: [number, number, number] = [0, 0, 0];
    if (j) {
      const sign = j.a.part === s.part ? 1 : -1;
      for (let a = 0; a < 3; a++) v[a] = j.normal![a] * sign + 0;
    } else v['xyz'.indexOf(s.direction[1])] = s.direction[0] === '+' ? 1 : -1;
    return { ...s, vector: v };
  });
}
