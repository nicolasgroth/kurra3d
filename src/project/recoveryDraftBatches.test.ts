/**
 * @file src/project/recoveryDraftBatches.test.ts
 * @description El borrador escribe sus bloques por lotes: una escena de 95 piezas distintas (191 bloques) ya no paga
 * una transacción por bloque, sino unas pocas, y todos los bloques llegan igual.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it, vi } from 'vitest';
import type { MeshData, SceneObject } from '../types/kura';
import type { ProjectDocument } from './projectSchema';

const calls: Array<{ stores: string[]; mode: string; puts: number }> = [];

vi.mock('./projectRecoveryStorage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./projectRecoveryStorage')>();
  return {
    ...actual,
    // Ningún bloque está guardado de antes; cada transacción cuenta sus escrituras.
    result: (value: unknown) => Promise.resolve(value),
    transaction: async (stores: string[], mode: string, work: (tx: IDBTransaction) => Promise<unknown>) => {
      const call = { stores, mode, puts: 0 };
      calls.push(call);
      const store = { put: () => { call.puts++; }, getKey: () => undefined, delete: () => undefined };
      return work({ objectStore: () => store } as unknown as IDBTransaction);
    },
  };
});

const { WRITE_BATCH_BYTES, writeBatches, writeRecoveryDocument } = await import('./recoveryDraftStore');

function mesh(seed: number, triangles: number): MeshData {
  const positions = new Float32Array(triangles * 9).map((_, i) => seed + i);
  const indices = new Uint32Array(triangles * 3).map((_, i) => i);
  return { positions, indices, normals: new Float32Array(triangles * 9).fill(seed) };
}

function document(objects: SceneObject[]): ProjectDocument {
  return {
    objects, selectedIds: [], past: [], future: [], unitSystem: 'mm', printerProfile: null,
    customBedDimensions: null, sectionPlane: { enabled: false, heightMm: 25 }, snapGridMm: 1,
  } as unknown as ProjectDocument;
}

describe('borrador por lotes', () => {
  it('agrupa hasta el tope de bytes y deja solo un bloque más grande', () => {
    const block = (bytes: number) => ({ key: String(bytes), kind: 'u32' as const, words: new Uint32Array(bytes / 4) });
    const sizes = writeBatches([block(400), block(400), block(400), block(2000), block(400)], 1000)
      .map((batch) => batch.map((b) => b.words.byteLength));
    expect(sizes).toEqual([[400, 400], [400], [2000], [400]]);
  });

  it('95 piezas distintas se escriben en pocas transacciones, con todos sus bloques', async () => {
    calls.length = 0;
    const objects = Array.from({ length: 95 }, (_, i) => ({
      id: `o${i}`, name: `Pieza ${i}`, color: '#202020', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
      visible: true, mesh: mesh(i, 2000),
    })) as unknown as SceneObject[];
    const written = await writeRecoveryDocument({ id: 'd1', name: 'Grande', updatedAt: 1 }, document(objects));
    const blockWrites = calls.filter((c) => c.mode === 'readwrite' && c.stores.length === 1);
    // Coordenadas y normales distintas por pieza; los índices son iguales en todas y se guardan una vez.
    expect(written.blocksWritten).toBe(95 * 2 + 1);
    expect(blockWrites.reduce((sum, c) => sum + c.puts, 0)).toBe(95 * 2 + 1);
    expect(blockWrites.length).toBe(Math.ceil(written.bytesWritten / WRITE_BATCH_BYTES));
    expect(blockWrites.length).toBeLessThan(5);
  });
});
