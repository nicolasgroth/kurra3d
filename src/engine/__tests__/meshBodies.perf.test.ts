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

const CUBE = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];

/** Cubo soldado de lado `s` con la esquina mínima en `o`, invertido (cavidad). */
function cavityCube(o: [number, number, number], s: number): MeshData {
  const [x, y, z] = o;
  const positions = new Float32Array([x, y, z, x + s, y, z, x + s, y + s, z, x, y + s, z, x, y, z + s, x + s, y, z + s, x + s, y + s, z + s, x, y + s, z + s]);
  return { positions, indices: new Uint32Array(CUBE.flatMap(([a, b, c]) => [a, c, b])) };
}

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

  it('caso degenerado: 400 cavidades chicas dentro de una esfera de 330 mil triángulos, con tiempo acotado', () => {
    const cavities = Array.from({ length: 400 }, (_, i) => cavityCube([-40 + (i % 20) * 4, -10 + Math.floor(i / 20) * 1.5, 0], 1));
    const mesh = merge(sphere([0, 0, 0], 100, 580, 288), ...cavities);
    let bodies: number | null = null;
    const ms = best(() => {
      bodies = countMeshBodies(mesh);
    }, 1);
    console.info(`[perf] cuerpos con 400 cavidades en un casco de ${(mesh.indices.length / 3 - 400 * 12)} triángulos: ${ms.toFixed(0)} ms, ${bodies} cuerpos`);
    // Con el tope, las cavidades sin revisar cuentan como cuerpos: nunca menos de 1 ni más que los cascos.
    expect(bodies).toBeGreaterThanOrEqual(1);
    expect(bodies).toBeLessThanOrEqual(401);
    expect(ms).toBeLessThan(1000);
  });
});
