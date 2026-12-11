/**
 * @file src/core/scene/__tests__/plateArrangeSeparate.test.ts
 * @description «Mantener juntas las partes de cada pieza» en Repartir (lote feat/repartir-separar-partes, criterios 1
 * y 2): con el valor por defecto el plan es el de siempre; en falso, cada parte se reparte suelta en las cuatro formas
 * de repartir (mínimo de placas, por color, por grupo y una placa por objeto), el plan dice qué partes pierden el
 * vínculo (solo las que se mueven) y cuántas piezas se separan; los negativos del grupo siguen viajando con su pieza.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { SceneGroup, SceneObject } from '../../../types/kura';
import { arrangeOnPlates, type ArrangeInput } from '../plateArrange';
import { ARRANGE_DEFAULTS, type ArrangePlan } from '../plateArrangeTypes';
import { spreadCandidates, spreadOnePlatePerObject, type SpreadOptions } from '../plateSpread';
import { box, piece } from './pieceBoxes';

const BED = { widthMm: 200, depthMm: 200, heightMm: 200 };
const input = (objects: SceneObject[], options: ArrangeInput['options'] = {}, groups: SceneGroup[] = []): ArrangeInput =>
  ({ objects, plates: [], groups, projectBed: BED, options });
const placement = (plan: ArrangePlan, id: string) => plan.placements.find((p) => p.id === id);
const three = () => [...piece('a', [0, 0], { color: '#000000' }), ...piece('b', [60, 0], { color: '#000000' }), ...piece('c', [-60, 40], { color: '#000000' })];

/** Colores de los sólidos colocados por placa del plan. */
function colorsByPlate(plan: ArrangePlan, objects: readonly SceneObject[]): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const p of plan.placements) {
    const o = objects.find((x) => x.id === p.id)!;
    if (o.role !== 'solid') continue;
    const set = out.get(p.plate) ?? new Set<string>();
    set.add(o.color);
    out.set(p.plate, set);
  }
  return out;
}

describe('Repartir: mantener juntas las partes (opción)', () => {
  it('por defecto la opción es verdadera y el plan es el mismo que sin ella (sin campos nuevos en el informe)', () => {
    expect(ARRANGE_DEFAULTS.keepPartsTogether).toBe(true);
    const objects = [...three(), box('solo', [12, 12, 12], [0, 0, 80])];
    const plain = arrangeOnPlates(input(objects));
    const explicit = arrangeOnPlates(input(objects, { keepPartsTogether: true }));
    expect(explicit).toEqual(plain);
    expect('separated' in plain.report).toBe(false);
    expect(plain.unlinkParts).toBeUndefined();
    expect(plain.report.placed.sort()).toEqual(['a-base', 'b-base', 'c-base', 'solo']);
  });

  it('en falso cada parte se reparte suelta: todas cuentan como colocadas, el logo baja a la cama, 3 piezas separadas', () => {
    const objects = three();
    const plan = arrangeOnPlates(input(objects, { keepPartsTogether: false }));
    expect(plan.report.placed.sort()).toEqual(['a-base', 'a-logo', 'b-base', 'b-logo', 'c-base', 'c-logo']);
    // El logo ya no acompaña a su base: se apoya él mismo en la cama.
    expect(placement(plan, 'a-logo')!.position[1]).toBeCloseTo(0, 9);
    expect(plan.unlinkParts!.sort()).toEqual(['a-base', 'a-logo', 'b-base', 'b-logo', 'c-base', 'c-logo']);
    expect(plan.report.separated).toBe(3);
  });

  it('«una placa por color» en falso: ninguna placa con dos colores; en verdadero, la placa del negro lleva el amarillo', () => {
    const objects = three();
    const split = arrangeOnPlates(input(objects, { criterion: 'byColor', keepPartsTogether: false }));
    const colors = colorsByPlate(split, objects);
    expect(colors.size).toBe(2);
    for (const set of colors.values()) expect(set.size).toBe(1);
    const together = arrangeOnPlates(input(objects, { criterion: 'byColor' }));
    expect([...colorsByPlate(together, objects).values()].some((s) => s.size === 2)).toBe(true);
  });

  it('por grupo en falso: cada parte va con su propio grupo raíz', () => {
    const groups: SceneGroup[] = [{ id: 'g1', name: 'G1' } as SceneGroup, { id: 'g2', name: 'G2' } as SceneGroup];
    const objects = piece('a', [0, 0], { groupRef: 'g1' }, { groupRef: 'g2' });
    const plan = arrangeOnPlates(input(objects, { criterion: 'byGroup', keepPartsTogether: false }, groups));
    expect(placement(plan, 'a-base')!.plate).not.toBe(placement(plan, 'a-logo')!.plate);
    const together = arrangeOnPlates(input(objects, { criterion: 'byGroup' }, groups));
    expect(placement(together, 'a-base')!.plate).toBe(placement(together, 'a-logo')!.plate);
  });

  it('solo pierden el vínculo las partes que se mueven: una parte bloqueada lo conserva y la otra sí se reparte', () => {
    const objects = [...piece('a', [0, 0], {}, { locked: true }), ...piece('b', [60, 0])];
    const plan = arrangeOnPlates(input(objects, { keepPartsTogether: false }));
    expect(placement(plan, 'a-logo')).toBeUndefined();
    expect(placement(plan, 'a-base')).toBeDefined();
    expect(plan.unlinkParts!.sort()).toEqual(['a-base', 'b-base', 'b-logo']);
    expect(plan.report.separated).toBe(2);
    // Con la opción por defecto el bloque completo queda quieto por el bloqueo (como hoy).
    expect(arrangeOnPlates(input(objects)).report.skipped).toEqual([{ id: 'a-logo', reason: 'locked' }]);
  });

  it('una parte oculta fuera del alcance no se mueve ni se suelta', () => {
    const objects = piece('a', [0, 0], {}, { visible: false });
    const plan = arrangeOnPlates(input(objects, { keepPartsTogether: false }));
    expect(placement(plan, 'a-logo')).toBeUndefined();
    expect(plan.unlinkParts).toEqual(['a-base']);
    expect(plan.report.separated).toBe(1);
  });

  it('sin piezas de varias partes, en falso el plan es el mismo y no separa nada', () => {
    const objects = [box('x', [20, 10, 20], [0, 0, 0]), box('y', [20, 10, 20], [50, 0, 0])];
    const off = arrangeOnPlates(input(objects, { keepPartsTogether: false }));
    const on = arrangeOnPlates(input(objects));
    expect(off.placements).toEqual(on.placements);
    expect(off.report.separated).toBe(0);
    expect(off.unlinkParts).toEqual([]);
  });

  it('un negativo del grupo sigue viajando con la pieza que pisa', () => {
    const base = box('base', [30, 10, 30], [0, 0, 0], { pieceRef: 'k', groupRef: 'g' });
    const logo = box('logo', [10, 4, 10], [7, 9, -3], { pieceRef: 'k' });
    const hole = box('hole', [6, 6, 6], [-5, 2, 4], { groupRef: 'g', role: 'negative' });
    const plan = arrangeOnPlates(input([base, logo, hole], { keepPartsTogether: false }));
    const b = placement(plan, 'base')!, h = placement(plan, 'hole')!;
    expect(h.plate).toBe(b.plate);
    expect(h.position[0] - b.position[0]).toBeCloseTo(-5, 6);
    expect(h.position[2] - b.position[2]).toBeCloseTo(4, 6);
  });
});

describe('«Una placa por objeto»: mantener juntas las partes (opción)', () => {
  let n = 0;
  const opts = (): SpreadOptions => ({ projectBed: BED, layout: 'print', ctx: { bed: { widthMm: 200, depthMm: 200 } }, makeId: () => `p${++n}`, nameFor: (i) => `Placa ${i}` });

  it('por defecto la pieza cuenta como un objeto y no separa nada', () => {
    const res = spreadOnePlatePerObject({ objects: three(), plates: [] }, [], opts())!;
    expect(res.pieces.sort()).toEqual(['a-base', 'b-base', 'c-base']);
    expect(res.separated).toBe(0);
    expect(res.scene.objects.every((o) => o.pieceRef !== undefined)).toBe(true);
  });

  it('en falso cada parte toma su placa, queda sin vínculo y se informa cuántas piezas se separaron', () => {
    const res = spreadOnePlatePerObject({ objects: three(), plates: [] }, [], { ...opts(), keepPartsTogether: false })!;
    expect(res.pieces).toHaveLength(6);
    expect(res.scene.plates).toHaveLength(6);
    expect(new Set(res.scene.objects.map((o) => o.plateRef)).size).toBe(6);
    expect(res.scene.objects.every((o) => o.pieceRef === undefined)).toBe(true);
    expect(res.separated).toBe(3);
    expect(spreadCandidates(three(), [], { keepPartsTogether: false })).toHaveLength(6);
  });

  it('en falso una parte bloqueada se queda con su vínculo y la otra se suelta', () => {
    const objects = [...piece('a', [0, 0], {}, { locked: true }), box('s', [20, 10, 20], [80, 0, 0])];
    const res = spreadOnePlatePerObject({ objects, plates: [] }, [], { ...opts(), keepPartsTogether: false })!;
    expect(res.pieces.sort()).toEqual(['a-base', 's']);
    const byId = new Map(res.scene.objects.map((o) => [o.id, o]));
    expect(byId.get('a-base')!.pieceRef).toBeUndefined();
    expect(byId.get('a-logo')!.pieceRef).toBe('a');
    expect(res.separated).toBe(1);
  });
});
