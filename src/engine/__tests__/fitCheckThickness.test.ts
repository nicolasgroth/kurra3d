/**
 * @file src/engine/__tests__/fitCheckThickness.test.ts
 * @description Comprobar encaje mide el espesor real del solape (lote `fix/encaje-espesor-real`, criterios 2 a 6):
 * `depthMm` en cajas alineadas, giradas, paredes curvas y esquina con esquina; mínimo de contacto de 0,01 mm (contacto
 * «Justo» o unión de corte bajo él, choque sobre él); tolerancia de parejas de corte con el plano inclinado; «separa»
 * con el espesor real que deja el par sin choque; choque diminuto sin «0 mm³»; una astilla no infla un choque real;
 * un hueco real sigue «Justo». Piezas generadas con respuesta conocida.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { MeshData, SceneObject, SplitPartMetadata, Vec3 } from '../../types/kura';
import { internalDirectionOfUser, type AxisDirection } from '../../core/scene/displayAxes';
import { initManifoldEngine, manifoldToMeshData } from '../manifoldKernel';
import { createPrimitiveMesh } from '../primitives';
import { runFitCheck } from '../fitCheck';
import { FIT_MIN_OVERLAP_MM } from '../fitCheck/overlapThickness';
import { makeObject } from './geometryTestUtils';

const box = (s: number) => createPrimitiveMesh('box', { width: s, height: s, depth: s });
const TURN: Vec3 = [Math.PI / 6, Math.PI / 6, 0];

/** Desplazamiento interno de `local` girado por `rotation` (XYZ, como la escena). */
function turned(local: Vec3, rotation: Vec3): Vec3 {
  const v = new THREE.Vector3(...local).applyEuler(new THREE.Euler(...rotation, 'XYZ'));
  return [v.x, v.y, v.z];
}

/** Dos cubos de `size` mm con el mismo giro, B corrido en su eje X propio `size − overlap` mm. */
async function pair(size: number, overlapMm: number, rotation: Vec3 = [0, 0, 0]): Promise<[SceneObject, SceneObject]> {
  const mesh = await box(size);
  return [
    makeObject('A', mesh, { name: 'A', rotation }),
    makeObject('B', mesh, { name: 'B', rotation, position: turned([size - overlapMm, 0, 0], rotation) }),
  ];
}

/** Tubo (cilindros facetados en fase) de radio interior `inner` y exterior `outer`, alto `h`, centrado. */
async function tube(inner: number, outer: number, h: number, segments: number): Promise<MeshData> {
  const wasm = await initManifoldEngine();
  const o = wasm.Manifold.cylinder(h, outer, outer, segments, true);
  const i = wasm.Manifold.cylinder(h + 2, inner, inner, segments, true);
  const r = o.subtract(i);
  try {
    return manifoldToMeshData(r);
  } finally {
    o.delete(); i.delete(); r.delete();
  }
}

const within = (value: number, expected: number, fraction: number) => {
  expect(value).toBeGreaterThanOrEqual(expected * (1 - fraction));
  expect(value).toBeLessThanOrEqual(expected * (1 + fraction));
};

/** Mueve A lo que dice el consejo «separa» (dirección del usuario) y devuelve el par movido. */
function applySeparate(objects: [SceneObject, SceneObject], params: Record<string, string | number>): [SceneObject, SceneObject] {
  const internal = internalDirectionOfUser(params.direction as AxisDirection);
  const k = 'xyz'.indexOf(internal[1]);
  const position = [...objects[0].position] as Vec3;
  position[k] += (internal[0] === '-' ? -1 : 1) * Number(params.distanceMm);
  return [{ ...objects[0], position }, objects[1]];
}

describe('Comprobar encaje: espesor real del solape (criterio 2)', () => {
  it.each([0.2, 1, 5])('cajas alineadas solapadas %s mm: depthMm ±2 % y «separa» las deja sin choque', async (d) => {
    const objects = await pair(10, d);
    const p = (await runFitCheck({ objects })).pairs[0];
    expect(p.status).toBe('interferes');
    within(p.interference!.depthMm, d, 0.02);
    expect(p.interference!.volumeMm3).toBeCloseTo(100 * d, 4);
    expect(p.recommendation!.key).toBe('fitCheck.rec.separate');
    expect(p.recommendation!.params.direction).toBe('-x');
    expect(Number(p.recommendation!.params.distanceMm)).toBeCloseTo(p.interference!.depthMm + 0.25, 2);
    const after = (await runFitCheck({ objects: applySeparate(objects, p.recommendation!.params) })).pairs[0];
    expect(after.status).not.toBe('interferes');
    expect(after.clearanceMm!).toBeGreaterThanOrEqual(0.24);
  });

  it.each([0.2, 1, 5])('cajas giradas 30° en dos ejes solapadas %s mm: depthMm ±5 % y «separa» las saca', async (d) => {
    const objects = await pair(10, d, TURN);
    const p = (await runFitCheck({ objects })).pairs[0];
    expect(p.status).toBe('interferes');
    within(p.interference!.depthMm, d, 0.05);
    expect(p.interference!.volumeMm3).toBeCloseTo(100 * d, 2);
    const after = (await runFitCheck({ objects: applySeparate(objects, p.recommendation!.params) })).pairs[0];
    expect(after.status).not.toBe('interferes');
  });

  it('paredes curvas metidas 0,05 mm (eje en un tubo, zona de centímetros): depthMm ±20 %', async () => {
    const wasm = await initManifoldEngine();
    const c = wasm.Manifold.cylinder(30, 5, 5, 96, true);
    const shaft = manifoldToMeshData(c);
    c.delete();
    const objects = [makeObject('Eje', shaft, { name: 'Eje' }), makeObject('Tubo', await tube(4.95, 9, 20, 96), { name: 'Tubo' })];
    const p = (await runFitCheck({ objects })).pairs[0];
    expect(p.status).toBe('interferes');
    const zone = p.interference!.zoneBox;
    expect(Math.min(...zone.max.map((v, i) => v - zone.min[i]))).toBeGreaterThan(9);
    within(p.interference!.depthMm, 0.05, 0.2);
  });

  it('esquina de un cubo metida 2 mm en la esquina de otro: depthMm ±5 % y «separa» la saca', async () => {
    const mesh = await box(10);
    const objects: [SceneObject, SceneObject] = [makeObject('A', mesh, { name: 'A' }), makeObject('B', mesh, { name: 'B', position: [8, 8, 8] })];
    const p = (await runFitCheck({ objects })).pairs[0];
    expect(p.status).toBe('interferes');
    within(p.interference!.depthMm, 2, 0.05);
    expect(p.interference!.volumeMm3).toBeCloseTo(8, 4);
    expect(Number(p.recommendation!.params.distanceMm)).toBeCloseTo(p.interference!.depthMm + 0.25, 2);
    const after = (await runFitCheck({ objects: applySeparate(objects, p.recommendation!.params) })).pairs[0];
    expect(after.status).not.toBe('interferes');
  });
});

describe('Comprobar encaje: mínimo de contacto (criterio 3)', () => {
  it('el mínimo es 0,01 mm', () => expect(FIT_MIN_OVERLAP_MM).toBe(0.01));

  it('cajas giradas solapadas 0,005 mm: contacto «Justo» con holgura 0, sin choque', async () => {
    const r = await runFitCheck({ objects: await pair(6, 0.005, TURN) });
    const p = r.pairs[0];
    expect(p.status).toBe('tight');
    expect(p.interference).toBeNull();
    expect(p.clearanceMm).toBe(0);
    expect(p.recommendation!.key).toBe('fitCheck.rec.tight');
    expect(r.summary.interferes).toBe(0);
  });

  it('cajas giradas solapadas 0,02 mm: choque con su espesor', async () => {
    const p = (await runFitCheck({ objects: await pair(6, 0.02, TURN) })).pairs[0];
    expect(p.status).toBe('interferes');
    within(p.interference!.depthMm, 0.02, 0.05);
  });

  it('una astilla bajo el mínimo no infla un choque real del mismo par (volumen, zona y punto de la parte real)', async () => {
    const wasm = await initManifoldEngine();
    // B: dos cubos separados; uno se mete 1 mm por +X de A, el otro roza −X de A con 0,001 mm.
    const right = wasm.Manifold.cube([10, 10, 10], true).translate([9, 0, 0]);
    const left = wasm.Manifold.cube([10, 10, 10], true).translate([-9.999, 0, 0]);
    const both = right.add(left);
    const b = manifoldToMeshData(both);
    right.delete(); left.delete(); both.delete();
    const a = await box(10);
    // La caja primitiva va de Y 0 a 10 (interno): B se sube 5 mm para coincidir.
    const r = await runFitCheck({ objects: [makeObject('A', a, { name: 'A' }), makeObject('B', b, { name: 'B', position: [0, 5, 0] })] });
    const p = r.pairs[0];
    expect(p.status).toBe('interferes');
    expect(p.interference!.volumeMm3).toBeCloseTo(100, 3);
    within(p.interference!.depthMm, 1, 0.02);
    expect(p.interference!.zoneBox.min[0]).toBeCloseTo(4, 3);
    expect(p.interference!.zoneBox.max[0]).toBeCloseTo(5, 3);
    expect(p.interference!.point[0]).toBeCloseTo(4.5, 2);
  });
});

function part(id: string, mesh: MeshData, position: Vec3, rotation: Vec3, partner: string): SceneObject {
  const split: SplitPartMetadata = {
    groupId: 'g1', code: id, cell: [0, 0, 0],
    assembly: { position, rotation },
    print: { position: [0, 0, 0], rotation: [0, 0, 0], plate: 1, downFace: '-y' },
    jointLabels: [],
    jointPartners: [{ label: '1', code: partner }],
  };
  return makeObject(id, mesh, { name: id, position, rotation, metadata: { split } });
}

describe('Comprobar encaje: parejas de corte con el plano inclinado (criterio 4)', () => {
  async function cutPair(overlapMm: number) {
    const mesh = await box(10);
    return [part('A1', mesh, [0, 0, 0], TURN, 'B1'), part('B1', mesh, turned([10 - overlapMm, 0, 0], TURN), TURN, 'A1')];
  }

  it('se solapan 0,03 mm: unión de corte', async () => {
    const r = await runFitCheck({ objects: await cutPair(0.03) });
    expect(r.pairs[0].status).toBe('cutJoint');
    expect(r.summary.interferes).toBe(0);
  });

  it('se solapan 0,2 mm: choque', async () => {
    const p = (await runFitCheck({ objects: await cutPair(0.2) })).pairs[0];
    expect(p.status).toBe('interferes');
    within(p.interference!.depthMm, 0.2, 0.05);
  });
});

describe('Comprobar encaje: lo que no cambia y choques diminutos (criterios 5 y 6)', () => {
  it('un choque real de volumen diminuto no se informa con «0 mm³»', async () => {
    // Cubos de 0,4 mm solapados 0,02 mm: 0,0032 mm³, espesor 0,02 mm (sobre el mínimo).
    const p = (await runFitCheck({ objects: await pair(0.4, 0.02) })).pairs[0];
    expect(p.status).toBe('interferes');
    expect(p.interference!.volumeMm3).toBeGreaterThan(0);
    expect(p.interference!.volumeMm3).toBeCloseTo(0.0032, 3);
    expect(p.recommendation!.key).toBe('fitCheck.rec.separateTiny');
    expect(p.recommendation!.params.volumeUnderMm3).toBe(0.01);
  });

  it('un hueco real de 0,06 mm sigue «Justo» con su medida', async () => {
    const p = (await runFitCheck({ objects: await pair(10, -0.06) })).pairs[0];
    expect(p.status).toBe('tight');
    expect(p.clearanceMm!).toBeCloseTo(0.06, 4);
    expect(p.recommendation!.params.gapMm).toBeCloseTo(0.06, 4);
  });
});
