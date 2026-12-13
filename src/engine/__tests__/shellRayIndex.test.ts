/**
 * @file src/engine/__tests__/shellRayIndex.test.ts
 * @description Los rayos acelerados del anidamiento (`ShellRayIndex`) dan el mismo «dentro / fuera» que
 * `pointInsideShell` en todos los puntos: miles de puntos al azar (semilla fija) en la caja agrandada de una esfera,
 * un cubo, un cuerpo con hueco y un cuerpo girado, más puntos difíciles (vértices, centros de triángulo, puntos
 * sobre aristas y sobre caras alineadas con los ejes). Y prueban muchos menos triángulos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import type { MeshData } from '../../types/kura';
import { initManifoldEngine } from '../manifoldKernel';
import { ShellRayIndex } from '../repair/shellRayIndex';
import { pointInsideShell } from '../shellNesting';
import { concat } from '../split/__tests__/crossedShellsFixtures';
import { randomRigid, seeded } from './shellOrderUtils';

let w: ManifoldToplevel;
beforeAll(async () => {
  w = await initManifoldEngine();
});

/** Puntos de prueba: al azar en la caja agrandada un 20 %, más vértices, centros, medios de arista y puntos de cara. */
function probes(m: MeshData, count: number, seed: number): number[][] {
  const rnd = seeded(seed);
  const P = m.positions;
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) {
    lo[k] = Math.min(lo[k], P[i + k]);
    hi[k] = Math.max(hi[k], P[i + k]);
  }
  const out: number[][] = [];
  for (let i = 0; i < count; i++) out.push([0, 1, 2].map((k) => lo[k] - 0.2 * (hi[k] - lo[k]) + rnd() * 1.4 * (hi[k] - lo[k])));
  const T = m.indices;
  for (let i = 0; i < 300; i++) {
    const t = Math.floor(rnd() * (T.length / 3)) * 3;
    const [a, b, c] = [T[t] * 3, T[t + 1] * 3, T[t + 2] * 3];
    out.push([0, 1, 2].map((k) => P[a + k]));
    out.push([0, 1, 2].map((k) => (P[a + k] + P[b + k] + P[c + k]) / 3));
    out.push([0, 1, 2].map((k) => (P[a + k] + P[b + k]) / 2));
  }
  return out;
}

function compare(m: MeshData, count: number, seed: number) {
  const index = new ShellRayIndex(m.positions, 3, m.indices);
  let tests = 0;
  let mismatches = 0;
  let insideCount = 0;
  const pts = probes(m, count, seed);
  for (const p of pts) {
    const fast = index.inside(p);
    tests += fast.tests;
    const slow = pointInsideShell(m.positions, 3, m.indices, p);
    if (fast.inside !== slow) mismatches++;
    if (slow) insideCount++;
  }
  return { mismatches, insideCount, points: pts.length, avgTests: tests / pts.length, triangles: m.indices.length / 3 };
}

describe('rayos acelerados del anidamiento', () => {
  it('esfera: igual que pointInsideShell en 2 900 puntos', () => {
    const s = w.Manifold.sphere(30, 96);
    const m = concat([{ m: s }]);
    s.delete();
    const r = compare(m, 2000, 11);
    expect(r.mismatches).toBe(0);
    expect(r.insideCount).toBeGreaterThan(100);
    expect(r.avgTests).toBeLessThan(r.triangles / 20);
  });

  it('cubo (caras alineadas con los ejes): igual en 2 900 puntos', () => {
    const c = w.Manifold.cube([20, 20, 20], true);
    const r = compare(concat([{ m: c }]), 2000, 12);
    c.delete();
    expect(r.mismatches).toBe(0);
    expect(r.insideCount).toBeGreaterThan(100);
  });

  it('cuerpo con hueco (las dos cáscaras juntas): igual en 2 900 puntos', () => {
    const outer = w.Manifold.sphere(30, 64);
    const inner = w.Manifold.cube([20, 20, 20], true);
    const m = concat([{ m: outer }, { m: inner, flip: true }]);
    outer.delete();
    inner.delete();
    const r = compare(m, 2000, 13);
    expect(r.mismatches).toBe(0);
    expect(r.insideCount).toBeGreaterThan(50);
  });

  it('cuerpo girado y trasladado al azar: igual en 2 900 puntos, tres giros', () => {
    const a = w.Manifold.cube([30, 10, 10], true);
    const b = w.Manifold.cylinder(20, 6, 6, 48).translate([0, 0, -10]);
    const u = a.add(b);
    const base = concat([{ m: u }]);
    for (const m of [a, b, u]) m.delete();
    const rnd = seeded(14);
    for (let k = 0; k < 3; k++) {
      const r = compare(randomRigid(base, rnd), 2000, 15 + k);
      expect(r.mismatches).toBe(0);
      expect(r.insideCount).toBeGreaterThan(20);
    }
  });

  it('el trabajo de construirlo se informa', () => {
    const s = w.Manifold.sphere(10, 32);
    const m = concat([{ m: s }]);
    s.delete();
    const index = new ShellRayIndex(m.positions, 3, m.indices);
    expect(index.buildWork).toBeGreaterThanOrEqual(3 * (m.indices.length / 3));
  });
});
