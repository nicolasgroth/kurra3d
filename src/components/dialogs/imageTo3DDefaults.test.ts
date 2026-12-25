/**
 * @file src/components/dialogs/imageTo3DDefaults.test.ts
 * @description Relieve plano, litofanía y silueta: el motor sin base ni relieve entrega la misma malla que con los valores
 * con que abre el diálogo (`reliefDefaultsFor`; que el diálogo los muestre lo comprueba `ImageTo3DDefaults.test.tsx`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { generateCylindricalLithophane, generateSilhouetteOrCutterFromImage } from '../../engine/generators';
import { generateReliefFromImage } from '../../engine/imageRelief';
import type { ImageTo3DOptions } from '../../types/kura';
import { reliefDefaultsFor } from './imageTo3DDefaults';

const SIZE = 24;
/** Degradado horizontal con un cuadro oscuro al centro. */
const rgba = new Uint8ClampedArray(SIZE * SIZE * 4).map((_, i) => {
  if (i % 4 === 3) return 255;
  const x = (i >> 2) % SIZE, y = Math.floor((i >> 2) / SIZE);
  return x > 6 && x < 17 && y > 6 && y < 17 ? 10 : 200 + x;
});
const common = { name: 'img', rgba, pixelWidth: SIZE, pixelHeight: SIZE, widthMm: 60, depthMm: 60, invert: false, smoothing: 0, threshold: 128 };
const RUN = { flat: generateReliefFromImage, cylindrical: generateCylindricalLithophane, silhouette: generateSilhouetteOrCutterFromImage };

describe('Imagen a 3D: el motor sin parámetros y el diálogo', () => {
  it.each(['flat', 'cylindrical', 'silhouette'] as const)('%s: la misma malla', async (shapeMode) => {
    const { baseMm, reliefMm } = reliefDefaultsFor(shapeMode);
    const dialog = await RUN[shapeMode]({ ...common, shapeMode, baseThicknessMm: baseMm, reliefHeightMm: reliefMm });
    const bare = await RUN[shapeMode]({ ...common, shapeMode } as ImageTo3DOptions);
    expect(bare.positions.length).toBeGreaterThan(0);
    expect(bare.positions.every(Number.isFinite)).toBe(true);
    expect(bare.positions).toEqual(dialog.positions);
  });
});
