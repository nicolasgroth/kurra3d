/**
 * @file src/store/__tests__/motivoApagado.test.ts
 * @description Motivo de una opción apagada: «Separar por colores» sin zonas pintadas sale apagado con su motivo (y no avisa recién al
 * pulsar); «Alinear y distribuir» con un solo objeto dice que hacen falta dos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { fakeBox } from '../../test/fakeObjects';
import type { SceneObject } from '../../types/kura';
import { actionAvailability } from '../actionsCatalog';

const base = fakeBox('a', 'A');
const state = (objects: SceneObject[]) => ({ objects, selectedIds: objects.map((o) => o.id), groups: [], busyOperation: null });

describe('motivo de las opciones apagadas', () => {
  it('Separar por colores sin pintura: apagado con motivo', () => {
    expect(actionAvailability(state([base]), 'splitColors')).toEqual({ enabled: false, reason: 'disabledReason.noPaint' });
  });

  it('Separar por colores con caras pintadas: disponible', () => {
    const faces = new Array<string | undefined>(4).fill(undefined);
    faces[1] = '#ff0000';
    const painted = { ...base, mesh: { ...base.mesh, faceColors: faces as string[] } };
    expect(actionAvailability(state([painted]), 'splitColors').enabled).toBe(true);
  });

  it('Alinear y distribuir con un objeto: apagado diciendo que hacen falta dos', () => {
    expect(actionAvailability(state([base]), 'align')).toEqual({ enabled: false, reason: 'rediseno.reason.needTwo' });
  });
});
