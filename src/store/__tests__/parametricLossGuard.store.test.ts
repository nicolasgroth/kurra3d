/**
 * @file src/store/__tests__/parametricLossGuard.store.test.ts
 * @description Aviso antes de perder los parámetros, en tabla y con el motor real. Por cada operación: con un diálogo
 * montado pregunta una vez, cancelar deja escena, selección e historial idénticos y devuelve el valor vacío; aceptar la
 * aplica y deshacer recupera los parámetros; por el bus no pregunta y la respuesta trae `PARAMETERS_LOST`. Además, las
 * que no los pierden no preguntan, «no volver a preguntar», `detail`, «Repetir» y las condiciones en que no se pregunta.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { hasLiveParameters } from '../../core/scene/parametersLost';
import { registerDecisionHost, settleDecision, useDecisionStore, type DecisionSpec } from '../../utils/confirmDialog';
import { t } from '../../i18n';
import { SMOOTH_UI_DEFAULTS } from '../smoothParams';
import { useKuraStore } from '../useKuraStore';
import { BED, PARAMS_LOSS_CASES, select } from './parametricLossCases';
import { addBox, byId, resetStore, store } from './storeTestUtils';

/** Cama donde cabe todo lo de estas pruebas. */
const BIG_BED = { widthMm: 220, depthMm: 220, heightMm: 250 };

const tick = () => new Promise((r) => setTimeout(r, 0));

let asked: DecisionSpec[] = [];
let answer = 'cancel';
let unregister = () => {};
let unwatch = () => {};

/** Diálogo falso: anota cada pregunta y responde `answer` en el turno siguiente. */
function mountHost() {
  unregister = registerDecisionHost();
  unwatch = useDecisionStore.subscribe(({ request }) => {
    if (!request) return;
    asked.push(request);
    setTimeout(() => settleDecision(answer, request.token), 0);
  });
}

const scene = () => {
  const { objects, selectedIds, past, future, groups, lastRepeatable } = store();
  return { objects, selectedIds, past, future, groups, lastRepeatable };
};
const bus = (command: string, params: Record<string, unknown>) =>
  store().executeCommand({ id: 'x', command, params } as Parameters<ReturnType<typeof store>['executeCommand']>[0], 'mcp');
const lostWarning = (res: { warnings?: Array<{ code: string; params?: Record<string, unknown> }> }) => res.warnings?.find((w) => w.code === 'PARAMETERS_LOST');
/** Espera a que terminen la pregunta y lo que siga (también en las acciones síncronas). */
const settle = async () => {
  for (let i = 0; i < 4; i++) await tick();
};

beforeEach(async () => {
  await resetStore();
  useKuraStore.setState({ askBeforeParamsLoss: true, groups: [], lastRepeatable: null });
  asked = [];
  answer = 'cancel';
  mountHost();
});
afterEach(() => {
  unwatch();
  unregister();
});

describe.each(Object.entries(PARAMS_LOSS_CASES))('%s', (_name, c) => {
  it('pregunta una vez y cancelar no cambia nada', async () => {
    const { lose, run } = await c.setup();
    expect(lose.every(hasLiveParameters)).toBe(true);
    const before = scene();
    const toasts = store().toasts.length;
    expect(await run()).toEqual(c.empty);
    await settle();
    expect(asked).toHaveLength(1);
    expect(asked[0].title).toBe(c.title);
    expect(asked[0].safeId).toBe('cancel');
    // Las que pueden no cambiar la malla lo dicen en condicional, en el título y en el texto.
    expect(/^Si la malla cambia, /.test(asked[0].message ?? '')).toBe(c.title.includes('puede quitar'));
    for (const o of lose) expect(asked[0].message).toContain(`«${o.name}»`);
    for (const o of store().objects) if (!lose.some((l) => l.id === o.id)) expect(asked[0].message).not.toContain(`«${o.name}»`);
    const after = scene();
    for (const key of Object.keys(before) as Array<keyof typeof before>) expect(after[key], key).toBe(before[key]);
    expect(store().busyOperation).toBeNull();
    expect(store().toasts).toHaveLength(toasts);
  });

  it('aceptar la aplica y deshacer devuelve los parámetros', async () => {
    const { lose, run } = await c.setup();
    answer = 'go';
    const steps = store().past.length;
    await run();
    await settle();
    expect(asked).toHaveLength(1);
    expect(store().past.length).toBe(steps + 1);
    for (const o of lose) expect(byId(o.id) ? hasLiveParameters(byId(o.id)!) : false).toBe(false);
    store().undo();
    for (const o of lose) expect(hasLiveParameters(byId(o.id)!)).toBe(true);
    expect(store().askBeforeParamsLoss).toBe(true);
  });

  it('por el bus no pregunta y la respuesta nombra las piezas', async () => {
    const { lose, command } = await c.setup();
    if (!command) return; // Sin comando en el bus: solo existe en la interfaz.
    const res = await bus(...command);
    expect(res.error).toBeUndefined();
    expect(asked).toHaveLength(0);
    expect(lostWarning(res)?.params).toMatchObject({ count: lose.length, names: lose.map((o) => o.name).join(', '), ids: lose.map((o) => o.id).join(', ') });
  });
});

it('pintar por el bus con borde fino refina la malla: no pregunta y trae el aviso', async () => {
  const a = await addBox(20);
  useKuraStore.setState({ paintRefineEdge: true });
  const res = await bus('paint_object', { id: a.id, color: '#ff0000', localPoint: [0, 0, 20] });
  expect(res.error).toBeUndefined();
  expect(asked).toHaveLength(0);
  expect(hasLiveParameters(byId(a.id)!)).toBe(false);
  expect(lostWarning(res)?.params).toMatchObject({ count: 1, names: a.name });
});

describe('no pregunta', () => {
  const quiet: Record<string, () => Promise<unknown>> = {
    'envolvente, que crea otra pieza': async () => store().runConvexHull([(await addBox(20)).id]),
    'colorear la pieza entera': async () => store().paintObjectSurface((await addBox(20)).id, null, null, 'whole'),
    'colorear sub-partes': async () => store().colorizeDetectedStructures((await addBox(20)).id),
    'mover y escalar': async () => store().setObjectTransform((await addBox(20)).id, { position: [5, 0, 0], scale: [2, 1, 1] }, true),
    'orientar': async () => store().applyOrientQuaternion((await addBox(20)).id, [Math.SQRT1_2, 0, 0, Math.SQRT1_2] as never, true as never),
    'extraer una copia de la sub-parte': async () => {
      const a = await addBox(20);
      const seg = await store().detectObjectStructures(a.id);
      return store().extractDetectedStructure(seg!.regions[0].id, false);
    },
    'patrón sin unión': async () => store().applyPattern({ kind: 'linear', ids: [(await addBox(20)).id], union: false, spec: { axis: 'x', count: 2, mode: 'step', distanceMm: 30 } }),
    'separar una pieza de un solo cuerpo': async () => store().splitDisconnectedObject((await addBox(20)).id),
    'reparar una primitiva, que ya es un sólido cerrado': async () => store().repairObjectMesh((await addBox(20)).id),
    'quitar la textura': async () => store().applyTextureToObject((await addBox(20)).id, { pattern: 'none', depth: 0.4, scale: 1 }),
    'suavizar un cubo, que no tiene nada que suavizar': async () => store().applySmooth((await addBox(20)).id, SMOOTH_UI_DEFAULTS),
    'dividir una pieza que ya cabe en la cama': async () => store().splitObjectForBed((await addBox(20)).id, { bed: BIG_BED, plan: {}, execute: {}, dryRun: false }),
    'plan de división (sin ejecutar)': async () => store().splitObjectForBed((await addBox(20)).id, { bed: BED, plan: {}, execute: {}, dryRun: true }),
  };
  it.each(Object.entries(quiet))('%s', async (_n, run) => {
    await run();
    await settle();
    expect(asked).toHaveLength(0);
    expect(hasLiveParameters(store().objects[0])).toBe(true);
  });

  it('y dice por qué no hizo nada: suavizar un cubo y dividir lo que ya cabe', async () => {
    const box = await addBox(20);
    const last = () => store().toasts.at(-1)?.text;
    expect(await store().applySmooth(box.id, SMOOTH_UI_DEFAULTS)).toBe(false);
    expect(last()).toContain('No hay vértices que suavizar');
    await store().splitObjectForBed(box.id, { bed: BIG_BED, plan: {}, execute: {}, dryRun: false });
    expect(last()).toBe(t('es', 'toast.splitForBedFits'));
    expect(store().past).toHaveLength(1);
  });

  it('una pieza que ya perdió los parámetros', async () => {
    const a = await addBox(20);
    answer = 'go';
    await store().refineSelectedMesh(a.id, 5);
    expect(asked).toHaveLength(1);
    await store().hollowObject(a.id, { enabled: true, wallThickness: 2 });
    expect(asked).toHaveLength(1);
  });

  it('sin diálogo montado, y con la pregunta apagada, aplica en el mismo turno', async () => {
    const a = await addBox(20);
    useKuraStore.setState({ askBeforeParamsLoss: false });
    expect(store().mirrorObject(a.id, 'x')).toBe(true);
    store().undo();
    useKuraStore.setState({ askBeforeParamsLoss: true });
    unwatch();
    unregister();
    unregister = () => {};
    expect(store().mirrorObject(a.id, 'x')).toBe(true);
    expect(asked).toHaveLength(0);
  });

  it('por algo que se va a rechazar: bloqueada, sin contacto, referencia u ocupado', async () => {
    const a = await addBox(20), far = await addBox(10, [80, 0, 0]);
    expect(await store().runBooleanOnSelection('subtract', a.id, far.id)).toBeNull();
    useKuraStore.setState({ busyOperation: 'otra' });
    expect(await store().hollowObject(a.id, { enabled: true, wallThickness: 2 })).toBe(false);
    useKuraStore.setState((s) => ({ busyOperation: null, objects: s.objects.map((o) => ({ ...o, locked: true })) }));
    expect(await store().hollowObject(a.id, { enabled: true, wallThickness: 2 })).toBe(false);
    expect(asked).toHaveLength(0);
  });
});

describe('la pregunta', () => {
  it('nombra hasta dos piezas y cuenta el resto; `detail` va delante, en el mismo cuadro', async () => {
    const ids = [];
    for (let i = 0; i < 4; i++) ids.push((await addBox(10, [i * 8, 0, 0], { name: `P${i}` })).id);
    await store().runBooleanOnSelection('union', ids[0], ids.slice(1), { detail: 'Se unen cuatro.' });
    expect(asked[0].message).toBe('Se unen cuatro. «P0», «P1» y 2 más dejarán de editarse por parámetros (medidas, segmentos). Puedes deshacerlo.');
    expect(asked[0].actions.map((x) => x.label)).toEqual(['Unir igual', 'Unir igual y no volver a preguntar', 'Cancelar']);
  });

  it('`detail` llega también desde Aplicar restas', async () => {
    await addBox(20, [0, 0, 0], { name: 'Texto 3D' });
    await addBox(8, [10, 0, 0], { role: 'negative', name: 'Cilindro' });
    select();
    await store().applyHolesOnSolids({ detail: 'Restará Cilindro de Texto 3D.' });
    expect(asked).toHaveLength(1);
    expect(asked[0].message).toMatch(/^Restará Cilindro de Texto 3D\. «Texto 3D» dejará/);
  });

  it('«no volver a preguntar» vale para todas las operaciones', async () => {
    const a = await addBox(20), b = await addBox(20, [60, 0, 0]);
    answer = 'goAlways';
    expect(await store().hollowObject(a.id, { enabled: true, wallThickness: 2 })).toBe(true);
    expect(store().askBeforeParamsLoss).toBe(false);
    expect(store().mirrorObject(b.id, 'x')).toBe(true);
    expect(asked).toHaveLength(1);
  });

  it('un doble clic no abre dos preguntas ni aplica dos veces', async () => {
    const a = await addBox(20);
    answer = 'go';
    const steps = store().past.length;
    store().mirrorObject(a.id, 'x');
    store().mirrorObject(a.id, 'x');
    await settle();
    expect(asked).toHaveLength(1);
    expect(store().past.length).toBe(steps + 1);
  });

  it('`confirmParamsLoss`: la usan los paneles que cortan o detallan por el bus', async () => {
    const a = await addBox(20);
    expect(await store().confirmParamsLoss({ operation: 'zones.execute', ids: [a.id] })).toBe(false);
    expect(asked[0].title).toBe('Cortar por zonas quita los parámetros');
    answer = 'go';
    expect(await store().confirmParamsLoss({ operation: 'zones.execute', ids: [a.id] })).toBe(true);
    expect(await store().confirmParamsLoss({ operation: 'zones.execute', ids: ['no-existe'] })).toBe(true);
    expect(asked).toHaveLength(2);
  });
});

describe('repetir la última acción', () => {
  it('sobre varias piezas pregunta una sola vez; cancelar responde «cancelled» y no toca nada', async () => {
    const a = await addBox(20), b = await addBox(20, [60, 0, 0]);
    useKuraStore.setState({ lastRepeatable: { kind: 'hollow', wallThickness: 2 } });
    select(a.id, b.id);
    const before = scene();
    expect(await store().repeatLastAction()).toBe('cancelled');
    expect(scene()).toEqual(before);
    expect(asked).toHaveLength(1);
    answer = 'go';
    expect(await store().repeatLastAction()).toBe('done');
    expect(asked).toHaveLength(2);
    expect([a, b].some((o) => hasLiveParameters(byId(o.id)!))).toBe(false);
  });

  it('una acción síncrona aceptada queda como repetible', async () => {
    const a = await addBox(20);
    answer = 'go';
    store().mirrorObject(a.id, 'x');
    await settle();
    expect(store().lastRepeatable).toEqual({ kind: 'mirror', axis: 'x' });
  });
});
