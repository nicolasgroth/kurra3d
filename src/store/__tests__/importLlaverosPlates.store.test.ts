/**
 * @file src/store/__tests__/importLlaverosPlates.store.test.ts
 * @description Caso real del criterio 2 del lote A (M1 del QA de Clásico): `llaveros.3mf` importado por tandas sobre
 * un proyecto que ya tiene placas deja 0 piezas sin placa, y al exportar por placas salen todas (ninguna «queda
 * fuera»). Las tandas se fuerzan chicas para que el modelo entre en varias, como pasa con más de 400 000 triángulos.
 * Se salta si el archivo no existe (`.eval-tmp` no está en git; desde un worktree, `KURA_MODELS_DIR` apunta a la carpeta).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { unzipSync } from 'fflate';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isPrintable } from '../../core/scene/objectRole';
import { saveFileSet } from '../../utils/platformBridge';
import { useKuraStore } from '../useKuraStore';
import { addBox, resetStore, store } from './storeTestUtils';

interface NodeFs {
  existsSync(path: string | URL): boolean;
  readFileSync(path: string | URL): Uint8Array;
}
const nodeProcess = (globalThis as unknown as { process: { getBuiltinModule: (id: string) => NodeFs; env: Record<string, string | undefined> } }).process;
const fs = nodeProcess.getBuiltinModule('node:fs');
// Carpeta de modelos: `KURA_MODELS_DIR` (p. ej. desde un worktree) o `.eval-tmp/modelos` de la raíz del repositorio.
const modelsDir = nodeProcess.env.KURA_MODELS_DIR;
const FILE = modelsDir ? `${modelsDir.replace(/[\\/]+$/, '')}/llaveros.3mf` : new URL('../../../.eval-tmp/modelos/llaveros.3mf', import.meta.url);
const counter = vi.hoisted(() => ({ batch: 2_000, yields: 0 }));

vi.mock('../../utils/platformBridge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/platformBridge')>()),
  saveFileSet: vi.fn(async () => true),
}));

// Tandas de 2 000 triángulos: el modelo entra en varias (se cuentan las cesiones entre tandas).
vi.mock('../importInsertion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../importInsertion')>();
  return {
    ...actual,
    IMPORT_BATCH_TRIANGLES: counter.batch,
    insertImportedObjects: (...args: Parameters<typeof actual.insertImportedObjects>) =>
      actual.insertImportedObjects(args[0], args[1], { ...args[2], budget: counter.batch, yieldFrame: async () => void counter.yields++ }),
  };
});

/** Triángulos de un STL binario. */
const stlCount = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(80, true);
const trianglesOf = (ids: ReadonlySet<string>) =>
  store().objects.filter((o) => ids.has(o.id)).reduce((n, o) => n + o.mesh.indices.length / 3, 0);

describe.skipIf(!fs.existsSync(FILE))('llaveros.3mf por tandas sobre un proyecto con placas', () => {
  beforeEach(async () => {
    await resetStore();
    useKuraStore.setState({ plates: [], activePlateId: null, groups: [], layout: 'print', plateSolo: false, projectName: null });
    vi.mocked(saveFileSet).mockClear();
    counter.yields = 0;
  });

  it('0 piezas sin placa y todas salen al exportar por placas', async () => {
    await addBox(20, [0, 0, 0], { name: 'Base' });
    store().createPlate();
    store().setActivePlate(store().plates[0].id);
    const beforeIds = new Set(store().objects.map((o) => o.id));
    const steps = store().past.length;
    const buf = fs.readFileSync(FILE);
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
    expect(await store().importModelFiles([{ name: 'llaveros.3mf', size: ab.byteLength, read: async () => ab }])).toBe(true);
    expect(store().past.length).toBe(steps + 1);
    expect(counter.yields).toBeGreaterThan(1);
    const imported = store().objects.filter((o) => !beforeIds.has(o.id));
    expect(imported.length).toBe(95);
    expect(imported.filter((o) => o.plateRef === undefined)).toHaveLength(0);

    // Exportar por placas: un STL por placa, nada fuera y todos los triángulos imprimibles en los archivos.
    expect(await store().exportModel({ format: 'stl', scope: 'scene', fileName: 'x', plateMode: 'perPlate' })).toBe(true);
    const saved = vi.mocked(saveFileSet).mock.calls.at(-1)![0];
    const files = saved[0].name.endsWith('.zip') ? Object.values(unzipSync(saved[0].data)) : saved.map((f) => f.data);
    const exported = files.reduce((n, bytes) => n + stlCount(bytes), 0);
    const all = new Set(store().objects.filter(isPrintable).map((o) => o.id));
    expect(exported).toBe(trianglesOf(all));
    expect(store().toastHistory.some((x) => /quedaron? fuera de la exportación/.test(x.text))).toBe(false);
  });
});
