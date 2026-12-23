/**
 * @file src/components/__tests__/ImageTo3DInvert.test.tsx
 * @description «Imagen a 3D»: la inversión que la litofanía cilíndrica enciende sola vale solo mientras se está en ese
 * modo; si la persona marcó o desmarcó la casilla, su elección se respeta en todos los modos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { t } from '../../i18n';
import { useKuraStore } from '../../store/useKuraStore';
import { ImageTo3DModal } from '../dialogs/ImageTo3DModal';

afterEach(cleanup);
beforeEach(() => {
  useKuraStore.setState({ language: 'es' } as never);
  render(<ImageTo3DModal open onClose={() => {}} />);
});

const mode = (m: string) => fireEvent.change(document.getElementById('img-shape-mode')!, { target: { value: m } });
const invert = () => screen.getByLabelText(t('es', 'dialog.img.invert')) as HTMLInputElement;

describe('Imagen a 3D: invertir por modo', () => {
  it('Cilíndrica la enciende y al pasar a Cortador, Silueta o Relieve se apaga', () => {
    expect(invert().checked).toBe(false);
    for (const next of ['cutter', 'silhouette', 'flat']) {
      mode('cylindrical');
      expect(invert().checked).toBe(true);
      mode(next);
      expect(invert().checked).toBe(false);
    }
  });

  it('marcada a mano se conserva al pasar por Cilíndrica', () => {
    fireEvent.click(invert());
    mode('cylindrical');
    mode('cutter');
    expect(invert().checked).toBe(true);
  });

  it('desmarcada a mano en Cilíndrica sigue desmarcada al salir y al volver', () => {
    mode('cylindrical');
    fireEvent.click(invert());
    expect(invert().checked).toBe(false);
    mode('cutter');
    mode('cylindrical');
    expect(invert().checked).toBe(false);
  });
});
