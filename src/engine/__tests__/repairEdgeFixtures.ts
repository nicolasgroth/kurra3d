/**
 * @file src/engine/__tests__/repairEdgeFixtures.ts
 * @description Mallas de prueba de Reparar armadas sobre una arista: unir mallas, partir una arista con vértices propios
 * en cada uno de sus dos triángulos (arista corta válida o grieta en T) y girar y trasladar en float32.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { MeshData } from '../../types/kura';

/** Une mallas en una sola (índices corridos). */
export function mergeMeshes(...meshes: MeshData[]): MeshData {
  const pos: number[] = [];
  const idx: number[] = [];
  for (const m of meshes) {
    const base = pos.length / 3;
    pos.push(...m.positions);
    for (const i of m.indices) idx.push(i + base);
  }
  return { positions: new Float32Array(pos), indices: new Uint32Array(idx), normals: new Float32Array(pos.length) };
}

/**
 * Parte la primera arista `a→b` del triángulo `t` y su gemela `b→a` del triángulo vecino. `fracsA` son las fracciones
 * (de `a` hacia `b`) donde el triángulo `t` recibe vértices nuevos; `fracsB`, las del vecino. Con las mismas fracciones en
 * los dos lados se comparte cada vértice nuevo (arista corta válida); con fracciones distintas, o una lista vacía, queda
 * una grieta en T sin área entre los dos lados.
 */
export function splitEdge(mesh: MeshData, t: number, fracsA: number[], fracsB: number[]): MeshData {
  const pos = Array.from(mesh.positions);
  const idx = Array.from(mesh.indices);
  const a = idx[t * 3];
  const b = idx[t * 3 + 1];
  const c = idx[t * 3 + 2];
  const nT = idx.length / 3;
  let u = -1;
  for (let s = 0; s < nT && u < 0; s++) for (let k = 0; k < 3; k++) if (idx[s * 3 + k] === b && idx[s * 3 + ((k + 1) % 3)] === a) u = s * 3 + k;
  if (u < 0) throw new Error('la arista no tiene gemela');
  const s = (u / 3) | 0;
  const k = u % 3;
  const d = idx[s * 3 + ((k + 2) % 3)];
  const shared = new Map<number, number>();
  const at = (f: number) => {
    const key = Math.round(f * 1e12);
    let v = shared.get(key);
    if (v === undefined) {
      v = pos.length / 3;
      for (let q = 0; q < 3; q++) pos.push(pos[a * 3 + q] + (pos[b * 3 + q] - pos[a * 3 + q]) * f);
      shared.set(key, v);
    }
    return v;
  };
  const chainA = [a, ...[...fracsA].sort((x, y) => x - y).map(at), b];
  const chainB = [b, ...[...fracsB].sort((x, y) => y - x).map(at), a];
  const out: number[] = [];
  for (let q = 0; q < nT; q++) {
    if (q === t) for (let i = 0; i + 1 < chainA.length; i++) out.push(chainA[i], chainA[i + 1], c);
    else if (q === s) for (let i = 0; i + 1 < chainB.length; i++) out.push(chainB[i], chainB[i + 1], d);
    else out.push(idx[q * 3], idx[q * 3 + 1], idx[q * 3 + 2]);
  }
  return { positions: new Float32Array(pos), indices: new Uint32Array(out), normals: new Float32Array(pos.length) };
}

/** La malla girada `deg` grados en X, Y y Z (en ese orden) y trasladada `t`, guardada en float32. */
export function rotatedMesh(mesh: MeshData, deg: [number, number, number], t: [number, number, number]): MeshData {
  const [ax, ay, az] = deg.map((x) => (x * Math.PI) / 180);
  const p = mesh.positions;
  const out = new Float32Array(p.length);
  for (let i = 0; i < p.length; i += 3) {
    let [x, y, z] = [p[i], p[i + 1], p[i + 2]];
    [y, z] = [y * Math.cos(ax) - z * Math.sin(ax), y * Math.sin(ax) + z * Math.cos(ax)];
    [x, z] = [x * Math.cos(ay) + z * Math.sin(ay), -x * Math.sin(ay) + z * Math.cos(ay)];
    [x, y] = [x * Math.cos(az) - y * Math.sin(az), x * Math.sin(az) + y * Math.cos(az)];
    out.set([x + t[0], y + t[1], z + t[2]], i);
  }
  return { positions: out, indices: mesh.indices.slice(), normals: new Float32Array(p.length) };
}
