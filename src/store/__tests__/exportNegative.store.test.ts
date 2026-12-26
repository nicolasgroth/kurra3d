/**
 * @file src/store/__tests__/exportNegative.store.test.ts
 * @description Exportar desde la interfaz una pieza que un negativo sin aplicar atraviesa: el centro de mensajes dice qué
 * pieza sale sin ese hueco, en los 6 idiomas; los negativos que no tocan nada siguen con su aviso de siempre.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { unappliedNegatives } from '../../core/scene/unappliedNegatives';
import { localizeEngineWarning } from '../../engine/engineErrors';
import type { LanguageCode } from '../../types/kura';
import { summarizeToastText, TOAST_SUMMARY_MAX } from '../toastSummary';
import { useKuraStore } from '../useKuraStore';
import { addBox, resetStore, store } from './storeTestUtils';

vi.mock('../../utils/platformBridge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/platformBridge')>()),
  saveFileSet: vi.fn(async () => true),
}));

const LANGS: LanguageCode[] = ['es', 'en', 'de', 'fr', 'hi', 'zh'];
const toasts = (kind: string) => store().toastHistory.filter((t) => t.kind === kind).map((t) => t.text);

/** Cubo de 20 mm con un negativo de 4 × 4 × 40 en `x` (en 0 lo atraviesa). */
async function scene(x = 0) {
  const cube = await store().createPrimitive('box', { width: 20, depth: 20, height: 20 }, { position: [0, 0, 0], name: 'Cubo' });
  const hole = await store().createPrimitive('box', { width: 4, depth: 4, height: 40 }, { position: [x, 0, 0], name: 'Broca', role: 'negative' });
  useKuraStore.setState({ toasts: [], toastHistory: [] });
  return { cube, hole };
}

beforeEach(async () => {
  await resetStore();
  useKuraStore.setState({ plates: [], activePlateId: null, groups: [], layout: 'print', projectName: null, toasts: [], toastHistory: [] });
});

describe('exportar desde la interfaz con un negativo sin aplicar', () => {
  it.each(LANGS)('avisa con la pieza y el negativo, y se lee entero lo esencial (%s)', async (language) => {
    await scene();
    useKuraStore.setState({ language });
    expect(await store().exportModel({ format: 'stl', scope: 'scene' })).toBe(true);
    const [text, ...others] = toasts('warning');
    expect(others).toEqual([]);
    expect(text).toContain('Cubo');
    expect(text).toContain('Broca');
    expect(text).not.toMatch(/[{}]/);
    expect(summarizeToastText(text).length).toBeLessThanOrEqual(TOAST_SUMMARY_MAX + 2);
    // No se repite con el aviso de negativos omitidos.
    expect(toasts('info')).toEqual([]);
  });

  it('al exportar de nuevo, el aviso del archivo anterior se retira', async () => {
    const { hole } = await scene();
    await store().exportModel({ format: 'stl', scope: 'scene' });
    const shown = () => store().toasts.filter((toast) => toast.kind === 'warning');
    expect(shown()).toHaveLength(1);
    store().setObjectTransform(hole!.id, { position: [90, 0, 0] }, true);
    await store().exportModel({ format: 'stl', scope: 'scene' });
    expect(shown()).toEqual([]);
  });

  it.each(LANGS)('con cinco piezas de nombre largo dice cuántas son y qué pasó (%s)', async (language) => {
    const long = 'Soporte lateral reforzado con nervaduras';
    for (let i = 0; i < 5; i++) await store().createPrimitive('box', { width: 20, depth: 20, height: 20 }, { position: [0, 0, 0], name: `${long} ${i}` });
    await store().createPrimitive('box', { width: 4, depth: 4, height: 40 }, { position: [0, 0, 0], name: 'Broca', role: 'negative' });
    useKuraStore.setState({ language, toasts: [], toastHistory: [] });
    await store().exportModel({ format: 'stl', scope: 'scene' });
    const [text] = toasts('warning');
    expect(text).toMatch(/Soporte lateral .*… \+4/);
    expect(summarizeToastText(text)).toContain('Broca');
  });

  it('por el bus, otro comando a la vez no se lleva el aviso', async () => {
    await scene();
    const [exported, state] = await Promise.all([
      store().executeCommand({ id: '1', command: 'export_stl', params: { returnBytes: true } }, 'mcp'),
      store().executeCommand({ id: '2', command: 'get_scene_state', params: {} }, 'mcp'),
    ]);
    expect(exported.warnings).toMatchObject([{ code: 'EXPORT_NEGATIVE_NOT_APPLIED' }]);
    expect(state.warnings).toBeUndefined();
  });

  it('un negativo que no toca la pieza sigue con el aviso de omitidos', async () => {
    await scene(60);
    await store().exportModel({ format: '3mf', scope: 'scene' });
    expect(toasts('warning')).toEqual([]);
    expect(toasts('info')).toHaveLength(1);
  });

  it('sin negativos no hay aviso', async () => {
    await addBox(20);
    useKuraStore.setState({ toasts: [], toastHistory: [] });
    await store().exportModel({ format: 'obj', scope: 'scene' });
    expect([...toasts('warning'), ...toasts('info')]).toEqual([]);
  });

  it('por el bus viaja en la respuesta, sin mensaje en pantalla', async () => {
    const { hole } = await scene();
    const res = await store().executeCommand({ id: '1', command: 'export_stl', params: { returnBytes: true } }, 'mcp');
    expect(res.warnings).toMatchObject([{ code: 'EXPORT_NEGATIVE_NOT_APPLIED', params: { count: 1, ids: hole!.id } }]);
    expect(toasts('warning')).toEqual([]);
  });

  it('si solo se sabe al aplicar la resta, el aviso lo dice como posible', async () => {
    // Un negativo metido entero en una pieza abierta: sin cierre no hay adentro ni afuera.
    const cube = await addBox(20);
    const hole = await addBox(4, [0, 8, 0], { role: 'negative' });
    const open = { ...cube, stats: { ...cube.stats, isManifold: false } };
    const { warnings } = unappliedNegatives([open, hole], [cube.id]);
    expect(warnings).toMatchObject([{ params: { reason: 'unsure' } }]);
    expect(localizeEngineWarning('es', warnings[0])).toContain('puede salir sin el hueco');
  });
});
