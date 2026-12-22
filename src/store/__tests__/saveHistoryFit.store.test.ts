/**
 * @file src/store/__tests__/saveHistoryFit.store.test.ts
 * @description Guardar nunca se niega por el historial (a escala: tope de importación en 1000 triángulos, total del
 * archivo 4000). Con 15 trazos (y con trazos deshechos) `captureProject` + `encodeProject` no lanzan y `decodeProject`
 * trae la escena completa y los pasos más recientes que caben; `saveProject` guarda y avisa cuántos pasos conservó
 * (es y en; sin aviso si no recortó por no caber). Si el historial cabe, el documento y los bytes son idénticos a los
 * del recorte anterior (solo 40 pasos / 64 MB). Si la escena sola no cabe, guardar se corta con el mensaje de siempre.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../engine/operationLimits', async (importActual) => {
  const actual = await importActual<typeof import('../../engine/operationLimits')>();
  return { ...actual, MODEL_IO_LIMITS: { ...actual.MODEL_IO_LIMITS, maxTriangles: 1000 } };
});
vi.mock('../../project/projectFiles', async (importActual) => ({
  ...(await importActual<typeof import('../../project/projectFiles')>()),
  saveProjectFile: vi.fn(),
}));

const { computeMeshStats } = await import('../../engine/primitives');
const { diffFaceColors } = await import('../../engine/paint/colorDelta');
const { trimHistoryForFile } = await import('../../project/historyBudget');
const { decodeProject, encodeProject } = await import('../../project/projectCodec');
const { projectFileExcess, projectFileExcessText } = await import('../../project/projectFileFit');
const { saveProjectFile } = await import('../../project/projectFiles');
const { captureProject, fileHistoryFitOf, projectFileExcessOf } = await import('../projectDocument');
const { materializeHistory } = await import('../historySteps');
const { useKuraStore } = await import('../useKuraStore');
const { t } = await import('../../i18n');
type SceneObject = import('../../types/kura').SceneObject;
type MeshData = import('../../types/kura').MeshData;
type HistoryStep = import('../historySteps').HistoryStep;

const get = useKuraStore.getState;
let baseline: ReturnType<typeof get>;
let written: Uint8Array | undefined;

function strip(n: number, dx = 0): MeshData {
  const positions = new Float32Array((n + 2) * 3);
  for (let i = 0; i < n + 2; i++) positions.set([i + dx, i % 2, 0], i * 3);
  const indices = new Uint32Array(n * 3);
  for (let i = 0; i < n; i++) indices.set(i % 2 ? [i, i + 2, i + 1] : [i, i + 1, i + 2], i * 3);
  return { positions, indices };
}
const object = (id: string, mesh: MeshData): SceneObject => ({
  id, name: id, source: 'imported', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], color: '#808080',
  role: 'solid', visible: true, locked: false, mesh, stats: computeMeshStats(mesh),
});
const RED = '#ff0000';
const painted = (faces: number, k: number) => Array.from({ length: faces }, (_, i) => (i < k ? RED : '#808080'));

/** `count` trazos sobre una pieza: el trazo k pinta la cara k. Devuelve los pasos y la pieza tras cada trazo. */
function strokes(triangles: number, count: number) {
  const states: SceneObject[] = [object('pintada', strip(triangles))];
  const steps: HistoryStep[] = [];
  for (let k = 0; k < count; k++) {
    const before = states[k];
    const after = { ...before.mesh, faceColors: painted(triangles, k + 1) };
    steps.push({ kind: 'paintDelta', objectId: before.id, indices: before.mesh.indices, delta: diffFaceColors(before.mesh, after, before.color)! } as HistoryStep);
    states.push({ ...before, mesh: after });
  }
  return { steps, states };
}

/** Caras pintadas de la pieza en cada instantánea del archivo. */
const paintedCount = (snapshots: Array<{ objects: SceneObject[] }>) =>
  snapshots.map((s) => (s.objects[0].mesh.faceColors ?? []).filter((c) => c === RED).length);

function setScene(objects: SceneObject[], past: HistoryStep[], future: HistoryStep[] = []) {
  useKuraStore.setState({ objects, past, future, selectedIds: [], groups: [], plates: [] });
}

beforeAll(() => { baseline = get(); });
beforeEach(() => {
  vi.resetAllMocks();
  useKuraStore.setState({ ...baseline, engineReady: true, busyOperation: null, busyProgress: null, toasts: [], language: 'es' }, true);
  written = undefined;
  vi.mocked(saveProjectFile).mockImplementation(async (name, data) => {
    written = typeof data === 'function' ? await data() : data;
    return { name, location: `C:/${name}` };
  });
});

describe('guardar con un historial que no cabe entero', () => {
  it('15 trazos: guarda la escena completa y los 3 trazos más recientes', () => {
    const { steps, states } = strokes(1000, 15);
    setScene([states[15]], steps);
    expect(projectFileExcess(get().objects, steps, [])).not.toBeNull();
    expect(projectFileExcessOf(get())).toBeNull();
    const fit = fileHistoryFitOf(get());
    expect(fit.droppedToFit).toBe(12);
    const decoded = decodeProject(encodeProject(captureProject(get())));
    expect(paintedCount([decoded])).toEqual([15]);
    // El pasado guarda el estado antes de cada trazo conservado: 12, 13 y 14 caras pintadas.
    expect(paintedCount(decoded.past)).toEqual([12, 13, 14]);
    expect(decoded.future).toEqual([]);
    // La sesión abierta no cambia.
    expect(get().past).toBe(steps);
  });

  it('con trazos deshechos: el último del pasado y los primeros del futuro', () => {
    const { steps, states } = strokes(1000, 15);
    setScene([states[10]], steps.slice(0, 10), steps.slice(10));
    const decoded = decodeProject(encodeProject(captureProject(get())));
    expect(paintedCount([decoded])).toEqual([10]);
    expect(paintedCount(decoded.past)).toEqual([9]);
    // El futuro guarda el estado tras rehacer cada trazo conservado.
    expect(paintedCount(decoded.future)).toEqual([11, 12]);
  });

  it('guardar funciona y avisa cuántos pasos conservó, en es y en', async () => {
    const { steps, states } = strokes(1000, 15);
    setScene([states[15]], steps);
    useKuraStore.setState({ projectName: 'pintada.kura' });
    expect(await get().saveProject()).toBe(true);
    expect(written).toBeDefined();
    expect(decodeProject(written!).past).toHaveLength(3);
    const last = get().toasts.at(-1)!;
    expect(last.kind).toBe('success');
    expect(last.text).toBe('Proyecto guardado: pintada.kura. Se conservaron los últimos 3 pasos de Deshacer; los anteriores no caben en el archivo.');
    expect(get().savedProject?.past).toHaveLength(3);
    // Guardado: sin cambios pendientes aunque el historial de la sesión sea más largo.
    expect(get().past).toHaveLength(15);

    useKuraStore.setState({ language: 'en', toasts: [] });
    setScene([states[15]], [...steps]);
    expect(await get().saveProject()).toBe(true);
    expect(get().toasts.at(-1)!.text).toBe('Saved project: pintada.kura. The last 3 Undo steps were kept; earlier ones do not fit in the file.');
  });

  it('uno y cero pasos conservados con su forma', async () => {
    const one = strokes(1500, 4);
    setScene([one.states[4]], one.steps);
    useKuraStore.setState({ projectName: 'uno.kura' });
    expect(await get().saveProject()).toBe(true);
    expect(get().toasts.at(-1)!.text).toBe('Proyecto guardado: uno.kura. Se conservó el último paso de Deshacer; los anteriores no caben en el archivo.');

    const none = strokes(2000, 3);
    setScene([none.states[3], object('otra', strip(1000, 9000))], none.steps);
    expect(await get().saveProject()).toBe(true);
    expect(get().toasts.at(-1)!.text).toBe('Proyecto guardado: uno.kura. No se conservaron pasos de Deshacer: no caben en el archivo.');
  });

  it('sin recorte por no caber, el aviso de siempre (también con el recorte habitual de 40 pasos)', async () => {
    const { steps, states } = strokes(50, 45);
    setScene([states[45]], steps);
    useKuraStore.setState({ projectName: 'chica.kura' });
    expect(await get().saveProject()).toBe(true);
    expect(get().toasts.at(-1)!.text).toBe('Proyecto guardado: chica.kura');
    expect(decodeProject(written!).past).toHaveLength(40);
  });
});

describe('si el historial cabe, el archivo es el mismo de antes', () => {
  /** Documento como lo armaba `captureProject` antes de este cambio: solo el recorte de 40 pasos / 64 MB. */
  function previousCapture(state: ReturnType<typeof get>) {
    const trimmed = trimHistoryForFile(state.past, state.future);
    const history = materializeHistory(state.objects, state.selectedIds, trimmed.past, trimmed.future, state.groups, state.plates, state.layout);
    return { ...captureProject(state), past: history.past, future: history.future };
  }

  it('mismos arreglos y mismos bytes con trazos, instantáneas, futuro y más de 40 pasos', () => {
    const { steps, states } = strokes(40, 30);
    const other = object('otra', strip(30, 500));
    const snapshots: HistoryStep[] = Array.from({ length: 12 }, (_, i) => ({ objects: [{ ...states[0], position: [i, 0, 0] }, other], selectedIds: [] }));
    setScene([states[25], other], [...snapshots, ...steps.slice(0, 25)], steps.slice(25));
    // Los trazos de pasado y futuro deben aplicar sobre la escena: el pasado termina en el trazo 25.
    const state = get();
    expect(fileHistoryFitOf(state).droppedToFit).toBe(0);
    const now = captureProject(state);
    const before = previousCapture(state);
    expect(now.past).toHaveLength(before.past.length);
    expect(now.past.length + now.future.length).toBe(40);
    expect(now.past).toEqual(before.past);
    expect(now.future).toEqual(before.future);
    expect(encodeProject(now)).toEqual(encodeProject(before));
  });
});

describe('si la escena sola no cabe', () => {
  it('guardar se corta con el mensaje de siempre', async () => {
    const { steps, states } = strokes(1000, 3);
    const scene = [states[3], object('b', strip(1500, 5000)), object('c', strip(1600, 9000))];
    setScene(scene, steps);
    const base = trimHistoryForFile(steps, get().future);
    const excess = projectFileExcess(scene, base.past, base.future)!;
    expect(projectFileExcessOf(get())).toEqual(excess);
    expect(await get().saveProject()).toBe(false);
    expect(saveProjectFile).not.toHaveBeenCalled();
    expect((get().toasts.at(-1)!.full ?? get().toasts.at(-1)!.text)).toBe(t('es', 'fileProject.saveError', { message: projectFileExcessText('es', excess) }));
    expect((get().toasts.at(-1)!.full ?? get().toasts.at(-1)!.text)).toContain('La escena suma');
  });
});

describe('el aviso anticipado es por proyecto abierto', () => {
  it('Nuevo cambia el identificador del proyecto (también Abrir y Recuperar pasan por el mismo reemplazo)', () => {
    const before = get().projectDraftId;
    expect(get().newProject()).toBe(true);
    expect(get().projectDraftId).not.toBe(before);
  });
});
