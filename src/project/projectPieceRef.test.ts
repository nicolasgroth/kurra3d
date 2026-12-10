/**
 * @file src/project/projectPieceRef.test.ts
 * @description Vínculo de partes en el proyecto (criterio 10 del lote fix/repartir-partes-juntas): `pieceRef` vuelve al
 * reabrir un `.kura` (escena e historial) y al restaurar el borrador local; se valida al leer como los demás ids (tipo y
 * largo acotados) y un archivo anterior, sin el campo, abre igual.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { computeMeshStats } from '../engine/primitives';
import { captureProject, useKuraStore } from '../store/useKuraStore';
import type { MeshData, SceneObject } from '../types/kura';
import { decodeProject, encodeProjectImage, encodeProject, ProjectCodecError } from './projectCodec';
import { assembleDocument, splitDocument } from './recoveryDraftFormat';

function mesh(size = 1): MeshData {
  return {
    positions: new Float32Array([0, 0, 0, size, 0, 0, 0, size, 0, 0, 0, size]),
    indices: new Uint32Array([0, 1, 2, 0, 1, 3, 0, 2, 3, 1, 2, 3]),
  };
}

function object(id: string, extra: Partial<SceneObject> = {}): SceneObject {
  const m = mesh();
  return {
    id, name: id, source: 'imported', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
    color: '#336699', role: 'solid', visible: true, locked: false, mesh: m, stats: computeMeshStats(m), ...extra,
  } as SceneObject;
}

function documentWith(objects: SceneObject[]) {
  const initial = useKuraStore.getInitialState();
  return { ...captureProject(initial), objects, selectedIds: [objects[0].id], past: [{ objects: [objects[0]], selectedIds: [] }] };
}

/** Reescribe el manifiesto de una imagen sin comprimir (CRC recalculado) para probar lo que el lector rechaza. */
function repack(bytes: Uint8Array, edit: (manifest: { current: { objects: Array<Record<string, unknown>> } }) => void) {
  const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(8, true);
  const manifest = JSON.parse(new TextDecoder().decode(bytes.subarray(16, 16 + length)));
  const payload = bytes.slice(16 + length);
  edit(manifest);
  const json = new TextEncoder().encode(JSON.stringify(manifest));
  const out = new Uint8Array(16 + json.length + payload.length);
  out.set(bytes.subarray(0, 16));
  out.set(json, 16);
  out.set(payload, 16 + json.length);
  const header = new DataView(out.buffer);
  header.setUint32(8, json.length, true);
  let crc = -1;
  for (const byte of out.subarray(16)) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  header.setUint32(12, ~crc, true);
  return out;
}

describe('vínculo de partes en el proyecto', () => {
  const linked = () => documentWith([object('base', { pieceRef: 'piece_ab12cd34' }), object('logo', { pieceRef: 'piece_ab12cd34' }), object('suelto')]);

  it('.kura: el vínculo vuelve al reabrir, en la escena y en el historial', () => {
    const back = decodeProject(encodeProject(linked()));
    expect(back.objects.map((o) => o.pieceRef)).toEqual(['piece_ab12cd34', 'piece_ab12cd34', undefined]);
    expect('pieceRef' in back.objects[2]).toBe(false);
    expect(back.past[0].objects[0].pieceRef).toBe('piece_ab12cd34');
  });

  it('borrador local: el vínculo se conserva', async () => {
    const { manifest, blocks } = await splitDocument(linked());
    const back = assembleDocument(JSON.parse(JSON.stringify(manifest)), new Map([...blocks].map(([k, b]) => [k, b.words])));
    expect(back.objects.map((o) => o.pieceRef)).toEqual(['piece_ab12cd34', 'piece_ab12cd34', undefined]);
  });

  it('un archivo sin el campo (anterior al vínculo) abre igual', () => {
    const back = decodeProject(encodeProject(documentWith([object('a'), object('b')])));
    expect(back.objects.every((o) => o.pieceRef === undefined)).toBe(true);
  });

  it.each([
    ['número', 42],
    ['texto vacío', ''],
    ['texto de más de 1024 caracteres', 'p'.repeat(1025)],
    ['objeto', { id: 'x' }],
  ])('rechaza un vínculo inválido al leer (%s)', (_label, bad) => {
    const image = encodeProjectImage(linked());
    const broken = repack(image, (m) => { m.current.objects[0].pieceRef = bad; });
    expect(() => decodeProject(broken)).toThrow(ProjectCodecError);
  });
});
