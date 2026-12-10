/**
 * @file src/project/__tests__/largeProject.perf.test.ts
 * @description Guardar y reabrir proyectos grandes (solo con `npm run test:perf`): los dos casos fijos del lote
 * «guardar proyectos grandes», con escenas generadas. (1) 1,3 millones de triángulos en 10 piezas y, en el historial,
 * la malla original de 1,25 millones (lo que deja Dividir para imprimir): antes no se guardaba porque el códec cortaba
 * las mallas de más de 1 millón de triángulos. (2) 2,6 millones en 95 objetos de dos colores repartidos en dos placas.
 * (3) El límite que justifica los topes: la malla más grande que se puede importar (~5,37 millones), dividida en 10
 * piezas que suman un 2 % más, con la original en el historial. Al reabrir vuelven los mismos objetos, triángulos, volumen (tolerancia relativa 1e-6), colores, placas y nombres, y
 * guardar más abrir terminan en menos de 60 s.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { MODEL_IO_LIMITS } from '../../engine/operationLimits';
import { computeMeshStats } from '../../engine/primitives';
import { DEFAULT_PRINTER_PROFILES, type MeshData, type SceneObject } from '../../types/kura';
import type { ScenePlate } from '../../types/plates';
import { MAX_PROJECT_BYTES } from '../projectSchema';
import { decodeProject, encodeProjectCompressed, type ProjectDocument } from '../projectCodec';

/** Toro cerrado y soldado de `u × v` cuadriláteros (2·u·v triángulos), desplazado `dx` mm en X. */
function torus(u: number, v: number, dx: number): MeshData {
  const positions = new Float32Array(u * v * 3);
  let p = 0;
  for (let i = 0; i < u; i++) for (let j = 0; j < v; j++) {
    const a = (i / u) * Math.PI * 2, b = (j / v) * Math.PI * 2, r = 30 + 10 * Math.cos(b);
    positions[p++] = r * Math.cos(a) + dx;
    positions[p++] = 10 * Math.sin(b);
    positions[p++] = r * Math.sin(a);
  }
  const indices = new Uint32Array(u * v * 6);
  let k = 0;
  for (let i = 0; i < u; i++) for (let j = 0; j < v; j++) {
    const a = i * v + j, b = ((i + 1) % u) * v + j, c = i * v + ((j + 1) % v), d = ((i + 1) % u) * v + ((j + 1) % v);
    indices.set([a, c, b, c, d, b], k);
    k += 6;
  }
  return { positions, indices };
}

function part(id: string, mesh: MeshData, extra: Partial<SceneObject> = {}): SceneObject {
  return {
    id, name: `Pieza ${id}`, source: 'imported', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
    color: '#808080', role: 'solid', visible: true, locked: false, mesh, stats: computeMeshStats(mesh), ...extra,
  };
}

function project(objects: SceneObject[], past: SceneObject[][] = [], plates?: ScenePlate[]): ProjectDocument {
  return {
    objects, selectedIds: [], past: past.map((o) => ({ objects: o, selectedIds: [] })), future: [], unitSystem: 'mm',
    printerProfile: DEFAULT_PRINTER_PROFILES[0], customBedDimensions: null, sectionPlane: { enabled: false, heightMm: 25 },
    snapGridMm: 0, ...(plates ? { plates } : {}),
  };
}

const triangles = (objects: SceneObject[]) => objects.reduce((sum, o) => sum + o.mesh.indices.length / 3, 0);
const volume = (objects: SceneObject[]) => objects.reduce((sum, o) => sum + computeMeshStats(o.mesh).volumeMm3, 0);
const summary = (objects: SceneObject[]) => objects.map((o) => [o.id, o.name, o.color, o.plateRef ?? null]);

async function roundTrip(label: string, doc: ProjectDocument) {
  const t0 = performance.now();
  const bytes = await encodeProjectCompressed(doc);
  const saveMs = performance.now() - t0;
  const t1 = performance.now();
  const back = decodeProject(bytes);
  const openMs = performance.now() - t1;
  console.log(`[${label}] .kura ${(bytes.length / 1e6).toFixed(1)} MB; guardar ${Math.round(saveMs)} ms; abrir ${Math.round(openMs)} ms`);
  expect(bytes.length).toBeLessThanOrEqual(MAX_PROJECT_BYTES);
  expect(saveMs + openMs).toBeLessThan(60_000);
  expect(back.objects).toHaveLength(doc.objects.length);
  expect(triangles(back.objects)).toBe(triangles(doc.objects));
  const before = volume(doc.objects);
  expect(Math.abs(volume(back.objects) - before) / before).toBeLessThan(1e-6);
  expect(summary(back.objects)).toEqual(summary(doc.objects));
  expect(back.plates ?? []).toEqual(doc.plates ?? []);
  expect(back.past.map((s) => triangles(s.objects))).toEqual(doc.past.map((s) => triangles(s.objects)));
  return back;
}

describe('.kura: guardar y reabrir proyectos grandes', () => {
  it('la malla más grande importable, dividida y con la original en el historial', async () => {
    const max = MODEL_IO_LIMITS.maxTriangles;
    const v = Math.ceil(max / 2 / 2000);
    const original = part('original', torus(2000, v, 0));
    expect(triangles([original])).toBeGreaterThanOrEqual(max);
    const pieces = Array.from({ length: 10 }, (_, i) => part(`p${i}`, torus(400, Math.ceil((max * 1.02) / 10 / 800) + i, i * 100)));
    expect(triangles(pieces)).toBeGreaterThan(max * 1.02);
    await roundTrip('límite', project(pieces, [[original]]));
  }, 300_000);

  it('1,3 millones en 10 piezas, con la malla original de 1,25 millones en el historial', async () => {
    // Original de 2·1000·625 = 1,25 millones; piezas de 2·260·(250+i) ≈ 130 mil, distintas entre sí.
    const original = part('original', torus(1000, 625, 0));
    const pieces = Array.from({ length: 10 }, (_, i) => part(`p${i}`, torus(260, 250 + i, i * 100)));
    expect(triangles(pieces)).toBeGreaterThan(1_300_000);
    await roundTrip('1,3 M', project(pieces, [[original]]));
  }, 120_000);

  it('2,6 millones en 95 objetos de dos colores y dos placas', async () => {
    const plates: ScenePlate[] = [{ id: 'placa-1', name: 'Placa 1', origin: [0, 0] }, { id: 'placa-2', name: 'Placa 2', origin: [300, 0] }];
    const objects = Array.from({ length: 95 }, (_, i) => part(`q${i}`, torus(137, 100 + (i % 7), i * 100), {
      color: i % 2 ? '#000000' : '#ffd400', plateRef: plates[i % 2].id,
    }));
    expect(triangles(objects)).toBeGreaterThan(2_600_000);
    await roundTrip('2,6 M', project(objects, [], plates));
  }, 120_000);
});
