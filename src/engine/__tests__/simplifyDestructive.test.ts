/**
 * @file src/engine/__tests__/simplifyDestructive.test.ts
 * @description Simplificar no aplica un resultado destructivo, con el motor real: placa de 3 mm con 3 agujeros y
 * toro al 2 % por cantidad, placa con agujero chico por tolerancia; lo que pasa el tope de volumen (esfera y cilindro al 15 %) y lo que solo
 * avisa (esfera y cilindro al 25 %). Comprueba el motivo tipado, la alternativa
 * segura (menos triángulos sin destruir, reproducible con «Por tolerancia») y `allowDestructive`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { computeMeshStats, createPrimitiveMesh } from '../index';
import { initManifoldEngine, manifoldToMeshData } from '../manifoldKernel';
import { isMeshClosed } from '../repair/meshTopology';
import {
  destructiveReasons, noticeReasons, SIMPLIFY_DESTRUCTIVE_LIMITS, SIMPLIFY_NOTICE_LIMITS, SIMPLIFY_SAFE_MIN_REDUCTION_REL, simplifyMeshDetailed,
  simplifyMinTriangles,
} from '../simplify';
import { makeObject } from './geometryTestUtils';
import type { MeshData } from '../../types/kura';

/** Placa 60 × 40 × 3 mm con 3 agujeros pasantes de radio 4 (género 3). */
async function plateThreeHoles(): Promise<MeshData> {
  const wasm = await initManifoldEngine();
  const plate = wasm.Manifold.cube([60, 40, 3], true);
  const holes = [-18, 0, 18].map((x) => wasm.Manifold.cylinder(10, 4, 4, 48, true).translate([x, 0, 0]));
  const all = wasm.Manifold.union(holes);
  const out = plate.subtract(all);
  try {
    expect(out.genus()).toBe(3);
    return manifoldToMeshData(out);
  } finally {
    for (const m of [plate, ...holes, all, out]) m.delete();
  }
}

describe('Simplificar: regla de resultado destructivo', () => {
  it('la regla de dos niveles: aviso sobre 5 % / máx(1 mm, 1 % diag.), destructivo sobre el tope de volumen / ¼ del lado menor', () => {
    const vMax = SIMPLIFY_DESTRUCTIVE_LIMITS.volumePct;
    const size = { diagMm: 86.6, minSideMm: 50 };
    const ok = { genusBefore: 1, genusAfter: 1, volumeChangePct: -4.9, maxDeviationMm: 0.9, triangles: 500 };
    expect(destructiveReasons(ok, size)).toEqual([]);
    expect(noticeReasons(ok, size.diagMm)).toEqual([]);
    // Aviso, no destructivo: la esfera por defecto al 50 % (−5,4 %, 1,7 mm).
    const sphere50 = { ...ok, genusBefore: 0, genusAfter: 0, volumeChangePct: -5.4, maxDeviationMm: 1.7 };
    expect(destructiveReasons(sphere50, size)).toEqual([]);
    expect(noticeReasons(sphere50, size.diagMm)).toEqual(['volume_changed', 'deviation_high']);
    expect(destructiveReasons({ ...ok, genusAfter: 0 }, size)).toEqual(['holes_lost']);
    expect(destructiveReasons({ ...ok, volumeChangePct: vMax + 0.1 }, size)).toEqual(['volume_changed']);
    expect(destructiveReasons({ ...ok, volumeChangePct: -(vMax + 0.1) }, size)).toEqual(['volume_changed']);
    expect(destructiveReasons({ ...ok, volumeChangePct: -(vMax - 0.1) }, size)).toEqual([]);
    expect(destructiveReasons({ ...ok, volumeChangePct: vMax }, size)).toEqual([]);
    // Placa de 3 mm: 2,19 mm de desviación es el 73 % del espesor (tope ¼ = 0,75 mm).
    const plate = { diagMm: 72.2, minSideMm: 3 };
    expect(destructiveReasons({ ...ok, genusBefore: 3, genusAfter: 3, volumeChangePct: 3.1, maxDeviationMm: 2.19, triangles: 72 }, plate)).toEqual(['deviation_high']);
    expect(destructiveReasons({ ...ok, maxDeviationMm: 0.74 }, plate)).toEqual([]);
    // Mínimo geométrico: 12 + 20 por agujero (4 sin agujeros).
    expect(simplifyMinTriangles(0)).toBe(4);
    expect(simplifyMinTriangles(3)).toBe(72);
    expect(destructiveReasons({ ...ok, genusBefore: 3, genusAfter: 3, triangles: 71 }, size)).toEqual(['too_few_triangles']);
    // Decisión del autor del 6-dic-2026: tope máximo de 10 % de cambio de volumen.
    expect(SIMPLIFY_DESTRUCTIVE_LIMITS.volumePct).toBe(10);
    expect(SIMPLIFY_NOTICE_LIMITS.volumePct).toBe(5);
  });

  it('casos medidos bajo el tope: esfera r25 al 50 y 25 %, cilindro r20 h40 y toro 14/4 al 25 % se aplican como se pidieron', async () => {
    const sphere = await createPrimitiveMesh('sphere', { radius: 25 });
    const cyl = await createPrimitiveMesh('cylinder', { radius: 20, height: 40 });
    const torus = await createPrimitiveMesh('torus', { outerRadius: 14, tubeRadius: 4, segments: 48 });
    for (const [mesh, pct] of [[sphere, 50], [sphere, 25], [cyl, 25], [torus, 25]] as const) {
      const res = await simplifyMeshDetailed(makeObject('s', mesh), { mode: 'target', targetPercent: pct });
      const r = res.report;
      expect(r.destructive).toEqual([]);
      expect(r.applied).toBe(true);
      expect(r.appliedVariant).toBe('requested');
      expect(r.trianglesAfter).toBeLessThanOrEqual(Math.ceil(r.trianglesBefore * pct / 100 * 1.05));
      expect(Math.abs(r.volumeChangePct)).toBeLessThan(r.limits!.destructiveVolumePct);
      expect(r.target!.reached).toBe(true);
      expect(r.limits!.noticeVolumePct).toBe(5);
      expect(r.limits!.destructiveDeviationMm).toBeCloseTo(0.25 * r.limits!.minSideMm, 6);
      const m = res.mesh!;
      expect(isMeshClosed(m.positions, m.indices)).toBe(true);
    }
  });

  it('casos medidos sobre el tope que antes se aplicaban con aviso: ya no se aplican como se pidieron; la segura queda en el tope', async () => {
    const vMax = SIMPLIFY_DESTRUCTIVE_LIMITS.volumePct;
    const sphere = await createPrimitiveMesh('sphere', { radius: 25 });
    const cyl = await createPrimitiveMesh('cylinder', { radius: 20, height: 40 });
    // Esfera al 15 % (−16 %), cilindro al 15 % (−20 %) y esfera por tolerancia a 4 mm (−16 %): el volumen es el único
    // motivo, así que con el tope anterior se aplicaban con aviso.
    const cases = [
      [sphere, { mode: 'target', targetPercent: 15 }],
      [cyl, { mode: 'target', targetPercent: 15 }],
      [sphere, { mode: 'tolerance', toleranceMm: 4 }],
    ] as const;
    // Con «block» nada se aplica (basta un caso: el bloqueo no depende de la pieza).
    const blocked = await simplifyMeshDetailed(makeObject('s', sphere), { ...cases[0][1], onDestructive: 'block' });
    expect(blocked.report.destructive).toEqual(['volume_changed']);
    expect(Math.abs(blocked.report.volumeChangePct)).toBeGreaterThan(vMax);
    expect(blocked.report.applied).toBe(false);
    expect(blocked.report.appliedVariant).toBe('none');
    expect(blocked.mesh).toBeNull();
    for (const [mesh, req] of cases) {
      // Por defecto se aplica la versión segura útil, que también queda en el tope o menos.
      const res = await simplifyMeshDetailed(makeObject('s', mesh), req);
      const r = res.report;
      expect(r.destructive).toEqual(['volume_changed']);
      expect(Math.abs(r.requested!.volumeChangePct)).toBeGreaterThan(vMax);
      expect(r.safe).toBeTruthy();
      expect(r.appliedVariant).toBe('safe');
      expect(r.applied).toBe(true);
      expect(Math.abs(r.volumeChangePct)).toBeLessThanOrEqual(vMax);
      expect(Math.abs(r.safe!.volumeChangePct)).toBeLessThanOrEqual(vMax);
      expect(r.trianglesAfter).toBe(r.safe!.triangles);
      expect(r.safe!.triangles).toBeLessThanOrEqual(r.trianglesBefore * (1 - SIMPLIFY_SAFE_MIN_REDUCTION_REL));
      const m = res.mesh!;
      expect(m.indices.length / 3).toBe(r.safe!.triangles);
      expect(isMeshClosed(m.positions, m.indices)).toBe(true);
    }
  }, 60_000);

  it('placa de 3 agujeros por cantidad muy agresiva: no aplica y ofrece la alternativa segura', async () => {
    const plate = await plateThreeHoles();
    const obj = makeObject('p', plate);
    const res = await simplifyMeshDetailed(obj, { mode: 'target', targetTriangles: 20, onDestructive: 'block' });
    const r = res.report;
    expect(r.applied).toBe(false);
    expect(res.mesh).toBeNull();
    expect(r.destructive?.length).toBeGreaterThan(0);
    const safe = r.safe!;
    expect(safe).toBeTruthy();
    expect(safe.triangles).toBeLessThan(r.trianglesBefore);
    expect(safe.triangles).toBeGreaterThan(r.trianglesAfter);
    expect(safe.genusAfter).toBe(3);
    expect(Math.abs(safe.volumeChangePct)).toBeLessThanOrEqual(SIMPLIFY_DESTRUCTIVE_LIMITS.volumePct);
    expect(safe.maxDeviationMm).toBeLessThanOrEqual(0.75);

    // La alternativa segura se reproduce con «Por tolerancia» y sí se aplica, cerrada y con sus medidas.
    const applySafe = await simplifyMeshDetailed(obj, { mode: 'tolerance', toleranceMm: safe.toleranceMm });
    expect(applySafe.report.applied).toBe(true);
    expect(applySafe.report.destructive).toEqual([]);
    expect(applySafe.report.trianglesAfter).toBe(safe.triangles);
    const m = applySafe.mesh!;
    expect(isMeshClosed(m.positions, m.indices)).toBe(true);
    const dims = computeMeshStats(m).dimensionsMm;
    expect(dims[0]).toBeCloseTo(60, 0);
    expect(Math.min(...dims)).toBeGreaterThan(2.9);

    // «Aplicar de todos modos»: el mismo pedido con allowDestructive sí entrega la malla agresiva.
    const forced = await simplifyMeshDetailed(obj, { mode: 'target', targetTriangles: 20, allowDestructive: true });
    expect(forced.report.applied).toBe(true);
    expect(forced.report.forced).toBe(true);
    expect(forced.report.trianglesAfter).toBe(r.trianglesAfter);
    expect(forced.report.safe).toBeUndefined();
  });

  it('toro al 2 %: el resultado colapsa el tubo, no se aplica y ofrece uno que conserva el agujero', async () => {
    const torus = await createPrimitiveMesh('torus', { outerRadius: 14, tubeRadius: 4, segments: 48 });
    const res = await simplifyMeshDetailed(makeObject('t', torus), { mode: 'target', targetPercent: 2, onDestructive: 'block' });
    const r = res.report;
    expect(r.applied).toBe(false);
    expect(r.destructive?.length).toBeGreaterThan(0);
    expect(r.destructive).toContain('volume_changed');
    expect(r.safe).toBeTruthy();
    if (r.safe) {
      expect(r.safe.genusAfter).toBe(1);
      expect(Math.abs(r.safe.volumeChangePct)).toBeLessThanOrEqual(SIMPLIFY_DESTRUCTIVE_LIMITS.volumePct);
    }
  });

  it('por tolerancia sigue la misma regla: cerrar un agujero chico no se aplica', async () => {
    const wasm = await initManifoldEngine();
    const p = wasm.Manifold.cube([30, 4, 30], true);
    const h = wasm.Manifold.cylinder(10, 0.3, 0.3, 8, true).rotate([90, 0, 0]);
    const o = p.subtract(h);
    const mesh = manifoldToMeshData(o);
    for (const m of [p, h, o]) m.delete();
    // A 1 mm meshoptimizer conserva el agujero; a 2 mm lo cierra moviendo la superficie más de 0,2 mm.
    const res = await simplifyMeshDetailed(makeObject('p', mesh), { mode: 'tolerance', toleranceMm: 2, onDestructive: 'block' });
    expect(res.report.applied).toBe(false);
    expect(res.report.destructive).toContain('holes_lost');
    const forced = await simplifyMeshDetailed(makeObject('p', mesh), { mode: 'tolerance', toleranceMm: 2, allowDestructive: true });
    expect(forced.report.applied).toBe(true);
  });

  it('por defecto (onDestructive safe) aplica la versión segura en lugar de lo pedido y guarda lo pedido', async () => {
    const plate = await plateThreeHoles();
    const obj = makeObject('p', plate);
    const res = await simplifyMeshDetailed(obj, { mode: 'target', targetTriangles: 20 });
    const r = res.report;
    expect(r.applied).toBe(true);
    expect(r.appliedVariant).toBe('safe');
    expect(r.destructive?.length).toBeGreaterThan(0);
    expect(r.safe).toBeTruthy();
    expect(r.trianglesAfter).toBe(r.safe!.triangles);
    expect(r.toleranceMm).toBe(r.safe!.toleranceMm);
    expect(r.genusAfter).toBe(3);
    expect(r.requested!.triangles).toBeLessThan(r.trianglesAfter);
    expect(r.warnings).not.toContain('target_not_reached');
    const m = res.mesh!;
    expect(m.indices.length / 3).toBe(r.safe!.triangles);
    expect(isMeshClosed(m.positions, m.indices)).toBe(true);
    const dims = computeMeshStats(m).dimensionsMm;
    expect(dims[0]).toBeCloseTo(60, 0);
    expect(Math.min(...dims)).toBeGreaterThan(2.9);
    expect(Math.abs(r.volumeChangePct)).toBeLessThanOrEqual(SIMPLIFY_DESTRUCTIVE_LIMITS.volumePct);
    // `force` es lo mismo que allowDestructive: aplica lo pedido.
    const forced = await simplifyMeshDetailed(obj, { mode: 'target', targetTriangles: 20, onDestructive: 'force' });
    expect(forced.report.appliedVariant).toBe('requested');
    expect(forced.report.trianglesAfter).toBe(r.requested!.triangles);
  });

  it('esfera gruesa al 30 %: lo pedido es destructivo y la segura (por cantidad) no lo es', async () => {
    const sphere = await createPrimitiveMesh('sphere', { radius: 10, segments: 8 });
    const res = await simplifyMeshDetailed(makeObject('s', sphere), { mode: 'target', targetPercent: 30 });
    const r = res.report;
    expect(r.destructive?.length).toBeGreaterThan(0);
    expect(r.appliedVariant).toBe('safe');
    expect(destructiveReasons({ genusBefore: r.genusBefore, genusAfter: r.genusAfter, volumeChangePct: r.volumeChangePct,
      maxDeviationMm: r.maxDeviationMm, triangles: r.trianglesAfter }, { diagMm: 0, minSideMm: r.limits!.minSideMm })).toEqual([]);
  });

  it('sin versión segura (octaedro: quitar cualquier cara lo aplasta), el valor por defecto no aplica nada', async () => {
    const positions = Float32Array.from([10, 0, 0, -10, 0, 0, 0, 10, 0, 0, -10, 0, 0, 0, 10, 0, 0, -10]);
    const indices = Uint32Array.from([0, 2, 4, 2, 1, 4, 1, 3, 4, 3, 0, 4, 2, 0, 5, 1, 2, 5, 3, 1, 5, 0, 3, 5]);
    const res = await simplifyMeshDetailed(makeObject('o', { positions, indices }), { mode: 'target', targetTriangles: 4 });
    expect(res.report.destructive?.length).toBeGreaterThan(0);
    expect(res.report.safe).toBeNull();
    expect(res.report.applied).toBe(false);
    expect(res.report.appliedVariant).toBe('none');
    expect(res.mesh).toBeNull();
  });

  it('un resultado no destructivo se aplica como antes (sin safe ni forced)', async () => {
    const sphere = await createPrimitiveMesh('sphere', { radius: 10, segments: 64 });
    const res = await simplifyMeshDetailed(makeObject('s', sphere), { mode: 'tolerance', toleranceMm: 0.2 });
    expect(res.report.applied).toBe(true);
    expect(res.report.destructive).toEqual([]);
    expect(res.report.safe).toBeUndefined();
    expect(res.report.forced).toBeUndefined();
  });
});
