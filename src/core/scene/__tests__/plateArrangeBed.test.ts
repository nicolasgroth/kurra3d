/**
 * @file src/core/scene/__tests__/plateArrangeBed.test.ts
 * @description «Repartir en placas» con «Mantener orientación» apoya cada pieza en la cama (criterios 1–3 del lote
 * fix/flujo-principal-defectos): el pilar dividido por altura queda con las dos mitades apoyadas y sin pisarse; una
 * pieza flotante o hundida baja (o sube) a la cama sin girar y sus acompañantes la siguen; la altura se mide contra
 * la cama con la pieza ya apoyada.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { SceneObject, Vec3 } from '../../../types/kura';
import { arrangeOnPlates, poseBounds, type ArrangeInput } from '../plateArrange';
import type { ArrangePlan } from '../plateArrangeTypes';

const BED = { widthMm: 220, depthMm: 220, heightMm: 250 };
const ON_BED = 0.01;

function boxMesh(w: number, h: number, d: number) {
  const x = w / 2, z = d / 2;
  const positions = new Float32Array([-x, 0, -z, x, 0, -z, x, 0, z, -x, 0, z, -x, h, -z, x, h, -z, x, h, z, -x, h, z]);
  return { positions, indices: new Uint32Array([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6]) };
}

function box(id: string, size: [number, number, number], position: Vec3, extra: Partial<SceneObject> = {}): SceneObject {
  return {
    id, name: id, source: 'primitive', position, rotation: [0, 0, 0], scale: [1, 1, 1], color: '#ffffff', role: 'solid', visible: true, locked: false,
    mesh: boxMesh(...size), stats: { triangles: 12, vertices: 8, isManifold: true, volumeMm3: 1, dimensionsMm: size },
    ...extra,
  } as unknown as SceneObject;
}

const input = (objects: SceneObject[], options: ArrangeInput['options'] = {}, projectBed = BED): ArrangeInput =>
  ({ objects, plates: [], groups: [], projectBed, options });

function placed(objects: SceneObject[], plan: ArrangePlan, id: string) {
  const p = plan.placements.find((x) => x.id === id)!;
  const o = objects.find((x) => x.id === id)!;
  return { ...p, b: poseBounds(o.mesh, p.position, p.rotation, o.scale)! };
}

describe('arrangeOnPlates: «Mantener orientación» apoya en la cama', () => {
  it('pilar 100 × 100 × 400 dividido por altura: las dos mitades apoyadas, sin pisarse', () => {
    const objects = [box('abajo', [100, 200, 100], [0, 0, 0]), box('arriba', [100, 200, 100], [0, 200, 0])];
    const spacing = 5;
    const plan = arrangeOnPlates(input(objects, { spacingMm: spacing }));
    expect(plan.report.placed.sort()).toEqual(['abajo', 'arriba']);
    const a = placed(objects, plan, 'abajo'), b = placed(objects, plan, 'arriba');
    for (const p of [a, b]) {
      expect(Math.abs(p.b.minY)).toBeLessThanOrEqual(ON_BED);
      expect(p.b.maxY - p.b.minY).toBeCloseTo(200, 6);
      expect(p.rotation).toEqual([0, 0, 0]);
    }
    if (a.plate === b.plate) {
      const gapX = Math.max(b.b.minX - a.b.maxX, a.b.minX - b.b.maxX);
      const gapZ = Math.max(b.b.minZ - a.b.maxZ, a.b.minZ - b.b.maxZ);
      expect(Math.max(gapX, gapZ)).toBeGreaterThanOrEqual(spacing - 1e-6);
    }
  });

  it('una pieza flotante baja y una hundida sube, sin girar', () => {
    const rot: Vec3 = [0, Math.PI / 6, 0];
    const objects = [box('flota', [20, 20, 20], [0, 75, 0], { rotation: rot }), box('hundida', [20, 40, 20], [50, -15, 0])];
    const plan = arrangeOnPlates(input(objects));
    expect(Math.abs(placed(objects, plan, 'flota').b.minY)).toBeLessThanOrEqual(ON_BED);
    expect(placed(objects, plan, 'flota').rotation).toEqual(rot);
    expect(Math.abs(placed(objects, plan, 'hundida').b.minY)).toBeLessThanOrEqual(ON_BED);
  });

  it('los acompañantes bajan con su pieza y conservan la posición relativa', () => {
    const host = box('host', [30, 10, 30], [100, 50, 100], { groupRef: 'g' });
    const mag = box('mag', [6, 3, 6], [100, 57, 100], { role: 'negative', metadata: { addon: { kind: 'magnet_pocket', hostId: 'host' } } as unknown as SceneObject['metadata'] });
    const hole = box('hole', [5, 20, 5], [105, 45, 105], { role: 'negative', groupRef: 'g' });
    const objects = [host, mag, hole];
    const plan = arrangeOnPlates(input(objects));
    const pos = (id: string) => plan.placements.find((p) => p.id === id)!.position;
    expect(pos('host')[1]).toBeCloseTo(0, 9);
    const d = [pos('host')[0] - 100, pos('host')[2] - 100];
    expect(pos('mag')).toEqual([100 + d[0], 7, 100 + d[1]]);
    expect(pos('hole')).toEqual([105 + d[0], -5, 105 + d[1]]);
  });

  it('la altura se mide con la pieza apoyada: una flotante baja cabe; una más alta que la cama sale como tooTall', () => {
    const objects = [box('baja', [20, 50, 20], [0, 300, 0]), box('alta', [20, 260, 20], [60, 0, 0])];
    const plan = arrangeOnPlates(input(objects));
    expect(plan.report.placed).toEqual(['baja']);
    expect(plan.report.unplaced).toEqual([{ id: 'alta', reason: 'tooTall' }]);
    expect(Math.abs(placed(objects, plan, 'baja').b.minY)).toBeLessThanOrEqual(ON_BED);
  });
});
