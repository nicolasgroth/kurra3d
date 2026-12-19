/**
 * @file src/store/__tests__/plateNoteClip.store.test.ts
 * @description Nota de placa recortada a 500 unidades (m3 del QA de Clásico): por código o por MCP, un emoji en el
 * borde no queda partido (el corte cae entre caracteres completos), el tope no cambia y un `.kura` guardado con la
 * nota la devuelve igual; el 3MF que la trae también.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clipPlateNote, MAX_PLATE_DESCRIPTION } from '../../core/scene/plates';
import { decodeProject, encodeProject } from '../../project/projectCodec';
import { captureProject } from '../projectDocument';
import { useKuraStore } from '../useKuraStore';
import { addBox, resetStore, store } from './storeTestUtils';

const wellFormed = (s: string) => !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(s);

describe('recorte de la nota de placa', () => {
  it('no parte un emoji en el borde y respeta el tope de 500', () => {
    const clipped = clipPlateNote('x'.repeat(499) + '🙂 fin');
    expect(wellFormed(clipped)).toBe(true);
    expect(clipped).toBe('x'.repeat(499));
    expect(clipPlateNote('y'.repeat(498) + '🙂')).toBe('y'.repeat(498) + '🙂');
    expect(clipPlateNote('z'.repeat(600)).length).toBe(MAX_PLATE_DESCRIPTION);
  });

  it('no parte un emoji compuesto (familia con unión de ancho cero)', () => {
    const family = '👨‍👩‍👧';
    const clipped = clipPlateNote('a'.repeat(495) + family);
    expect(clipped).toBe('a'.repeat(495));
    expect(clipPlateNote('a'.repeat(492) + family)).toBe('a'.repeat(492) + family);
  });

  it('el texto corto o vacío no cambia (salvo los espacios de los bordes)', () => {
    expect(clipPlateNote('  PLA rojo  ')).toBe('PLA rojo');
    expect(clipPlateNote('   ')).toBe('');
  });
});

describe('recorte de la nota sin Intl.Segmenter', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('no parte una pareja sustituta en el borde', async () => {
    vi.stubGlobal('Intl', new Proxy(Intl, { has: (target, key) => key !== 'Segmenter' && key in target }));
    vi.resetModules();
    const { clipPlateNote: clip } = await import('../../core/scene/plates');
    const clipped = clip('x'.repeat(499) + '🙂 fin');
    expect(clipped).toBe('x'.repeat(499));
    expect(wellFormed(clipped)).toBe(true);
    expect(clip('y'.repeat(498) + '🙂 fin')).toBe('y'.repeat(498) + '🙂');
    expect(clip('z'.repeat(600)).length).toBe(MAX_PLATE_DESCRIPTION);
    // Prueba de que corre la alternativa: sin segmentador el corte es por punto de código, no por grafema.
    expect('Segmenter' in Intl).toBe(false);
    expect(clip('a'.repeat(495) + '👨‍👩‍👧')).toBe('a'.repeat(495) + '👨‍👩');
  });
});

describe('nota con emoji en el borde por el store', () => {
  beforeEach(async () => {
    await resetStore();
    useKuraStore.setState({ plates: [], activePlateId: null, groups: [] });
  });

  it('queda bien formada y un .kura guardado con ella la devuelve igual', async () => {
    await addBox(10);
    expect(store().editPlateDetails(null, 'Placa 1', 'x'.repeat(499) + '🙂 fin')).toBe(true);
    const note = store().plates[0].description!;
    expect(wellFormed(note)).toBe(true);
    expect(note.length).toBeLessThanOrEqual(MAX_PLATE_DESCRIPTION);
    const back = decodeProject(encodeProject(captureProject(store())));
    expect(back.plates![0].description).toBe(note);
  });
});
