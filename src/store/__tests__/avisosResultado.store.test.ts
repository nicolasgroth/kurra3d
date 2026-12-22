/**
 * @file src/store/__tests__/avisosResultado.store.test.ts
 * @description Avisos de resultado: los largos salen resumidos con su detalle en Mensajes; el aviso de resultado de una
 * operación trae «Deshacer» atado a su paso; Ctrl+Z, Ctrl+Mayús+Z y el salto en el historial dicen qué paso se movió y retiran los
 * avisos que quedaron viejos; la barra de booleanas solo se ofrece sobre una selección armada por el usuario.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { historyTimeline } from '../historyLabels';
import { summarizeToastText, TOAST_SUMMARY_MAX } from '../toastSummary';
import { useKuraStore } from '../useKuraStore';
import { addBox, resetStore, store } from './storeTestUtils';

describe('resumen de avisos largos', () => {
  beforeEach(() => resetStore());

  it('un texto corto queda igual', () => {
    expect(summarizeToastText('Listo.')).toBe('Listo.');
  });

  it('un bloque de varias líneas se resume como su primera línea; el aviso y el histórico guardan el texto completo', () => {
    const long = ['llaveros.3mf trae 12 placas del laminador.', ...Array.from({ length: 11 }, (_, i) => `Placa ${i + 1}: 3 piezas`)].join('\n');
    store().addToast(long, 'warning');
    const shown = store().toasts[0];
    expect(summarizeToastText(shown.text)).toBe('llaveros.3mf trae 12 placas del laminador. …');
    expect(shown.text).toBe(long);
    expect(store().toastHistory.at(-1)!.text).toBe(long);
  });

  it('un aviso largo cerrado por el usuario no vuelve a aparecer por la misma causa', async () => {
    const a = await addBox(10, [0, 0, 0], { name: 'A' });
    const long = `${'Las piezas tienen paredes muy finas para imprimir bien. '.repeat(5)}Revisa el grosor.`;
    expect(summarizeToastText(long)).not.toBe(long);
    const offer = () => ({ label: 'Engrosar', run: () => {}, targetIds: [a.id] });
    const id = store().addToast(long, 'warning', offer())!;
    store().dismissToast(id);
    expect(store().addToast(long, 'warning', offer())).toBeNull();
    expect(store().toasts).toHaveLength(0);
  });

  it('una sola línea larga se recorta en una frase o palabra y nunca pasa del máximo', () => {
    const text = `${'palabra '.repeat(60)}fin.`;
    const out = summarizeToastText(text);
    expect(out.length).toBeLessThanOrEqual(TOAST_SUMMARY_MAX);
    expect(out.endsWith('…')).toBe(true);
  });

  it('«Ver detalle» pide abrir Mensajes en el tipo del aviso', () => {
    store().addToast(`${'x'.repeat(200)}`, 'error');
    const shown = store().toasts[0];
    expect(summarizeToastText(shown.text)).not.toBe(shown.text);
    store().openToastDetail(shown.id);
    expect(store().toastCenterRequest?.bucket).toBe('error');
  });
});

describe('Deshacer en los avisos de resultado y avisos de Ctrl+Z', () => {
  beforeEach(() => resetStore());

  it('el aviso de una operación que acaba de registrar su paso trae «Deshacer» y lo revierte', async () => {
    const a = await addBox(10, [0, 0, 0], { name: 'A' });
    store().mirrorObject(a.id, 'x');
    const shown = store().toasts.at(-1)!;
    expect(shown.kind).toBe('success');
    expect(shown.action?.label).toBe('Deshacer');
    const steps = store().past.length;
    store().runToastAction(shown.id, shown.action!);
    expect(store().past.length).toBe(steps - 1);
  });

  it('un aviso sin cambio de escena detrás no trae «Deshacer»', () => {
    store().addToast('Hola', 'info');
    expect(store().toasts[0].action).toBeUndefined();
  });

  it('un aviso no relacionado emitido justo después de un paso no trae «Deshacer»', async () => {
    const a = await addBox(10, [0, 0, 0], { name: 'A' });
    store().mirrorObject(a.id, 'x');
    store().addToast('Hola', 'info');
    const shown = store().toasts.at(-1)!;
    expect(shown.text).toBe('Hola');
    expect(shown.action).toBeUndefined();
    expect(shown.secondaryAction).toBeUndefined();
  });

  it('un resultado que llega mucho después de registrar su paso igual trae «Deshacer» (no depende del reloj)', async () => {
    const a = await addBox(10, [0, 0, 0], { name: 'A' });
    store().mirrorObject(a.id, 'x');
    vi.useFakeTimers({ now: Date.now() + 60_000 });
    try {
      store().addResultToast('Operación lenta lista');
    } finally {
      vi.useRealTimers();
    }
    const shown = store().toasts.at(-1)!;
    expect(shown.action?.label).toBe('Deshacer');
    expect(shown.action?.applicable?.()).toBe(true);
  });

  it('un resultado que ya trae su acción lleva «Deshacer» como secundaria', async () => {
    const a = await addBox(10, [0, 0, 0], { name: 'A' });
    store().mirrorObject(a.id, 'x');
    store().addResultToast('Reparado', 'success', { label: 'Ver detalles', run: () => {}, transient: true });
    const shown = store().toasts.at(-1)!;
    expect(shown.action?.label).toBe('Ver detalles');
    expect(shown.secondaryAction?.label).toBe('Deshacer');
  });

  it('Ctrl+Z deja «Deshecho: paso» y Ctrl+Mayús+Z «Rehecho: paso» con el nombre del paso, cada uno reemplaza al anterior', async () => {
    const a = await addBox(10, [0, 0, 0], { name: 'A' });
    store().groupObjects([a.id, (await addBox(10, [20, 0, 0], { name: 'B' })).id], 'Juego');
    // El nombre es el mismo que muestra el desplegable del historial para ese paso.
    const step = historyTimeline('es', store()).entries.at(-1)!.label;
    expect(step).not.toBe('');
    store().undo();
    expect(store().toasts).toHaveLength(1);
    expect(store().toasts[0].text).toBe(`Deshecho: ${step}`);
    store().redo();
    expect(store().toasts).toHaveLength(1);
    expect(store().toasts[0].text).toBe(`Rehecho: ${step}`);
  });

  it('saltar en el desplegable del historial avisa como Ctrl+Z y retira los avisos viejos', async () => {
    const a = await addBox(10, [0, 0, 0], { name: 'A' });
    const b = await addBox(10, [20, 0, 0], { name: 'B' });
    store().mirrorObject(a.id, 'x');
    const steps = historyTimeline('es', store()).entries;
    const last = steps.at(-1)!.label;
    store().addToast('Escalado ×100: ahora mide 90 mm', 'info');
    const oldId = store().toasts[0].id;
    // Un paso atrás: igual que Ctrl+Z.
    store().jumpToHistory(store().past.length - 1);
    expect(store().toasts.some((x) => x.id === oldId)).toBe(false);
    expect(store().toasts.map((x) => x.text)).toEqual([`Deshecho: ${last}`]);
    // Un salto de varios pasos dice en qué paso quedó el historial.
    store().jumpToHistory(0);
    expect(store().toasts.map((x) => x.text)).toEqual(['Historial en: Inicio']);
    store().jumpToHistory(2);
    expect(store().toasts.map((x) => x.text)).toEqual([`Historial en: ${steps[2].label}`]);
    expect(store().objects.map((o) => o.id).sort()).toEqual([a.id, b.id].sort());
  });

  it('al deshacer se retira un aviso informativo viejo (p. ej. «escalado ×100») pero no un error', async () => {
    const a = await addBox(10, [0, 0, 0], { name: 'A' });
    store().addToast('Escalado ×100: ahora mide 90 mm', 'info');
    const oldId = store().toasts[0].id;
    store().undo();
    expect(store().objects.some((o) => o.id === a.id)).toBe(false);
    expect(store().toasts.some((x) => x.id === oldId)).toBe(false);
    await addBox(10, [20, 0, 0], { name: 'B' });
    store().addToast('No se pudo guardar', 'error');
    const errorId = store().toasts.find((x) => x.kind === 'error')?.id;
    store().undo();
    expect(store().toasts.some((x) => x.id === errorId)).toBe(true);
  });

  it('sin nada que deshacer no avisa', () => {
    store().undo();
    expect(store().toasts).toHaveLength(0);
  });
});

describe('barra de booleanas: selección del usuario', () => {
  beforeEach(() => resetStore());

  it('clic, Mayús+clic, Ctrl+A y la lista de escena marcan la selección como del usuario', async () => {
    const a = await addBox(10, [0, 0, 0], { name: 'A' });
    const b = await addBox(10, [20, 0, 0], { name: 'B' });
    store().selectObject(a.id, false);
    store().selectObject(b.id, true);
    expect(store().selectedIds).toEqual([a.id, b.id]);
    expect(store().selectionByUser).toBe(true);
    store().clearSelection();
    expect(store().selectionByUser).toBe(false);
    store().selectAll();
    expect(store().selectionByUser).toBe(true);
    store().setUserSelection([b.id, a.id]);
    expect(store().selectionByUser).toBe(true);
  });

  it('una selección hecha por un flujo (setSelection, Ajustar a la cama, autoselección…) no es del usuario', async () => {
    const a = await addBox(10, [0, 0, 0], { name: 'A' });
    const b = await addBox(10, [20, 0, 0], { name: 'B' });
    store().setUserSelection([a.id, b.id]);
    store().setSelection([a.id, b.id]);
    expect(store().selectionByUser).toBe(false);
  });

  it('una operación que reemplaza la selección (patrón, agrupar…) la deja de ser del usuario', async () => {
    const a = await addBox(10, [0, 0, 0], { name: 'A' });
    const b = await addBox(10, [20, 0, 0], { name: 'B' });
    store().setUserSelection([a.id, b.id]);
    store().groupObjects([a.id, b.id], 'G');
    expect(store().selectionByUser).toBe(false);
    store().setUserSelection([a.id]);
    const done = await store().applyPattern({ kind: 'linear', ids: [a.id], spec: { count: 3, axis: 'x', mode: 'step', distanceMm: 15 }, union: false });
    expect(done?.createdIds.length).toBeGreaterThan(0);
    expect(store().selectedIds.length).toBeGreaterThan(1);
    expect(store().selectionByUser).toBe(false);
  });

  it('invertir los roles de la barra conserva la selección como del usuario', async () => {
    const a = await addBox(10, [0, 0, 0], { name: 'A' });
    const b = await addBox(10, [20, 0, 0], { name: 'B' });
    store().setUserSelection([a.id, b.id]);
    store().swapBooleanRoles();
    expect(store().selectedIds).toEqual([b.id, a.id]);
    expect(store().selectionByUser).toBe(true);
  });
});

describe('panel de Suavizar tras Ctrl+Z', () => {
  beforeEach(() => resetStore());

  it('el resultado «aplicado» se retira al deshacer el paso del suavizado', async () => {
    const a = await addBox(10, [0, 0, 0], { name: 'A' });
    const depth = store().past.length;
    useKuraStore.setState({ smoothSession: { objectId: a.id, status: 'applied', phase: null, signature: 's', params: {} as never, report: null, warnings: [], error: null, errorCode: null, comparing: false, appliedDepth: depth } });
    store().undo();
    expect(store().smoothSession).toBeNull();
  });
});
