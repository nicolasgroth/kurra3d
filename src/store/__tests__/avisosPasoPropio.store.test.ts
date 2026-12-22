/**
 * @file src/store/__tests__/avisosPasoPropio.store.test.ts
 * @description «Deshacer» atado al paso propio de cada aviso de resultado (una operación que no registró paso no ofrece
 * el de otra), «Deshacer» en Duplicar e Importar, nombre «Patrón…» del paso del patrón, la regla de dos avisos a la
 * vista (uno persistente no bloquea a los siguientes) y el origen explícito de la selección.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { builtinRecipe } from '../../core/recipes/builtin';
import { t } from '../../i18n';
import { runAssistant } from '../assistantsPanel';
import { historyTimeline } from '../historyLabels';
import { useKuraStore } from '../useKuraStore';
import { addBox, resetStore, store } from './storeTestUtils';

/** Deja pasar el turno: el paso recién registrado ya no puede reclamarlo un aviso posterior sin paso propio. */
const nextTurn = () => new Promise((resolve) => setTimeout(resolve, 0));
const last = () => store().toasts.at(-1)!;

function stl(size: number): ArrayBuffer {
  const v = [[0, 0, 0], [size, 0, 0], [size, size, 0], [0, size, 0], [0, 0, size], [size, 0, size], [size, size, size], [0, size, size]];
  const tris = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  const lines = ['solid c', ...tris.flatMap((tri) => ['facet normal 0 0 0', 'outer loop', ...tri.map((n) => `vertex ${v[n].join(' ')}`), 'endloop', 'endfacet']), 'endsolid c'];
  return new TextEncoder().encode(lines.join('\n')).buffer as ArrayBuffer;
}

describe('«Deshacer» atado al paso propio', () => {
  beforeEach(() => resetStore());

  it('Centrar en la cama con la pieza ya centrada no ofrece el «Deshacer» de la operación anterior', async () => {
    const a = await addBox(10, [0, 0, 0], { name: 'A' });
    store().centerSelectionOnBed([a.id]);
    // Ya centrada: el mismo turno que el cubo (sin esperar) tampoco presta su paso.
    expect(last().text).toBe(t('es', 'toast.centeredOnBed'));
    expect(last().action).toBeUndefined();
    store().mirrorObject(a.id, 'x');
    const steps = store().past.length;
    store().centerSelectionOnBed([a.id]);
    expect(last().text).toBe(t('es', 'toast.centeredOnBed'));
    expect(last().action).toBeUndefined();
    expect(last().secondaryAction).toBeUndefined();
    expect(store().past.length).toBe(steps);
  });

  it('Centrar que sí mueve trae su «Deshacer» y lo revierte', async () => {
    const a = await addBox(10, [40, 0, 30], { name: 'A' });
    await nextTurn();
    store().centerSelectionOnBed([a.id]);
    expect(last().action?.label).toBe('Deshacer');
    store().runToastAction(last().id, last().action!);
    expect(store().objects.find((o) => o.id === a.id)!.position[0]).toBeCloseTo(40);
  });

  it('un resultado emitido en otro turno, sin paso propio, no hereda el último paso', async () => {
    const a = await addBox(10, [0, 0, 0], { name: 'A' });
    store().mirrorObject(a.id, 'x');
    await nextTurn();
    store().addResultToast('Nada cambió');
    expect(last().action).toBeUndefined();
  });

  it('un paso dado explícitamente que ya no es el último no trae «Deshacer»', async () => {
    const a = await addBox(10, [0, 0, 0], { name: 'A' });
    store().mirrorObject(a.id, 'x');
    const mirrored = store().past.at(-1)!;
    store().mirrorObject(a.id, 'z');
    store().addResultToast('Viejo', 'success', undefined, mirrored);
    expect(last().action).toBeUndefined();
  });

  it('Duplicar (Ctrl+D) trae «Deshacer» que quita la copia', async () => {
    const a = await addBox(10, [0, 0, 0], { name: 'A' });
    await nextTurn();
    const copies = store().duplicateObjects([a.id]);
    expect(copies).toHaveLength(1);
    const shown = store().toasts.find((x) => x.text === t('es', 'toast.duplicated'))!;
    expect(shown.action?.label).toBe('Deshacer');
    store().runToastAction(shown.id, shown.action!);
    expect(store().objects.map((o) => o.id)).toEqual([a.id]);
  });

  it('el resumen «Importado X» trae «Deshacer» que quita lo importado', async () => {
    await store().importModelFiles([{ name: 'cubo.stl', read: async () => stl(20) }]);
    expect(store().objects).toHaveLength(1);
    const summary = store().toastHistory.find((x) => x.text.startsWith('Importado cubo.stl'))!;
    expect(summary).toBeDefined();
    const undo = summary.actions?.find((a) => a.label === 'Deshacer');
    expect(undo).toBeDefined();
    store().runToastAction(summary.id, undo!);
    expect(store().objects).toHaveLength(0);
  });

  it('el paso del Patrón se llama como el patrón y «Deshecho» lo dice', async () => {
    const a = await addBox(10, [0, 0, 0], { name: 'A' });
    const done = await store().applyPattern({ kind: 'linear', ids: [a.id], spec: { count: 3, axis: 'x', mode: 'step', distanceMm: 15 }, union: false });
    expect(done?.groupName).toBeTruthy();
    const label = historyTimeline('es', store()).entries.at(-1)!.label;
    expect(label).toBe(done!.groupName);
    expect(label.startsWith('Patrón')).toBe(true);
    store().undo();
    expect(last().text).toBe(`Deshecho: ${done!.groupName}`);
  });
});

describe('dos avisos a la vista: uno persistente no bloquea a los siguientes', () => {
  beforeEach(async () => {
    await resetStore();
    store().resetMessages();
  });

  it('con «No había espacio libre…» a la vista, los resultados siguientes se ven y la advertencia queda debajo', async () => {
    store().addToast(t('es', 'toast.placedOutsideBed'), 'warning');
    const warningId = store().toasts[0].id;
    const a = await addBox(10, [0, 0, 0], { name: 'A' });
    await nextTurn();
    store().duplicateObjects([a.id]);
    expect(last().text).toBe(t('es', 'toast.duplicated'));
    expect(store().toasts.map((x) => x.id)).toContain(warningId);
    store().addToast('Algunas copias podrían solaparse', 'info');
    expect(last().text).toBe('Algunas copias podrían solaparse');
    expect(store().toasts).toHaveLength(2);
    expect(store().toasts[0].id).toBe(warningId);
  });

  it('nunca hay más de dos: una advertencia nueva desplaza a la anterior al histórico', () => {
    store().addToast('primera', 'warning');
    store().addToast('segunda', 'warning');
    store().addToast('resultado', 'success');
    expect(store().toasts.map((x) => x.text)).toEqual(['segunda', 'resultado']);
    expect(store().toastHistory.map((x) => x.text)).toEqual(['primera', 'segunda', 'resultado']);
  });

  it('un informativo sin nada pendiente reemplaza al anterior (uno solo a la vista)', () => {
    store().addToast('uno', 'info');
    store().addToast('dos', 'success');
    expect(store().toasts.map((x) => x.text)).toEqual(['dos']);
  });
});

describe('origen explícito de la selección', () => {
  beforeEach(() => resetStore());

  it('borrar una de tres piezas elegidas por el usuario deja las otras dos como suyas', async () => {
    const a = await addBox(10, [0, 0, 0], { name: 'A' });
    const b = await addBox(10, [20, 0, 0], { name: 'B' });
    const c = await addBox(10, [40, 0, 0], { name: 'C' });
    store().setUserSelection([a.id, b.id, c.id]);
    store().deleteObjects([c.id]);
    expect(store().selectedIds).toEqual([a.id, b.id]);
    expect(store().selectionByUser).toBe(true);
  });

  it('un asistente y una división dejan la selección como de la app', async () => {
    const a = await addBox(20, [0, 0, 0], { name: 'A' });
    const b = await addBox(10, [40, 0, 0], { name: 'B' });
    store().setUserSelection([a.id, b.id]);
    const outcome = await runAssistant({ recipe: builtinRecipe('kura.caja-tapa'), answers: {} as never });
    expect(outcome.status).toBe('created');
    expect(store().selectionByUser).toBe(false);
    store().setUserSelection([a.id, b.id]);
    const parts = await store().planeCutObject(a.id, { connectorType: 'none', connectorSize: 4, connectorDepth: 6, connectorCount: 0, tolerance: 0.25, keepMode: 'both', offset: 0, axis: 'x' } as never);
    expect(parts.length).toBeGreaterThan(1);
    expect(store().selectionByUser).toBe(false);
  });

  it('escribir la selección directo en el store no la vuelve del usuario ni hace falta adivinarlo', async () => {
    const a = await addBox(10, [0, 0, 0], { name: 'A' });
    store().setUserSelection([a.id]);
    store().setSelection([a.id]);
    expect(store().selectionByUser).toBe(false);
    useKuraStore.setState({ selectedIds: [a.id] });
    expect(store().selectionByUser).toBe(false);
    store().undo();
    expect(store().selectionByUser).toBe(false);
  });
});
