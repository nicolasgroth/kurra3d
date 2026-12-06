/**
 * @file src/engine/__tests__/detailPosition.test.ts
 * @description Criterios 1 y 5 de «Detallar» sin depender de la posición ni del orden de los cuerpos: la esfera 24×12
 * cumple el criterio 1 (≤ 0,05 mm del radio, volumen a < 0,5 %, vértices originales fijos a 1e-4) desplazada a
 * varios puntos (hasta x = 5000), como segundo cuerpo tras la caja con chaflán y junto a otra esfera.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { MeshData } from '../../types/kura';
import { detailMesh } from '../detail';
import { chamferBox, joinMeshes, maxRadialError, maxVertexDrift, uvSphere, volumeOf } from './detailFixtures';

const R = 20;
const SPHERE_VOLUME = (4 / 3) * Math.PI * R ** 3;
type Vec3 = [number, number, number];

function moved(mesh: MeshData, d: Vec3): MeshData {
  return { ...mesh, positions: mesh.positions.map((v, i) => v + d[i % 3]) };
}

/** Triángulos cuyo centroide está a menos de 1,5 radios de `c`, llevados al origen (en doble precisión). */
function sphereAt(mesh: MeshData, c: Vec3, radius = R): MeshData {
  const P = mesh.positions, I = mesh.indices;
  const idx: number[] = [];
  const used = new Map<number, number>();
  const pos: number[] = [];
  for (let t = 0; t < I.length; t += 3) {
    const cen = [0, 1, 2].map((k) => (P[I[t] * 3 + k] + P[I[t + 1] * 3 + k] + P[I[t + 2] * 3 + k]) / 3 - c[k]);
    if (Math.hypot(cen[0], cen[1], cen[2]) > 1.5 * radius) continue;
    for (const v of [I[t], I[t + 1], I[t + 2]]) {
      if (!used.has(v)) {
        used.set(v, pos.length / 3);
        pos.push(P[v * 3] - c[0], P[v * 3 + 1] - c[1], P[v * 3 + 2] - c[2]);
      }
      idx.push(used.get(v) as number);
    }
  }
  return { positions: new Float64Array(pos) as unknown as Float32Array, indices: new Uint32Array(idx) };
}

function expectCriterion1(original: MeshData, out: MeshData) {
  expect(maxRadialError(out, R)).toBeLessThanOrEqual(0.05);
  expect(Math.abs(volumeOf(out) / SPHERE_VOLUME - 1)).toBeLessThan(0.005);
  expect(maxVertexDrift(original, out)).toBeLessThanOrEqual(1e-4);
}

describe('Detallar: el resultado no depende de la posición', () => {
  it.each([
    [[60, 0, 0]],
    [[200, 0, 0]],
    [[37.3, -12.1, 5.5]],
    [[1000, 0, 0]],
    [[5000, 0, 0]],
  ] as Array<[Vec3]>)('la esfera sola en %j cumple el criterio 1', async (d) => {
    const sphere = moved(uvSphere(R, 24, 12), d);
    const res = await detailMesh(sphere);
    expect(res.report.applied).toBe(true);
    expectCriterion1(sphereAt(sphere, d), sphereAt(res.mesh, d));
  });

  it('la esfera con el ruido de redondeo de haber estado en x = 200 (float32) cumple el criterio 1', async () => {
    // La causa medida: con ese ruido Manifold deja de ver coplanares los dos triángulos de algunos cuadriláteros y los
    // suaviza como triángulos sueltos (0,088 mm del radio en vez de 0,037).
    const noisy = moved(moved(uvSphere(R, 24, 12), [200, 0, 0]), [-200, 0, 0]);
    const res = await detailMesh(noisy);
    expect(res.report.applied).toBe(true);
    expectCriterion1(noisy, res.mesh);
  });
});

describe('Detallar: una esfera grande (r 400) da lo mismo en el origen y en x = 1000', () => {
  it('mismos triángulos, mismo error de radio y vértices originales fijos', async () => {
    // El criterio 1 es para r 20; con r 400 el error de radio crece con el radio (0,163 mm medido), pero no con la posición.
    const r = 400;
    const atOrigin = uvSphere(r, 24, 12), away = moved(uvSphere(r, 24, 12), [1000, 0, 0]);
    const a = await detailMesh(atOrigin), b = await detailMesh(away);
    expect(b.report.trianglesAfter).toBe(a.report.trianglesAfter);
    expect(Math.abs(maxRadialError(sphereAt(b.mesh, [1000, 0, 0], r), r) - maxRadialError(a.mesh, r))).toBeLessThanOrEqual(1e-3);
    expect(maxVertexDrift(away, b.mesh)).toBeLessThanOrEqual(1e-4);
  }, 60_000);
});

describe('Detallar: el resultado no depende del orden de los cuerpos', () => {
  it('la esfera como segundo cuerpo, tras la caja con chaflán, cumple el criterio 1', async () => {
    const DX = 60;
    const joined = joinMeshes(await chamferBox(), uvSphere(R, 24, 12), DX);
    const res = await detailMesh(joined);
    expect(res.report.applied).toBe(true);
    expect(res.report.warnings.map((w) => w.code)).toContain('DETAIL_REGION_PROTECTED');
    expectCriterion1(sphereAt(joined, [DX, 0, 0]), sphereAt(res.mesh, [DX, 0, 0]));
  });

  it('dos esferas en una malla: las dos cumplen el criterio 1', async () => {
    const DX = 60;
    const joined = joinMeshes(uvSphere(R, 24, 12), uvSphere(R, 24, 12), DX);
    const res = await detailMesh(joined);
    expect(res.report.applied).toBe(true);
    for (const c of [[0, 0, 0], [DX, 0, 0]] as Vec3[]) expectCriterion1(sphereAt(joined, c), sphereAt(res.mesh, c));
  });
});
