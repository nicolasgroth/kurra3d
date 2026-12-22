/**
 * @file src/project/__tests__/closeProtection.native.test.ts
 * @description Cerrar la ventana de escritorio con cambios sin guardar (entorno Tauri simulado): el cierre se frena
 * siempre, la pregunta es el diálogo propio (`askDecision`, mismos textos), recién al elegir «Descartar» se limpia el
 * borrador y se cierra la ventana, un segundo pedido con el diálogo abierto no abre otro, y nunca se llama al cuadro
 * nativo `ask` del plugin.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import { settleDecision, useDecisionStore } from '../../utils/confirmDialog';
import { useKuraStore } from '../../store/useKuraStore';

type Handler = (event: { preventDefault: () => void }) => Promise<void> | void;
const win = {
  handler: null as Handler | null,
  destroy: vi.fn(async () => undefined),
  onCloseRequested: vi.fn(async (h: Handler) => {
    win.handler = h;
    return () => { win.handler = null; };
  }),
};
const nativeAsk = vi.fn();
vi.mock('@tauri-apps/api/window', () => ({ getCurrentWindow: () => win }));
vi.mock('@tauri-apps/plugin-dialog', () => ({ ask: nativeAsk, confirm: nativeAsk, message: nativeAsk }));

const { registerCloseProtection } = await import('../closeProtection');

const tick = () => new Promise((r) => setTimeout(r, 0));
async function requestClose() {
  const event = { prevented: false, preventDefault() { this.prevented = true; } };
  const done = win.handler!(event);
  await tick();
  return { event, done };
}

describe('cerrar la ventana en escritorio', () => {
  let discard: ReturnType<typeof vi.fn<() => Promise<void>>>;
  let stop: () => void;

  beforeEach(async () => {
    vi.stubGlobal('window', Object.assign(globalThis.window ?? {}, { __TAURI_INTERNALS__: {} }));
    win.destroy.mockClear();
    nativeAsk.mockReset();
    discard = vi.fn(async () => undefined);
    // Proyecto con cambios: hay un objeto y nunca se guardó.
    useKuraStore.setState({ language: 'es', projectBusy: false, savedProject: null, projectRecovered: false, projectRenamed: false, toasts: [] });
    useKuraStore.setState({ objects: [{ id: 'a' } as never] });
    stop = registerCloseProtection(discard);
    for (let i = 0; i < 10 && !win.handler; i++) await tick();
  });

  afterEach(() => {
    settleDecision('cancel');
    stop();
    useKuraStore.setState({ objects: [] });
    vi.unstubAllGlobals();
  });

  it('con cambios: frena, pregunta con el diálogo propio y al descartar cierra', async () => {
    const { event, done } = await requestClose();
    expect(event.prevented).toBe(true);
    const request = useDecisionStore.getState().request;
    expect(request?.message).toBe(t('es', 'fileProject.discard'));
    expect(request?.title).toBe(t('es', 'fileProject.menu'));
    expect(request?.actions.map((a) => a.id)).toEqual(['discard', 'cancel']);
    expect(request?.safeId).toBe('cancel');
    expect(win.destroy).not.toHaveBeenCalled();
    settleDecision('discard');
    await done;
    expect(discard).toHaveBeenCalledTimes(1);
    expect(win.destroy).toHaveBeenCalledTimes(1);
    expect(nativeAsk).not.toHaveBeenCalled();
  });

  it('al cancelar la ventana queda abierta y el borrador intacto', async () => {
    const { done } = await requestClose();
    settleDecision('cancel');
    await done;
    expect(discard).not.toHaveBeenCalled();
    expect(win.destroy).not.toHaveBeenCalled();
  });

  it('un segundo pedido con el diálogo abierto no abre otro', async () => {
    const first = await requestClose();
    const request = useDecisionStore.getState().request;
    const second = await requestClose();
    expect(second.event.prevented).toBe(true);
    await second.done;
    expect(useDecisionStore.getState().request).toBe(request);
    settleDecision('discard');
    await first.done;
    expect(win.destroy).toHaveBeenCalledTimes(1);
  });

  it('sin cambios cierra sin preguntar; ocupado no cierra y avisa', async () => {
    useKuraStore.setState({ objects: [] });
    const clean = await requestClose();
    await clean.done;
    expect(useDecisionStore.getState().request).toBeNull();
    expect(win.destroy).toHaveBeenCalledTimes(1);

    useKuraStore.setState({ projectBusy: true });
    const busy = await requestClose();
    await busy.done;
    expect(busy.event.prevented).toBe(true);
    expect(win.destroy).toHaveBeenCalledTimes(1);
    expect(useKuraStore.getState().toasts.at(-1)?.text).toBe(t('es', 'fileProject.busy'));
  });
});
