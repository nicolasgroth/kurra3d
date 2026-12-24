/**
 * @file src/components/__tests__/ImageTo3DInvert.test.tsx
 * @description «Imagen a 3D»: la inversión que la litofanía cilíndrica enciende sola vale solo mientras se está en ese
 * modo; si la persona marcó o desmarcó la casilla, su elección se respeta en todos los modos. En Silueta y Cortador con
 * fondo transparente queda apagada con su motivo a la vista, porque ahí no cambia la figura.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import { useKuraStore } from '../../store/useKuraStore';
import { ImageTo3DModal } from '../dialogs/ImageTo3DModal';

/** Alfa del borde de la imagen que «se carga»: el patrón de muestra se dibuja en un lienzo falso, que jsdom no trae. */
const image = { borderAlpha: 255 };
const generate = vi.fn(async () => null);

function fakePixels(w: number, h: number): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const border = x < 10 || y < 10 || x >= w - 10 || y >= h - 10;
      rgba.set(border ? [255, 255, 255, image.borderAlpha] : [20, 20, 20, 255], (y * w + x) * 4);
    }
  }
  return rgba;
}

beforeEach(() => {
  image.borderAlpha = 255;
  generate.mockClear();
  vi.stubGlobal('ImageData', class {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({
    createRadialGradient: () => ({ addColorStop: () => {} }),
    fillRect: () => {}, beginPath: () => {}, arc: () => {}, stroke: () => {}, fillText: () => {}, clearRect: () => {}, putImageData: () => {},
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: fakePixels(w, h) }),
  })) as never);
  useKuraStore.setState({ language: 'es', generateImageRelief: generate } as never);
  render(<ImageTo3DModal open onClose={() => {}} />);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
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

describe('Imagen a 3D: invertir con fondo transparente', () => {
  const reason = () => screen.queryByText(t('es', 'genUi.img.invertTransparent'));
  /** Vuelve a cargar la imagen de muestra con el borde transparente. */
  const loadTransparent = () => {
    image.borderAlpha = 0;
    fireEvent.click(screen.getByText(t('es', 'dialog.img.useSample')));
  };
  const lastInvert = () => (generate.mock.calls.at(-1) as unknown as [{ invert: boolean }])[0].invert;

  it.each(['silhouette', 'cutter'])('en %s queda apagada, desmarcada y con el motivo enlazado', (shape) => {
    loadTransparent();
    mode(shape);
    expect(invert().disabled).toBe(true);
    expect(invert().checked).toBe(false);
    expect(invert().getAttribute('aria-describedby')).toBe(reason()!.id);
  });

  it.each(['flat', 'cylindrical'])('en %s sigue disponible: ahí sí cambia el relieve', (shape) => {
    loadTransparent();
    mode(shape);
    expect(invert().disabled).toBe(false);
    expect(reason()).toBeNull();
  });

  it('con fondo opaco sigue disponible en Silueta y en Cortador', () => {
    for (const shape of ['silhouette', 'cutter']) {
      mode(shape);
      expect(invert().disabled).toBe(false);
      expect(reason()).toBeNull();
    }
  });

  it('lo marcado a mano se conserva para cuando vuelva a servir, y mientras está apagada no se envía', async () => {
    fireEvent.click(invert());
    loadTransparent();
    mode('silhouette');
    await act(async () => void fireEvent.click(screen.getByText(t('es', 'dialog.img.generate'))));
    expect(lastInvert()).toBe(false);
    mode('flat');
    expect(invert().checked).toBe(true);
    await act(async () => void fireEvent.click(screen.getByText(t('es', 'dialog.img.generate'))));
    expect(lastInvert()).toBe(true);
  });
});
