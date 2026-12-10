/**
 * @file src/core/scene/__tests__/plateArrangePieces.test.ts
 * @description Bloques de pieza en «Repartir en placas» (criterios 3 a 5 del lote fix/repartir-partes-juntas): las
 * partes con el mismo vínculo van juntas y rígidas, se apoyan como conjunto y se empaquetan con su huella; la parte
 * principal (mayor volumen) manda; bloqueo, selección parcial, parte oculta, bloque que no cabe, agregados y negativos
 * del grupo dentro del bloque, grupos y placas distintos, y «apoyar la cara plana» rígido o conservado.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { SceneGroup, SceneObject, Vec3 } from '../../../types/kura';
import type { ScenePlate } from '../../../types/plates';
import { arrangeOnPlates, poseBounds, type ArrangeInput } from '../plateArrange';
import type { ArrangePlan } from '../plateArrangeTypes';
import { principalPart } from '../pieceLinks';

const BED = { widthMm: 200, depthMm: 200, heightMm: 200 };

function boxMesh(w: number, h: number, d: number) {
  const x = w / 2, z = d / 2;
  const positions = new Float32Array([-x, 0, -z, x, 0, -z, x, 0, z, -x, 0, z, -x, h, -z, x, h, -z, x, h, z, -x, h, z]);
  return { positions, indices: new Uint32Array([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6]) };
}

function box(id: string, size: [number, number, number], position: Vec3 = [0, 0, 0], extra: Partial<SceneObject> = {}): SceneObject {
  return {
    id, name: id, source: 'imported', position, rotation: [0, 0, 0], scale: [1, 1, 1], color: '#ffffff', role: 'solid', visible: true, locked: false,
    mesh: boxMesh(...size), stats: { triangles: 12, vertices: 8, isManifold: true, volumeMm3: size[0] * size[1] * size[2], dimensionsMm: size },
    ...extra,
  } as unknown as SceneObject;
}

/** Pieza de dos partes: base 30×10×30 y logo 10×4×10 encima, corrido hacia +X; ambas con `ref`. */
function piece(ref: string, at: [number, number], extraBase: Partial<SceneObject> = {}, extraLogo: Partial<SceneObject> = {}) {
  return [
    box(`${ref}-base`, [30, 10, 30], [at[0], 0, at[1]], { pieceRef: ref, ...extraBase }),
    box(`${ref}-logo`, [10, 4, 10], [at[0] + 7, 9, at[1] - 3], { pieceRef: ref, color: '#ffff00', ...extraLogo }),
  ];
}

const input = (objects: SceneObject[], plates: ScenePlate[] = [], options: ArrangeInput['options'] = {}, groups: SceneGroup[] = []): ArrangeInput =>
  ({ objects, plates, groups, projectBed: BED, options });

const placement = (plan: ArrangePlan, id: string) => plan.placements.find((p) => p.id === id);

/** Diferencia de posición logo − base después del plan (o null si alguno no se movió). */
function offset(plan: ArrangePlan, ref: string): Vec3 | null {
  const b = placement(plan, `${ref}-base`), l = placement(plan, `${ref}-logo`);
  if (!b || !l) return null;
  return [l.position[0] - b.position[0], l.position[1] - b.position[1], l.position[2] - b.position[2]];
}
const ORIGINAL: Vec3 = [7, 9, -3];
const expectSameOffset = (v: Vec3 | null) => {
  expect(v).not.toBeNull();
  v!.forEach((x, i) => expect(Math.abs(x - ORIGINAL[i])).toBeLessThanOrEqual(1e-6));
};

describe('arrangeOnPlates: bloques de pieza', () => {
  it('la parte principal es el sólido de mayor volumen (empate: orden de la escena; sin sólidos, ninguna)', () => {
    const [base, logo] = piece('p', [0, 0]);
    expect(principalPart([logo, base])?.id).toBe('p-base');
    const twin = box('twin', [30, 10, 30], [0, 0, 0], { pieceRef: 'p' });
    expect(principalPart([base, twin])?.id).toBe('p-base');
    expect(principalPart([{ ...base, role: 'negative' } as SceneObject])).toBeNull();
  });

  it('las partes van a la misma placa y conservan su posición relativa; el bloque se apoya entero', () => {
    const objects = [...piece('a', [0, 0]), ...piece('b', [60, 0]), ...piece('c', [-60, 40], { position: [-60, 5, 40] }, { position: [-53, 14, 37] }), box('solo', [12, 12, 12], [0, 0, 80])];
    const plan = arrangeOnPlates(input(objects));
    expect(plan.report.placed.sort()).toEqual(['a-base', 'b-base', 'c-base', 'solo']);
    for (const ref of ['a', 'b', 'c']) {
      expectSameOffset(offset(plan, ref));
      expect(placement(plan, `${ref}-logo`)!.plate).toBe(placement(plan, `${ref}-base`)!.plate);
      expect(placement(plan, `${ref}-logo`)!.assignPlate).toBe(true);
      // La base (punto más bajo del bloque) queda sobre la cama.
      expect(placement(plan, `${ref}-base`)!.position[1]).toBeCloseTo(0, 9);
    }
  });

  it('se empaqueta con la huella del conjunto: un logo que sobresale no pisa a la pieza vecina', () => {
    // Logo 40 mm hacia +X fuera de su base: la huella del bloque es 30 + 35 de ancho.
    const objects = [
      box('w-base', [30, 10, 30], [0, 0, 0], { pieceRef: 'w' }),
      box('w-logo', [10, 4, 10], [40, 9, 0], { pieceRef: 'w' }),
      box('n', [30, 10, 30], [100, 0, 0]),
    ];
    const plan = arrangeOnPlates(input(objects, [], { spacingMm: 5, marginMm: 5 }));
    const boxes = plan.placements.map((p) => {
      const o = objects.find((x) => x.id === p.id)!;
      return { id: p.id, b: poseBounds(o.mesh, p.position, p.rotation, o.scale)! };
    });
    const n = boxes.find((x) => x.id === 'n')!.b;
    for (const id of ['w-base', 'w-logo']) {
      const b = boxes.find((x) => x.id === id)!.b;
      const sepX = Math.max(n.minX - b.maxX, b.minX - n.maxX), sepZ = Math.max(n.minZ - b.maxZ, b.minZ - n.maxZ);
      expect(Math.max(sepX, sepZ)).toBeGreaterThanOrEqual(5 - 1e-6);
    }
  });

  it('una parte bloqueada deja fuera al bloque completo e informa el motivo', () => {
    const objects = [...piece('a', [0, 0], {}, { locked: true }), box('solo', [12, 12, 12], [0, 0, 80])];
    const plan = arrangeOnPlates(input(objects));
    expect(placement(plan, 'a-base')).toBeUndefined();
    expect(placement(plan, 'a-logo')).toBeUndefined();
    expect(plan.report.skipped).toEqual([{ id: 'a-logo', reason: 'locked' }]);
    expect(plan.report.placed).toEqual(['solo']);
  });

  it('una principal bloqueada deja fuera al bloque e informa aunque el reparto sea de toda la escena', () => {
    const objects = [...piece('a', [0, 0], { locked: true }), box('solo', [12, 12, 12], [0, 0, 80])];
    const plan = arrangeOnPlates(input(objects));
    expect(placement(plan, 'a-base')).toBeUndefined();
    expect(placement(plan, 'a-logo')).toBeUndefined();
    expect(plan.report.skipped).toEqual([{ id: 'a-base', reason: 'locked' }]);
    expect(plan.report.placed).toEqual(['solo']);
  });

  it('una parte en una placa bloqueada deja fuera al bloque completo', () => {
    const plates: ScenePlate[] = [{ id: 'P1', name: 'P1', origin: [0, 0] }, { id: 'P2', name: 'P2', origin: [300, 0], locked: true }];
    const objects = [...piece('a', [0, 0], { plateRef: 'P1' }, { plateRef: 'P2' })];
    const plan = arrangeOnPlates(input(objects, plates));
    expect(plan.placements).toEqual([]);
    expect(plan.report.skipped).toEqual([{ id: 'a-logo', reason: 'lockedPlate' }]);
  });

  it('con una selección que incluye solo una parte, se mueve el bloque completo', () => {
    const objects = [...piece('a', [0, 0]), box('solo', [12, 12, 12], [0, 0, 80])];
    const plan = arrangeOnPlates(input(objects, [], { ids: ['a-logo'] }));
    expect(plan.report.placed).toEqual(['a-base']);
    expectSameOffset(offset(plan, 'a'));
    expect(placement(plan, 'solo')).toBeUndefined();
  });

  it('una parte oculta se mueve con su bloque; un bloque oculto entero no entra', () => {
    const hidden = arrangeOnPlates(input([...piece('a', [0, 0], {}, { visible: false })]));
    expectSameOffset(offset(hidden, 'a'));
    const allHidden = arrangeOnPlates(input([...piece('a', [0, 0], { visible: false }, { visible: false })]));
    expect(allHidden.placements).toEqual([]);
  });

  it('un bloque que no cabe en la cama queda sin colocar completo', () => {
    const objects = [box('g-base', [150, 10, 150], [0, 0, 0], { pieceRef: 'g' }), box('g-logo', [10, 4, 10], [120, 9, 0], { pieceRef: 'g' })];
    const plan = arrangeOnPlates(input(objects, [], { marginMm: 5 }));
    expect(plan.placements).toEqual([]);
    expect(plan.report.unplaced).toEqual([{ id: 'g-base', reason: 'tooLarge' }]);
  });

  it('agregados de cualquier parte y negativos del grupo siguen acompañando dentro del bloque', () => {
    const [base, logo] = piece('a', [0, 0], { groupRef: 'G' }, { groupRef: 'G' });
    const magnet = box('mag', [4, 2, 4], [8, 11, -3], { role: 'negative', metadata: { addon: { kind: 'magnet', hostId: 'a-logo' } } as unknown as SceneObject['metadata'] });
    const hole = box('hole', [4, 4, 4], [-8, 2, 0], { role: 'negative', groupRef: 'G' });
    const plan = arrangeOnPlates(input([base, logo, magnet, hole]));
    const b = placement(plan, 'a-base')!;
    for (const [id, o] of [['mag', magnet], ['hole', hole]] as const) {
      const p = placement(plan, id)!;
      expect(p).toBeDefined();
      for (let k = 0; k < 3; k++) expect(p.position[k] - b.position[k]).toBeCloseTo(o.position[k] - base.position[k], 9);
    }
  });

  it('con grupos y placas distintos manda la principal: criterio por grupo y placa de destino de la base', () => {
    const groups: SceneGroup[] = [{ id: 'GA', name: 'A', visible: true, locked: false, collapsed: false }, { id: 'GB', name: 'B', visible: true, locked: false, collapsed: false }];
    const objects = [...piece('a', [0, 0], { groupRef: 'GA' }, { groupRef: 'GB' }), box('other', [20, 10, 20], [0, 0, 80], { groupRef: 'GB' })];
    const plan = arrangeOnPlates(input(objects, [], { criterion: 'byGroup' }, groups));
    expectSameOffset(offset(plan, 'a'));
    const plateA = placement(plan, 'a-base')!.plate;
    expect(placement(plan, 'a-logo')!.plate).toBe(plateA);
    // El logo es del grupo GB, pero viaja en la placa del grupo de la base, distinta de la de GB.
    expect(placement(plan, 'other')!.plate).not.toBe(plateA);
  });

  it('apoyar la cara plana: el bloque gira rígido según la principal', () => {
    const objects = piece('a', [0, 0]);
    // Giro de 90° en Y de la principal: la cara de apoyo sigue abajo y el logo la acompaña.
    const turned = { position: [0, 0, 0] as Vec3, rotation: [0, Math.PI / 2, 0] as Vec3 };
    const plan = arrangeOnPlates({ ...input(objects, [], { orient: 'flatDown' }), orientPose: (o) => (o.id === 'a-base' ? turned : null) });
    expect(plan.report.keptOrientation).toEqual([]);
    const b = placement(plan, 'a-base')!, l = placement(plan, 'a-logo')!;
    const q = (r: Vec3) => new THREE.Quaternion().setFromEuler(new THREE.Euler(...r));
    expect(q(l.rotation).angleTo(q(b.rotation))).toBeLessThan(1e-6);
    const rel = new THREE.Vector3(l.position[0] - b.position[0], l.position[1] - b.position[1], l.position[2] - b.position[2]).applyQuaternion(q(b.rotation).invert());
    expect(rel.x).toBeCloseTo(ORIGINAL[0], 6);
    expect(rel.y).toBeCloseTo(ORIGINAL[1], 6);
    expect(rel.z).toBeCloseTo(ORIGINAL[2], 6);
  });

  it('apoyar la cara plana: si el giro dejaría otra parte bajo la principal, conserva la orientación y lo informa', () => {
    const objects = piece('a', [0, 0]);
    // Volcar la base (cara superior abajo) dejaría el logo bajo ella.
    const flipped = { position: [0, 10, 0] as Vec3, rotation: [Math.PI, 0, 0] as Vec3 };
    const plan = arrangeOnPlates({ ...input(objects, [], { orient: 'flatDown' }), orientPose: (o) => (o.id === 'a-base' ? flipped : null) });
    expect(plan.report.keptOrientation).toEqual(['a-base']);
    expect(placement(plan, 'a-base')!.rotation).toEqual([0, 0, 0]);
    expectSameOffset(offset(plan, 'a'));
  });

  it('un vínculo con una sola parte no tiene efecto', () => {
    const objects = [box('x', [20, 10, 20], [0, 0, 0], { pieceRef: 'solo' }), box('y', [20, 10, 20], [50, 0, 0])];
    const plan = arrangeOnPlates(input(objects));
    expect(plan.report.placed.sort()).toEqual(['x', 'y']);
  });
});
