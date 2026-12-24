/**
 * @file src/engine/__tests__/imageTransparentBackground.test.ts
 * @description Siluetas y cortadores desde una imagen con transparencia: lo transparente nunca es figura, con o sin
 * `invert`, y la estrella de prueba da la misma caja con fondo transparente que sobre blanco opaco. Con imagen opaca
 * `invert` sigue dando el complemento; el relieve y la litofanía siguen usando `invert` como siempre.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { ImageTo3DOptions } from '../../types/kura';
import { generateReliefFromImage } from '../advancedGeometry';
import { generateSilhouetteOrCutterFromImage } from '../generators';
import { detectForeground, hasTransparentBackground } from '../imageInput';
import { computeMeshStats } from '../primitives';

const SIZE = 120;

/** Vértices de una estrella de cinco puntas centrada en la imagen. */
const STAR = Array.from({ length: 10 }, (_, k) => {
  const r = k % 2 === 0 ? SIZE * 0.4 : SIZE * 0.17;
  const a = -Math.PI / 2 + (k * Math.PI) / 5;
  return [SIZE / 2 + r * Math.cos(a), SIZE / 2 + r * Math.sin(a)];
});

function insideStar(x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = STAR.length - 1; i < STAR.length; j = i++) {
    const [xi, yi] = STAR[i];
    const [xj, yj] = STAR[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Estrella del color `ink` sobre un fondo RGBA dado. */
function star(background: [number, number, number, number], ink = 20): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) rgba.set(insideStar(x + 0.5, y + 0.5) ? [ink, ink, ink, 255] : background, (y * SIZE + x) * 4);
  }
  return rgba;
}

const options = (rgba: Uint8ClampedArray, patch: Partial<ImageTo3DOptions> = {}): ImageTo3DOptions => ({
  name: 'estrella', rgba, pixelWidth: SIZE, pixelHeight: SIZE, widthMm: 70, depthMm: 70, baseThicknessMm: 2, reliefHeightMm: 12,
  invert: false, smoothing: 0, shapeMode: 'cutter', threshold: 128, cutterWallMm: 1.4, ...patch,
});

const TRANSPARENT: Array<[string, [number, number, number, number]]> = [
  ['negro con alfa 0', [0, 0, 0, 0]],
  ['blanco con alfa 0', [255, 255, 255, 0]],
];

describe('Imagen con fondo transparente → silueta y cortador', () => {
  for (const shapeMode of ['silhouette', 'cutter'] as const) {
    for (const [label, background] of TRANSPARENT) {
      for (const invert of [false, true]) {
        it(`${shapeMode}, fondo ${label}, invert ${invert}: la misma pieza que sobre blanco opaco`, async () => {
          const expected = computeMeshStats(await generateSilhouetteOrCutterFromImage(options(star([255, 255, 255, 255]), { shapeMode })));
          const actual = computeMeshStats(await generateSilhouetteOrCutterFromImage(options(star(background), { shapeMode, invert })));
          expect(actual.isManifold).toBe(true);
          actual.dimensionsMm.forEach((d, k) => expect(d).toBeCloseTo(expected.dimensionsMm[k], 3));
          expect(actual.volumeMm3).toBeCloseTo(expected.volumeMm3, 1);
        });
      }
    }
  }

  it('una figura clara sobre transparente también es la figura', () => {
    const fg = detectForeground(options(star([0, 0, 0, 0], 250), { invert: true }), 128);
    expect(fg.background).toBe('transparent');
    expect(fg.isForeground(SIZE / 2, SIZE / 2)).toBe(true);
    expect(fg.isForeground(1, 1)).toBe(false);
  });

  it('una zona transparente dentro de una imagen opaca nunca es figura', () => {
    const rgba = star([255, 255, 255, 255]);
    rgba.set([0, 0, 0, 0], (2 * SIZE + 60) * 4);
    for (const invert of [false, true]) expect(detectForeground(options(rgba, { invert }), 128).isForeground(60, 2)).toBe(false);
  });

  describe('la figura toca los bordes', () => {
    const N = 140;
    const draw = (inFigure: (x: number, y: number) => boolean, background: [number, number, number, number], ink = 20) => {
      const rgba = new Uint8ClampedArray(N * N * 4);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) rgba.set(inFigure(x + 0.5, y + 0.5) ? [ink, ink, ink, 255] : background, (y * N + x) * 4);
      return options(rgba, { pixelWidth: N, pixelHeight: N });
    };
    /** Ícono de esquinas redondeadas de radio 30: el borde es opaco en el 57 %. */
    const icon = (x: number, y: number) => {
      const dx = Math.max(30 - x, x - (N - 30), 0), dy = Math.max(30 - y, y - (N - 30), 0);
      return Math.hypot(dx, dy) <= 30;
    };
    const cross = (x: number, y: number) => Math.abs(x - N / 2) < 38 || Math.abs(y - N / 2) < 38;

    for (const [label, figure] of [['ícono de esquinas redondeadas', icon], ['cruz', cross]] as const) {
      for (const shapeMode of ['silhouette', 'cutter'] as const) {
        it(`${label} → ${shapeMode}: la figura es lo opaco, oscura o clara`, async () => {
          const opaquePixels = Array.from({ length: N * N }, (_, i) => figure((i % N) + 0.5, Math.floor(i / N) + 0.5)).filter(Boolean).length;
          for (const ink of [20, 250]) {
            const opts = draw(figure, [0, 0, 0, 0], ink);
            expect(detectForeground(opts, 128).background).toBe('transparent');
            const stats = computeMeshStats(await generateSilhouetteOrCutterFromImage({ ...opts, shapeMode }));
            expect(stats.isManifold).toBe(true);
            expect(stats.dimensionsMm[0]).toBeCloseTo(70, 1);
            // La silueta tiene el área de los píxeles opacos.
            if (shapeMode === 'silhouette') expect(stats.volumeMm3 / stats.dimensionsMm[1] / 70 ** 2).toBeCloseTo(opaquePixels / (N * N), 1);
          }
        });
      }
    }

    it('unos pocos píxeles transparentes en el borde no convierten el fondo en transparente', () => {
      const opts = draw(cross, [255, 255, 255, 255]);
      for (let x = 0; x < 20; x++) opts.rgba.set([0, 0, 0, 0], x * 4);
      expect(detectForeground(opts, 128).background).not.toBe('transparent');
    });

    it('una zona transparente interior, sin llegar al borde, no es el fondo', () => {
      const opts = draw((x, y) => Math.hypot(x - 70, y - 70) > 30, [0, 0, 0, 0], 250);
      const fg = detectForeground(opts, 128);
      expect(fg.background).toBe('light');
      expect(fg.isForeground(70, 70)).toBe(false);
    });
  });

  it('imagen opaca: invert sigue dando el complemento', () => {
    const rgba = star([255, 255, 255, 255]);
    expect(detectForeground(options(rgba), 128).isForeground(1, 1)).toBe(false);
    expect(detectForeground(options(rgba, { invert: true }), 128).isForeground(1, 1)).toBe(true);
    expect(detectForeground(options(rgba, { invert: true }), 128).isForeground(SIZE / 2, SIZE / 2)).toBe(false);
  });

  it('el relieve plano sigue respondiendo a invert', () => {
    const rgba = star([255, 255, 255, 255]);
    const normal = computeMeshStats(generateReliefFromImage(options(rgba, { shapeMode: 'flat' })));
    const inverted = computeMeshStats(generateReliefFromImage(options(rgba, { shapeMode: 'flat', invert: true })));
    expect(Math.abs(normal.volumeMm3 - inverted.volumeMm3)).toBeGreaterThan(1000);
  });
});

describe('hasTransparentBackground', () => {
  it('distingue el fondo transparente y no lanza con una imagen dañada', () => {
    const image = (rgba: Uint8ClampedArray, pixelWidth = SIZE) => ({ rgba, pixelWidth, pixelHeight: SIZE });
    expect(hasTransparentBackground(image(star([0, 0, 0, 0])), 128)).toBe(true);
    expect(hasTransparentBackground(image(star([255, 255, 255, 255])), 128)).toBe(false);
    expect(hasTransparentBackground(image(new Uint8ClampedArray(8), 0), 128)).toBe(false);
  });
});
