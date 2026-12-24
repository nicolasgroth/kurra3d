/**
 * @file src/components/modules/detail/__tests__/detailPanel.test.tsx
 * @description Panel básico de «Detallar» (lote 2, criterios 1 a 6): el texto fijo siempre visible en los 6 idiomas;
 * «Calcular» corre `detail_mesh` con `dryRun` y muestra el informe sin tocar la escena; «Aplicar» lo corre sin `dryRun`;
 * los avisos (sin cambio, tope, región protegida, volumen, desvío, topología) salen en texto; una malla abierta se dice
 * con «Reparar malla»; un campo fuera de rango no corre nada y lo dice en texto; el menú «Acciones» y la paleta ofrecen
 * «Detallar» solo con el módulo encendido.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DetailMeshResponse } from '../../../../core/bus/detailSchema';
import { OPERATION_DEFAULTS, OPERATION_RANGES } from '../../../../engine/operationLimits';
import { parametricOrigin } from '../../../../core/scene/parametric';
import { t } from '../../../../i18n';
import { registerDecisionHost, settleDecision, useDecisionStore } from '../../../../utils/confirmDialog';
import { setModuleEnabled } from '../../../../store/modules/moduleActions';
import { reloadModulePreferences } from '../../../../store/modules/moduleStore';
import { STORAGE_MODULES_KEY } from '../../../../store/preferencesStorage';
import { useKuraStore } from '../../../../store/useKuraStore';
import { fakeBox } from '../../../../test/fakeObjects';
import type { LanguageCode, SceneObject } from '../../../../types/kura';
import { actionPaletteItems } from '../../../actionPaletteItems';
import { ActionGroupMenus } from '../../../shell/ActionGroupMenus';
import { MenuSurface } from '../../../viewport/contextMenu/MenuKit';
import { DetailPanel } from '../DetailPanel';

const LANGS: LanguageCode[] = ['es', 'en', 'de', 'fr', 'hi', 'zh'];

function response(over: Partial<DetailMeshResponse> = {}): DetailMeshResponse {
  return {
    objectId: 'a', dryRun: true, applied: true, trianglesBefore: 528, trianglesAfter: 5424,
    toleranceRequestedMm: 0.02, toleranceAchievedMm: 0.02, maxDeviationMm: 0.0123,
    volumeBeforeMm3: 30000, volumeAfterMm3: 31000, volumeChangePct: 3.3,
    sizeBeforeMm: [40, 40, 40], sizeAfterMm: [40, 40, 40], sizeChangeMm: [0, 0, 0],
    protectedEdges: 12, regionProtectedEdges: 0, protectedRegions: 0, protectedTriangles: 0,
    guardRounds: [], warnings: [], notice: '', ...over,
  } as DetailMeshResponse;
}

let run: ReturnType<typeof vi.fn>;
let repair: ReturnType<typeof vi.fn>;

function seed(extra: Record<string, unknown> = {}) {
  run = vi.fn(async (req: { params: { dryRun?: boolean } }) => ({ id: 'x', ok: true, result: response({ dryRun: Boolean(req.params.dryRun) }) }));
  repair = vi.fn(async () => null);
  useKuraStore.setState({
    language: 'es', objects: [fakeBox('a', 'A')], selectedIds: ['a'], groups: [], activeAction: null, busyOperation: null,
    commandPaletteOpen: false, executeCommand: run, repairObjectMesh: repair, ...extra,
  } as never);
}
const primary = () => useKuraStore.getState().objects[0];
const show = () => render(<DetailPanel primary={primary()} ui={{} as never} />);
const click = async (testId: string) => { await act(async () => { fireEvent.click(screen.getByTestId(testId)); }); };

beforeEach(() => {
  localStorage.removeItem(STORAGE_MODULES_KEY);
  reloadModulePreferences();
  seed();
});
afterEach(() => {
  cleanup();
  localStorage.removeItem(STORAGE_MODULES_KEY);
  reloadModulePreferences();
});

describe('texto fijo', () => {
  it.each(LANGS)('siempre visible en %s', (lang) => {
    seed({ language: lang });
    show();
    expect(screen.getByTestId('detail-notice').textContent).toContain(t(lang, 'detail.notice'));
  });
});

describe('parámetros de la pieza', () => {
  it('Aplicar avisa antes de perderlos y cancelar no manda el comando; Calcular no pregunta', async () => {
    const unregister = registerDecisionHost();
    try {
      const obj = fakeBox('a', 'A');
      seed({ objects: [{ ...obj, primitiveType: 'box', parametric: parametricOrigin('primitive', obj.mesh) }], askBeforeParamsLoss: true });
      show();
      await click('detail-calculate');
      expect(useDecisionStore.getState().request).toBeNull();
      expect(run).toHaveBeenCalledTimes(1);
      await click('detail-apply');
      expect(useDecisionStore.getState().request?.title).toBe('Detallar quita los parámetros');
      await act(async () => settleDecision('cancel'));
      expect(run).toHaveBeenCalledTimes(1);
      await click('detail-apply');
      await act(async () => settleDecision('go'));
      expect(run).toHaveBeenCalledTimes(2);
    } finally {
      unregister();
    }
  });
});

describe('campos', () => {
  it('traen los valores por defecto y su rango sin copiar números', () => {
    show();
    const d = OPERATION_DEFAULTS.detail;
    expect((screen.getByLabelText(t('es', 'detail.ui.tolerance')) as HTMLInputElement).value).toContain(String(d.toleranceMm).replace('.', ','));
    expect((screen.getByLabelText(t('es', 'detail.ui.sharpAngle')) as HTMLInputElement).value).toContain(String(d.sharpAngleDeg));
    expect((screen.getByLabelText(t('es', 'detail.ui.maxTriangles')) as HTMLInputElement).value).toContain(String(d.maxTriangles).slice(0, 3));
  });
});

describe('Calcular y Aplicar', () => {
  it('Calcular corre detail_mesh con dryRun y muestra el informe completo', async () => {
    show();
    await click('detail-calculate');
    expect(run).toHaveBeenCalledTimes(1);
    const req = run.mock.calls[0][0];
    expect(req.command).toBe('detail_mesh');
    expect(req.params).toMatchObject({ objectId: 'a', dryRun: true, toleranceMm: OPERATION_DEFAULTS.detail.toleranceMm, sharpAngleDeg: OPERATION_DEFAULTS.detail.sharpAngleDeg, maxTriangles: OPERATION_DEFAULTS.detail.maxTriangles });
    expect(screen.getByTestId('detail-report-preview').textContent).toBe(t('es', 'detail.ui.report.preview'));
    expect(screen.getByTestId('detail-report-triangles').textContent).toContain('528');
    expect(screen.getByTestId('detail-report-triangles').textContent).toContain('5424');
    expect(screen.getByTestId('detail-report-deviation').textContent).toContain('0,012');
    expect(screen.getByTestId('detail-report-volume').textContent).toContain('3,3');
    expect(screen.getByTestId('detail-report-size').textContent).toContain('40 × 40 × 40');
    expect(screen.getByTestId('detail-report-edges').textContent).toContain('12');
    expect(screen.getByTestId('detail-report-regions')).toBeTruthy();
    // La escena no cambia: el objeto es el mismo.
    expect(useKuraStore.getState().objects[0].stats.triangles).toBe(12);
  });

  it('Aplicar corre detail_mesh sin dryRun y lo dice', async () => {
    show();
    await click('detail-apply');
    expect(run.mock.calls[0][0].params.dryRun).toBeUndefined();
    expect(screen.getByTestId('detail-report-status').textContent).toBe(t('es', 'detail.ui.report.applied'));
  });

  it('un informe calculado se retira al cambiar un valor', async () => {
    show();
    await click('detail-calculate');
    expect(screen.queryByTestId('detail-report')).not.toBeNull();
    const field = screen.getByLabelText(t('es', 'detail.ui.sharpAngle'));
    fireEvent.change(field, { target: { value: '30' } });
    fireEvent.blur(field);
    await waitFor(() => expect(screen.queryByTestId('detail-report')).toBeNull());
  });
});

describe('avisos en texto', () => {
  const cases: Array<[string, Record<string, number>]> = [
    ['DETAIL_NO_CHANGE', { triangles: 12 }],
    ['DETAIL_BUDGET_REACHED', { maxTriangles: 1000, achievedToleranceMm: 0.3 }],
    ['DETAIL_REGION_PROTECTED', { regions: 2, triangles: 40 }],
    ['DETAIL_VOLUME_CHANGED', { pct: 9 }],
    ['DETAIL_OVERSHOOT', { rounds: 2, deviationMm: 1.2 }],
    ['DETAIL_TOPOLOGY_CHANGED', { bodiesBefore: 1, bodiesAfter: 2, holesBefore: 0, holesAfter: 0 }],
  ];
  it.each(cases)('%s sale como texto con su mensaje', async (code, params) => {
    run.mockResolvedValueOnce({ id: 'x', ok: true, result: response({ applied: code === 'DETAIL_VOLUME_CHANGED', warnings: [{ code, params, message: '' }] }) });
    show();
    await click('detail-calculate');
    const li = screen.getByTestId(`detail-warning-${code}`);
    expect(li.textContent).toBe(t('es', `engineWarning.${code}` as 'engineWarning.DETAIL_NO_CHANGE', params));
    expect(li.textContent!.length).toBeGreaterThan(20);
  });

  it('sin cambio, el estado dice que no se aplicó nada', async () => {
    run.mockResolvedValueOnce({ id: 'x', ok: true, result: response({ dryRun: false, applied: false, warnings: [{ code: 'DETAIL_NO_CHANGE', params: { triangles: 12 }, message: '' }] }) });
    show();
    await click('detail-apply');
    expect(screen.getByTestId('detail-report-status').textContent).toBe(t('es', 'detail.ui.report.notApplied'));
  });
});

describe('malla abierta y campos fuera de rango', () => {
  it('MESH_INVALID del motor: lo dice y «Reparar malla» repara el objeto', async () => {
    run.mockResolvedValueOnce({ id: 'x', ok: false, error: 'malla abierta', errorCode: 'MESH_INVALID' });
    show();
    expect(screen.queryByTestId('detail-open-mesh')).toBeNull();
    await click('detail-calculate');
    expect(screen.getByTestId('detail-open-mesh').textContent).toContain(t('es', 'detail.ui.meshOpen'));
    await click('detail-repair');
    expect(repair).toHaveBeenCalledWith('a');
  });

  it('si la reparación no se acepta, el motivo y su botón siguen; si no había nada que reparar, se van', async () => {
    run.mockResolvedValueOnce({ id: 'x', ok: false, error: 'malla abierta', errorCode: 'MESH_INVALID' });
    show();
    await click('detail-calculate');
    await click('detail-repair');
    expect(screen.getByTestId('detail-repair')).toBeTruthy();
    repair.mockResolvedValueOnce({ changed: false });
    await click('detail-repair');
    expect(screen.queryByTestId('detail-open-mesh')).toBeNull();
  });

  it('el rechazo del motor es de esa malla: se va al repararla y vuelve al deshacer', async () => {
    run.mockResolvedValueOnce({ id: 'x', ok: false, error: 'malla abierta', errorCode: 'MESH_INVALID' });
    const { rerender } = show();
    const put = (objects: SceneObject[]) => {
      act(() => useKuraStore.setState({ objects }));
      rerender(<DetailPanel primary={primary()} ui={{} as never} />);
    };
    await click('detail-calculate');
    const broken = useKuraStore.getState().objects;
    const fixed = broken.map((o) => ({ ...o, mesh: { ...o.mesh } }));
    put(fixed);
    expect(screen.queryByTestId('detail-open-mesh')).toBeNull();
    put(broken);
    expect(screen.getByTestId('detail-repair')).toBeTruthy();
    put(fixed);
    expect(screen.queryByTestId('detail-open-mesh')).toBeNull();
  });

  it('una malla que ya se sabe abierta lo dice al abrir el panel', () => {
    const open = { ...fakeBox('a', 'A'), stats: { ...fakeBox('a', 'A').stats, isManifold: false } };
    seed({ objects: [open] });
    show();
    expect(screen.getByTestId('detail-open-mesh')).toBeTruthy();
    expect(screen.getByRole('button', { name: t('es', 'simplify.error.repair') })).toBeTruthy();
  });

  it('un fallo distinto se dice con su mensaje', async () => {
    run.mockResolvedValueOnce({ id: 'x', ok: false, error: 'sin memoria', errorCode: 'ENGINE_OUT_OF_MEMORY' });
    show();
    await click('detail-apply');
    expect(screen.getByTestId('detail-failure').textContent).toBe(t('es', 'detail.ui.failed', { message: 'sin memoria' }));
  });

  it('un campo fuera de rango no corre nada y lo dice en texto', async () => {
    show();
    const field = screen.getByLabelText(t('es', 'detail.ui.sharpAngle'));
    fireEvent.change(field, { target: { value: String(OPERATION_RANGES.detail.sharpAngleDeg.max + 50) } });
    fireEvent.blur(field);
    await waitFor(() => expect(screen.getByTestId('detail-invalid').textContent).toContain(t('es', 'detail.ui.invalid')));
    expect((screen.getByTestId('detail-apply') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId('detail-calculate') as HTMLButtonElement).disabled).toBe(true);
    await click('detail-apply');
    expect(run).not.toHaveBeenCalled();
  });
});

describe('menú «Acciones» y paleta (criterio 1)', () => {
  const NAME = () => t('es', 'modules.detail.name');
  const meshItems = () => {
    render(
      <MenuSurface x={10} y={10} label="Acciones">
        <ActionGroupMenus pick={(fn) => fn} />
      </MenuSurface>,
    );
    fireEvent.click(screen.getByRole('menuitem', { name: t('es', 'rediseno.actions.group.mesh') }));
    return screen.getAllByRole('menuitem').map((el) => el.textContent ?? '');
  };

  it('encendido: en «Malla» tras «Simplificar», con su tooltip y la paleta lo encuentra', () => {
    setModuleEnabled('kura.detail', true);
    const names = meshItems();
    const at = names.findIndex((n) => n.includes(NAME()));
    expect(at).toBeGreaterThan(0);
    expect(names[at - 1]).toContain(t('es', 'rediseno.action.simplify'));
    expect(actionPaletteItems('es', useKuraStore.getState(), []).some((i) => i.id === 'action-detail')).toBe(true);
  });

  it('apagado (lo normal): no está en el menú ni en la paleta', () => {
    setModuleEnabled('kura.detail', false);
    expect(meshItems().some((n) => n.includes(NAME()))).toBe(false);
    expect(actionPaletteItems('es', useKuraStore.getState(), []).some((i) => i.id === 'action-detail')).toBe(false);
  });
});
