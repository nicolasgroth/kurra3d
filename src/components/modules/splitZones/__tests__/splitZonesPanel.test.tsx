/**
 * @file src/components/modules/splitZones/__tests__/splitZonesPanel.test.tsx
 * @description Panel básico de «Por zonas» (lote 4 de Dividir por zonas) dentro de «Dividir para imprimir», con el bus
 * simulado: con el módulo encendido «Cómo cortar» ofrece «Por zonas» y la elegida cambia los controles de la rejilla por
 * el editor de zonas; «Detectar» lista las zonas (color, nombre, tamaño, «Cabe» / «No cabe») y las fronteras con su
 * estado en texto; «Unir» deja una zona menos y «Deshacer edición» vuelve a la receta anterior; «Volver a dividir» y
 * «Corte propio» mandan su edición; «Cortar por zonas» manda `split_by_zones` con la receta, la cama y las uniones del
 * panel y muestra el fallo del motor; la capa de colores del visor solo está montada con el panel abierto, la forma
 * elegida y un resultado del objeto.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DetectZonesReport } from '../../../../core/bus/splitZonesSchema';
import { zonesMeshFingerprint } from '../../../../engine/zones/zoneFingerprint';
import { t } from '../../../../i18n';
import { setRequestedModule } from '../../../../store/modules/moduleStore';
import { resetZonesPanel, useSplitZonesPanel } from '../../../../store/modules/splitZones/splitZonesPanel';
import { rememberRequestLabels, resetSplitZonesSession, useSplitZonesSession } from '../../../../store/modules/splitZones/splitZonesSession';
import { useKuraStore } from '../../../../store/useKuraStore';
import { fakeBox } from '../../../../test/fakeObjects';
import { SplitForBedPanel } from '../../../split/SplitForBedPanel';
import { ModuleViewportLayers } from '../../ModuleViewportLayers';

type Zone = DetectZonesReport['zones'][number];
const zone = (id: string, fits: boolean | null, color: string, name: string | null = null): Zone => ({
  id, name, color, areaMm2: 100, areaPct: 33.3, triangles: 10, sizeMm: [20, 30, 40], pieceSizeMm: [40, 30, 20],
  fits, status: fits === false ? 'too-big' : 'ok',
});
const boundary = (a: string, b: string, status: 'ok' | 'dirty'): DetectZonesReport['boundaries'][number] => ({
  zones: [a, b], piece: a, plane: { normal: [0, 0, 1], offsetMm: 0 }, planeSource: 'refined', cutStep: 1, rmsMm: 0, maxMm: 0,
  loopSizeMm: 10, rmsRel: 0, maxRel: 0, flat: true, loops: 1, purity: status === 'ok' ? 0.98 : 0.7, completeness: 0.95, pieceVolumeMm3: 1000, status,
});
const report = (zones: Zone[], boundaries: DetectZonesReport['boundaries'], extra: Partial<DetectZonesReport> = {}): DetectZonesReport => ({
  objectId: 'a', method: 'branches', sensitivity: 0.1, meshFingerprint: 'fp', zones, boundaries, warnings: [], canCut: true, cutBlockers: [],
  mesh: { triangles: 0, shells: 1, openEdges: 0 } as never, ...extra,
});

const THREE_ZONES = report(
  [zone('z1', true, '#ef4444', 'Núcleo'), zone('z2', false, '#22c55e'), zone('z3', true, '#3b82f6')],
  [boundary('z1', 'z2', 'ok'), boundary('z1', 'z3', 'dirty')],
);
const TWO_ZONES = report([zone('z1', true, '#ef4444', 'Núcleo'), zone('z3', true, '#3b82f6')], [boundary('z1', 'z3', 'ok')]);

/** Huella real de la malla del objeto de prueba (la que el bus simulado pone en el informe). */
const MESH_FP = zonesMeshFingerprint(fakeBox('a', 'Muñeco', 40).mesh);

let calls: Array<{ command: string; params: Record<string, unknown> }>;
let detected: Array<Record<string, unknown>>;
/** Responde como el bus: guarda el resultado en la sesión y devuelve el informe que toque según las ediciones. */
const bus = vi.fn(async (req: { id: string; command: string; params: Record<string, unknown> }) => {
  calls.push({ command: req.command, params: req.params });
  if (req.command === 'detect_zones') {
    const edits = (req.params.edits as unknown[] | undefined) ?? [];
    // La huella real de la malla del objeto: la capa de colores solo pinta etiquetas de la malla que se dibuja.
    const rep = { ...(edits.length > 0 ? TWO_ZONES : THREE_ZONES), meshFingerprint: zonesMeshFingerprint(useKuraStore.getState().objects[0].mesh) };
    detected.push(req.params);
    useSplitZonesSession.setState({
      result: { objectId: 'a', meshFingerprint: 'fp', recipe: { method: 'branches', sensitivity: 0.1, edits: [] }, labels: new Int32Array(0), report: rep },
    });
    rememberRequestLabels((req as { id: string }).id, new Int32Array(0));
    return { id: 'x', ok: true, result: rep };
  }
  return { id: 'x', ok: true, result: { dryRun: false, plan: THREE_ZONES, parts: [{ id: 'p1' }, { id: 'p2' }] } };
});

const labelOf = (key: string, params?: Record<string, string | number>) => t('es', key as never, params);
const detect = async () => {
  fireEvent.click(screen.getByRole('button', { name: labelOf('zones.panel.detect') }));
  await screen.findByTestId('zones-summary');
};
const pickZones = () => fireEvent.change(screen.getByLabelText(t('es', 'split.strategy')), { target: { value: 'zones' } });
const mark = (name: string) => fireEvent.click(screen.getByLabelText(labelOf('zones.list.mark', { name })));
const rows = () => document.querySelectorAll('.kura-zones-row');

beforeEach(() => {
  calls = [];
  detected = [];
  bus.mockClear();
  act(() => {
    setRequestedModule('kura.split-zones', true);
    resetZonesPanel();
    useKuraStore.setState({
      language: 'es', objects: [fakeBox('a', 'Muñeco', 40)], selectedIds: ['a'], busyOperation: null,
      customBedDimensions: { width: 256, depth: 256, height: 256 }, requestSplitPlan: vi.fn(), executeCommand: bus,
    } as never);
  });
});

afterEach(() => {
  cleanup();
  act(() => {
    resetZonesPanel();
    resetSplitZonesSession();
    setRequestedModule('kura.split-zones', false);
  });
});

describe('panel de «Por zonas»', () => {
  it('con el módulo apagado «Cómo cortar» no ofrece «Por zonas»', () => {
    act(() => setRequestedModule('kura.split-zones', false));
    render(<SplitForBedPanel open onClose={() => undefined} />);
    expect(screen.queryByRole('option', { name: t('es', 'split.strategy.zones') })).toBeNull();
  });

  it('encendido, «Por zonas» cambia los controles de la rejilla por el editor y no pide el plan de la rejilla', () => {
    const request = useKuraStore.getState().requestSplitPlan as ReturnType<typeof vi.fn>;
    render(<SplitForBedPanel open onClose={() => undefined} />);
    expect(screen.getByRole('option', { name: t('es', 'split.strategy.zones') })).toBeTruthy();
    expect(screen.getByText(t('es', 'split.axes'))).toBeTruthy();
    request.mockClear();
    pickZones();
    expect(screen.getByTestId('zones-editor')).toBeTruthy();
    expect(screen.queryByText(t('es', 'split.axes'))).toBeNull();
    expect(request).not.toHaveBeenCalled();
    // Cama y uniones comunes siguen, y «Cortar por zonas» espera a detectar con su motivo visible.
    expect(screen.getByLabelText(t('es', 'split.bedWidth'))).toBeTruthy();
    expect(screen.getByText(t('es', 'split.section.joints'))).toBeTruthy();
    const cut = screen.getByRole('button', { name: labelOf('zones.execute') }) as HTMLButtonElement;
    expect(cut.disabled).toBe(true);
    expect(screen.getByText(labelOf('zones.list.empty'))).toBeTruthy();
  });

  it('«Detectar» lista las zonas con nombre, tamaño y Cabe / No cabe, y las fronteras con su estado en texto', async () => {
    render(<SplitForBedPanel open onClose={() => undefined} />);
    pickZones();
    await detect();
    expect(calls[0].command).toBe('detect_zones');
    expect(calls[0].params).toMatchObject({ objectId: 'a', method: 'branches', sensitivity: 0.1, bed: { widthMm: 256, depthMm: 256, heightMm: 256, marginMm: 5 } });
    expect(calls[0].params.meshFingerprint).toBeUndefined();
    expect(rows()).toHaveLength(3);
    expect((screen.getByLabelText(labelOf('zones.list.name', { id: 'z1' })) as HTMLInputElement).value).toBe('Núcleo');
    expect((screen.getByLabelText(labelOf('zones.list.name', { id: 'z2' })) as HTMLInputElement).value).toBe(t('es', 'object.name.zone', { n: '2' }));
    expect(screen.getByTestId('zone-fit-z1').textContent).toContain(labelOf('zones.fits'));
    expect(screen.getByTestId('zone-fit-z2').textContent).toContain(labelOf('zones.noFit'));
    const states = screen.getAllByTestId('zone-boundary').map((li) => li.textContent);
    expect(states[0]).toContain(labelOf('zones.boundary.status.ok'));
    expect(states[1]).toContain(labelOf('zones.boundary.status.dirty'));
    // La que no cabe ofrece «Volver a dividir» en su fila, que manda la edición.
    fireEvent.click(within(rows()[1] as HTMLElement).getByRole('button', { name: new RegExp(labelOf('zones.redivide')) }));
    await vi.waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1].params).toMatchObject({ edits: [{ type: 'redivide', zone: 'z2' }], meshFingerprint: MESH_FP });
  });

  it('«Unir» con dos marcadas deja una zona menos y «Deshacer edición» vuelve a la receta anterior', async () => {
    render(<SplitForBedPanel open onClose={() => undefined} />);
    pickZones();
    await detect();
    const merge = screen.getByRole('button', { name: labelOf('zones.merge') }) as HTMLButtonElement;
    const undo = screen.getByRole('button', { name: labelOf('zones.undoEdit') }) as HTMLButtonElement;
    expect(merge.disabled).toBe(true);
    expect(undo.disabled).toBe(true);
    mark('Núcleo');
    expect(merge.disabled).toBe(true);
    mark(t('es', 'object.name.zone', { n: '3' }));
    expect(merge.disabled).toBe(false);
    fireEvent.click(merge);
    await vi.waitFor(() => expect(rows()).toHaveLength(2));
    expect(calls[1].params.edits).toEqual([{ type: 'merge', zones: ['z1', 'z3'] }]);
    expect(useSplitZonesPanel.getState().marked).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: labelOf('zones.undoEdit') }));
    await vi.waitFor(() => expect(rows()).toHaveLength(3));
    expect(calls[2].params.edits).toBeUndefined();
  });

  it('«Corte propio» abre los campos del corte a mano y manda la edición con el plano pedido', async () => {
    render(<SplitForBedPanel open onClose={() => undefined} />);
    pickZones();
    await detect();
    mark(t('es', 'object.name.zone', { n: '2' }));
    fireEvent.click(screen.getByRole('button', { name: labelOf('zones.cutOwn') }));
    const form = screen.getByTestId('zone-cut-own');
    expect(within(form).getByLabelText(t('es', 'split.manual.axis'))).toBeTruthy();
    const position = within(form).getByLabelText(t('es', 'split.manual.position')) as HTMLInputElement;
    fireEvent.focus(position);
    fireEvent.change(position, { target: { value: '20' } });
    fireEvent.keyDown(position, { key: 'Enter' });
    fireEvent.click(within(form).getByRole('button', { name: labelOf('zones.cutOwn.apply') }));
    await vi.waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1].params.edits).toEqual([{ type: 'cut', zone: 'z2', axis: 'z', positionMm: 20, tiltDeg: [0, 0] }]);
  });

  it('«Cortar por zonas» manda split_by_zones con la receta y las uniones del panel, y cierra al cortar', async () => {
    const onClose = vi.fn();
    render(<SplitForBedPanel open onClose={onClose} />);
    pickZones();
    await detect();
    const cut = screen.getByRole('button', { name: labelOf('zones.execute') }) as HTMLButtonElement;
    expect(cut.disabled).toBe(false);
    fireEvent.click(cut);
    await vi.waitFor(() => expect(onClose).toHaveBeenCalled());
    const sent = calls[calls.length - 1];
    expect(sent.command).toBe('split_by_zones');
    expect(sent.params).toMatchObject({ objectId: 'a', method: 'branches', meshFingerprint: MESH_FP, connectorType: 'dowel', labels: 'engraved' });
  });

  it('un fallo del corte se muestra y la escena sigue; con malla cambiada pide detectar de nuevo', async () => {
    render(<SplitForBedPanel open onClose={() => undefined} />);
    pickZones();
    await detect();
    bus.mockResolvedValueOnce({ id: 'x', ok: false, error: 'El corte no cerró', errorCode: 'ZONES_CUT_FAILED' } as never);
    fireEvent.click(screen.getByRole('button', { name: labelOf('zones.execute') }));
    expect((await screen.findByRole('alert')).textContent).toContain('El corte no cerró');
    expect(rows()).toHaveLength(3);
    bus.mockResolvedValueOnce({ id: 'x', ok: false, error: 'Las zonas eran de otra versión', errorCode: 'ZONES_STALE' } as never);
    fireEvent.click(screen.getByRole('button', { name: labelOf('zones.execute') }));
    await vi.waitFor(() => expect(rows()).toHaveLength(0));
    // Una sola frase: la del motor, sin sumarle otra que diga lo mismo.
    const alerts = screen.getAllByRole('alert').map((a) => a.textContent ?? '');
    expect(alerts.join(' ')).toContain('Las zonas eran de otra versión');
    expect(alerts.join(' ')).not.toContain(labelOf('zones.stale'));
  });

  it('un bloqueo del informe deja «Cortar por zonas» deshabilitado con su motivo', async () => {
    bus.mockImplementationOnce(async (req) => {
      const rep = report(THREE_ZONES.zones, [], { canCut: false, cutBlockers: ['ZONES_CYCLE'] });
      rememberRequestLabels(req.id, new Int32Array(0));
      useSplitZonesSession.setState({ result: { objectId: 'a', meshFingerprint: 'fp', recipe: { method: 'branches', sensitivity: 0.1, edits: [] }, labels: new Int32Array(0), report: rep } });
      return { id: 'x', ok: true, result: rep };
    });
    render(<SplitForBedPanel open onClose={() => undefined} />);
    pickZones();
    await detect();
    expect((screen.getByRole('button', { name: labelOf('zones.execute') }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(new RegExp(labelOf('zones.blocker.ZONES_CYCLE').slice(0, 20)))).toBeTruthy();
  });
});

describe('capa de colores del visor', () => {
  const layer = () => document.querySelector('[name="split-zones-layer"]');

  it('solo está montada con el panel abierto, la forma de zonas elegida y un resultado del objeto', async () => {
    const { rerender } = render(<><SplitForBedPanel open onClose={() => undefined} /><ModuleViewportLayers /></>);
    expect(layer()).toBeNull();
    pickZones();
    expect(layer()).toBeNull();
    await detect();
    expect(layer()).not.toBeNull();
    // Cambiar de forma la quita, y los colores del objeto no cambiaron.
    fireEvent.change(screen.getByLabelText(t('es', 'split.strategy')), { target: { value: 'grid' } });
    expect(layer()).toBeNull();
    expect(useKuraStore.getState().objects[0].color).toBe('#38bdf8');
    pickZones();
    await detect();
    expect(layer()).not.toBeNull();
    // Cerrar el panel la quita.
    rerender(<><SplitForBedPanel open={false} onClose={() => undefined} /><ModuleViewportLayers /></>);
    expect(layer()).toBeNull();
    expect(useSplitZonesPanel.getState().result).toBeNull();
    expect(useKuraStore.getState().objects[0].color).toBe('#38bdf8');
  });

  it('apagar el módulo con el panel abierto la quita', async () => {
    render(<><SplitForBedPanel open onClose={() => undefined} /><ModuleViewportLayers /></>);
    pickZones();
    await detect();
    expect(layer()).not.toBeNull();
    act(() => setRequestedModule('kura.split-zones', false));
    expect(layer()).toBeNull();
  });
});

describe('lo que se muestra es lo que se corta', () => {
  it('cambiar la sensibilidad sin detectar de nuevo olvida las zonas: no se lista nada viejo ni se puede cortar o unir', async () => {
    render(<SplitForBedPanel open onClose={() => undefined} />);
    pickZones();
    await detect();
    expect(rows()).toHaveLength(3);
    const sens = screen.getByLabelText(labelOf('zones.panel.sensitivity')) as HTMLInputElement;
    fireEvent.focus(sens);
    fireEvent.change(sens, { target: { value: '0,3' } });
    fireEvent.keyDown(sens, { key: 'Enter' });
    await vi.waitFor(() => expect(rows()).toHaveLength(0));
    expect((screen.getByRole('button', { name: labelOf('zones.execute') }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(labelOf('zones.list.empty'))).toBeTruthy();
    expect(calls.filter((c) => c.command === 'split_by_zones')).toHaveLength(0);
    // Al detectar de nuevo usa la sensibilidad nueva, y el corte manda esa misma receta.
    await detect();
    expect(calls[calls.length - 1].params).toMatchObject({ sensitivity: 0.3 });
    fireEvent.click(screen.getByRole('button', { name: labelOf('zones.execute') }));
    await vi.waitFor(() => expect(calls[calls.length - 1].command).toBe('split_by_zones'));
    expect(calls[calls.length - 1].params).toMatchObject({ method: 'branches', sensitivity: 0.3 });
  });

  it('cambiar el método olvida las zonas', async () => {
    render(<SplitForBedPanel open onClose={() => undefined} />);
    pickZones();
    await detect();
    fireEvent.change(screen.getByLabelText(labelOf('zones.panel.method')), { target: { value: 'seams' } });
    expect(rows()).toHaveLength(0);
  });

  it('cambiar la cama vuelve a calcular «Cabe» con la misma receta y mientras tanto no deja cortar', async () => {
    render(<SplitForBedPanel open onClose={() => undefined} />);
    pickZones();
    await detect();
    expect(calls).toHaveLength(1);
    const width = screen.getByLabelText(t('es', 'split.bedWidth')) as HTMLInputElement;
    fireEvent.focus(width);
    fireEvent.change(width, { target: { value: '300' } });
    fireEvent.keyDown(width, { key: 'Enter' });
    expect((screen.getByRole('button', { name: labelOf('zones.execute') }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(new RegExp(labelOf('zones.reason.recalculating').slice(0, 14)))).toBeTruthy();
    await vi.waitFor(() => expect(calls).toHaveLength(2), { timeout: 3000 });
    expect(calls[1].params).toMatchObject({ method: 'branches', sensitivity: 0.1, bed: { widthMm: 300 }, meshFingerprint: MESH_FP });
    await vi.waitFor(() => expect((screen.getByRole('button', { name: labelOf('zones.execute') }) as HTMLButtonElement).disabled).toBe(false));
  });

  it('un detect_zones de otro cliente no cambia lo que muestra el panel', async () => {
    render(<SplitForBedPanel open onClose={() => undefined} />);
    pickZones();
    await detect();
    act(() => useSplitZonesSession.setState({
      result: { objectId: 'a', meshFingerprint: 'otro', recipe: { method: 'seams', sensitivity: 0.4, edits: [] }, labels: new Int32Array(0), report: TWO_ZONES },
    }));
    expect(rows()).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: labelOf('zones.execute') }));
    await vi.waitFor(() => expect(calls[calls.length - 1].command).toBe('split_by_zones'));
    expect(calls[calls.length - 1].params).toMatchObject({ method: 'branches', sensitivity: 0.1, meshFingerprint: MESH_FP });
  });

  it('cerrar el panel no reinicia lo que otro cliente detectó', async () => {
    const { rerender } = render(<SplitForBedPanel open onClose={() => undefined} />);
    pickZones();
    await detect();
    rerender(<SplitForBedPanel open={false} onClose={() => undefined} />);
    expect(useSplitZonesSession.getState().result).not.toBeNull();
    expect(useSplitZonesPanel.getState().result).toBeNull();
  });
});

describe('estados de frontera y errores', () => {
  it('zonas en ciclo: «En ciclo» en texto y «Cortar por zonas» deshabilitado sin cortar', async () => {
    const cycle = report(
      [zone('z1', true, '#ef4444'), zone('z2', true, '#22c55e')],
      [{ ...boundary('z1', 'z2', 'ok'), status: 'cycle' as never, cutStep: null }],
      { canCut: false, cutBlockers: ['ZONES_CYCLE'] },
    );
    bus.mockImplementationOnce(async (req) => {
      rememberRequestLabels(req.id, new Int32Array(0));
      useSplitZonesSession.setState({ result: { objectId: 'a', meshFingerprint: 'fp', recipe: { method: 'branches', sensitivity: 0.1, edits: [] }, labels: new Int32Array(0), report: cycle } });
      return { id: 'x', ok: true, result: cycle };
    });
    render(<SplitForBedPanel open onClose={() => undefined} />);
    pickZones();
    await detect();
    expect(screen.getByTestId('zone-boundary').textContent).toContain(labelOf('zones.boundary.status.cycle'));
    const cut = screen.getByRole('button', { name: labelOf('zones.execute') }) as HTMLButtonElement;
    expect(cut.disabled).toBe(true);
    fireEvent.click(cut);
    expect(calls.filter((c) => c.command === 'split_by_zones')).toHaveLength(0);
    expect(screen.getByText(new RegExp(labelOf('zones.blocker.ZONES_CYCLE').slice(0, 20)))).toBeTruthy();
  });

  it('el error del motor muestra el nombre de la zona y del objeto, no sus ids', async () => {
    render(<SplitForBedPanel open onClose={() => undefined} />);
    pickZones();
    await detect();
    bus.mockResolvedValueOnce({ id: 'x', ok: false, error: 'No existe la zona «z2» del objeto a (edición 0).', errorCode: 'ZONES_UNKNOWN_ZONE' } as never);
    fireEvent.click(screen.getByRole('button', { name: labelOf('zones.execute') }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(t('es', 'object.name.zone', { n: '2' }));
    expect(alert.textContent).toContain('Muñeco');
    expect(alert.textContent).not.toContain('«z2»');
  });
});
