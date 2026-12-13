/**
 * @file src/engine/split/__tests__/crossedShellsFixtures.ts
 * @description Modelos generados para las pruebas de cáscaras que se cruzan en «Dividir para imprimir»: dos esferas
 * solapadas (caso a), dos esferas solapadas atravesadas por barras finas (caso b), esferas huecas solapadas, una
 * esfera sola, dos esferas separadas, una esfera ahuecada, un sólido dentro de una cavidad, dos esferas cruzadas con
 * una dada vuelta (lo que dejaba la falla antigua de Reparar) y una rejilla de barras cruzadas (muchos pares). Cada caso
 * es UNA malla con varias cáscaras cerradas sin unir (como llega un STL que se cruza consigo mismo). El volumen real
 * se calcula aquí con Manifold (unión de las cáscaras, cada una con sus cavidades restadas), sin usar el código del
 * lote.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { MeshData, Vec3 } from '../../../types/kura';
import { manifoldToMeshData } from '../../manifoldKernel';

/** Segmentos de las esferas (bastan para que el corte deje muchas celdas con las dos cáscaras). */
const SEGMENTS = 48;

/** Una cáscara de la malla: el sólido y, si tiene, la cavidad que encierra (se agrega con las caras invertidas). */
export interface ShellSpec {
  solid: Manifold;
  cavity?: Manifold;
}

/** Une varias mallas cerradas en una sola, sin unirlas (pueden solaparse). `flip` invierte las caras (cavidad). */
export function concat(parts: Array<{ m: Manifold; flip?: boolean }>): MeshData {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const { m, flip } of parts) {
    const d = manifoldToMeshData(m);
    const n0 = positions.length / 3;
    for (let i = 0; i < d.positions.length; i++) positions.push(d.positions[i]);
    for (let t = 0; t < d.indices.length; t += 3) {
      const [a, b, c] = [d.indices[t], d.indices[t + 1], d.indices[t + 2]];
      indices.push(n0 + a, n0 + (flip ? c : b), n0 + (flip ? b : c));
    }
  }
  return { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) };
}

/** Malla con todas las cáscaras (y sus cavidades) sin unir. No consume los sólidos. */
export function meshOfShells(shells: ShellSpec[]): MeshData {
  return concat(shells.flatMap((s) => [{ m: s.solid }, ...(s.cavity ? [{ m: s.cavity, flip: true }] : [])]));
}

/** Volumen real: cada cáscara con su cavidad restada, y después la unión de todas (Manifold, sin código del lote). */
export function realVolume(w: ManifoldToplevel, shells: ShellSpec[]): number {
  const net = shells.map((s) => (s.cavity ? s.solid.subtract(s.cavity) : s.solid.translate([0, 0, 0])));
  const u = w.Manifold.union(net);
  const v = u.volume();
  u.delete();
  for (const m of net) m.delete();
  return v;
}

/** Libera los sólidos de un caso. */
export function disposeShells(shells: ShellSpec[]): void {
  for (const s of shells) {
    s.solid.delete();
    s.cavity?.delete();
  }
}

const sphere = (w: ManifoldToplevel, r: number, at: Vec3) => w.Manifold.sphere(r, SEGMENTS).translate(at);

/** Caso (a): dos esferas de radio 30 mm solapadas en diagonal (el solape cruza planos de los tres ejes). */
export function twoSpheres(w: ManifoldToplevel): ShellSpec[] {
  return [{ solid: sphere(w, 30, [0, 0, 0]) }, { solid: sphere(w, 30, [22, 12, 8]) }];
}

/** Barra fina de 3 mm de lado entre dos puntos alineados con un eje. */
function bar(w: ManifoldToplevel, from: Vec3, to: Vec3): Manifold {
  const size = [0, 1, 2].map((a) => Math.max(Math.abs(to[a] - from[a]), 3)) as Vec3;
  const min = [0, 1, 2].map((a) => Math.min(from[a], to[a]) - (Math.abs(to[a] - from[a]) < 3 ? 1.5 : 0)) as Vec3;
  return w.Manifold.cube(size, false).translate(min);
}

/** Caso (b): las dos esferas del caso (a) atravesadas por tres barras finas de 3 mm que salen de ellas. */
export function spheresWithBars(w: ManifoldToplevel): ShellSpec[] {
  return [
    ...twoSpheres(w),
    { solid: bar(w, [-60, 4, 3], [80, 4, 3]) },
    { solid: bar(w, [10, -60, -2], [10, 75, -2]) },
    { solid: bar(w, [5, 8, -60], [5, 8, 72]) },
  ];
}

/** Dos esferas huecas solapadas: cada una con una cavidad esférica de radio 22 mm concéntrica. */
export function hollowSpheres(w: ManifoldToplevel): ShellSpec[] {
  return [
    { solid: sphere(w, 30, [0, 0, 0]), cavity: sphere(w, 22, [0, 0, 0]) },
    { solid: sphere(w, 30, [22, 12, 8]), cavity: sphere(w, 22, [22, 12, 8]) },
  ];
}

/** Una esfera sola de radio 30 mm. */
export function oneSphere(w: ManifoldToplevel): ShellSpec[] {
  return [{ solid: sphere(w, 30, [0, 0, 0]) }];
}

/** Dos esferas de radio 30 mm separadas (sus cajas no se cruzan). */
export function separateSpheres(w: ManifoldToplevel): ShellSpec[] {
  return [{ solid: sphere(w, 30, [0, 0, 0]) }, { solid: sphere(w, 30, [70, 0, 0]) }];
}

/** Una esfera ahuecada: radio 30 mm con cavidad de 22 mm. */
export function hollowSphere(w: ManifoldToplevel): ShellSpec[] {
  return [{ solid: sphere(w, 30, [0, 0, 0]), cavity: sphere(w, 22, [0, 0, 0]) }];
}

/** Sólido dentro de una cavidad: esfera de 30 mm con cavidad de 22 y una esfera de 10 suelta en el hueco. */
export function solidInCavity(w: ManifoldToplevel): ShellSpec[] {
  return [...hollowSphere(w), { solid: w.Manifold.sphere(10, SEGMENTS) }];
}

/** La malla de un caso, liberando sus sólidos. */
export function caseMesh(w: ManifoldToplevel, make: (w: ManifoldToplevel) => ShellSpec[]): MeshData {
  const shells = make(w);
  try {
    return meshOfShells(shells);
  } finally {
    disposeShells(shells);
  }
}

/** Dos esferas cruzadas (caso a) con la segunda dada vuelta: una parte al revés que no está dentro de ninguna otra. */
export function damagedSpheres(w: ManifoldToplevel): MeshData {
  const m = caseMesh(w, twoSpheres);
  const half = caseMesh(w, (x) => twoSpheres(x).slice(0, 1)).indices.length;
  const idx = Uint32Array.from(m.indices);
  for (let i = half; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  return { positions: m.positions, indices: idx };
}

/** Rejilla de `n` barras a lo largo de X cruzadas por `n` barras a lo largo de Y (n² pares que se cruzan). */
export function barGrid(m: ManifoldToplevel, n: number, len = 10 * n): ShellSpec[] {
  const out: ShellSpec[] = [];
  for (let i = 0; i < n; i++) {
    out.push({ solid: m.Manifold.cube([len, 2, 2], false).translate([0, 10 * i + 4, 0]) });
    out.push({ solid: m.Manifold.cube([2, len, 2], false).translate([10 * i + 4, 0, 0.5]) });
  }
  return out;
}
