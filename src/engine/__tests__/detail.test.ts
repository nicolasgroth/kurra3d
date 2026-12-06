/**
 * @file src/engine/__tests__/detail.test.ts
 * @description Criterios 1, 2, 3, 4, 7 y 8 del lote 1 de «Detallar» (`docs/diseno/DETALLAR.md`, sección 7) sobre el
 * motor puro: esfera y cilindro redondeados sin mover vértices originales, toro y caja con agujero con la misma
 * topología y medidas, figuras sin nada que detallar, desvío medido del informe, colores por cara y malla con escala
 * no uniforme ya aplicada. Además: rangos, malla abierta, avance y cancelación.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { MeshData } from '../../types/kura';
import { detailMesh, type DetailResult } from '../detail';
import { isEngineError } from '../engineErrors';
import { initManifoldEngine, meshDataToManifold } from '../manifoldKernel';
import { genusAndBodies } from '../simplify/simplifyGenus';
import {
  bbox,
  box,
  boxWithBossAndHole,
  cylinder,
  maxRadialError,
  maxVertexDrift,
  scaled,
  torus,
  uvSphere,
  volumeOf,
} from './detailFixtures';

const R = 20;
const SPHERE_VOLUME = (4 / 3) * Math.PI * R ** 3;
const codes = (r: DetailResult) => r.report.warnings.map((w) => w.code);

async function topology(mesh: MeshData): Promise<{ genus: number; bodies: number }> {
  const wasm = await initManifoldEngine();
  const m = meshDataToManifold(wasm, mesh);
  try {
    expect(m.status()).toBe('NoError');
    return genusAndBodies(m);
  } finally {
    m.delete();
  }
}

function expectSameBox(a: MeshData, b: MeshData, tol: number) {
  const [minA, maxA] = bbox(a), [minB, maxB] = bbox(b);
  for (let k = 0; k < 3; k++) {
    expect(Math.abs(minA[k] - minB[k])).toBeLessThanOrEqual(tol);
    expect(Math.abs(maxA[k] - maxB[k])).toBeLessThanOrEqual(tol);
  }
}

describe('Detallar: criterio 1, esfera 24×12', () => {
  it('queda a ≤ 0,05 mm del radio, volumen a < 0,5 % del exacto y sin mover vértices originales', async () => {
    const sphere = uvSphere(R, 24, 12);
    const res = await detailMesh(sphere);
    expect(res.report.applied).toBe(true);
    expect(res.report.trianglesAfter).toBeGreaterThan(res.report.trianglesBefore);
    expect(maxRadialError(res.mesh, R)).toBeLessThanOrEqual(0.05);
    expect(Math.abs(volumeOf(res.mesh) / SPHERE_VOLUME - 1)).toBeLessThan(0.005);
    expect(maxVertexDrift(sphere, res.mesh)).toBeLessThanOrEqual(1e-4);
  });
});

describe('Detallar: criterio 2, cilindro r 20 de 32 lados', () => {
  it('manto a ≤ 0,03 mm del radio, tapas planas, medidas iguales y volumen a < 0,2 % del exacto', async () => {
    const H = 40;
    const cyl = await cylinder(R, H, 32);
    const res = await detailMesh(cyl);
    expect(res.report.applied).toBe(true);
    const P = res.mesh.positions, I = res.mesh.indices;
    let mantle = 0;
    for (let i = 0; i < P.length; i += 3) {
      const z = P[i + 2];
      expect(Math.abs(z)).toBeLessThanOrEqual(H / 2 + 1e-4);
      if (Math.abs(z) < H / 2 - 1e-4) mantle = Math.max(mantle, Math.abs(Math.hypot(P[i], P[i + 1]) - R));
    }
    for (let t = 0; t < I.length; t += 3) {
      const zs = [I[t], I[t + 1], I[t + 2]].map((v) => P[v * 3 + 2]);
      const onCap = zs.every((z) => Math.abs(Math.abs(z) - H / 2) <= 1e-4);
      if (onCap) continue;
      const c = [0, 1].map((k) => (P[I[t] * 3 + k] + P[I[t + 1] * 3 + k] + P[I[t + 2] * 3 + k]) / 3);
      mantle = Math.max(mantle, Math.abs(Math.hypot(c[0], c[1]) - R));
    }
    expect(mantle).toBeLessThanOrEqual(0.03);
    // Tapas planas: todo triángulo con normal ±Z tiene sus tres vértices en la tapa.
    for (let t = 0; t < I.length; t += 3) {
      const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3];
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
      const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (Math.abs(nz) > 0.999 * Math.hypot(nx, ny, nz)) {
        for (const v of [a, b, c]) expect(Math.abs(Math.abs(P[v + 2]) - H / 2)).toBeLessThanOrEqual(1e-4);
      }
    }
    // Alto y diámetro: el manto pasa por los vértices originales, así que la caja es la misma.
    expectSameBox(cyl, res.mesh, 1e-4);
    expect(Math.abs(volumeOf(res.mesh) / (Math.PI * R * R * H) - 1)).toBeLessThan(0.002);
  });
});

describe('Detallar: criterio 3, toro y caja con cilindro y agujero', () => {
  it.each([
    ['toro 20/8 de 32×16', async () => torus(20, 8, 32, 16)],
    ['caja con cilindro y agujero', boxWithBossAndHole],
  ])('%s: sólido sin error, mismos cuerpos y agujeros, caja envolvente igual', async (_name, make) => {
    const mesh = await make();
    const res = await detailMesh(mesh);
    expect(res.report.applied).toBe(true);
    expect(await topology(res.mesh)).toEqual(await topology(mesh));
    expectSameBox(mesh, res.mesh, 1e-4);
  });
});

describe('Detallar: criterio 4, nada que detallar', () => {
  it.each([
    ['cubo 30', () => box([30, 30, 30])],
    ['placa 30×30×2', () => box([30, 30, 2])],
    ['prisma de 8 lados', () => cylinder(R, 40, 8)],
  ])('%s: applied false y DETAIL_NO_CHANGE', async (_name, make) => {
    const mesh = await make();
    const res = await detailMesh(mesh);
    expect(res.report.applied).toBe(false);
    expect(codes(res)).toContain('DETAIL_NO_CHANGE');
    expect(res.report.trianglesAfter).toBe(res.report.trianglesBefore);
    expect(Array.from(res.mesh.positions)).toEqual(Array.from(mesh.positions));
    expect(Array.from(res.mesh.indices)).toEqual(Array.from(mesh.indices));
  });

  it('con sharpAngleDeg 50 el prisma de 8 lados se redondea (volumen +10 % ± 1): el ángulo decide', async () => {
    const prism = await cylinder(R, 40, 8);
    const res = await detailMesh(prism, { sharpAngleDeg: 50 });
    expect(res.report.applied).toBe(true);
    expect(res.report.volumeChangePct).toBeGreaterThanOrEqual(9);
    expect(res.report.volumeChangePct).toBeLessThanOrEqual(11);
    expect(codes(res)).toContain('DETAIL_VOLUME_CHANGED');
  });
});

describe('Detallar: criterio 7, informe', () => {
  it('el desvío informado de la esfera es su distancia real a las caras originales (0,33 ± 0,05 mm)', async () => {
    const res = await detailMesh(uvSphere(R, 24, 12));
    const r = res.report;
    expect(r.maxDeviationMm).toBeGreaterThanOrEqual(0.28);
    expect(r.maxDeviationMm).toBeLessThanOrEqual(0.38);
    expect(r.trianglesBefore).toBe(528);
    expect(r.trianglesAfter).toBe(res.mesh.indices.length / 3);
    expect(r.toleranceRequestedMm).toBe(0.02);
    expect(r.toleranceAchievedMm).toBe(0.02);
    expect(r.volumeAfterMm3).toBeCloseTo(volumeOf(res.mesh), 0);
    expect(r.volumeChangePct).toBeCloseTo((100 * (r.volumeAfterMm3 - r.volumeBeforeMm3)) / r.volumeBeforeMm3, 6);
    for (const d of r.sizeChangeMm) expect(Math.abs(d)).toBeLessThanOrEqual(1e-4);
    expect(r.protectedEdges).toBe(0);
    expect(r.protectedRegions).toBe(0);
  });
});

describe('Detallar: criterio 8, colores y escala no uniforme', () => {
  it('una esfera pintada a dos colores conserva cada color en los triángulos nuevos', async () => {
    const sphere = uvSphere(R, 24, 12);
    const I = sphere.indices, P = sphere.positions;
    const faceColors: string[] = [];
    for (let t = 0; t < I.length; t += 3) {
      const y = (P[I[t] * 3 + 1] + P[I[t + 1] * 3 + 1] + P[I[t + 2] * 3 + 1]) / 3;
      faceColors.push(y > 0 ? '#ff0000' : '#0000ff');
    }
    const res = await detailMesh({ ...sphere, faceColors });
    expect(res.report.applied).toBe(true);
    const out = res.mesh;
    expect(out.faceColors?.length).toBe(out.indices.length / 3);
    let red = 0, blue = 0;
    for (let t = 0; t < out.indices.length; t += 3) {
      const y = (out.positions[out.indices[t] * 3 + 1] + out.positions[out.indices[t + 1] * 3 + 1] + out.positions[out.indices[t + 2] * 3 + 1]) / 3;
      const c = out.faceColors?.[t / 3];
      expect(c).toBe(y > 0 ? '#ff0000' : '#0000ff');
      if (c === '#ff0000') red++;
      else blue++;
    }
    expect(red).toBeGreaterThan(0);
    expect(Math.abs(blue - red) / red).toBeLessThan(0.05);
  });

  it('una malla con escala (2, 1, 1) ya aplicada se detalla sin suponer escala uniforme', async () => {
    const ellipsoid = scaled(uvSphere(R, 24, 12), [2, 1, 1]);
    const res = await detailMesh(ellipsoid);
    expect(res.report.applied).toBe(true);
    expect(maxVertexDrift(ellipsoid, res.mesh)).toBeLessThanOrEqual(1e-4);
    expectSameBox(ellipsoid, res.mesh, 1e-4);
    // Sobre el elipsoide exacto: (x/2)² + y² + z² = R² (el error se escala a lo más ×2).
    const P = res.mesh.positions;
    let worst = 0;
    for (let i = 0; i < P.length; i += 3) worst = Math.max(worst, Math.abs(Math.hypot(P[i] / 2, P[i + 1], P[i + 2]) - R));
    expect(worst).toBeLessThanOrEqual(0.1);
    const exact = 2 * SPHERE_VOLUME;
    expect(Math.abs(volumeOf(res.mesh) / exact - 1)).toBeLessThan(0.005);
  });
});

describe('Detallar: entrada, rangos, avance y cancelación', () => {
  it('una malla abierta da MESH_INVALID', async () => {
    const sphere = uvSphere(R, 24, 12);
    const open = { positions: sphere.positions, indices: sphere.indices.slice(3) };
    const err = await detailMesh(open).catch((e: unknown) => e);
    expect(isEngineError(err) && err.code).toBe('MESH_INVALID');
  });

  it.each([
    ['toleranceMm', 0.001],
    ['toleranceMm', 2],
    ['sharpAngleDeg', 0],
    ['maxTriangles', 999],
    ['maxTriangles', 1_500.5],
    ['maxDeviationMm', 0.001],
  ] as const)('%s = %s fuera de rango es INVALID_PARAMETER', async (key, value) => {
    const err = await detailMesh(uvSphere(R, 24, 12), { [key]: value }).catch((e: unknown) => e);
    expect(isEngineError(err) && err.code).toBe('INVALID_PARAMETER');
  });

  it('informa el avance por paso y se cancela con la señal', async () => {
    const phases: string[] = [];
    await detailMesh(uvSphere(R, 24, 12), { onProgress: (p) => phases.push(p) });
    expect(phases[0]).toBe('detail:prepare');
    expect(phases).toContain('detail:refine:1/4');
    expect(phases).toContain('detail:refine:4/4');
    expect(phases).toContain('detail:guard');
    expect(phases).toContain('detail:verify');

    const ctrl = new AbortController();
    const err = await detailMesh(uvSphere(R, 24, 12), {
      signal: ctrl.signal,
      onProgress: (p) => { if (p === 'detail:refine:2/4') ctrl.abort(); },
    }).catch((e: unknown) => e);
    expect((err as Error).name).toBe('AbortError');
  });
});
