/**
 * @file src/store/__tests__/holeScopeLabel.test.ts
 * @description «Aplicar N restas»: el número del botón es lo que la acción consume (alcance de la selección y
 * solo negativos que tocan un sólido), y con una selección de 2+ piezas el rótulo lo dice.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { resolveHoleScope, touchingHoleScope } from '../../core/scene/sceneRules';
import { fakeBox } from '../../test/fakeObjects';
import type { SceneObject } from '../../types/kura';
import { applyHolesInfo, applyHolesLabel, holeScopeLines, subtractScopeLines } from '../holeScopeLabel';

/** Cubo de lado 1 centrado en el origen (la superposición se mide con la malla). */
const CUBE = {
  positions: new Float32Array([-0.5, -0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5, -0.5, -0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0.5, 0.5, 0.5, -0.5, 0.5, 0.5]),
  indices: new Uint32Array([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3, 7, 4, 3, 4, 0]),
};
const box = (id: string, size: number, x: number, role: 'solid' | 'negative'): SceneObject => ({
  ...fakeBox(id, id, size), role, position: [x, 0, 0], scale: [size, size, size], mesh: CUBE,
});
const hole = (id: string, x = 0) => box(id, 10, x, 'negative');
const solid = box('s', 40, 0, 'solid');

describe('rótulo de «Aplicar restas»', () => {
  const objects = [solid, hole('h1'), hole('h2'), hole('h3'), hole('h4')];

  it('sin selección múltiple cuenta todas las restas visibles', () => {
    expect(applyHolesInfo(objects, [])).toEqual({ count: 4, fromSelection: false, available: true });
    expect(applyHolesLabel('es', objects, [])).toBe('Aplicar 4 restas');
  });

  it('con la pieza y 2 negativos seleccionados anuncia 2 y lo dice (no las 4 de la escena)', () => {
    const selected = ['s', 'h1', 'h2'];
    const scope = resolveHoleScope(objects, selected);
    const consumed = touchingHoleScope(scope.solids, scope.holes).holes.length;
    expect(consumed).toBe(2);
    expect(applyHolesInfo(objects, selected).count).toBe(consumed);
    expect(applyHolesLabel('es', objects, selected)).toBe('Aplicar 2 restas de la selección');
    expect(applyHolesLabel('en', objects, ['s', 'h1'])).toBe('Apply 1 subtraction from the selection');
  });

  it('sin restas o sin piezas que recortar en el alcance no hay nada que ofrecer', () => {
    const other = box('s2', 40, 100, 'solid');
    // Dos sólidos elegidos: los negativos de la escena quedan fuera del alcance (antes decía «Aplicar 0 restas de la selección»).
    expect(applyHolesInfo([...objects, other], ['s', 's2']).available).toBe(false);
    expect(applyHolesInfo(objects, ['h1', 'h2']).available).toBe(false);
    expect(applyHolesInfo([{ ...solid, locked: true }, hole('h1')], []).available).toBe(false);
    expect(applyHolesInfo([solid], []).available).toBe(false);
    expect(applyHolesInfo(objects, ['s', 'h1']).available).toBe(true);
  });

  it('un negativo lejano que no toca ningún sólido no cuenta', () => {
    const far = [solid, hole('h1'), hole('far', 500)];
    expect(applyHolesInfo(far, []).count).toBe(1);
  });
});

describe('frases de la resta', () => {
  const at = (o: SceneObject, name: string): SceneObject => ({ ...o, name });
  const text = at(box('t', 40, 0, 'solid'), 'Texto 3D 1');
  const cyl = at(hole('c'), 'Cilindro 1');
  const lost = at(hole('e', 500), 'Esfera 2');

  it('dice qué se resta de qué, qué no toca nada y qué está fuera de la vista', () => {
    expect(holeScopeLines('es', [text, cyl, lost], [], new Set(['t']))).toEqual([
      'Restará Cilindro 1 de Texto 3D 1.',
      'Esfera 2 no toca ninguna pieza: no restará nada.',
      'Fuera de la vista: Texto 3D 1.',
    ]);
  });

  it('con negativos en piezas distintas los dice por pares, sin insinuar que todos cortan todas', () => {
    const other = at(box('u', 40, 200, 'solid'), 'Cubo');
    const ball = at(hole('b', 200), 'Esfera');
    expect(holeScopeLines('es', [text, other, cyl, ball], [])).toEqual(['Restará Cilindro 1 de Texto 3D 1; Esfera de Cubo.']);
  });

  it('nombra hasta dos a cada lado y cuenta el resto', () => {
    const holes = ['A', 'B', 'C', 'D'].map((n) => at(hole(n), n));
    expect(holeScopeLines('es', [text, ...holes], [])).toEqual(['Restará A, B y 2 más de Texto 3D 1.']);
  });

  it('un poste de torreta se nombra por su pieza, aunque el negativo solo toque el poste', () => {
    const post: SceneObject = { ...at(box('p', 10, 40, 'solid'), 'Poste'), metadata: { addon: { kind: 'screw_boss', part: 'post', hostId: 't' } } as never };
    const drill = at(hole('d', 43), 'Taladro');
    expect(holeScopeLines('es', [text, post, drill], [])).toEqual(['Restará Taladro de Texto 3D 1.']);
    // La pieza anfitriona ya no está: queda su propio nombre.
    expect(holeScopeLines('es', [post, drill], [])).toEqual(['Restará Taladro de Poste.']);
  });

  it('hasta 3 grupos los dice por pares; desde el cuarto los resume y dice que cada uno corta solo lo que toca', () => {
    const scene = (n: number) => Array.from({ length: n }, (_, i) => [at(box(`s${i}`, 40, i * 200, 'solid'), `S${i}`), at(hole(`h${i}`, i * 200), `H${i}`)]).flat();
    expect(holeScopeLines('es', scene(3), [])).toEqual(['Restará H0 de S0; H1 de S1; H2 de S2.']);
    expect(holeScopeLines('es', scene(4), [])).toEqual(['Restará H0, H1 y 2 más, cada uno solo de las piezas que toca (S0, S1 y 2 más).']);
  });

  it('el resumen nombra solo las piezas afectadas y conserva los avisos', () => {
    const scene = Array.from({ length: 4 }, (_, i) => [at(box(`s${i}`, 40, i * 200, 'solid'), `S${i}`), at(hole(`h${i}`, i * 200), `H${i}`)]).flat();
    const lines = holeScopeLines('es', [at(box('z', 40, 2000, 'solid'), 'Ajena'), ...scene, at(hole('e', 5000), 'Suelta')], [], new Set(['z', 's3']));
    expect(lines[0]).toContain('(S0, S1 y 2 más)');
    expect(lines.slice(1)).toEqual(['Suelta no toca ninguna pieza: no restará nada.', 'Fuera de la vista: S3.']);
  });

  it('Restar entre dos piezas: qué quitará, o que no se tocan', () => {
    expect(subtractScopeLines('es', text, [cyl])).toEqual(['Restar quitará Cilindro 1 de Texto 3D 1.']);
    expect(subtractScopeLines('es', text, [lost])).toEqual(['Esfera 2 no toca Texto 3D 1: no le quitará nada.']);
  });
});
