/**
 * @file src/store/__tests__/parametricLossConcurrent.store.test.ts
 * @description Aviso de pérdida de parámetros con un comando del bus en curso (escritura, exportación): lo que hace el
 * usuario mientras tanto sigue preguntando, el comando no pregunta, y su respuesta trae solo sus propias piezas. También
 * que la vista del comando deja de valer al terminar (un botón de un aviso suyo pregunta) y que «Repetir» no silencia otras acciones.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getEngineClient, type EngineClient } from '../../core/operations/engineClient';
import { hasLiveParameters } from '../../core/scene/parametersLost';
import { registerDecisionHost, settleDecision, useDecisionStore, type DecisionSpec } from '../../utils/confirmDialog';
import { setStoreEngineClient, type StoreContext } from '../storeContext';
import { useKuraStore } from '../useKuraStore';
import { createUnattendedRunner } from '../unattendedView';
import { addBox, byId, resetStore, store } from './storeTestUtils';

vi.mock('../../utils/platformBridge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/platformBridge')>()),
  saveFileSet: vi.fn(async () => true),
}));

let asked: DecisionSpec[] = [];
let answer = 'cancel';
let off: Array<() => void> = [];
/** Tareas del motor retenidas por nombre: el comando queda en curso hasta soltarlas. */
let open: () => void = () => {};
let started: Promise<void>;

/** Retiene la primera tarea `name`; las demás corren igual. */
function holdTask(name: string) {
  const real = getEngineClient();
  const gate = new Promise<void>((r) => (open = r));
  let begin: () => void;
  started = new Promise((r) => (begin = r));
  let held = false;
  setStoreEngineClient({
    ...real,
    run: ((ctx, task, args, onProgress) => {
      const job = real.run(ctx, task, args, onProgress);
      if (held || task !== name) return job;
      held = true;
      begin();
      return { ...job, promise: job.promise.then(async (out) => (await gate, out)) };
    }) as EngineClient['run'],
  });
}

type Request = Parameters<ReturnType<typeof store>['executeCommand']>[0];
const bus = (command: string, params: Record<string, unknown>) => store().executeCommand({ id: 'x', command, params } as Request, 'mcp');
const lost = (res: { warnings?: Array<{ code: string; params?: Record<string, unknown> }> }) =>
  (res.warnings ?? []).filter((w) => w.code === 'PARAMETERS_LOST').map((w) => w.params?.ids);
const settle = async () => {
  for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0));
};
const twoBoxes = async () => [await addBox(20), await addBox(20)] as const;

beforeEach(async () => {
  await resetStore();
  useKuraStore.setState({ askBeforeParamsLoss: true, groups: [], lastRepeatable: null });
  asked = [];
  answer = 'cancel';
  off = [
    registerDecisionHost(),
    useDecisionStore.subscribe(({ request }) => {
      if (!request) return;
      asked.push(request);
      setTimeout(() => settleDecision(answer, request.token), 0);
    }),
  ];
});
afterEach(() => {
  open();
  setStoreEngineClient(null);
  off.forEach((f) => f());
});

describe('usuario con un comando de escritura en curso', () => {
  it.each(['cancel', 'go'])('Espejar otra pieza pregunta (%s) y el comando solo cuenta la suya', async (choice) => {
    const [a, b] = await twoBoxes();
    answer = choice;
    holdTask('hollow');
    const command = bus('hollow_object', { id: a.id, wallThickness: 2 });
    await started;
    store().mirrorObject(b.id, 'x');
    await settle();
    expect(asked).toHaveLength(1);
    expect(asked[0].message).toContain(b.name);
    expect(hasLiveParameters(byId(b.id)!)).toBe(choice === 'cancel');
    open();
    const res = await command;
    expect(res.error).toBeUndefined();
    expect(asked).toHaveLength(1);
    expect(hasLiveParameters(byId(a.id)!)).toBe(false);
    expect(lost(res)).toEqual([a.id]);
  });
});

describe('usuario con una exportación en curso', () => {
  it.each(['cancel', 'go'])('Ahuecar pregunta (%s) y la exportación no trae aviso ajeno', async (choice) => {
    const [, b] = await twoBoxes();
    answer = choice;
    holdTask('export');
    // Sin `document` el comando devuelve los bytes en el acto; con él exporta por el motor, como en la app.
    vi.stubGlobal('document', {});
    const command = bus('export_3mf', { returnBytes: false });
    vi.unstubAllGlobals();
    await started;
    await store().hollowObject(b.id, { enabled: true, wallThickness: 2 });
    expect(asked).toHaveLength(1);
    expect(hasLiveParameters(byId(b.id)!)).toBe(choice === 'cancel');
    open();
    const res = await command;
    expect(res.error).toBeUndefined();
    expect(lost(res)).toEqual([]);
  });
});

it('una lectura que empieza y termina durante la escritura no le quita su aviso', async () => {
  const [a] = await twoBoxes();
  holdTask('hollow');
  const command = bus('hollow_object', { id: a.id, wallThickness: 2 });
  await started;
  expect(lost(await bus('get_scene', {}))).toEqual([]);
  open();
  expect(lost(await command)).toEqual([a.id]);
  expect(asked).toHaveLength(0);
});

it('el usuario durante «Repetir» ya aceptado vuelve a ser preguntado', async () => {
  const [a, b] = await twoBoxes();
  useKuraStore.setState({ selectedIds: [a.id], lastRepeatable: { kind: 'hollow', wallThickness: 2 } });
  answer = 'go';
  holdTask('hollow');
  const repeat = store().repeatLastAction();
  await started;
  answer = 'cancel';
  store().mirrorObject(b.id, 'x');
  await settle();
  expect(asked).toHaveLength(2);
  expect(hasLiveParameters(byId(b.id)!)).toBe(true);
  open();
  expect(await repeat).toBe('done');
});

it('una acción aceptada por el usuario conserva «Repetir» y no deja a la siguiente sin pregunta', async () => {
  const [a, b] = await twoBoxes();
  answer = 'go';
  store().mirrorObject(a.id, 'x');
  await settle();
  expect(store().lastRepeatable).toMatchObject({ kind: 'mirror' });
  answer = 'cancel';
  store().mirrorObject(b.id, 'x');
  await settle();
  expect(asked).toHaveLength(2);
  expect(hasLiveParameters(byId(b.id)!)).toBe(true);
});

it('el comando usa la acción vigente del store aunque se haya reemplazado', async () => {
  const [a] = await twoBoxes();
  const original = store().hollowObject;
  const calls: string[] = [];
  useKuraStore.setState({ hollowObject: async (id) => (calls.push(id), true) });
  try {
    expect((await bus('hollow_object', { id: a.id, wallThickness: 2 })).error).toBeUndefined();
    expect(calls).toEqual([a.id]);
  } finally {
    useKuraStore.setState({ hollowObject: original });
  }
});

it('la vista solo vale mientras corre: lo que se guarde de ella usa después las acciones normales', async () => {
  const state = { mirrorObject: () => 'normal', objects: [] } as unknown as ReturnType<typeof store>;
  const shared = { get: () => state, runtime: {}, ownOutcome: () => ({}), trackBackground: () => undefined, paramsLoss: { confirm: () => null } } as unknown as StoreContext;
  const run = createUnattendedRunner(shared, {}, { mirrorObject: state.mirrorObject });
  let kept!: () => ReturnType<typeof store>;
  let release!: () => void;
  const running = run(async (view) => {
    kept = view.get;
    await new Promise<void>((r) => (release = r));
  });
  expect(kept().mirrorObject).not.toBe(state.mirrorObject);
  release();
  await running;
  expect(kept()).toBe(state);
});
