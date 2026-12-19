/**
 * @file src/components/split/__tests__/SplitJointStrengthNotes.test.ts
 * @description Notas de firmeza de una unión dividida: dos islas descartadas del mismo ancho (una unión de pared
 * delgada que se toca en dos tramos) dan una sola frase, no dos iguales (antes repetía la frase y la lista tenía dos
 * líneas con la misma clave).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { SplitJointRecordStrength } from '../../../types/kura';
import { strengthNotes } from '../SplitJointStrengthNotes';

const glue = (discarded: SplitJointRecordStrength['discarded']): SplitJointRecordStrength => ({
  level: 'glue', reasons: ['no-connector'], count: 0, sizeMm: 0, depthMm: 0, areaRatio: 0,
  islands: discarded.length, islandsCovered: 0, shrunk: [], discarded,
});

describe('strengthNotes', () => {
  it('dos islas descartadas del mismo ancho: una sola frase', () => {
    const notes = strengthNotes('es', {
      strength: glue([{ island: 0, reason: 'section-narrow', measuredMm: 2.2 }, { island: 1, reason: 'section-narrow', measuredMm: 2.2 }]),
      weak: null, status: 'glue',
    } as Parameters<typeof strengthNotes>[1]);
    expect(notes.facts).toHaveLength(1);
    expect(notes.facts[0]).toMatch(/2,2 mm de ancho útil/);
  });

  it('anchos distintos: una frase por ancho', () => {
    const notes = strengthNotes('es', {
      strength: glue([{ island: 0, reason: 'section-narrow', measuredMm: 2.2 }, { island: 1, reason: 'section-narrow', measuredMm: 3.1 }]),
      weak: null, status: 'glue',
    } as Parameters<typeof strengthNotes>[1]);
    expect(notes.facts).toHaveLength(2);
  });
});
