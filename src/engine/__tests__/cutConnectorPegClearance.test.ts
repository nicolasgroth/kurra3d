/**
 * @file src/engine/__tests__/cutConnectorPegClearance.test.ts
 * @description Clavija cuadrada: la holgura medida entre macho y hembra es la tolerancia pedida
 * (± 0,02 mm, perpendicular a las caras laterales y a la punta) para 0,2, 0,3 y 0,5 mm, y un corte con
 * clavija cierra el volumen sin solape. El resto de los conectores (tarugo cilíndrico, cola de milano y
 * el tarugo suelto de Dividir) da la misma malla que antes: huellas fijadas con los valores de `main`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeAll, describe, expect, it } from 'vitest';
import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { MeshData, Vec3 } from '../../types/kura';
import { connectorFootprintRadius, layoutForCut } from '../cutConnectorLayout';
import { maxConnectorSize } from '../jointRules';
import { buildConnectorSolid } from '../cutConnectorSolid';
import { initManifoldEngine, meshDataToManifold } from '../manifoldKernel';
import { countUnpairedEdges } from '../meshClosure';
import { planeCutWithConnectors } from '../operations';
import { computeMeshStats, createPrimitiveMesh } from '../primitives';
import { executeBedSplitGeometry, planBedSplit, type SplitConnectorOptions } from '../split';
import { makeObject } from './geometryTestUtils';
import { objFromM } from './splitModelHarness';

let w: ManifoldToplevel;
beforeAll(async () => {
  w = await initManifoldEngine();
});

/** Huella FNV-1a de posiciones (redondeadas a 1 µm) e índices: cambia si cambia la malla. */
function fingerprint(positions: ArrayLike<number>, indices: ArrayLike<number>, stride = 3): string {
  let h = 0x811c9dc5;
  const mix = (v: number) => {
    h ^= v & 0xffff;
    h = Math.imul(h, 0x01000193) >>> 0;
    h ^= (v >>> 16) & 0xffff;
    h = Math.imul(h, 0x01000193) >>> 0;
  };
  const verts = Math.floor(positions.length / stride);
  for (let v = 0; v < verts; v++) for (let k = 0; k < 3; k++) mix(Math.round(positions[v * stride + k] * 1000) | 0);
  for (let i = 0; i < indices.length; i++) mix(indices[i]);
  return `${verts}v/${indices.length / 3}t/${h.toString(16)}`;
}

function solidPrint(m: Manifold): string {
  const mesh = m.getMesh();
  return fingerprint(mesh.vertProperties, mesh.triVerts, mesh.numProp);
}

const meshPrint = (mesh: MeshData) => fingerprint(mesh.positions, mesh.indices);

/** Caja en mundo (min, max) para recortar con `intersect`. */
function slab(min: Vec3, max: Vec3): Manifold {
  const size: Vec3 = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
  const cube = w.Manifold.cube(size, false);
  const placed = cube.translate(min);
  cube.delete();
  return placed;
}

describe('clavija cuadrada: holgura = tolerancia por lado', () => {
  const SIZE = 4;
  const DEPTH = 6;
  for (const t of [0.2, 0.3, 0.5]) {
    it(`tolerancia ${t} mm: caras laterales (base y punta) y tope de la punta a ${t} ± 0,02 mm`, () => {
      const male = buildConnectorSolid(w, 'peg', 'z', [0, 0, 0], SIZE, DEPTH, 0);
      const female = buildConnectorSolid(w, 'peg', 'z', [0, 0, 0], SIZE, DEPTH, t);
      // Pieza receptora: bloque sobre el plano de corte (z ≥ 0) con el alojamiento restado
      const block = slab([-20, -20, 0], [20, 20, 20]);
      const receiver = block.subtract(female);
      const cases: Array<[string, Vec3, Vec3]> = [
        ['lateral en la base', [-20, -20, 0], [20, 20, 0.5]],
        ['lateral junto a la punta', [-20, -20, DEPTH - 0.5], [20, 20, DEPTH]],
        ['tope de la punta', [-20, -20, DEPTH + t / 2], [20, 20, 20]],
      ];
      for (const [label, min, max] of cases) {
        const window = slab(min, max);
        const part = receiver.intersect(window);
        const gap = male.minGap(part, 3 * t + 1);
        expect(Math.abs(gap - t), `${label}: ${gap.toFixed(4)} mm`).toBeLessThanOrEqual(0.02);
        part.delete();
        window.delete();
      }
      // El macho no toca la receptora en ningún punto
      expect(male.intersect(receiver).volume()).toBeLessThan(1e-6);
      for (const m of [male, female, block, receiver]) m.delete();
    });
  }

  it('el macho (tolerancia 0) queda como antes: lado 1,8·tamaño y punta al 85 %', () => {
    const male = buildConnectorSolid(w, 'peg', 'z', [0, 0, 0], SIZE, DEPTH, 0);
    const bb = male.boundingBox();
    expect(bb.max[0] - bb.min[0]).toBeCloseTo(1.8 * SIZE, 5);
    expect(bb.min[2]).toBeCloseTo(-0.5, 5);
    expect(bb.max[2]).toBeCloseTo(DEPTH, 5);
    const window = slab([-20, -20, DEPTH - 1e-3], [20, 20, DEPTH + 1]);
    const top = male.intersect(window);
    const tb = top.boundingBox();
    expect(tb.max[0] - tb.min[0]).toBeCloseTo(1.8 * SIZE * 0.85, 2);
    top.delete();
    window.delete();
    male.delete();
  });

  it('la huella en el plano de corte cubre la hembra y su alojamiento con pared, sin sobrar', () => {
    for (const size of [1, 2, 4, 8]) {
      for (const depth of [3, 6, 12]) {
        for (const expand of [0, 0.2, 0.5, 1.7]) {
          const solid = buildConnectorSolid(w, 'peg', 'z', [0, 0, 0], size, depth, expand);
          const above = solid.trimByPlane([0, 0, 1], 0);
          const bb = above.boundingBox();
          const circum = Math.SQRT2 * Math.max(bb.max[0], -bb.min[0]);
          const footprint = connectorFootprintRadius('peg', size, expand);
          expect(circum, `tamaño ${size}, prof. ${depth}, +${expand}`).toBeLessThanOrEqual(footprint + 1e-6);
          // Lo que sobra es solo lo que la punta se angosta en el anclaje bajo el plano (0,5 mm)
          const taperBelowPlane = Math.SQRT2 * ((0.15 * 0.9 * size) / (depth + 0.5)) * 0.5;
          expect(footprint - circum).toBeLessThanOrEqual(taperBelowPlane + 0.01);
          above.delete();
          solid.delete();
        }
      }
    }
  });

  it('un corte con clavija cuadrada de 0,5 mm cierra el volumen, sin solape y con la holgura pedida', async () => {
    const box = await createPrimitiveMesh('box', { width: 40, height: 40, depth: 40 });
    const res = await planeCutWithConnectors(makeObject('b', box, { position: [0, 0, 0] }), {
      axis: 'y', offset: 0, connectorType: 'peg', connectorSize: 4, connectorDepth: 6, tolerance: 0.5, connectorCount: 2, keepMode: 'both',
    });
    expect(res.positive && res.negative).toBeTruthy();
    const pos = computeMeshStats(res.positive!.mesh);
    const neg = computeMeshStats(res.negative!.mesh);
    expect(pos.isManifold && neg.isManifold).toBe(true);
    expect(countUnpairedEdges(res.positive!.mesh)).toBe(0);
    expect(countUnpairedEdges(res.negative!.mesh)).toBe(0);
    // Volumen: caja + machos − hembras (la diferencia es la holgura, positiva)
    const male = buildConnectorSolid(w, 'peg', 'y', [0, 0, 0], 4, 6, 0);
    const female = buildConnectorSolid(w, 'peg', 'y', [0, 0, 0], 4, 6, 0.5);
    const maleAbove = male.trimByPlane([0, 1, 0], 0);
    const femaleAbove = female.trimByPlane([0, 1, 0], 0);
    const expected = 40 ** 3 + 2 * (maleAbove.volume() - femaleAbove.volume());
    expect(pos.volumeMm3 + neg.volumeMm3).toBeCloseTo(expected, 0);
    // Sin solape entre las dos mitades, colocadas en su posición de mundo
    const a = meshDataToManifold(w, res.positive!.mesh).translate(res.positive!.position);
    const b = meshDataToManifold(w, res.negative!.mesh).translate(res.negative!.position);
    expect(a.intersect(b).volume()).toBeLessThan(0.01);
    // Holgura: de los machos (lo que sobresale del plano de corte) a la mitad que los recibe
    const cutY = a.boundingBox().min[1];
    const pegs = b.trimByPlane([0, 1, 0], cutY + 1e-3);
    const gap = pegs.minGap(a, 2);
    expect(Math.abs(gap - 0.5), `holgura ${gap.toFixed(4)} mm`).toBeLessThanOrEqual(0.02);
    for (const m of [male, female, maleAbove, femaleAbove, a, b, pegs]) m.delete();
  }, 30_000);
});

describe('los demás conectores dan la misma malla que antes', () => {
  // Huellas tomadas de `main` (ae0e8f1d) antes de cambiar la clavija; el macho de la clavija tampoco cambia.
  const SOLIDS: Array<[string, () => Manifold, string]> = [
    ['peg macho', () => buildConnectorSolid(w, 'peg', 'y', [1, 2, 3], 4, 6, 0), '8v/12t/87131f5'],
    ['peg macho chico', () => buildConnectorSolid(w, 'peg', 'z', [1, 2, 3], 0.3, 0.5, 0), '8v/12t/9570ff35'],
    ['dowel macho', () => buildConnectorSolid(w, 'dowel', 'y', [1, 2, 3], 3, 6, 0), '48v/92t/e5cb5b6d'],
    ['dowel hembra 0,3', () => buildConnectorSolid(w, 'dowel', 'x', [1, 2, 3], 3, 6, 0.3), '48v/92t/a379f4c9'],
    ['dovetail macho', () => buildConnectorSolid(w, 'dovetail', 'y', [1, 2, 3], 4, 8, 0), '12v/20t/19c5bc4a'],
    ['dovetail hembra pasante', () => buildConnectorSolid(w, 'dovetail', 'z', [1, 2, 3], 4, 8, 0.5, 60), '12v/20t/8afac88a'],
  ];
  for (const [label, build, expected] of SOLIDS) {
    it(label, () => {
      const m = build();
      expect(solidPrint(m)).toBe(expected);
      m.delete();
    });
  }

  for (const [type, expected] of [
    ['loose-dowel', '112v/220t/589b8e2 | 112v/220t/9879a055 | 48v/92t/4268afb1'],
    ['dowel', '112v/220t/d6efa5ad | 112v/220t/9879a055'],
  ] as const) {
    it(`Dividir con ${type}: piezas y tarugos idénticos`, async () => {
      const connector: SplitConnectorOptions = { type, size: 3, depth: 6, tolerance: 0.2, count: 1 };
      const obj = objFromM(w.Manifold.cylinder(160, 20, 20, 32).rotate([-90, 0, 0]), 'cil');
      const plan = await planBedSplit(obj, { widthMm: 200, depthMm: 200, heightMm: 100 }, { connector, axes: ['y'], allowRotation: false });
      const res = await executeBedSplitGeometry(obj, plan, { reinforceWeakJoints: false });
      const prints = [...res.parts.map((p) => meshPrint(p.mesh)), ...res.looseDowels.map((d) => meshPrint(d.mesh))];
      expect(prints.join(' | ')).toBe(expected);
    }, 60_000);
  }
});

describe('distribución de clavijas con la huella nueva (fijada)', () => {
  const round = (c: readonly number[]) => c.map((v) => Math.round(v * 100) / 100);

  it('corte por plano: cantidad y centros en una caja de 40 y en una de 28 (justa: en 26,3 ya no caben)', () => {
    const box40 = w.Manifold.cube([40, 40, 40], true);
    const four = layoutForCut(box40, 'y', 0, { type: 'peg', size: 4, depth: 6, tolerance: 0.5, count: 4 });
    expect(four.enoughRoom).toBe(true);
    expect(JSON.stringify(four.centers.map(round))).toBe('[[-13.05,0,13.05],[13.05,0,-13.05],[-13.05,0,-13.05],[13.05,0,13.05]]');
    const box28 = w.Manifold.cube([28, 40, 28], true);
    const box26 = w.Manifold.cube([26.3, 40, 26.3], true);
    const tight = layoutForCut(box28, 'y', 0, { type: 'peg', size: 4, depth: 6, tolerance: 0.5, count: 4 });
    expect(`${tight.enoughRoom}:${JSON.stringify(tight.centers.map(round))}`).toBe('true:[[7.05,0,-7.05],[-7.05,0,7.05],[-7.05,0,-7.05],[7.05,0,7.05]]');
    const none = layoutForCut(box26, 'y', 0, { type: 'peg', size: 4, depth: 6, tolerance: 0.5, count: 4 });
    expect(none.enoughRoom).toBe(false);
    box40.delete();
    box28.delete();
    box26.delete();
  });

  it('tamaño máximo de clavija para un ancho dado', () => {
    expect([10, 6, 4].map((r) => maxConnectorSize('peg', r, 0.2, 1.2))).toEqual([6.25, 3.1, 1.55]);
  });

  it('Dividir con clavija: tamaño, cantidad y centros de cada unión', async () => {
    const connector: SplitConnectorOptions = { type: 'peg', size: 3, depth: 6, tolerance: 0.3, count: 2 };
    const obj = objFromM(w.Manifold.cylinder(160, 20, 20, 32).rotate([-90, 0, 0]), 'cil');
    const plan = await planBedSplit(obj, { widthMm: 200, depthMm: 200, heightMm: 100 }, { connector, axes: ['y'], allowRotation: false });
    const res = await executeBedSplitGeometry(obj, plan, { reinforceWeakJoints: false });
    const joints = res.joints.map((j) => ({ type: j.connector?.type, size: j.connector?.size, centers: j.connectorCenters.map(round) }));
    expect(JSON.stringify(joints)).toBe('[{"type":"peg","size":3,"centers":[[6.84,80,-10.23],[-6.84,80,10.23]]}]');
    for (const p of res.parts) expect(countUnpairedEdges(p.mesh)).toBe(0);
  }, 60_000);
});
