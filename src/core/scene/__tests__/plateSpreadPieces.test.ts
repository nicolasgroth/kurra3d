/**
 * @file src/core/scene/__tests__/plateSpreadPieces.test.ts
 * @description «Una placa por objeto» con piezas de varias partes (lote fix/repartir-partes-juntas): una parte negativa
 * del grupo de su principal se traslada una sola vez, una parte bloqueada deja quieto al bloque y en armado las partes
 * viajan en su pose de impresión (`restPose`) con el mismo traslado que la principal.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { SceneObject, Vec3 } from '../../../types/kura';
import { layoutPoseOf } from '../layoutPoses';
import { spreadOnePlatePerObject, type SpreadOptions } from '../plateSpread';
import { box, piece } from './pieceBoxes';

const BED = { widthMm: 200, depthMm: 200, heightMm: 200 };
let n = 0;
const opts = (layout: SpreadOptions['layout'] = 'print'): SpreadOptions => ({
  projectBed: BED, layout, ctx: { bed: { widthMm: 200, depthMm: 200 } }, makeId: () => `p${++n}`, nameFor: (i) => `Placa ${i}`,
});
const at = (objects: readonly SceneObject[], id: string) => objects.find((o) => o.id === id)!;
const diff = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const expectVec = (v: Vec3, want: Vec3) => v.forEach((x, i) => expect(x).toBeCloseTo(want[i], 6));

describe('«Una placa por objeto» con piezas de varias partes', () => {
  it('una parte negativa del grupo de su principal se traslada una sola vez', () => {
    const base = box('base', [30, 10, 30], [40, 0, 30], { pieceRef: 'k', groupRef: 'g' });
    const hole = box('hole', [6, 6, 6], [43, 2, 34], { pieceRef: 'k', groupRef: 'g', role: 'negative' });
    const other = box('other', [20, 10, 20], [-60, 0, 0]);
    const res = spreadOnePlatePerObject({ objects: [base, hole, other], plates: [] }, [], opts())!;
    expect(res.pieces.sort()).toEqual(['base', 'other']);
    const b = at(res.scene.objects, 'base'), h = at(res.scene.objects, 'hole');
    expectVec(diff(h.position, b.position), [3, 2, 4]);
  });

  it('una parte bloqueada deja quieto al bloque completo', () => {
    const objects = [...piece('a', [0, 0], {}, { locked: true }), box('s1', [20, 10, 20], [80, 0, 0]), box('s2', [20, 10, 20], [-80, 0, 0])];
    const res = spreadOnePlatePerObject({ objects, plates: [] }, [], opts())!;
    expect(res.pieces).not.toContain('a-base');
    expect(at(res.scene.objects, 'a-base').position).toEqual(objects[0].position);
    expect(at(res.scene.objects, 'a-logo').position).toEqual(objects[1].position);
    expect(at(res.scene.objects, 'a-logo').plateRef).toBe(at(res.scene.objects, 'a-base').plateRef);
  });

  it('en armado las partes viajan en su pose de impresión con el traslado de la principal y toman su placa', () => {
    const [base, logo] = piece('a', [10, 5]);
    const pose = (o: SceneObject) => ({ position: [...o.position] as Vec3, rotation: [0, 0, 0] as Vec3 });
    // La pose viva de armado está en otro lugar; la de impresión es la `restPose`. El logo no tiene `restPose`: se
    // deriva antes de trasladarlo.
    const objects = [
      { ...base, position: [500, 0, 500] as Vec3, restPose: pose(base) },
      { ...logo, position: [507, 9, 497] as Vec3 },
      { ...box('s', [20, 10, 20], [-80, 0, 0]), restPose: { position: [-80, 0, 0] as Vec3, rotation: [0, 0, 0] as Vec3 } },
    ];
    const o = opts('assembly');
    const logoStart = layoutPoseOf(objects, objects[1], 'assembly', 'print', o.ctx).position;
    const res = spreadOnePlatePerObject({ objects, plates: [] }, [], o)!;
    const b = at(res.scene.objects, 'a-base'), l = at(res.scene.objects, 'a-logo');
    expect(l.restPose).toBeDefined();
    // Mismo traslado que la principal, una sola vez.
    expectVec(diff(l.restPose!.position, logoStart), diff(b.restPose!.position, base.position));
    expect(b.restPose!.position).not.toEqual(base.position);
    expect(l.plateRef).toBe(b.plateRef);
    // La pose viva de armado no cambia.
    expect(b.position).toEqual([500, 0, 500]);
    expect(l.position).toEqual([507, 9, 497]);
  });
});
