/**
 * @file src/project/__tests__/innerVersion.test.ts
 * @description Versión interior del `.kura`: una versión más nueva que la conocida se informa como «versión no
 * admitida» (`unsupported`) con y sin el sobre comprimido v6; un archivo dañado (magia mala, versión 0, un sobre
 * anidado o una imagen truncada) sigue siendo `invalid` con y sin sobre.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { deflateSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { computeMeshStats } from '../../engine/primitives';
import { DEFAULT_PRINTER_PROFILES, type MeshData, type SceneObject } from '../../types/kura';
import { crc32 } from '../crc32';
import { COMPRESSED_FORMAT_VERSION } from '../kuraEnvelope';
import { decodeProject, encodeProject, encodeProjectImage, PLATE_DESCRIPTION_FORMAT_VERSION, ProjectCodecError, type ProjectDocument } from '../projectCodec';
import { repackKura } from './legacyKura';

const mesh: MeshData = {
  positions: new Float32Array([0, 0, 0, 10, 0, 0, 0, 10, 0, 0, 0, 10]),
  indices: new Uint32Array([0, 2, 1, 0, 1, 3, 1, 2, 3, 2, 0, 3]),
  normals: new Float32Array(12).fill(0.5),
};
const object: SceneObject = {
  id: 'a', name: 'a', source: 'imported', position: [1, 2, 3], rotation: [0, 0, 0], scale: [1, 1, 1],
  color: '#808080', role: 'solid', visible: true, locked: false, mesh, stats: computeMeshStats(mesh),
};
const doc = (): ProjectDocument => ({
  objects: [object], selectedIds: [], past: [], future: [],
  plates: [{ id: 'p1', name: 'Placa 1', origin: [0, 0], description: 'PLA' }],
  unitSystem: 'mm', printerProfile: DEFAULT_PRINTER_PROFILES[0], customBedDimensions: null,
  sectionPlane: { enabled: false, heightMm: 25 }, snapGridMm: 0,
});

/** Sobre v6 armado a mano con CRC correcto alrededor de una imagen cualquiera. */
function envelope(image: Uint8Array): Uint8Array {
  const compressed = deflateSync(image);
  const out = new Uint8Array(16 + compressed.length);
  out.set([0x4b, 0x55, 0x52, 0x41]);
  out.set(compressed, 16);
  const view = new DataView(out.buffer);
  view.setUint32(4, COMPRESSED_FORMAT_VERSION, true);
  view.setUint32(8, image.length, true);
  view.setUint32(12, crc32(out, 16), true);
  return out;
}
const codeOf = (bytes: Uint8Array) => {
  try { decodeProject(bytes); } catch (error) { return error instanceof ProjectCodecError ? error.code : 'untyped'; }
  return 'ok';
};
const NEWER = PLATE_DESCRIPTION_FORMAT_VERSION + 1;

describe('versión interior del .kura', () => {
  it('la imagen válida abre con y sin sobre (control)', () => {
    const image = encodeProjectImage(doc());
    expect(codeOf(image)).toBe('ok');
    expect(codeOf(envelope(image))).toBe('ok');
    expect(codeOf(encodeProject(doc()))).toBe('ok');
  });

  it.each([NEWER, NEWER + 7, 0xffff])('una versión más nueva (%i) dice «no admitida» con y sin sobre', (version) => {
    const newer = repackKura(encodeProjectImage(doc()), version);
    expect(codeOf(newer)).toBe('unsupported');
    expect(codeOf(envelope(newer))).toBe('unsupported');
  });

  it('una imagen interior con magia mala, versión 0 o un sobre anidado sigue siendo «dañado»', () => {
    const image = encodeProjectImage(doc());
    const badMagic = image.slice();
    badMagic[0] = 0x58;
    expect(codeOf(badMagic)).toBe('invalid');
    expect(codeOf(envelope(badMagic))).toBe('invalid');
    expect(codeOf(envelope(repackKura(image, 0)))).toBe('invalid');
    expect(codeOf(envelope(encodeProject(doc())))).toBe('invalid');
  });

  it('una imagen truncada o con un bit cambiado sigue siendo «dañado» con y sin sobre', () => {
    const image = encodeProjectImage(doc());
    for (const damaged of [image.subarray(0, image.length - 5), image.subarray(0, 20)]) {
      expect(codeOf(damaged)).toBe('invalid');
      expect(codeOf(envelope(damaged))).toBe('invalid');
    }
    const flipped = image.slice();
    flipped[flipped.length - 3] ^= 1;
    expect(codeOf(flipped)).toBe('invalid');
    expect(codeOf(envelope(flipped))).toBe('invalid');
  });
});
