/**
 * @file src/components/__tests__/PlaneCutConnectorCheck.test.tsx
 * @description Panel de Corte por plano frente a la comprobación de conectores: ningún fallo lo deja «Calculando…» (malla
 * abierta con «Reparar malla», otro error con «Comprobar de nuevo»), Cancelar lo deja usable, las respuestas en desorden
 * no pisan a la última y tras prellenar no se vuelve a comprobar lo mismo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CutConnectorCheck, CutConnectorCheckInput, CutZones } from '../../engine/cutConnectorSuggest';
import { EngineError, localizeEngineError } from '../../engine/engineErrors';
import { t } from '../../i18n';
import { noteRepairFailure } from '../../store/repairLeftOpen';
import { setStoreEngineClient } from '../../store/storeContext';
import { useKuraStore } from '../../store/useKuraStore';
import { fakeBox } from '../../test/fakeObjects';
import { stubEngineClient } from '../../test/stubEngineClient';
import type { Vec3 } from '../../types/kura';
import { PlaneCutModal } from '../PlaneCutModal';
import { emitCutPlaneDrag } from '../viewport/cutPlaneDrag';

const engineCheck = vi.fn<(input: CutConnectorCheckInput, onAnswer?: (check: unknown) => void) => Promise<CutConnectorCheck | null>>();
vi.mock('../../engine/cutConnectorSuggest', () => ({ cutOffsetRange: () => ({ min: -10, max: 10 }) }));

const CENTERS: Vec3[] = [[1, 2, 3]];
const ONE_ZONE: CutZones = { total: 1, skipped: 0 };
/** Respuesta normal: recomienda 5 / 7 / 3 si se pide, y todo cabe. */
const answer = (input: CutConnectorCheckInput): CutConnectorCheck => ({
  suggestion: input.suggest ? { feasible: true, size: 5, depth: 7, count: 3, centers: CENTERS, zones: ONE_ZONE } : null,
  limits: { size: 9, depth: 12, count: 4 },
  fits: true,
  centers: CENTERS,
  zones: ONE_ZONE,
});
const open = () => render(<PlaneCutModal open onClose={() => undefined} />);
const execute = () => screen.getByRole('button', { name: new RegExp(t('es', 'dialog.cut.execute')) }) as HTMLButtonElement;
const field = (key: 'split.size.label' | 'dialog.cut.tolerance' | 'dialog.cut.connectorDepth') => screen.getByLabelText(`${t('es', key)} (mm)`) as HTMLInputElement;
const type = (input: HTMLInputElement, value: string) => {
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
};
const settle = (ms = 350) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
const calculating = () => screen.queryByText(t('es', 'dialog.cut.checking'));
const suggests = () => engineCheck.mock.calls.map(([input]) => input.suggest);
const original = useKuraStore.getState();

beforeEach(() => {
  engineCheck.mockReset();
  engineCheck.mockImplementation(async (input) => answer(input));
  setStoreEngineClient(stubEngineClient((_task, args, ctx) => engineCheck(args as CutConnectorCheckInput, ctx.onPartial)));
  useKuraStore.setState({ objects: [fakeBox('a', 'Cubo 1', 40)], selectedIds: ['a'], toasts: [], busyOperation: null } as never);
});
afterEach(() => {
  setStoreEngineClient(null);
  useKuraStore.setState({ repairObjectMesh: original.repairObjectMesh, planeCutObject: original.planeCutObject });
});

describe('PlaneCutModal: comprobación de conectores', () => {
  it('tras prellenar con la sugerencia hay una sola petición y los marcadores son los suyos', async () => {
    open();
    await waitFor(() => expect(execute().disabled).toBe(false));
    expect(field('split.size.label').value).toBe('10');
    await settle(500);
    expect(suggests()).toEqual([true]);
    expect(useKuraStore.getState().cutPreview.connectorCenters).toEqual(CENTERS);
  });

  it('cambiar un valor comprueba sin prellenar; volver al anterior también termina', async () => {
    open();
    await waitFor(() => expect(execute().disabled).toBe(false));
    type(field('dialog.cut.tolerance'), '0,3');
    await settle();
    expect(suggests()).toEqual([true, false]);
    expect(engineCheck.mock.calls[1][0].params).toEqual({ size: 5, depth: 7, tolerance: 0.3, count: 3 });
    // Ida y vuelta antes de que empiece la comprobación: no puede quedar esperando.
    type(field('dialog.cut.connectorDepth'), '9');
    type(field('dialog.cut.connectorDepth'), '7');
    await settle();
    expect(calculating()).toBeNull();
    expect(execute().disabled).toBe(false);
  });

  it('lo que se escribe mientras se buscan los recomendados no se pisa: quedan los máximos y se comprueba lo escrito', async () => {
    engineCheck.mockReturnValueOnce(new Promise(() => undefined));
    open();
    await waitFor(() => expect(engineCheck).toHaveBeenCalledTimes(1));
    type(field('split.size.label'), '6');
    await waitFor(() => expect(execute().disabled).toBe(false));
    expect(field('split.size.label').value).toBe('6');
    expect(suggests()).toEqual([true, true]);
    expect(engineCheck.mock.calls[1][0]).toMatchObject({ typed: ['size'], params: { size: 3 } });
    expect(screen.getByText(t('es', 'dialog.cut.maxDiameterFor', { max: '18' }))).toBeTruthy();
  });

  it('cada máximo vale mientras las otras medidas no cambien: los demás se ocultan hasta recalcularlos', async () => {
    open();
    await waitFor(() => expect(execute().disabled).toBe(false));
    const shownMax = () => ['size', 'depth', 'count'].filter((name) => document.getElementById(`cut-${name}-max`));
    expect(shownMax()).toEqual(['size', 'depth', 'count']);
    engineCheck.mockImplementation(async (input) => ({ ...answer(input), limits: { size: 9, depth: 8, count: 3 } }));
    type(field('split.size.label'), '16');
    // El máximo del diámetro no depende del diámetro; los otros dos sí.
    expect(shownMax()).toEqual(['size']);
    await waitFor(() => expect(document.getElementById('cut-depth-max')?.textContent).toBe(t('es', 'dialog.cut.maxFor', { max: '8' })));
    expect(document.getElementById('cut-count-max')?.textContent).toBe(t('es', 'dialog.cut.maxCountFor', { max: 3 }));
    // La comprobación recibe los máximos que ya se conocían y para qué medidas valen.
    expect(engineCheck.mock.calls.at(-1)![0].known).toEqual({ values: { size: 5, depth: 7, tolerance: 0.25, count: 3 }, limits: { size: 9, depth: 12, count: 4 } });
    // En otro plano no vale ninguno.
    act(() => emitCutPlaneDrag(3));
    expect(shownMax()).toEqual([]);
    await waitFor(() => expect(shownMax()).toHaveLength(3));
    expect(engineCheck.mock.calls.at(-1)![0].known).toBeUndefined();
  });

  it('un valor que cabe por sobre el máximo que se conocía no se muestra junto a ese máximo', async () => {
    open();
    await waitFor(() => expect(document.getElementById('cut-depth-max')).toBeTruthy());
    let finish!: () => void;
    // Una cavidad deja sitio más allá de lo que no cabía: 20 cabe aunque el máximo mostrado era 12.
    engineCheck.mockImplementation(async (input, onAnswer) => {
      await Promise.resolve();
      onAnswer?.({ ...answer(input), limits: null });
      return new Promise((resolve) => (finish = () => resolve({ ...answer(input), limits: { size: 9, depth: 20, count: 4 } })));
    });
    type(field('dialog.cut.connectorDepth'), '20');
    await waitFor(() => expect(finish).toBeTruthy());
    await waitFor(() => expect(execute().disabled).toBe(false));
    expect(document.getElementById('cut-depth-max')).toBeNull();
    act(() => finish());
    await waitFor(() => expect(document.getElementById('cut-depth-max')?.textContent).toBe(t('es', 'dialog.cut.maxFor', { max: '20' })));
  });

  it('se puede cortar apenas se sabe que caben: los máximos llegan después, y cortar no los espera', async () => {
    const pending: Array<() => void> = [];
    engineCheck.mockImplementation(async (input, onAnswer) => {
      await Promise.resolve();
      onAnswer?.({ ...answer(input), limits: null });
      return new Promise((resolve) => pending.push(() => resolve(answer(input))));
    });
    open();
    await waitFor(() => expect(execute().disabled).toBe(false));
    expect(field('split.size.label').value).toBe('10');
    expect(document.getElementById('cut-count-max')).toBeNull();
    act(() => pending[0]());
    await waitFor(() => expect(document.getElementById('cut-count-max')).toBeTruthy());
    type(field('split.size.label'), '8');
    await waitFor(() => expect(pending).toHaveLength(2));
    await waitFor(() => expect(execute().disabled).toBe(false));
    const cut = vi.fn(async () => []);
    act(() => useKuraStore.setState({ planeCutObject: cut } as never));
    fireEvent.click(execute());
    await waitFor(() => expect(cut).toHaveBeenCalled());
    expect(useKuraStore.getState().backgroundProgress).toBeNull();
    // No se cortó: los máximos que quedaron a medias se piden de nuevo, también si el corte falló en el motor.
    await waitFor(() => expect(pending).toHaveLength(3));
    await waitFor(() => expect(execute().disabled).toBe(false));
    cut.mockImplementationOnce(async () => {
      const error = new EngineError('CUT_CONNECTORS_OVERLAP');
      useKuraStore.setState({ lastOperationError: 'no se pudo', lastOperationEngineError: error });
      return [];
    });
    fireEvent.click(execute());
    await waitFor(() => expect(pending).toHaveLength(4));
    act(() => pending[3]());
    await waitFor(() => expect(document.getElementById('cut-count-max')).toBeTruthy());
  });

  it('cada medida se prellena por separado: la escrita queda y las demás reciben lo recomendado', async () => {
    engineCheck.mockReturnValueOnce(new Promise(() => undefined));
    open();
    await waitFor(() => expect(engineCheck).toHaveBeenCalledTimes(1));
    type(field('split.size.label'), '6');
    await waitFor(() => expect(execute().disabled).toBe(false));
    expect(field('split.size.label').value).toBe('6');
    expect(field('dialog.cut.connectorDepth').value).toBe('7');
    expect((screen.getByLabelText(t('es', 'dialog.cut.connectorCount')) as HTMLInputElement).value).toBe('3');
    // Lo comprobado ya es la mezcla: no hay otra petición.
    await settle(500);
    expect(suggests()).toEqual([true, true]);
  });

  it('una medida escrita se respeta aunque coincida con la que había', async () => {
    engineCheck.mockReturnValueOnce(new Promise(() => undefined));
    open();
    await waitFor(() => expect(engineCheck).toHaveBeenCalledTimes(1));
    type(field('split.size.label'), '6');
    type(field('split.size.label'), '8');
    await waitFor(() => expect(execute().disabled).toBe(false));
    expect(field('split.size.label').value).toBe('8');
    expect(field('dialog.cut.connectorDepth').value).toBe('7');
    expect(engineCheck.mock.calls.at(-1)![0]).toMatchObject({ typed: ['size'], params: { size: 4 } });
  });

  it('Escape deshace lo escrito y la medida vuelve a recibir la recomendada', async () => {
    let release: () => void = () => undefined;
    engineCheck.mockReturnValueOnce(new Promise(() => undefined));
    open();
    await waitFor(() => expect(engineCheck).toHaveBeenCalledTimes(1));
    const size = field('split.size.label');
    // Antes de que llegue la recomendación: se busca otra vez, sin contar esta medida.
    engineCheck.mockImplementationOnce((input) => new Promise((resolve) => { release = () => resolve(answer(input)); }));
    act(() => size.focus());
    fireEvent.change(size, { target: { value: '6' } });
    fireEvent.keyDown(size, { key: 'Escape' });
    await waitFor(() => expect(engineCheck).toHaveBeenCalledTimes(2));
    expect(engineCheck.mock.calls[1][0]).toMatchObject({ suggest: true, typed: [], params: { size: 4 } });
    await act(async () => release());
    await waitFor(() => expect(field('split.size.label').value).toBe('10'));
    // Con la recomendación ya puesta: vuelve a ella, sin otra búsqueda.
    act(() => size.focus());
    const searches = suggests().filter(Boolean).length;
    fireEvent.change(size, { target: { value: '6' } });
    fireEvent.keyDown(size, { key: 'Escape' });
    await waitFor(() => expect(field('split.size.label').value).toBe('10'));
    await settle(500);
    expect(suggests().filter(Boolean)).toHaveLength(searches);
    expect(execute().disabled).toBe(false);
  });

  it.each(['blur', 'Enter'])('Escape en una medida ya confirmada con %s conserva la anterior, que sigue siendo la elegida', async (confirm) => {
    engineCheck.mockReturnValueOnce(new Promise(() => undefined));
    open();
    await waitFor(() => expect(engineCheck).toHaveBeenCalledTimes(1));
    const size = field('split.size.label');
    act(() => size.focus());
    fireEvent.change(size, { target: { value: '6' } });
    if (confirm === 'Enter') fireEvent.keyDown(size, { key: 'Enter' });
    else {
      act(() => size.blur());
      act(() => size.focus());
    }
    fireEvent.change(size, { target: { value: '9' } });
    fireEvent.keyDown(size, { key: 'Escape' });
    await waitFor(() => expect(execute().disabled).toBe(false));
    expect(field('split.size.label').value).toBe('6');
    expect(engineCheck.mock.calls.at(-1)![0]).toMatchObject({ typed: ['size'], params: { size: 3 } });
  });

  it('un texto fuera de rango tampoco se pisa: queda marcado y bloquea el corte', async () => {
    engineCheck.mockReturnValueOnce(new Promise(() => undefined));
    open();
    await waitFor(() => expect(engineCheck).toHaveBeenCalledTimes(1));
    type(field('split.size.label'), '9999');
    await waitFor(() => expect(field('dialog.cut.connectorDepth').value).toBe('7'));
    expect(field('split.size.label').value).toBe('9999');
    expect(field('split.size.label').getAttribute('aria-invalid')).toBe('true');
    expect(execute().disabled).toBe(true);
  });

  it('el campo con el foco y sin escribir muestra lo recomendado, y salir de él no lo cambia', async () => {
    let release: () => void = () => undefined;
    engineCheck.mockImplementationOnce((input) => new Promise((resolve) => { release = () => resolve(answer(input)); }));
    open();
    await waitFor(() => expect(engineCheck).toHaveBeenCalledTimes(1));
    act(() => field('dialog.cut.connectorDepth').focus());
    await act(async () => release());
    await waitFor(() => expect(field('dialog.cut.connectorDepth').value).toBe('7'));
    act(() => field('dialog.cut.connectorDepth').blur());
    await settle(500);
    expect(field('dialog.cut.connectorDepth').value).toBe('7');
    expect(suggests()).toEqual([true]);
    expect(execute().disabled).toBe(false);
  });

  it('en otro lugar se recomienda todo de nuevo', async () => {
    open();
    await waitFor(() => expect(execute().disabled).toBe(false));
    type(field('split.size.label'), '6');
    await settle();
    act(() => emitCutPlaneDrag(3));
    await settle();
    expect(field('split.size.label').value).toBe('10');
    expect(engineCheck.mock.calls.at(-1)![0]).toMatchObject({ suggest: true, typed: [] });
  });

  it('renombrar la pieza no repite la comprobación; moverla sí', async () => {
    open();
    await waitFor(() => expect(execute().disabled).toBe(false));
    const patch = (extra: object) => act(() => useKuraStore.setState((s) => ({ objects: s.objects.map((o) => ({ ...o, ...extra })) })));
    patch({ name: 'Otro nombre' });
    await settle();
    expect(engineCheck).toHaveBeenCalledTimes(1);
    patch({ position: [5, 0, 0] });
    await settle();
    expect(suggests()).toEqual([true, true]);
  });

  it('malla rechazada: muestra el motivo y «Reparar malla», y al cambiar la malla se habilita solo', async () => {
    const broken = new EngineError('MESH_INVALID', { cause: 'NotManifold' });
    engineCheck.mockRejectedValue(broken);
    open();
    const reason = await screen.findByRole('alert');
    expect(reason.textContent).toBe(localizeEngineError('es', new EngineError('MESH_INVALID', { cause: 'NotManifold' })));
    expect(calculating()).toBeNull();
    expect(execute().disabled).toBe(true);
    expect(document.getElementById(execute().getAttribute('aria-describedby')!)).toBe(reason);
    expect(screen.queryByTestId('cut-check-again')).toBeNull();
    expect(useKuraStore.getState().toasts).toEqual([]);

    let finish: () => void = () => undefined;
    const repair = vi.fn(async () => {
      useKuraStore.setState({ busyOperation: 'repair' });
      await new Promise<void>((r) => (finish = r));
      engineCheck.mockImplementation(async (input) => answer(input));
      useKuraStore.setState((s) => ({ busyOperation: null, objects: s.objects.map((o) => ({ ...o, mesh: { ...o.mesh } })) }));
      return null;
    });
    useKuraStore.setState({ repairObjectMesh: repair } as never);
    fireEvent.click(await screen.findByTestId('cut-check-repair'));
    expect((await screen.findByTestId('cut-check-repairing')).textContent).toBe(t('es', 'simplify.error.repairing'));
    fireEvent.click(screen.getByTestId('cut-check-repair'));
    expect(repair).toHaveBeenCalledTimes(1);
    expect(repair).toHaveBeenCalledWith('a');
    await act(async () => finish());
    await waitFor(() => expect(execute().disabled).toBe(false));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(field('split.size.label').value).toBe('10');
  });

  it('si no se acepta la reparación, el panel vuelve al motivo con el botón disponible', async () => {
    engineCheck.mockRejectedValue(new EngineError('MESH_INVALID', { cause: 'NotManifold' }));
    let decide: () => void = () => undefined;
    useKuraStore.setState({ repairObjectMesh: () => new Promise((r) => (decide = () => r(null))) } as never);
    open();
    const button = await screen.findByTestId('cut-check-repair');
    fireEvent.click(button);
    // Mientras se pregunta no se dice que está reparando.
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(screen.queryByTestId('cut-check-repairing')).toBeNull();
    await act(async () => decide());
    expect(screen.getByTestId('cut-check-repair').getAttribute('aria-disabled')).toBeNull();
    expect(screen.getByRole('alert').textContent).toContain('Reparar malla');
    expect(engineCheck).toHaveBeenCalledTimes(1);
  });

  it('otro error: motivo sin Reparar y «Comprobar de nuevo», que vuelve a pedir los recomendados', async () => {
    engineCheck.mockRejectedValueOnce(new Error('se cayó'));
    open();
    const reason = await screen.findByRole('alert');
    expect(reason.textContent).toBe(t('es', 'dialog.cut.check.failed', { message: 'se cayó' }));
    expect(execute().disabled).toBe(true);
    expect(screen.queryByTestId('cut-check-repair')).toBeNull();
    expect(useKuraStore.getState().toasts).toEqual([]);
    fireEvent.click(screen.getByTestId('cut-check-again'));
    await waitFor(() => expect(execute().disabled).toBe(false));
    expect(suggests()).toEqual([true, true]);
    expect(field('split.size.label').value).toBe('10');
  });

  it('Cancelar deja el panel usable, lo dice y, al escribir después, recupera los máximos sin pisar lo escrito', async () => {
    engineCheck.mockReturnValueOnce(new Promise(() => undefined));
    open();
    await waitFor(() => expect(useKuraStore.getState().backgroundProgress?.name).toBe('connector_check'));
    act(() => void useKuraStore.getState().cancelBusyOperation());
    expect((await screen.findByTestId('cut-check-cancelled')).textContent).toBe(t('es', 'dialog.cut.check.cancelled'));
    expect(calculating()).toBeNull();
    expect(execute().disabled).toBe(false);
    expect(screen.getByTestId('cut-check-again')).toBeTruthy();
    type(field('split.size.label'), '6');
    // La misma comprobación recupera los máximos y mira lo escrito.
    await waitFor(() => expect(suggests()).toEqual([true, true]));
    await waitFor(() => expect(execute().disabled).toBe(false));
    expect(engineCheck.mock.calls[1][0]).toMatchObject({ typed: ['size'], params: { size: 3 } });
    expect(field('split.size.label').value).toBe('6');
    expect(screen.getByText(t('es', 'dialog.cut.maxDiameterFor', { max: '18' }))).toBeTruthy();
    expect(screen.queryByTestId('cut-check-cancelled')).toBeNull();
  });

  it('tras Cancelar, «Comprobar de nuevo» repite la búsqueda de recomendados', async () => {
    engineCheck.mockReturnValueOnce(new Promise(() => undefined));
    open();
    await waitFor(() => expect(useKuraStore.getState().backgroundProgress?.name).toBe('connector_check'));
    act(() => void useKuraStore.getState().cancelBusyOperation());
    fireEvent.click(await screen.findByTestId('cut-check-again'));
    await waitFor(() => expect(field('split.size.label').value).toBe('10'));
    expect(suggests()).toEqual([true, true]);
  });

  it('mover el plano con respuestas en desorden: queda solo la última', async () => {
    const pending: Array<{ offset: number; resolve: (c: CutConnectorCheck | null) => void }> = [];
    engineCheck.mockImplementation((input) => new Promise((resolve) => pending.push({ offset: input.offset, resolve })));
    open();
    await waitFor(() => expect(pending).toHaveLength(1));
    act(() => emitCutPlaneDrag(3));
    await waitFor(() => expect(pending).toHaveLength(2));
    act(() => emitCutPlaneDrag(6));
    await waitFor(() => expect(pending).toHaveLength(3));
    expect(pending.map((p) => p.offset)).toEqual([0, 3, 6]);
    const sized = (size: number): CutConnectorCheck => ({ suggestion: { feasible: true, size, depth: 4, count: 1, centers: CENTERS, zones: ONE_ZONE }, limits: { size: 9, depth: 9, count: 2 }, fits: true, centers: CENTERS, zones: ONE_ZONE });
    await act(async () => pending[2].resolve(sized(3)));
    await act(async () => pending[0].resolve(null));
    await act(async () => pending[1].resolve(sized(8)));
    await settle();
    expect(field('split.size.label').value).toBe('6');
    expect(execute().disabled).toBe(false);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(pending).toHaveLength(3);
  });

  it('las zonas donde no cabe un conector se dicen antes de cortar; sin ninguna no aparece nada', async () => {
    engineCheck.mockImplementation(async (input) => ({ ...answer(input), zones: { total: 9, skipped: input.offset === 0 ? 8 : 0 } }));
    open();
    await waitFor(() => expect(screen.getByTestId('cut-check-zones').textContent).toBe('En 8 de 9 zonas de este corte no cabe un conector: quedarán lisas, para pegar.'));
    expect(execute().disabled).toBe(false);
    act(() => emitCutPlaneDrag(3));
    await waitFor(() => expect(engineCheck).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(execute().disabled).toBe(false));
    expect(screen.queryByTestId('cut-check-zones')).toBeNull();
  });

  it('las zonas que quedan lisas por cantidad se dicen aparte de las que no admiten conector, con la salida', async () => {
    let zones: CutZones = { total: 3, skipped: 0, unfilled: 1 };
    engineCheck.mockImplementation(async (input) => ({ ...answer(input), zones }));
    open();
    const unfilled = await screen.findByTestId('cut-check-zones-unfilled');
    // La cantidad que nombra es la que quedó en el campo (la recomendada).
    expect(unfilled.textContent).toBe('En 1 de 3 zonas de este corte cabe un conector, pero no alcanza la cantidad pedida (3): quedará lisa, para pegar. Sube la cantidad para cubrir más zonas.');
    expect(screen.queryByTestId('cut-check-zones')).toBeNull();
    expect(execute().disabled).toBe(false);
    zones = { total: 12, skipped: 2, unfilled: 2 };
    type(screen.getByLabelText(t('es', 'dialog.cut.connectorCount')) as HTMLInputElement, '8');
    // Con el máximo ya puesto no se propone subir.
    await waitFor(() => expect(screen.getByTestId('cut-check-zones-unfilled').textContent).toBe('En 2 de 12 zonas de este corte cabe un conector, pero no alcanza la cantidad pedida (8): quedarán lisas, para pegar.'));
    expect(screen.getByTestId('cut-check-zones').textContent).toContain('En 2 de 12 zonas de este corte no cabe un conector');
  });

  it('deshacer la reparación vuelve a mostrar el motivo con «Reparar malla» y rehacerla lo quita', async () => {
    const broken = useKuraStore.getState().objects;
    const fixed = broken.map((o) => ({ ...o, mesh: { ...o.mesh } }));
    engineCheck.mockImplementation(async (input) => {
      if (input.piece.mesh === broken[0].mesh) throw new EngineError('MESH_INVALID', { cause: 'NotManifold' });
      return answer(input);
    });
    open();
    await screen.findByTestId('cut-check-repair');
    act(() => useKuraStore.setState({ objects: fixed }));
    await waitFor(() => expect(execute().disabled).toBe(false));
    expect(screen.queryByTestId('cut-check-repair')).toBeNull();
    act(() => useKuraStore.setState({ objects: broken }));
    await screen.findByTestId('cut-check-repair');
    expect(screen.getByTestId('cut-check-reason').textContent).toContain('Reparar malla');
    act(() => useKuraStore.setState({ objects: fixed }));
    await waitFor(() => expect(screen.queryByTestId('cut-check-repair')).toBeNull());
  });

  it('la cantidad admite hasta 8, el tope del motor y del máximo que se anuncia', async () => {
    engineCheck.mockImplementation(async (input) => ({ ...answer(input), limits: { size: 9, depth: 12, count: 8 } }));
    const cut = vi.fn().mockResolvedValue([]);
    const before = useKuraStore.getState().planeCutObject;
    useKuraStore.setState({ planeCutObject: cut } as never);
    try {
      open();
      await waitFor(() => expect(screen.getByText(t('es', 'dialog.cut.maxCountFor', { max: 8 }))).toBeTruthy());
      const count = screen.getByLabelText(t('es', 'dialog.cut.connectorCount')) as HTMLInputElement;
      type(count, '9');
      expect(count.getAttribute('aria-invalid')).toBe('true');
      expect(execute().disabled).toBe(true);
      type(count, '8');
      expect(count.getAttribute('aria-invalid')).not.toBe('true');
      await waitFor(() => expect(execute().disabled).toBe(false));
      expect(engineCheck.mock.calls.at(-1)![0].params.count).toBe(8);
      fireEvent.click(execute());
      await waitFor(() => expect(cut).toHaveBeenCalled());
      expect(cut.mock.calls[0][1]).toMatchObject({ connectorCount: 8 });
    } finally {
      useKuraStore.setState({ planeCutObject: before });
    }
  });

  it('un corte que falló por malla abierta deja su aviso; al repararla (malla nueva) desaparece y al deshacer vuelve', async () => {
    const message = 'usa «Reparar malla»';
    const before = useKuraStore.getState().planeCutObject;
    useKuraStore.setState({ planeCutObject: vi.fn(async () => {
      useKuraStore.setState({ lastOperationError: message });
      return [];
    }) } as never);
    try {
      open();
      await waitFor(() => expect(execute().disabled).toBe(false));
      fireEvent.click(execute());
      await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(message));
      // Renombrar o pintar no cambia la malla: el aviso sigue.
      act(() => useKuraStore.setState((s) => ({ objects: s.objects.map((o) => ({ ...o, name: 'Otro' })) })));
      expect(screen.getByRole('alert').textContent).toBe(message);
      const broken = useKuraStore.getState().objects;
      act(() => useKuraStore.setState((s) => ({ objects: s.objects.map((o) => ({ ...o, mesh: { ...o.mesh } })) })));
      expect(screen.queryByText(message)).toBeNull();
      act(() => useKuraStore.setState({ objects: broken }));
      expect(screen.getByText(message)).toBeTruthy();
    } finally {
      useKuraStore.setState({ planeCutObject: before, lastOperationError: null });
    }
  });

  it('cerrar el panel abandona la comprobación; reabrirlo vuelve a prellenar', async () => {
    engineCheck.mockReturnValueOnce(new Promise(() => undefined));
    const { rerender } = open();
    await waitFor(() => expect(useKuraStore.getState().backgroundProgress).not.toBeNull());
    rerender(<PlaneCutModal open={false} onClose={() => undefined} />);
    await waitFor(() => expect(useKuraStore.getState().backgroundProgress).toBeNull());
    expect(useKuraStore.getState().cutPreview.connectorCenters).toEqual([]);
    rerender(<PlaneCutModal open onClose={() => undefined} />);
    await waitFor(() => expect(execute().disabled).toBe(false));
    expect(suggests()).toEqual([true, true]);
  });

  describe('«Sin conector» y malla abierta', () => {
    const OPEN_MESH = new EngineError('MESH_INVALID', { cause: 'NotManifold' });
    const REASON = localizeEngineError('es', new EngineError('MESH_INVALID', { cause: 'NotManifold' }));
    const withoutConnector = () => fireEvent.change(screen.getByLabelText(t('es', 'dialog.cut.connectorType')), { target: { value: 'none' } });
    /** Reparación que falla dejando la malla como estaba, como la del store. */
    const failingRepair = vi.fn(async () => {
      noteRepairFailure(useKuraStore.getState().objects[0].mesh, new EngineError('MESH_REPAIR_EMPTY'));
      useKuraStore.setState({ busyOperation: null });
      return null;
    });
    beforeEach(() => {
      failingRepair.mockClear();
      useKuraStore.setState({
        repairObjectMesh: failingRepair,
        planeCutObject: async () => {
          useKuraStore.setState({ lastOperationError: REASON, lastOperationEngineError: OPEN_MESH });
          return [];
        },
      } as never);
    });
    afterEach(() => useKuraStore.setState({ planeCutObject: original.planeCutObject, lastOperationError: null, lastOperationEngineError: null }));

    it('el corte que falla deja «Reparar malla» junto al motivo, y al cambiar la malla se van los dos', async () => {
      const broken = useKuraStore.getState().objects;
      const repair = vi.fn(async () => {
        useKuraStore.setState((s) => ({ objects: s.objects.map((o) => ({ ...o, mesh: { ...o.mesh } })) }));
        return null;
      });
      useKuraStore.setState({ repairObjectMesh: repair } as never);
      open();
      withoutConnector();
      expect(screen.queryByTestId('cut-check-repair')).toBeNull();
      fireEvent.click(execute());
      const button = await screen.findByTestId('cut-check-repair');
      expect(screen.getAllByRole('alert').map((x) => x.textContent)).toEqual([REASON]);
      expect(execute().disabled).toBe(true);
      await act(async () => void fireEvent.click(button));
      expect(repair).toHaveBeenCalledWith('a');
      expect(screen.queryByTestId('cut-check-repair')).toBeNull();
      expect(screen.queryByRole('alert')).toBeNull();
      expect(execute().disabled).toBe(false);
      act(() => useKuraStore.setState({ objects: broken }));
      expect(screen.getByTestId('cut-check-repair')).toBeTruthy();
      expect(screen.getByRole('alert').textContent).toBe(REASON);
    });

    it('si una comprobación ya la vio abierta, el motivo y el botón siguen al pasar a «Sin conector»', async () => {
      engineCheck.mockRejectedValue(new EngineError('MESH_INVALID', { cause: 'NotManifold' }));
      open();
      await screen.findByTestId('cut-check-repair');
      withoutConnector();
      expect(screen.getByTestId('cut-check-reason').textContent).toContain('Reparar malla');
      expect(screen.getByTestId('cut-check-repair')).toBeTruthy();
      expect(execute().disabled).toBe(true);
    });

    it.each(['con conector', 'sin conector'])('Reparar no pudo cerrarla (%s): lo dice con la salida y no lo ofrece otra vez', async (mode) => {
      if (mode === 'con conector') engineCheck.mockRejectedValue(new EngineError('MESH_INVALID', { cause: 'NotManifold' }));
      open();
      if (mode === 'sin conector') {
        withoutConnector();
        fireEvent.click(execute());
      }
      const button = await screen.findByTestId('cut-check-repair');
      await act(async () => void fireEvent.click(button));
      expect(failingRepair).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(screen.queryByTestId('cut-check-repair')).toBeNull());
      expect(screen.getAllByRole('alert').map((x) => x.textContent)).toEqual([t('es', 'dialog.cut.check.repairFailed')]);
      expect(execute().disabled).toBe(true);
    });
  });

  it('con «Sin conector» no se comprueba nada', async () => {
    open();
    fireEvent.change(screen.getByLabelText(t('es', 'dialog.cut.connectorType')), { target: { value: 'none' } });
    await settle();
    expect(engineCheck).not.toHaveBeenCalled();
    expect(execute().disabled).toBe(false);
  });
});
