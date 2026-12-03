/**
 * @file src/engine/__tests__/simplifyMeshopt.test.ts
 * @description Simplificar con meshoptimizer, con el motor real: «Por cantidad» entrega la cantidad pedida (dentro de
 * lo que la limpieza quita) y es monótona; «Por tolerancia» deja la desviación MEDIDA en o bajo la pedida y avisa
 * `tolerance_stalled` cuando casi no reduce pudiendo; toda salida es un sólido cerrado; los colores por cara se
 * conservan (cada región sigue en su lado) y el informe cuenta los cuerpos antes y después (también en la salida del
 * comando).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { computeMeshStats, createPrimitiveMesh } from '../index';
import { initManifoldEngine, manifoldToMeshData } from '../manifoldKernel';
import { isMeshClosed } from '../repair/meshTopology';
import { SIMPLIFY_WARN_LIMITS, simplifyMeshDetailed } from '../simplify';
import { simplifyReportToUser } from '../../core/bus/simplifySchema';
import { makeObject } from './geometryTestUtils';
import type { MeshData } from '../../types/kura';

function expectSolid(mesh: MeshData): void {
  expect(isMeshClosed(mesh.positions, mesh.indices)).toBe(true);
  const stats = computeMeshStats(mesh);
  expect(stats.isManifold).toBe(true);
  expect(stats.volumeMm3).toBeGreaterThan(0);
}

describe('Simplificar con meshoptimizer: por cantidad', () => {
  it('entrega la cantidad pedida (hasta 2 % debajo), es monótona y la malla sale cerrada', async () => {
    const sphere = await createPrimitiveMesh('sphere', { radius: 10, segments: 96 });
    const obj = makeObject('s', sphere);
    let prev = Infinity;
    for (const pct of [80, 50, 30, 10, 5, 2]) {
      const { mesh, report: r } = await simplifyMeshDetailed(obj, { mode: 'target', targetPercent: pct, onDestructive: 'force' });
      const wanted = r.target!.triangles;
      expect(r.trianglesAfter).toBeLessThanOrEqual(wanted);
      expect(r.trianglesAfter).toBeGreaterThanOrEqual(Math.floor(wanted * (1 - SIMPLIFY_WARN_LIMITS.targetSlackRel)));
      expect(r.target!.reached).toBe(true);
      expect(r.warnings).not.toContain('target_not_reached');
      expect(r.trianglesAfter).toBeLessThanOrEqual(prev);
      expect(r.engine).toBe('meshoptimizer');
      expectSolid(mesh!);
      expect(mesh!.indices.length / 3).toBe(r.trianglesAfter);
      prev = r.trianglesAfter;
    }
  });

  it('«alcanzada» es honesto: si queda lejos del objetivo, no se marca alcanzada', async () => {
    const box = await createPrimitiveMesh('box', { width: 20, height: 20, depth: 20 });
    const { report: r } = await simplifyMeshDetailed(makeObject('b', box), { mode: 'target', targetTriangles: 5, onDestructive: 'force' });
    if (r.target!.reached) {
      expect(r.trianglesAfter).toBeLessThanOrEqual(5);
      expect(r.trianglesAfter).toBeGreaterThanOrEqual(Math.floor(5 * (1 - SIMPLIFY_WARN_LIMITS.targetSlackRel)));
    } else {
      expect(r.warnings).toContain('target_not_reached');
    }
  });
});

describe('Simplificar con meshoptimizer: por tolerancia', () => {
  it('la desviación medida queda en o bajo la tolerancia y más tolerancia nunca deja más triángulos', async () => {
    const torus = await createPrimitiveMesh('torus', { outerRadius: 14, tubeRadius: 4, segments: 32 });
    const obj = makeObject('t', torus);
    let prev = Infinity;
    for (const toleranceMm of [0.02, 0.05, 0.1, 0.2, 0.5, 1]) {
      const { mesh, report: r } = await simplifyMeshDetailed(obj, { mode: 'tolerance', toleranceMm, onDestructive: 'force' });
      expect(r.maxDeviationMm).toBeLessThanOrEqual(toleranceMm);
      expect(r.trianglesAfter).toBeLessThanOrEqual(prev);
      expect(r.genusAfter).toBe(1);
      if (mesh) expectSolid(mesh);
      prev = r.trianglesAfter;
    }
    expect(prev).toBeLessThan(torus.indices.length / 3 / 4);
  });

  it('casi sin reducción pudiendo reducir: avisa tolerance_stalled (sugiere «Por cantidad»)', async () => {
    const sphere = await createPrimitiveMesh('sphere', { radius: 10, segments: 32 });
    const { report: r } = await simplifyMeshDetailed(makeObject('s', sphere), { mode: 'tolerance', toleranceMm: 0.01 });
    expect(r.trianglesAfter).toBeGreaterThan(r.trianglesBefore * 0.9);
    expect(r.warnings).toContain('tolerance_stalled');
    // Con una tolerancia que sí reduce, no hay aviso.
    const loose = await simplifyMeshDetailed(makeObject('s', sphere), { mode: 'tolerance', toleranceMm: 0.5 });
    expect(loose.report.warnings).not.toContain('tolerance_stalled');
  });
});

describe('Simplificar con meshoptimizer: progreso sin ráfagas', () => {
  it('a lo más un aviso por tipo de paso cada 100 ms (antes: uno por intento, ~45 en ráfaga)', async () => {
    const wasm = await initManifoldEngine();
    const plate = wasm.Manifold.cube([60, 40, 3], true);
    const holes = [-18, 0, 18].map((x) => wasm.Manifold.cylinder(10, 4, 4, 32, true).translate([x, 0, 0]));
    const all = wasm.Manifold.union(holes);
    const out = plate.subtract(all);
    const mesh = manifoldToMeshData(out);
    for (const m of [plate, ...holes, all, out]) m.delete();
    // Reloj falso: cada aviso avanza 1 ms, así todos los intentos caen dentro de la misma ventana de 100 ms.
    let clock = 0;
    const phases: string[] = [];
    const { report } = await simplifyMeshDetailed(makeObject('p', mesh), { mode: 'target', targetTriangles: 12 }, {
      now: () => clock, onProgress: (p) => { clock += 1; phases.push(p); },
    });
    expect(report.appliedVariant).toBe('safe');
    const kinds = new Set(phases.map((p) => p.replace(/[\d/]+$/, '')));
    expect(phases.length).toBeLessThanOrEqual(kinds.size);
    expect(phases).toContain('simplify:verify');
  });
});

describe('Simplificar con meshoptimizer: colores y cuerpos', () => {
  it('conserva los colores por cara: cada región sigue en su mitad', async () => {
    const sphere = await createPrimitiveMesh('sphere', { radius: 10, segments: 64 });
    const P = sphere.positions, I = sphere.indices;
    const cx = (t: number, pos: Float32Array, idx: Uint32Array) => (pos[idx[t * 3] * 3] + pos[idx[t * 3 + 1] * 3] + pos[idx[t * 3 + 2] * 3]) / 3;
    const faceColors = Array.from({ length: I.length / 3 }, (_, t) => (cx(t, P, I) > 0 ? '#ff0000' : '#0000ff'));
    const obj = { ...makeObject('c', { ...sphere, faceColors }), color: '#ff0000' };
    const { mesh, report: r } = await simplifyMeshDetailed(obj, { mode: 'target', targetPercent: 20 });
    expect(r.applied).toBe(true);
    const out = mesh!;
    expectSolid(out);
    expect(out.faceColors).toHaveLength(out.indices.length / 3);
    const red = out.faceColors!.filter((c) => c === '#ff0000').length;
    expect(red).toBeGreaterThan(0);
    expect(out.faceColors!.length - red).toBeGreaterThan(0);
    // El borde entre colores es una costura: ningún triángulo cruza al otro lado (tolerancia: medio triángulo).
    for (let t = 0; t < out.indices.length / 3; t++) {
      const x = cx(t, out.positions, out.indices);
      if (out.faceColors![t] === '#ff0000') expect(x).toBeGreaterThan(-0.5);
      else expect(x).toBeLessThan(0.5);
    }
  });

  it('cuenta los cuerpos antes y después, también en la salida del comando', async () => {
    const wasm = await initManifoldEngine();
    const a = wasm.Manifold.sphere(8, 64);
    const b = a.translate([30, 0, 0]);
    const two = wasm.Manifold.compose([a, b]);
    const mesh = manifoldToMeshData(two);
    for (const m of [a, b, two]) m.delete();
    const { mesh: out, report: r } = await simplifyMeshDetailed(makeObject('d', mesh), { mode: 'target', targetPercent: 25 });
    expect(r.bodiesBefore).toBe(2);
    expect(r.bodiesAfter).toBe(2);
    expect(r.genusBefore).toBe(0);
    expectSolid(out!);
    const user = simplifyReportToUser(r);
    expect(user).toMatchObject({ bodiesBefore: 2, bodiesAfter: 2, engine: 'meshoptimizer' });
  });
});

describe('Simplificar con meshoptimizer: malla sin soldar', () => {
  it('una sopa de triángulos (cada triángulo con sus vértices, como un STL) se reduce igual que la soldada', async () => {
    const sphere = await createPrimitiveMesh('sphere', { radius: 10, segments: 64 });
    const I = sphere.indices, P = sphere.positions;
    const positions = new Float32Array(I.length * 3);
    for (let i = 0; i < I.length; i++) for (let k = 0; k < 3; k++) positions[i * 3 + k] = P[I[i] * 3 + k];
    const soup = { positions, indices: Uint32Array.from({ length: I.length }, (_, i) => i) };
    const { mesh, report: r } = await simplifyMeshDetailed(makeObject('soup', soup), { mode: 'target', targetPercent: 50 });
    expect(r.target!.reached).toBe(true);
    expect(r.trianglesAfter).toBeLessThanOrEqual(Math.ceil(r.trianglesBefore / 2));
    expect(r.applied).toBe(true);
    expectSolid(mesh!);
  });
});

describe('Simplificar con meshoptimizer: cuerpos fantasma', () => {
  it('la limpieza descarta láminas de volumen ~0 (como la de 20 triángulos que dejaba frieren al 20 %)', async () => {
    const wasm = await initManifoldEngine();
    const { dropFlatBodies } = await import('../simplify/meshoptDecimate');
    const sphere = await createPrimitiveMesh('sphere', { radius: 10, segments: 32 });
    const n = sphere.positions.length / 3;
    // Tetraedro aplastado (los 4 vértices casi en un plano) lejos de la esfera: cuerpo cerrado de volumen ~0.
    const flat = [40, 0, 0, 41, 0, 0, 40, 1, 0, 40.3, 0.3, 1e-4];
    const positions = Float32Array.from([...sphere.positions, ...flat]);
    const tet = [[0, 2, 1], [0, 1, 3], [1, 2, 3], [0, 3, 2]].flat().map((i) => i + n);
    const indices = Uint32Array.from([...sphere.indices, ...tet]);
    const m = new wasm.Manifold(new wasm.Mesh({ numProp: 3, vertProperties: positions, triVerts: indices }));
    expect(m.status()).toBe('NoError');
    expect(m.decompose().length).toBe(2);
    const out = dropFlatBodies(wasm, m);
    try {
      const parts = out.decompose();
      expect(parts.length).toBe(1);
      for (const p of parts) p.delete();
      expect(out.numTri()).toBe(sphere.indices.length / 3);
    } finally {
      out.delete();
    }
  });
});
