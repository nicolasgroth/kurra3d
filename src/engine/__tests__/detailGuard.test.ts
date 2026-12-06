/**
 * @file src/engine/__tests__/detailGuard.test.ts
 * @description Criterios 5 y 6 del lote 1 de «Detallar» (`docs/diseno/DETALLAR.md`, sección 7): la guarda protege la
 * región que se infla (caja con chaflán, sola y junto a una esfera en la misma malla) y el tope de triángulos se
 * respeta con la escalera de tolerancias (y una entrada que ya lo pasa sale sin cambio).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { MeshData } from '../../types/kura';
import { detailMesh, type DetailResult } from '../detail';
import { bbox, chamferBox, joinMeshes, maxRadialError, maxVertexDrift, uvSphere, volumeOf } from './detailFixtures';

const R = 20;
const SPHERE_VOLUME = (4 / 3) * Math.PI * R ** 3;
const codes = (r: DetailResult) => r.report.warnings.map((w) => w.code);

/** Submalla con los triángulos cuyo centroide cumple `keep` (los índices se conservan; sirve para volumen y caja). */
function part(mesh: MeshData, keep: (x: number) => boolean): MeshData {
  const P = mesh.positions, I = mesh.indices;
  const out: number[] = [];
  const used = new Set<number>();
  for (let t = 0; t < I.length; t += 3) {
    const x = (P[I[t] * 3] + P[I[t + 1] * 3] + P[I[t + 2] * 3]) / 3;
    if (!keep(x)) continue;
    out.push(I[t], I[t + 1], I[t + 2]);
    used.add(I[t]).add(I[t + 1]).add(I[t + 2]);
  }
  const positions: number[] = [];
  const remap = new Map<number, number>();
  for (const v of used) {
    remap.set(v, positions.length / 3);
    positions.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
  }
  return { positions: new Float32Array(positions), indices: new Uint32Array(out.map((v) => remap.get(v) ?? 0)) };
}

function expectSameShape(before: MeshData, after: MeshData, rel: number) {
  const [minA, maxA] = bbox(before), [minB, maxB] = bbox(after);
  for (let k = 0; k < 3; k++) {
    const size = maxA[k] - minA[k];
    expect(Math.abs((maxB[k] - minB[k]) - size) / size).toBeLessThanOrEqual(rel);
    expect(Math.abs(minB[k] - minA[k]) / size).toBeLessThanOrEqual(rel);
  }
  expect(Math.abs(volumeOf(after) / volumeOf(before) - 1)).toBeLessThanOrEqual(rel);
}

describe('Detallar: criterio 5, guarda contra el inflado por región', () => {
  it('la caja con chaflán queda con medidas y volumen iguales (1e-6 relativo) y DETAIL_REGION_PROTECTED', async () => {
    const boxMesh = await chamferBox();
    const res = await detailMesh(boxMesh);
    expectSameShape(boxMesh, res.mesh, 1e-6);
    expect(codes(res)).toContain('DETAIL_REGION_PROTECTED');
    expect(res.report.protectedRegions).toBeGreaterThan(0);
    // Aplanar converge en una pasada: la segunda medición ya no encuentra caras pasadas.
    expect(res.report.guardRounds.length).toBe(2);
    expect(res.report.guardRounds[0].offendingFaces).toBeGreaterThan(0);
    expect(res.report.guardRounds[1].offendingFaces).toBe(0);
  });

  it('con la caja y la esfera en una misma malla, la esfera se detalla (criterio 1) y la caja queda igual', async () => {
    const boxMesh = await chamferBox();
    const sphere = uvSphere(R, 24, 12);
    // La esfera queda donde está en el criterio 1 (centrada en el origen) y la caja se corre en X.
    const DX = 60;
    const res = await detailMesh(joinMeshes(sphere, boxMesh, DX));
    expect(res.report.applied).toBe(true);
    expect(codes(res)).toContain('DETAIL_REGION_PROTECTED');

    const boxOut = part(res.mesh, (x) => x > DX / 2);
    const shiftedBox = { ...boxMesh, positions: boxMesh.positions.map((v, i) => (i % 3 === 0 ? v + DX : v)) };
    expectSameShape(shiftedBox, boxOut, 1e-6);

    const sphereOut = part(res.mesh, (x) => x <= DX / 2);
    expect(maxRadialError(sphereOut, R)).toBeLessThanOrEqual(0.05);
    expect(Math.abs(volumeOf(sphereOut) / SPHERE_VOLUME - 1)).toBeLessThan(0.005);
    expect(maxVertexDrift(sphere, sphereOut)).toBeLessThanOrEqual(1e-4);
  });
});

describe('Detallar: un cuerpo protegido entero sale como entró', () => {
  it('la caja con chaflán sola: malla idéntica, applied false, DETAIL_NO_CHANGE y DETAIL_REGION_PROTECTED', async () => {
    const boxMesh = await chamferBox();
    const res = await detailMesh(boxMesh);
    expect(res.report.applied).toBe(false);
    expect(codes(res)).toEqual(expect.arrayContaining(['DETAIL_NO_CHANGE', 'DETAIL_REGION_PROTECTED']));
    expect(res.report.trianglesAfter).toBe(res.report.trianglesBefore);
    expect(res.report.protectedTriangles).toBe(boxMesh.indices.length / 3);
    expect(Array.from(res.mesh.positions)).toEqual(Array.from(boxMesh.positions));
    expect(Array.from(res.mesh.indices)).toEqual(Array.from(boxMesh.indices));
  });

  it.each([
    ['esfera primero', true],
    ['caja primero', false],
  ])('dos cuerpos (%s): la caja sale con sus 44 triángulos y la esfera cumple el criterio 1', async (_name, sphereFirst) => {
    const boxMesh = await chamferBox();
    const sphere = uvSphere(R, 24, 12);
    const DX = 60;
    const joined = sphereFirst ? joinMeshes(sphere, boxMesh, DX) : joinMeshes(boxMesh, sphere, DX);
    const boxAt = sphereFirst ? DX : 0, sphereAt = sphereFirst ? 0 : DX;
    const res = await detailMesh(joined);
    expect(res.report.applied).toBe(true);
    expect(codes(res)).toContain('DETAIL_REGION_PROTECTED');
    const boxOut = part(res.mesh, (x) => Math.abs(x - boxAt) < DX / 2);
    expect(boxOut.indices.length / 3).toBe(boxMesh.indices.length / 3);
    const shiftedBox = { ...boxMesh, positions: boxMesh.positions.map((v, i) => (i % 3 === 0 ? v + boxAt : v)) };
    expectSameShape(shiftedBox, boxOut, 1e-6);
    const sphereOut = part(res.mesh, (x) => Math.abs(x - sphereAt) < DX / 2);
    const centered = { ...sphereOut, positions: sphereOut.positions.map((v, i) => (i % 3 === 0 ? v - sphereAt : v)) };
    expect(maxRadialError(centered, R)).toBeLessThanOrEqual(0.05);
    expect(Math.abs(volumeOf(centered) / SPHERE_VOLUME - 1)).toBeLessThan(0.005);
  });
});

describe('Detallar: criterio 6, tope de triángulos', () => {
  it('la esfera con maxTriangles 2 000 entrega ≤ 2 000 triángulos y DETAIL_BUDGET_REACHED con la tolerancia lograda', async () => {
    const res = await detailMesh(uvSphere(R, 24, 12), { maxTriangles: 2_000 });
    expect(res.report.applied).toBe(true);
    expect(res.mesh.indices.length / 3).toBeLessThanOrEqual(2_000);
    expect(res.report.trianglesAfter).toBeLessThanOrEqual(2_000);
    const w = res.report.warnings.find((x) => x.code === 'DETAIL_BUDGET_REACHED');
    expect(w).toBeDefined();
    expect(res.report.toleranceAchievedMm).toBeGreaterThan(0.02);
    expect(w?.params.achievedToleranceMm).toBe(res.report.toleranceAchievedMm);
    expect(w?.params.maxTriangles).toBe(2_000);
  });

  it('una entrada que ya pasa el tope sale sin cambio', async () => {
    const sphere = uvSphere(R, 48, 24); // 2 208 triángulos
    const res = await detailMesh(sphere, { maxTriangles: 2_000 });
    expect(res.report.applied).toBe(false);
    expect(codes(res)).toContain('DETAIL_BUDGET_REACHED');
    expect(res.report.trianglesAfter).toBe(2_208);
    expect(Array.from(res.mesh.positions)).toEqual(Array.from(sphere.positions));
  });
});
