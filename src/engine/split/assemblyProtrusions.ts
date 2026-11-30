/**
 * @file src/engine/split/assemblyProtrusions.ts
 * @description Barrido de montaje contra los machos que sobresalen de una pieza ya puesta. Una espiga, clavija, cola
 * de milano o tarugo suelto de una pieza puesta asoma hacia la celda de su pareja; si la pareja aún no está, otra
 * pieza que entra cruzando esa celda choca con él. Esos machos miden unos milímetros y la rejilla de vóxeles de la
 * validación (`assemblyVoxels.ts`, 48 por lado) suele no verlos, así que el orden daba por libre un camino que choca.
 * Aquí se muestrean puntos del macho (eje y borde, a lo largo de lo que asoma) y desde cada uno se recorre la rejilla
 * en el sentido del movimiento de la pieza que entra: si topa con ella, esa pieza no puede entrar por ese camino con
 * la dueña del macho ya puesta. La pareja de la unión no cuenta (macho y alojamiento son coaxiales; ese barrido ya lo
 * cubren la rejilla y `tiltedShadows`). Los solapes (banda continua) e imanes (al ras) no se muestrean.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Vec3 } from '../../types/kura';
import { connectorFootprintRadius } from '../cutConnectorLayout';
import type { AssemblyDirection, AssemblyJointInput } from './assemblyTypes';
import { dirAxis, dirSign, DIRECTIONS, type VoxelGrid } from './assemblyVoxels';
import { layoutType } from './splitLooseDowel';

const AXIS_INDEX = { x: 0, y: 1, z: 2 } as const;

/** Punto de un macho que asoma y la pieza que lo lleva (y la pareja de su unión, que no cuenta). */
interface ProtrusionSample {
  p: Vec3;
  owner: number;
  partner: number;
}

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v: Vec3): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/** Puntos de los machos que asoman de cada pieza hacia su pareja. */
export function protrusionSamples(joints: AssemblyJointInput[]): ProtrusionSample[] {
  const out: ProtrusionSample[] = [];
  for (const j of joints) {
    const c = j.connector;
    if (j.kind !== 'connector' || !c || c.type === 'lap' || c.type === 'magnet' || j.connectorCenters.length === 0) continue;
    const u: Vec3 = j.normal ? [j.normal[0], j.normal[1], j.normal[2]] : [0, 0, 0];
    if (!j.normal) u[AXIS_INDEX[j.axis]] = 1;
    const v = unit(cross(u, Math.abs(u[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const w = cross(u, v);
    const r = 0.8 * connectorFootprintRadius(layoutType(c.type), c.size, 0);
    // Macho fijo: va en la baja y asoma hacia la alta; tarugo suelto: asoma de la que se ponga primero
    const sides: Array<{ owner: number; partner: number; sign: number }> = [{ owner: j.a.part, partner: j.b.part, sign: 1 }];
    if (c.type === 'loose-dowel') sides.push({ owner: j.b.part, partner: j.a.part, sign: -1 });
    for (const s of sides) {
      for (const center of j.connectorCenters) {
        for (const f of [0.2, 0.55, 0.9]) {
          const d = f * c.depth * s.sign;
          const base: Vec3 = [center[0] + u[0] * d, center[1] + u[1] * d, center[2] + u[2] * d];
          for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
            out.push({ p: [base[0] + (v[0] * a + w[0] * b) * r, base[1] + (v[1] * a + w[1] * b) * r, base[2] + (v[2] * a + w[2] * b) * r], owner: s.owner, partner: s.partner });
          }
        }
      }
    }
  }
  return out;
}

/** Por pieza que entra con el movimiento `move`: dueñas de machos que quedan en su camino. */
export function protrusionBlockers(grid: VoxelGrid, samples: ProtrusionSample[], move: readonly number[]): Map<number, Set<number>> {
  const { n, owner, h, origin } = grid;
  const out = new Map<number, Set<number>>();
  for (const s of samples) {
    // El punto está en el camino de la pieza P si, avanzando desde él en el sentido del movimiento, se llega a P
    for (let t = 0; ; t += h / 2) {
      const i = Math.floor((s.p[0] + move[0] * t - origin[0]) / h);
      const j = Math.floor((s.p[1] + move[1] * t - origin[1]) / h);
      const k = Math.floor((s.p[2] + move[2] * t - origin[2]) / h);
      if (i < 0 || j < 0 || k < 0 || i >= n[0] || j >= n[1] || k >= n[2]) break;
      const q = owner[(i * n[1] + j) * n[2] + k];
      if (q < 0 || q === s.owner || q === s.partner) continue;
      const set = out.get(q) ?? new Set<number>();
      set.add(s.owner);
      out.set(q, set);
    }
  }
  return out;
}

/** Sombras de barrido por eje con los machos que asoman sumados (copia; la rejilla guardada no cambia). */
export function withProtrusions(
  shadows: Array<Map<AssemblyDirection, Set<number>>>, joints: AssemblyJointInput[], grid: VoxelGrid | null,
): Array<Map<AssemblyDirection, Set<number>>> {
  if (!grid || shadows.length === 0) return shadows;
  const samples = protrusionSamples(joints);
  if (samples.length === 0) return shadows;
  const out = shadows.map((m) => new Map([...m].map(([d, s]) => [d, new Set(s)])));
  for (const d of DIRECTIONS) {
    const move: Vec3 = [0, 0, 0];
    move[dirAxis(d)] = dirSign(d);
    for (const [p, owners] of protrusionBlockers(grid, samples, move)) for (const q of owners) out[p]?.get(d)?.add(q);
  }
  return out;
}
