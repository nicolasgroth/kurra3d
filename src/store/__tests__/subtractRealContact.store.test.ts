/**
 * @file src/store/__tests__/subtractRealContact.store.test.ts
 * @description La resta solo cambia lo que de verdad pierde volumen, con el motor real y volúmenes medidos. Negativos
 * cuya caja cruza la del sólido sin tocarlo: ni se aplican, ni se consumen, ni quitan parámetros, ni crean historial, y
 * las frases, el botón y el cuadro dicen lo mismo. Por «Aplicar restas», por Restar y por el bus.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { applyHolesWithPosts } from '../../core/operations/addonPostMerge';
import { hasLiveParameters } from '../../core/scene/parametersLost';
import { t } from '../../i18n';
import type { PrimitiveParams, PrimitiveType, SceneObject, Vec3 } from '../../types/kura';
import { registerDecisionHost, settleDecision, useDecisionStore, type DecisionSpec } from '../../utils/confirmDialog';
import { applyHolesInfo, holeScopeLines, subtractScopeLines } from '../holeScopeLabel';
import { repeatLossRequest } from '../repeatParamsLoss';
import { useKuraStore } from '../useKuraStore';
import { addBox, byId, resetStore, store } from './storeTestUtils';

type Shape = [PrimitiveType, PrimitiveParams, Vec3, Vec3?];
async function make([type, params, position, rotation]: Shape, name: string, role: 'solid' | 'negative' = 'solid'): Promise<SceneObject> {
  const made = (await store().createPrimitive(type, params, { position, role, name }))!;
  if (rotation) store().setObjectTransform(made.id, { rotation, position }, true);
  return byId(made.id)!;
}
const volume = (id: string) => byId(id)!.stats.volumeMm3;
const toasts = () => store().toasts.map((x) => x.text);
const NO_CONTACT = t('es', 'toast.booleanNoContact');
const DONE = t('es', 'toast.booleanDone.subtract');

const TUBE: Shape = ['tube', { outerRadius: 15, innerRadius: 10, height: 30 }, [0, 0, 0]];
const BAR: Shape = ['box', { width: 80, height: 10, depth: 10 }, [0, 0, 0], [0, Math.PI / 4, 0]];
const SPHERE: Shape = ['sphere', { radius: 20 }, [0, 0, 0]];
const PLUG = (x: number): Shape => ['cylinder', { radius: 5.5, height: 40 }, [x, 0, 0]];
const CUBE = (x: number, y: number, z: number): Shape => ['box', { width: 6, height: 6, depth: 6 }, [x, y, z]];

/** Sólido, negativo que no lo toca y el mismo negativo corrido hasta cortarlo. */
const CASES: Record<string, [Shape, Shape, Shape]> = {
  'cilindro en el hueco de un tubo': [TUBE, PLUG(0), PLUG(6)],
  'esquina vacía de una barra girada 45°': [BAR, CUBE(22, 2, 22), CUBE(22, 2, -22)],
  'esquina de la caja de una esfera': [SPHERE, CUBE(16.5, 1, 16.5), CUBE(0, 14, 16.5)],
};

let asked: DecisionSpec[] = [];
let off: Array<() => void> = [];
beforeEach(async () => {
  await resetStore();
  useKuraStore.setState({ askBeforeParamsLoss: true, groups: [] });
  asked = [];
  off = [registerDecisionHost(), useDecisionStore.subscribe(({ request }) => {
    if (!request) return;
    asked.push(request);
    setTimeout(() => settleDecision('go', request.token), 0);
  })];
});
afterEach(() => off.forEach((f) => f()));

const scene = () => ({ objects: store().objects, past: store().past, selectedIds: store().selectedIds });

describe.each(Object.entries(CASES))('%s', (_name, [solidShape, away, cutting]) => {
  it('sin corte: «Aplicar restas» no cambia nada y avisa; las frases no prometen un corte', async () => {
    const solid = await make(solidShape, 'Base');
    await make(away, 'Neg', 'negative');
    store().clearSelection();
    const before = scene();
    expect(holeScopeLines('es', store().objects, [])).toEqual(['Neg no toca ninguna pieza: no restará nada.']);
    expect(repeatLossRequest({ kind: 'applyHoles' }, store())?.pieces).toEqual([]);
    expect(await store().applyHolesOnSolids()).toBe(false);
    expect(scene()).toEqual(before);
    expect(hasLiveParameters(byId(solid.id)!)).toBe(true);
    expect(asked).toHaveLength(0);
    expect(toasts()).toContain(NO_CONTACT);
    expect(toasts()).not.toContain(DONE);
  });

  it('sin corte: Restar y el bus tampoco', async () => {
    const solid = await make(solidShape, 'Base');
    const tool = await make(away, 'Herr');
    useKuraStore.setState({ selectedIds: [solid.id, tool.id] });
    const before = scene();
    expect(subtractScopeLines('es', solid, [tool])).toEqual(['Herr no toca Base: no le quitará nada.']);
    expect(await store().runBooleanOnSelection('subtract')).toBeNull();
    const res = await store().executeCommand({ id: 'x', command: 'boolean_operation', params: { op: 'subtract', targetId: solid.id, toolIds: [tool.id] } }, 'mcp');
    expect(res.ok).toBe(false);
    expect(scene()).toEqual(before);
    expect(asked).toHaveLength(0);
    expect(toasts()).toContain(NO_CONTACT);
  });

  it('con corte: la frase lo dice y el volumen baja', async () => {
    const solid = await make(solidShape, 'Base');
    await make(cutting, 'Neg', 'negative');
    store().clearSelection();
    const before = volume(solid.id);
    expect(holeScopeLines('es', store().objects, [])).toEqual(['Restará Neg de Base.']);
    expect(await store().applyHolesOnSolids()).toBe(true);
    expect(before - volume(solid.id)).toBeGreaterThan(20);
    expect(byId(solid.id)!.stats.isManifold).toBe(true);
    expect(store().objects).toHaveLength(1);
    expect(asked[0].message).toContain('Restará Neg de Base. «Base» dejará de editarse');
    expect(toasts()).toContain(DONE);
  });
});

it('mixto: solo se consume el negativo que corta y solo se reconstruye la pieza cortada', async () => {
  const tube = await make(TUBE, 'Tubo');
  const ball = await make(['sphere', { radius: 20 }, [100, 0, 0]], 'Bola');
  const idle = await make(PLUG(0), 'Pasa', 'negative');
  const cutter = await make(['cylinder', { radius: 3, height: 60 }, [100, 0, 0]], 'Broca', 'negative');
  store().clearSelection();
  const before = volume(ball.id);
  expect(applyHolesInfo(store().objects, []).count).toBe(1);
  expect(await store().applyHolesOnSolids()).toBe(true);
  expect(byId(tube.id)).toBe(tube);
  expect(byId(idle.id)).toBe(idle);
  expect(byId(cutter.id)).toBeUndefined();
  expect(store().selectedIds).toEqual([ball.id]);
  // Broca Ø6 por el eje de una esfera de 40: cerca de π·9·40.
  expect((before - volume(ball.id)) / (Math.PI * 9 * 40)).toBeCloseTo(1, 1);
  expect(asked[0].message).not.toContain('Tubo');
});

it('contenido por completo: queda una cavidad con el volumen del negativo', async () => {
  const box = await addBox(40, [0, 0, 0], { name: 'Caja' });
  await make(CUBE(0, 10, 0), 'Hueco', 'negative');
  store().clearSelection();
  const before = volume(box.id);
  expect(holeScopeLines('es', store().objects, [])).toEqual(['Restará Hueco de Caja.']);
  expect(await store().applyHolesOnSolids()).toBe(true);
  expect(before - volume(box.id)).toBeCloseTo(216, 0);
});

it('dos negativos sobre la misma zona se consumen los dos', async () => {
  const box = await addBox(40);
  await make(PLUG(0), 'N1', 'negative');
  await make(PLUG(0), 'N2', 'negative');
  store().clearSelection();
  expect(await store().applyHolesOnSolids()).toBe(true);
  expect(store().objects.map((o) => o.id)).toEqual([box.id]);
});

it('en la duda no afirma; el cuadro va en condicional y la acción decide', async () => {
  const tube = await make(TUBE, 'Tubo');
  await make(['cylinder', { radius: 10, height: 40, segments: 36 }, [0, 0, 0]], 'Tapón', 'negative');
  store().clearSelection();
  const before = scene();
  expect(holeScopeLines('es', store().objects, [])).toEqual(['Las cajas de Tapón y Tubo se cruzan: se comprobará al aplicar si hay corte.']);
  expect(await store().applyHolesOnSolids()).toBe(false);
  expect(asked[0].title).toBe('Aplicar restas puede quitar los parámetros');
  expect(asked[0].message).toContain('Si la malla cambia, «Tubo»');
  expect(scene()).toEqual(before);
  expect(hasLiveParameters(byId(tube.id)!)).toBe(true);
  expect(toasts()).toContain(NO_CONTACT);
});

it('Restar con varias herramientas: la que no corta queda en la escena y no va en consumedIds', async () => {
  const tube = await make(TUBE, 'Tubo');
  const idle = await make(PLUG(0), 'Pasa');
  const cutter = await make(CUBE(12, 5, 0), 'Corta');
  const res = await store().executeCommand({ id: 'x', command: 'boolean_operation', params: { op: 'subtract', targetId: tube.id, toolIds: [idle.id, cutter.id] } }, 'mcp');
  expect(res.error).toBeUndefined();
  expect((res.result as { consumedIds: string[] }).consumedIds).toEqual([tube.id, cutter.id]);
  expect(byId(idle.id)).toBe(idle);
  expect(store().objects).toHaveLength(2);
});

it('una pieza con poste de torreta que ningún negativo corta queda como estaba, con su poste suelto', async () => {
  const host = await make(TUBE, 'Tubo');
  const post: SceneObject = { ...await make(['cylinder', { radius: 3, height: 5 }, [12.5, 29, 0]], 'Poste'), metadata: { addon: { kind: 'screw_boss', part: 'post', hostId: host.id } } as never };
  const idle = await make(PLUG(0), 'Pasa', 'negative');
  const ctx = { policy: {}, newId: () => 'n', naming: {} } as never;
  const none = await applyHolesWithPosts(ctx, [host, post], [idle]);
  expect(none.change.removedIds).toEqual([]);
  const drill = await make(['cylinder', { radius: 1, height: 3 }, [12.5, 32, 0]], 'Broca', 'negative');
  const cut = await applyHolesWithPosts(ctx, [host, post], [idle, drill]);
  expect([...cut.change.removedIds].sort()).toEqual([host.id, post.id, drill.id].sort());
  expect(cut.updated.map((o) => o.id)).toEqual([host.id]);
});
