/**
 * @file src/components/inspector/__tests__/hollowDrainNote.test.tsx
 * @description El panel Ahuecar muestra el aviso del orificio de drenaje de la pieza (corrido o no hecho, con el radio que
 * sí cabe) en los seis idiomas; sin avisos no muestra nada.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { engineWarning, type EngineWarning } from '../../../engine/engineErrors';
import { makeObject } from '../../../engine/__tests__/geometryTestUtils';
import { boxesMesh } from '../../../engine/__tests__/repairFixtures';
import { noteHollowDrain } from '../../../store/hollowDrainNotes';
import { useKuraStore } from '../../../store/useKuraStore';
import type { LanguageCode } from '../../../types/kura';
import { HollowPanel } from '../HollowPanel';
import type { InspectorSectionProps } from '../inspectorTypes';

const none = () => undefined;
const ui = {
  wallThicknessMm: 2, setWallThicknessMm: none, drainHole: true, setDrainHole: none, drainRadiusMm: 4, setDrainRadiusMm: none,
} as unknown as InspectorSectionProps['ui'];

/** Textos de la nota del panel para una pieza ahuecada con esos avisos. */
function notes(language: LanguageCode, warnings: EngineWarning[]): string[] {
  useKuraStore.setState({ language });
  const obj = makeObject('pieza', boxesMesh([{ c: [0, 0, 0], s: [30, 30, 30] }]));
  noteHollowDrain(obj.mesh, warnings);
  render(<HollowPanel primary={obj} ui={ui} />);
  return screen.queryAllByTestId('hollow-drain-note').map((n) => n.textContent ?? '');
}

const skipped = (maxRadius: number) =>
  engineWarning('HOLLOW_DRAIN_SKIPPED', { count: 1, radius: 4, maxRadius, ...(maxRadius > 0 ? { reason: 'smaller' } : { reason: 'none', minRadius: 1 }) });

afterEach(cleanup);

describe('Panel Ahuecar: nota del orificio de drenaje', () => {
  it('no hecho, con un radio que sí cabe', () => {
    expect(notes('es', [skipped(1.6)])).toEqual([
      '1 hueco quedó sin orificio de drenaje: con radio 4 mm cortaría una parte de la pieza (una pata, una columna, un tallo, un cuello o su punta), no solo la pared. Deshaz y prueba con un radio de 1,6 mm.',
    ]);
  });

  it('no hecho y ningún radio cabe: no ofrece ninguno', () => {
    const [note] = notes('es', [skipped(0)]);
    expect(note).toMatch(/sin orificio de drenaje.*esta pieza no admite un orificio ahí/);
    expect(note).not.toMatch(/prueba con/);
  });

  it.each<LanguageCode>(['es', 'en', 'de', 'fr', 'hi', 'zh'])('%s: corrido, con texto propio y sin claves a la vista', (language) => {
    const [note] = notes(language, [engineWarning('HOLLOW_DRAIN_MOVED', { count: 2 })]);
    expect(note).toContain('2');
    expect(note).not.toMatch(/HOLLOW_|engineWarning|[{}]/);
  });

  it.each<LanguageCode>(['es', 'en', 'de', 'fr', 'hi', 'zh'])('%s: más arriba, con la altura y el radio que sí cabe abajo', (language) => {
    const above = (maxRadius: number, reason?: string) => engineWarning('HOLLOW_DRAIN_ABOVE', { count: 1, height: 32.5, maxRadius, ...(reason ? { reason, minRadius: 1 } : {}) });
    const [offers, none, unknown] = notes(language, [above(2.6, 'smaller'), above(0, 'none'), above(0)]);
    expect(offers).toMatch(/2[.,]6/);
    expect(new Set([offers, none, unknown]).size).toBe(3);
    for (const note of [offers, none, unknown]) {
      expect(note).toMatch(/32[.,]5/);
      expect(note.startsWith(unknown)).toBe(true);
      expect(note).not.toMatch(/HOLLOW_|engineWarning|undefined|[{}]/);
    }
  });

  it.each<LanguageCode>(['es', 'en', 'de', 'fr', 'hi', 'zh'])('%s: sin orificio (con radio que ofrecer, con ninguno y sin saberlo) y columna adelgazada', (language) => {
    const none = engineWarning('HOLLOW_DRAIN_SKIPPED', { count: 1, radius: 4, maxRadius: 0 });
    const texts = notes(language, [skipped(1.6), skipped(0), none, engineWarning('HOLLOW_DRAIN_THINNED', { count: 1, left: 72 }), engineWarning('HOLLOW_DRAIN_POOLS', { count: 3, pooledMm3: 6400 })]);
    expect(new Set(texts).size).toBe(5);
    expect(texts[3]).toContain('72');
    expect(texts[4]).toMatch(/3.*6.?400.*mm³/);
    for (const note of texts) expect(note).not.toMatch(/HOLLOW_|engineWarning|undefined|NaN|[{}]/);
  });

  it('lo que no se vacía sale en la unidad elegida', () => {
    useKuraStore.setState({ unitSystem: 'cm' });
    try {
      expect(notes('es', [engineWarning('HOLLOW_DRAIN_POOLS', { count: 3, pooledMm3: 6400 })])[0]).toMatch(/6,4\d* cm³ de resina/);
    } finally {
      useKuraStore.setState({ unitSystem: 'mm' });
    }
  });

  it('otros avisos del ahuecado no van en esta nota', () => {
    expect(notes('es', [engineWarning('HOLLOW_POCKETS_FILLED', { count: 3 })])).toEqual([]);
  });
});
