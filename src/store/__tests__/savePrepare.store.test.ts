/**
 * @file src/store/__tests__/savePrepare.store.test.ts
 * @description Tramo previo al códec al guardar: la barra parte en «Preparando el proyecto» (`save:prepare`) y se cede
 * un cuadro antes de armar el documento, que se arma cediendo el hilo (`captureProjectAsync` con `nextFrame`) desde la
 * instantánea del store tomada al pedir guardar: lo editado mientras tanto no entra y el proyecto queda con cambios
 * sin guardar. La materialización en trozos da el mismo resultado que la de una vez y cede entre trazos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { computeMeshStats } from '../../engine/primitives';
import { diffFaceColors } from '../../engine/paint/colorDelta';
import { saveProjectFile } from '../../project/projectFiles';
import { captureProjectAsync, isProjectDirty } from '../projectDocument';
import { materializeHistory, materializeHistoryAsync, type HistoryStep } from '../historySteps';
import { nextFrame, parseSavePhase } from '../saveProgress';
import { useKuraStore } from '../useKuraStore';
import type { MeshData, SceneObject } from '../../types/kura';

vi.mock('../../project/projectFiles', async (importActual) => ({
  ...(await importActual<typeof import('../../project/projectFiles')>()),
  saveProjectFile: vi.fn(),
}));
vi.mock('../projectDocument', async (importActual) => {
  const actual = await importActual<typeof import('../projectDocument')>();
  return { ...actual, captureProjectAsync: vi.fn(actual.captureProjectAsync) };
});

const get = useKuraStore.getState;
let baseline: ReturnType<typeof get>;
let actualCapture: typeof captureProjectAsync;

function strip(n: number): MeshData {
  const positions = new Float32Array((n + 2) * 3);
  for (let i = 0; i < n + 2; i++) positions.set([i, i % 2, 0], i * 3);
  const indices = new Uint32Array(n * 3);
  for (let i = 0; i < n; i++) indices.set(i % 2 ? [i, i + 2, i + 1] : [i, i + 1, i + 2], i * 3);
  return { positions, indices };
}
const object = (id: string, mesh: MeshData): SceneObject => ({
  id, name: id, source: 'imported', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], color: '#808080',
  role: 'solid', visible: true, locked: false, mesh, stats: computeMeshStats(mesh),
});
function painted(count: number) {
  let obj = object('p', strip(50));
  const steps: HistoryStep[] = [];
  for (let k = 0; k < count; k++) {
    const after = { ...obj.mesh, faceColors: Array.from({ length: 50 }, (_, i) => (i <= k ? '#ff0000' : '#808080')) };
    steps.push({ kind: 'paintDelta', objectId: obj.id, indices: obj.mesh.indices, delta: diffFaceColors(obj.mesh, after, obj.color)! } as HistoryStep);
    obj = { ...obj, mesh: after };
  }
  return { objects: [obj], steps };
}

beforeAll(async () => {
  baseline = get();
  actualCapture = (await vi.importActual<typeof import('../projectDocument')>('../projectDocument')).captureProjectAsync;
});
beforeEach(() => {
  vi.mocked(saveProjectFile).mockReset();
  vi.mocked(captureProjectAsync).mockReset().mockImplementation(actualCapture);
  useKuraStore.setState({ ...baseline, engineReady: true, busyOperation: null, busyProgress: null, toasts: [] }, true);
});
afterEach(() => vi.unstubAllGlobals());

describe('guardar: preparar antes del códec', () => {
  it('la barra parte en «Preparando el proyecto» y pinta un cuadro antes de armar el documento', async () => {
    const { objects, steps } = painted(4);
    useKuraStore.setState({ objects, past: steps, future: [], selectedIds: [] });
    const framesAt: Array<string | null | undefined> = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      framesAt.push(get().busyProgress?.phase);
      setTimeout(() => cb(0), 0);
      return 0;
    });
    let atCapture: string | null | undefined;
    let framesBeforeCapture = -1;
    vi.mocked(captureProjectAsync).mockImplementation(async (state, pause) => {
      atCapture = get().busyProgress?.phase;
      framesBeforeCapture = framesAt.length;
      expect(pause).toBe(nextFrame);
      return actualCapture(state, pause);
    });
    vi.mocked(saveProjectFile).mockImplementation(async (name, data) => {
      if (typeof data === 'function') await data();
      return { name, location: `C:/${name}` };
    });
    expect(await get().saveProject()).toBe(true);
    expect(parseSavePhase(atCapture)).toEqual({ step: 'prepare', percent: null });
    // Un cuadro ya pedido (y servido) con la barra en «Preparando el proyecto» antes de armar el documento.
    expect(framesBeforeCapture).toBeGreaterThanOrEqual(1);
    expect(framesAt[0]).toBe('save:prepare');
    // Después del armado, el códec parte en 0 % (y también cede un cuadro antes).
    expect(framesAt).toContain('save:encode:0');
    expect(get().busyProgress).toBeNull();
  });

  it('guarda la instantánea pedida: lo editado mientras se prepara queda como cambio sin guardar', async () => {
    const { objects, steps } = painted(3);
    useKuraStore.setState({ objects, past: steps, future: [], selectedIds: [] });
    const edited = [...objects, object('nueva', strip(10))];
    vi.mocked(captureProjectAsync).mockImplementation(async (state, pause) => {
      // La persona agrega una pieza mientras se arma el documento.
      useKuraStore.setState({ objects: edited });
      return actualCapture(state, pause);
    });
    vi.mocked(saveProjectFile).mockImplementation(async (name, data) => {
      if (typeof data === 'function') await data();
      return { name, location: `C:/${name}` };
    });
    expect(await get().saveProject()).toBe(true);
    expect(get().savedProject?.objects).toBe(objects);
    expect(get().objects).toBe(edited);
    expect(isProjectDirty(get())).toBe(true);
  });
});

describe('materializar el historial en trozos', () => {
  it('da lo mismo que de una vez y cede el hilo entre trazos', async () => {
    const { objects, steps } = painted(6);
    const pause = vi.fn(() => Promise.resolve());
    const once = materializeHistory(objects, [], steps.slice(0, 4), steps.slice(4));
    const sliced = await materializeHistoryAsync(objects, [], steps.slice(0, 4), steps.slice(4), { pause, sliceMs: 0 });
    expect(sliced).toEqual(once);
    expect(pause.mock.calls.length).toBeGreaterThanOrEqual(5);
  });
});
