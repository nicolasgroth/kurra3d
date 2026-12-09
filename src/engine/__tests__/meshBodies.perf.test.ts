/**
 * @file src/engine/__tests__/meshBodies.perf.test.ts
 * @description Costo de la cuenta de cuerpos (criterio 9 del lote fix/flujo-principal-defectos): una malla de
 * ~1 millón de triángulos con 3 cascos (una esfera con dos cavidades esféricas) se cuenta como 1 cuerpo, y lo que la
 * clasificación de cavidades agrega a la cuenta de cascos queda bajo 0,5 s.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { MeshData } from '../../types/kura';
import { countMeshBodies, countMeshShells } from '../io/meshBodies';

/** Esfera UV soldada (polos únicos, costura cerrada): 2·seg·(rings − 1) triángulos; `inward` invierte. */
function sphere(center: [number, number, number], r: number, seg: number, rings: number, inward = false): MeshData {
  const pos: number[] = [center[0], center[1] + r, center[2]];
  for (let i = 1; i < rings; i++) {
    const phi = (Math.PI * i) / rings;
    for (let j = 0; j < seg; j++) {
      const th = (2 * Math.PI * j) / seg;
      pos.push(center[0] + r * Math.sin(phi) * Math.cos(th), center[1] + r * Math.cos(phi), center[2] + r * Math.sin(phi) * Math.sin(th));
    }
  }
  pos.push(center[0], center[1] - r, center[2]);
  const south = pos.length / 3 - 1;
  const at = (i: number, j: number) => 1 + (i - 1) * seg + (j % seg);
  const tris: number[] = [];
  const add = (a: number, b: number, c: number) => (inward ? tris.push(a, c, b) : tris.push(a, b, c));
  for (let j = 0; j < seg; j++) add(0, at(1, j + 1), at(1, j));
  for (let i = 1; i < rings - 1; i++) {
    for (let j = 0; j < seg; j++) {
      add(at(i, j), at(i, j + 1), at(i + 1, j + 1));
      add(at(i, j), at(i + 1, j + 1), at(i + 1, j));
    }
  }
  for (let j = 0; j < seg; j++) add(south, at(rings - 1, j), at(rings - 1, j + 1));
  return { positions: new Float32Array(pos), indices: new Uint32Array(tris) };
}

function merge(...meshes: MeshData[]): MeshData {
  const positions = new Float32Array(meshes.reduce((s, m) => s + m.positions.length, 0));
  const indices = new Uint32Array(meshes.reduce((s, m) => s + m.indices.length, 0));
  let p = 0, i = 0;
  for (const m of meshes) {
    positions.set(m.positions, p);
    for (let k = 0; k < m.indices.length; k++) indices[i + k] = m.indices[k] + p / 3;
    p += m.positions.length;
    i += m.indices.length;
  }
  return { positions, indices };
}

const best = (f: () => void, runs = 3) => {
  let ms = Infinity;
  for (let r = 0; r < runs; r++) {
    const t0 = performance.now();
    f();
    ms = Math.min(ms, performance.now() - t0);
  }
  return ms;
};

describe('cuenta de cuerpos (perf)', () => {
  it('1 millón de triángulos y 3 cascos: 1 cuerpo, y la clasificación agrega menos de 0,5 s', () => {
    const mesh = merge(
      sphere([0, 0, 0], 100, 580, 288),
      sphere([-40, 0, 0], 30, 580, 288, true),
      sphere([40, 0, 0], 30, 580, 288, true),
    );
    const tris = mesh.indices.length / 3;
    expect(tris).toBeGreaterThan(990_000);
    let bodies: number | null = null;
    const shellsMs = best(() => expect(countMeshShells(mesh)).toBe(3));
    const bodiesMs = best(() => {
      bodies = countMeshBodies(mesh);
    });
    console.info(`[perf] cuerpos con ${tris} triángulos: cascos ${shellsMs.toFixed(0)} ms, cuerpos ${bodiesMs.toFixed(0)} ms (+${(bodiesMs - shellsMs).toFixed(0)} ms)`);
    expect(bodies).toBe(1);
    expect(bodiesMs - shellsMs).toBeLessThan(500);
  });
});
