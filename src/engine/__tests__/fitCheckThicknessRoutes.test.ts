/**
 * @file src/engine/__tests__/fitCheckThicknessRoutes.test.ts
 * @description Rutas del espesor real del solape de «Comprobar encaje» que no cubre `fitCheckThickness.test.ts`:
 * `overlapThickness` directo (lámina, pieza rodeada sin dirección de salida, malla vacía, intersección muestreada con
 * paso); par calculado sobre copia simplificada; «separa» sin dirección de salida (copias encimadas, que son choque y
 * no contacto, y una pieza que atraviesa a otra, con lo más corto que la libera).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import type { Manifold } from 'manifold-3d';
import { describe, expect, it } from 'vitest';
import type { SceneObject, Vec3 } from '../../types/kura';
import { internalDirectionOfUser, type AxisDirection } from '../../core/scene/displayAxes';
import { initManifoldEngine, manifoldToMeshData } from '../manifoldKernel';
import { createPrimitiveMesh } from '../primitives';
import { runFitCheck } from '../fitCheck';
import { MAX_SAMPLED_TRIANGLES, overlapThickness } from '../fitCheck/overlapThickness';
import { makeObject } from './geometryTestUtils';

function bvhOf(m: Manifold): MeshBVH {
  const mesh = m.getMesh();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(mesh.vertProperties), 3));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(mesh.triVerts), 1));
  return new MeshBVH(g);
}

/** Espesor de A ∩ B medido directo, y cuántos triángulos tiene la intersección. */
function measure(a: Manifold, b: Manifold) {
  const inter = a.intersect(b);
  try {
    const mesh = inter.getMesh();
    return { ...overlapThickness(mesh, bvhOf(a), bvhOf(b)), triangles: mesh.triVerts.length / 3 };
  } finally {
    inter.delete();
  }
}

describe('overlapThickness directo', () => {
  it('lámina de 1 mm entre cubos: espesor 1 y salida por −X para A', async () => {
    const wasm = await initManifoldEngine();
    const a = wasm.Manifold.cube([10, 10, 10], true);
    const b = a.translate([9, 0, 0]);
    const r = measure(a, b);
    a.delete(); b.delete();
    expect(r.thicknessMm).toBeCloseTo(1, 3);
    expect(r.pushA!.x).toBeCloseTo(-1, 3);
  });

  it('pieza rodeada por la otra: espesor hasta la pared más cercana y sin dirección de salida', async () => {
    const wasm = await initManifoldEngine();
    const outer = wasm.Manifold.cube([10, 10, 10], true);
    const inner = wasm.Manifold.cube([4, 4, 4], true);
    const r = measure(outer, inner);
    outer.delete(); inner.delete();
    expect(r.thicknessMm).toBeCloseTo(3, 3);
    expect(r.pushA).toBeNull();
  });

  it('malla vacía: espesor 0 y sin dirección', () => {
    const empty = new MeshBVH(new THREE.BoxGeometry(1, 1, 1));
    expect(overlapThickness({ vertProperties: new Float32Array(0), numProp: 3, triVerts: new Uint32Array(0) }, empty, empty))
      .toEqual({ thicknessMm: 0, pushA: null });
  });

  it(`intersección de más de ${MAX_SAMPLED_TRIANGLES} triángulos (muestreo con paso): espesor de la lente ±2 %`, async () => {
    const wasm = await initManifoldEngine();
    const a = wasm.Manifold.sphere(10, 256);
    const b = a.translate([16, 0, 0]);
    const t0 = performance.now();
    const r = measure(a, b);
    const ms = performance.now() - t0;
    a.delete(); b.delete();
    expect(r.triangles).toBeGreaterThan(MAX_SAMPLED_TRIANGLES);
    expect(r.thicknessMm).toBeGreaterThan(4 * 0.98);
    expect(r.thicknessMm).toBeLessThan(4 * 1.02);
    expect(ms).toBeLessThan(5_000);
  }, 30_000);
});

/** Mueve A lo que dice el consejo «separa» (dirección del usuario). */
function applySeparate(objects: SceneObject[], params: Record<string, string | number>): SceneObject[] {
  const internal = internalDirectionOfUser(params.direction as AxisDirection);
  const k = 'xyz'.indexOf(internal[1]);
  const position = [...objects[0].position] as Vec3;
  position[k] += (internal[0] === '-' ? -1 : 1) * Number(params.distanceMm);
  return [{ ...objects[0], position }, ...objects.slice(1)];
}

describe('Comprobar encaje: rutas del espesor', () => {
  it('par denso sobre copia simplificada: el espesor se mide contra la copia y sale la nota', async () => {
    const wasm = await initManifoldEngine();
    const c = wasm.Manifold.cylinder(10, 5, 5, 256, true);
    const mesh = manifoldToMeshData(c);
    c.delete();
    const objects = [makeObject('A', mesh, { name: 'A' }), makeObject('B', mesh, { name: 'B', position: [9, 0, 0] })];
    const r = await runFitCheck({ objects, options: { maxTrianglesPerPair: 1000 } });
    const p = r.pairs[0];
    expect(p.simplified).toBe(true);
    expect(r.notes.map((n) => n.key)).toContain('fitCheck.note.simplified');
    expect(p.status).toBe('interferes');
    // Cilindros de radio 5 a 9 mm entre ejes: lente de 1 mm; la copia simplificada se aparta hasta 0,05 mm.
    expect(p.interference!.depthMm).toBeGreaterThan(0.9);
    expect(p.interference!.depthMm).toBeLessThan(1.1);
  });

  it('copias encimadas: choque (no contacto) y «separa» por el eje de la zona las deja sin choque', async () => {
    const mesh = await createPrimitiveMesh('box', { width: 10, height: 10, depth: 10 });
    const objects = [makeObject('A', mesh, { name: 'A' }), makeObject('B', mesh, { name: 'B' })];
    const p = (await runFitCheck({ objects })).pairs[0];
    expect(p.status).toBe('interferes');
    expect(p.interference!.volumeMm3).toBeCloseTo(1000, 3);
    expect(p.interference!.depthMm).toBeCloseTo(10, 3);
    expect(p.recommendation!.key).toBe('fitCheck.rec.separate');
    expect(Number(p.recommendation!.params.distanceMm)).toBeCloseTo(10.25, 2);
    const after = (await runFitCheck({ objects: applySeparate(objects, p.recommendation!.params) })).pairs[0];
    expect(after.status).not.toBe('interferes');
  });

  it('barra que atraviesa una pared (normales que se anulan): «separa» es lo más corto que la deja sin choque', async () => {
    // Pared 2 × 20 × 20 (X, alto, fondo) y barra de 30 × 6 × 6 que la cruza en X: espesor 3 (del centro de la cara de
    // la pared a los lados de la barra), zona de 2 mm en X. Mover la pared 2,25 mm en X (lo que abarca la zona, la
    // regla anterior) la deja todavía cruzada por la barra; lo más corto que la libera es subirla o bajarla (o correrla
    // de fondo) 13 mm, pasando el canto de la barra, más la holgura. Por X haría falta 16.
    const wall = makeObject('Pared', await createPrimitiveMesh('box', { width: 2, height: 20, depth: 20 }), { name: 'Pared' });
    const bar = makeObject('Barra', await createPrimitiveMesh('box', { width: 30, height: 6, depth: 6 }), { name: 'Barra', position: [0, 7, 0] });
    const objects = [wall, bar];
    const p = (await runFitCheck({ objects })).pairs[0];
    expect(p.status).toBe('interferes');
    expect(p.interference!.depthMm).toBeCloseTo(3, 2);
    expect(p.recommendation!.key).toBe('fitCheck.rec.separate');
    expect(String(p.recommendation!.params.direction)).not.toMatch(/x$/);
    expect(Number(p.recommendation!.params.distanceMm)).toBeCloseTo(13 + 0.25, 2);
    const after = (await runFitCheck({ objects: applySeparate(objects, p.recommendation!.params) })).pairs[0];
    expect(after.status).not.toBe('interferes');
  });
});
