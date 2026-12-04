/**
 * @file src/components/modules/splitZones/__tests__/zoneColorGeometry.test.ts
 * @description La geometría de la capa de colores de «Por zonas»: un color por vértice igual al de la zona de su
 * triángulo, copia sin índices que no toca la malla del objeto, y `null` si las etiquetas no corresponden a la malla.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { MeshData } from '../../../../types/kura';
import { zoneColorBuffers } from '../zoneColorGeometry';

const mesh = (): MeshData => ({
  positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]),
  indices: new Uint32Array([0, 1, 2, 1, 3, 2]),
});

describe('zoneColorBuffers', () => {
  it('pinta cada triángulo con el color de su zona y deja la malla intacta', () => {
    const m = mesh();
    const before = Array.from(m.positions);
    const out = zoneColorBuffers(m, new Int32Array([0, 1]), ['#ff0000', '#0000ff']);
    expect(out).not.toBeNull();
    expect(out!.positions.length).toBe(18);
    expect(out!.colors[0]).toBeGreaterThan(0.9);
    expect(out!.colors[2]).toBe(0);
    expect(out!.colors[9 + 2]).toBeGreaterThan(0.9);
    expect(out!.colors[9]).toBe(0);
    expect(Array.from(m.positions)).toEqual(before);
    expect(m.faceColors).toBeUndefined();
  });

  it('con etiquetas de otra malla no dibuja nada', () => {
    expect(zoneColorBuffers(mesh(), new Int32Array([0]), ['#ff0000'])).toBeNull();
  });
});
