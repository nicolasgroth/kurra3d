/**
 * @file src/engine/__tests__/fitCheckCutJoint.test.ts
 * @description Comprobar encaje tras Dividir: dos piezas del mismo corte, en posición de armado y en contacto
 * por su cara de corte, se clasifican aparte («unión del corte») y no cuentan como justas. Las del mismo corte que no
 * son pareja y solo se tocan en una arista o un punto (las diagonales de una rejilla, también girada) tampoco. Siguen
 * marcándose como justas las que se tocan por una cara con área sin ser pareja, las de otro corte y las que no están en
 * posición de armado; un cruce real en diagonal sigue siendo choque.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { MeshData, SceneObject, SplitPartMetadata, Vec3 } from '../../types/kura';
import { createPrimitiveMesh } from '../primitives';
import { runFitCheck } from '../fitCheck';
import { CUT_JOINT_MAX_OVERLAP_MM } from '../fitCheck/cutJoint';
import { makeObject } from './geometryTestUtils';

const box = (w: number, h: number, d: number) => createPrimitiveMesh('box', { width: w, height: h, depth: d });

function part(
  id: string, mesh: MeshData, position: Vec3, code: string, partner: string | string[] | null, assembly: Vec3, groupId = 'g1', rotation: Vec3 = [0, 0, 0],
): SceneObject {
  const partners = partner === null ? [] : Array.isArray(partner) ? partner : [partner];
  const split: SplitPartMetadata = {
    groupId, code, cell: [0, 0, 0],
    assembly: { position: assembly, rotation },
    print: { position: [0, 0, 0], rotation: [0, 0, 0], plate: 1, downFace: '-y' },
    jointLabels: [],
    ...(partners.length ? { jointPartners: partners.map((c, i) => ({ label: String(i + 1), code: c })) } : {}),
  };
  return makeObject(id, mesh, { position, rotation, name: id, metadata: { split } });
}

/**
 * Rejilla de cubos de 10 mm (nx × ny × nz) en posición de armado, girada `turn` rad alrededor del eje vertical; cada
 * pieza nombra como pareja solo a sus vecinas por cara (como Dividir con uniones).
 */
async function grid(nx: number, ny: number, nz: number, turn = 0, mesh?: (code: string) => Promise<MeshData>): Promise<SceneObject[]> {
  const cells: Array<[number, number, number]> = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) cells.push([i, j, k]);
  const code = (c: readonly number[]) => `C${c.join('')}`;
  const cos = Math.cos(turn), sin = Math.sin(turn);
  return Promise.all(cells.map(async (c) => {
    const partners = cells.filter((d) => Math.abs(d[0] - c[0]) + Math.abs(d[1] - c[1]) + Math.abs(d[2] - c[2]) === 1).map(code);
    const [x, y, z] = [c[0] * 10, c[1] * 10, c[2] * 10];
    // Giro alrededor de Y (three.js): x' = x cos + z sin, z' = −x sin + z cos.
    const at: Vec3 = [x * cos + z * sin, y, -x * sin + z * cos];
    return part(code(c), await (mesh ? mesh(code(c)) : box(10, 10, 10)), at, code(c), partners, at, 'g1', [0, turn, 0]);
  }));
}

describe('Comprobar encaje: unión del corte', () => {
  it('dos mitades en posición de armado, en contacto, no cuentan como justas', async () => {
    const m = await box(10, 10, 10);
    const a = part('A1', m, [0, 0, 0], 'A1', 'B1', [0, 0, 0]);
    const b = part('B1', m, [10, 0, 0], 'B1', 'A1', [10, 0, 0]);
    const r = await runFitCheck({ objects: [a, b] });
    expect(r.pairs[0].status).toBe('cutJoint');
    expect(r.summary.tight).toBe(0);
    expect(r.summary.cutJoints).toBe(1);
    expect(r.summary.message.key).toBe('fitCheck.summary.clean');
  });

  it('la posición de armado vale aunque todo el grupo se haya movido junto', async () => {
    const m = await box(10, 10, 10);
    const a = part('A1', m, [50, 0, 20], 'A1', 'B1', [0, 0, 0]);
    const b = part('B1', m, [60, 0, 20], 'B1', 'A1', [10, 0, 0]);
    expect((await runFitCheck({ objects: [a, b] })).pairs[0].status).toBe('cutJoint');
  });

  it('piezas del mismo corte pero fuera de la posición de armado siguen siendo justas', async () => {
    const m = await box(10, 10, 10);
    const a = part('A1', m, [0, 0, 0], 'A1', 'B1', [0, 0, 0]);
    const b = part('B1', m, [10, 0, 0], 'B1', 'A1', [30, 0, 0]);
    expect((await runFitCheck({ objects: [a, b] })).pairs[0].status).toBe('tight');
  });

  it('rejilla 2 × 2: las piezas en diagonal solo se tocan en una arista y no cuentan como justas (6 pares, todo calza)', async () => {
    const r = await runFitCheck({ objects: await grid(2, 1, 2) });
    expect(r.summary.evaluatedPairs).toBe(6);
    expect(r.summary.tight).toBe(0);
    expect(r.summary.interferes).toBe(0);
    expect(r.summary.cutJoints).toBe(6);
    expect(r.pairs.every((p) => p.recommendation === null)).toBe(true);
    expect(r.summary.message.key).toBe('fitCheck.summary.clean');
  });

  it('rejilla 2 × 2 × 2: aristas y puntos de contacto tampoco son justos (28 pares)', async () => {
    const r = await runFitCheck({ objects: await grid(2, 2, 2) });
    expect(r.summary.evaluatedPairs).toBe(28);
    expect(r.summary.tight).toBe(0);
    expect(r.summary.interferes).toBe(0);
    expect(r.summary.message.key).toBe('fitCheck.summary.clean');
  });

  it('rejilla 2 × 2 girada 30°: la regla no depende de que los cortes sigan los ejes', async () => {
    const r = await runFitCheck({ objects: await grid(2, 1, 2, Math.PI / 6) });
    expect(r.summary.evaluatedPairs).toBe(6);
    expect(r.summary.tight).toBe(0);
    expect(r.summary.message.key).toBe('fitCheck.summary.clean');
  });

  it('un cruce real en diagonal, más hondo que el tope, sigue siendo choque', async () => {
    // La pieza C101 (esquina +X +Z) mete una esquina de 1 mm en la región de su diagonal C000.
    const objects = await grid(2, 1, 2, 0, async (code) => {
      if (code !== 'C101') return box(10, 10, 10);
      const m = await box(12, 10, 12);
      const positions = Float32Array.from(m.positions, (v, i) => (i % 3 === 1 ? v : v - 1));
      return { ...m, positions };
    });
    const r = await runFitCheck({ objects });
    const diagonal = r.pairs.find((p) => [p.aId, p.bId].sort().join() === 'C000,C101')!;
    expect(diagonal.status).toBe('interferes');
    expect(diagonal.interference!.depthMm).toBeGreaterThan(CUT_JOINT_MAX_OVERLAP_MM);
  });

  it('en diagonal pero de otro corte, o fuera de la posición de armado: no es unión del corte, solo se tocan en una arista', async () => {
    const edge = { status: 'ok', recommendation: { key: 'fitCheck.rec.edgeContact' } };
    const m = await box(10, 10, 10);
    const a = part('A1', m, [0, 0, 0], 'A1', null, [0, 0, 0], 'g1');
    const b = part('B2', m, [10, 0, 10], 'B2', null, [10, 0, 10], 'g2');
    expect((await runFitCheck({ objects: [a, b] })).pairs[0]).toMatchObject(edge);
    const c = part('B2', m, [10, 0, 10], 'B2', null, [40, 0, 10], 'g1');
    expect((await runFitCheck({ objects: [a, c] })).pairs[0]).toMatchObject(edge);
  });

  it('piezas que no son pareja, o de otro corte, siguen siendo justas', async () => {
    const m = await box(10, 10, 10);
    const a = part('A1', m, [0, 0, 0], 'A1', null, [0, 0, 0]);
    const b = part('C1', m, [10, 0, 0], 'C1', null, [10, 0, 0]);
    expect((await runFitCheck({ objects: [a, b] })).pairs[0].status).toBe('tight');
    const c = part('A1', m, [0, 0, 0], 'A1', 'B1', [0, 0, 0], 'g1');
    const d = part('B1', m, [10, 0, 0], 'B1', 'A1', [10, 0, 0], 'g2');
    expect((await runFitCheck({ objects: [c, d] })).pairs[0].status).toBe('tight');
  });
});
