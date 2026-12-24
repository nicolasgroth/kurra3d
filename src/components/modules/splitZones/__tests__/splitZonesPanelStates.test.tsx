/**
 * @file src/components/modules/splitZones/__tests__/splitZonesPanelStates.test.tsx
 * @description Estados del panel de «Por zonas» que antes quedaban sin cubrir: el motivo real de «Cortar por zonas»
 * (sin objeto, objeto bloqueado) y su `aria-describedby`, el aviso de zonas que no caben junto al botón, un recálculo
 * por cama que falla (error y «Reintentar» sin perder ediciones), «Aplicar corte» con un campo inválido, plurales,
 * el aviso de bordes abiertos una sola vez, renombrar desde la interfaz (Intro, salir del campo, Escape) y la capa de
 * colores que no pinta etiquetas de otra malla, y el aviso de cuerpos sueltos que quedaron enteros.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DetectZonesReport } from '../../../../core/bus/splitZonesSchema';
import { zonesMeshFingerprint } from '../../../../engine/zones/zoneFingerprint';
import { parametricOrigin } from '../../../../core/scene/parametric';
import { t } from '../../../../i18n';
import { registerDecisionHost, settleDecision, useDecisionStore } from '../../../../utils/confirmDialog';
import { setRequestedModule } from '../../../../store/modules/moduleStore';
import { resetZonesPanel } from '../../../../store/modules/splitZones/splitZonesPanel';
import { prepareCut, rememberRequestLabels, resetSplitZonesSession, takeCut } from '../../../../store/modules/splitZones/splitZonesSession';
import { useKuraStore } from '../../../../store/useKuraStore';
import { fakeBox } from '../../../../test/fakeObjects';
import { SplitForBedPanel } from '../../../split/SplitForBedPanel';
import { ModuleViewportLayers } from '../../ModuleViewportLayers';

type Zone = DetectZonesReport['zones'][number];
const zone = (id: string, fits: boolean | null, name: string | null = null): Zone => ({
  id, name, color: '#ef4444', areaMm2: 100, areaPct: 50, triangles: 10, sizeMm: [20, 30, 40], pieceSizeMm: [40, 30, 20],
  fits, status: fits === false ? 'too-big' : 'ok',
});
const boundary = (a: string, b: string): DetectZonesReport['boundaries'][number] => ({
  zones: [a, b], piece: a, plane: { normal: [0, 0, 1], offsetMm: 0 }, planeSource: 'refined', cutStep: 1, rmsMm: 0, maxMm: 0,
  loopSizeMm: 10, rmsRel: 0, maxRel: 0, flat: true, loops: 1, purity: 0.98, completeness: 0.95, pieceVolumeMm3: 1000, status: 'ok',
});
const report = (zones: Zone[], extra: Partial<DetectZonesReport> = {}): DetectZonesReport => ({
  objectId: 'a', method: 'branches', sensitivity: 0.1, meshFingerprint: 'fp', zones, boundaries: zones.length > 1 ? [boundary('z1', 'z2')] : [],
  warnings: [], canCut: true, cutBlockers: [], mesh: { triangles: 0, shells: 1, openEdges: 0 } as never, ...extra,
});

const lab = (key: string, params?: Record<string, string | number>) => t('es', key as never, params);
const pickZones = () => fireEvent.change(screen.getByLabelText(t('es', 'split.strategy')), { target: { value: 'zones' } });
const cutButton = () => screen.getByRole('button', { name: lab('zones.execute') }) as HTMLButtonElement;
const detect = async () => {
  fireEvent.click(screen.getByRole('button', { name: lab('zones.panel.detect') }));
  await screen.findByTestId('zones-summary');
};
const meshFp = () => zonesMeshFingerprint(useKuraStore.getState().objects[0].mesh);

type Req = { id: string; command: string; params: Record<string, unknown> };
let calls: Req[];
/** Respuesta de `detect_zones` (con la huella real de la malla y las etiquetas por id de petición, como el bus). */
let nextReport: (req: Req) => DetectZonesReport;
let failNext: boolean;
const bus = vi.fn(async (req: Req) => {
  calls.push(req);
  if (failNext) {
    failNext = false;
    return { id: req.id, ok: false, error: 'Sin memoria', errorCode: 'failed' };
  }
  if (req.command === 'detect_zones') {
    const rep = { ...nextReport(req), meshFingerprint: meshFp() };
    rememberRequestLabels(req.id, new Int32Array(0));
    return { id: req.id, ok: true, result: rep };
  }
  return { id: req.id, ok: true, result: { dryRun: false, parts: [{ id: 'p1' }, { id: 'p2' }] } };
});

const setObjects = (objects: unknown[], selectedIds: string[]) => act(() => {
  useKuraStore.setState({ objects, selectedIds } as never);
});

beforeEach(() => {
  calls = [];
  failNext = false;
  nextReport = () => report([zone('z1', true, 'Núcleo'), zone('z2', false)]);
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

describe('parámetros de la pieza', () => {
  it('avisa antes de perderlos, con el corte calculado y sin aplicar; cancelar no lo aplica y el panel sigue abierto', async () => {
    const unregister = registerDecisionHost();
    try {
      const obj = fakeBox('a', 'Muñeco', 40);
      act(() => useKuraStore.setState({ askBeforeParamsLoss: true } as never));
      setObjects([{ ...obj, primitiveType: 'box', parametric: parametricOrigin('primitive', obj.mesh) }], ['a']);
      const onClose = vi.fn();
      render(<SplitForBedPanel open onClose={onClose} />);
      pickZones();
      await detect();
      // El bus de estas pruebas calcula sin aplicar cuando el panel lo pide, como el manejador real.
      const held = { obj, result: {} as never };
      const applied: boolean[] = [];
      const holdingBus = async (req: Req) => {
        if (req.command === 'split_by_zones') {
          const hold = takeCut(req.id) === 'hold';
          if (hold) prepareCut(req.id, held);
          applied.push(!hold);
        }
        return bus(req);
      };
      act(() => useKuraStore.setState({ executeCommand: holdingBus } as never));
      const cuts = () => applied.filter(Boolean).length;
      await act(async () => void fireEvent.click(cutButton()));
      expect(useDecisionStore.getState().request?.title).toBe('Cortar por zonas quita los parámetros');
      await act(async () => settleDecision('cancel'));
      expect(cuts()).toBe(0);
      expect(onClose).not.toHaveBeenCalled();
      await act(async () => void fireEvent.click(cutButton()));
      await act(async () => settleDecision('go'));
      expect(cuts()).toBe(1);
      expect(applied).toEqual([false, false, true]);
    } finally {
      unregister();
    }
  });
});

describe('motivo real de «Cortar por zonas»', () => {
  const describedText = () => {
    const id = cutButton().getAttribute('aria-describedby');
    const el = id ? document.getElementById(id) : null;
    return { id, text: el?.textContent ?? null, count: id ? document.querySelectorAll(`[id="${id}"]`).length : 0 };
  };

  it('sin objeto el panel dice que falta el objeto, no «Pulsa Detectar», y el botón apunta a ese texto', () => {
    setObjects([], []);
    render(<SplitForBedPanel open onClose={() => undefined} />);
    pickZones();
    expect(screen.queryByText(lab('zones.list.empty'))).toBeNull();
    const d = describedText();
    expect(d.count).toBe(1);
    expect(d.text).toContain(lab('split.reason.noTarget'));
    expect((screen.getByRole('button', { name: lab('zones.panel.detect') }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('con el objeto bloqueado el motivo es ese y el botón apunta a él', () => {
    setObjects([{ ...fakeBox('a', 'Muñeco', 40), locked: true }], ['a']);
    render(<SplitForBedPanel open onClose={() => undefined} />);
    pickZones();
    const d = describedText();
    expect(d.count).toBe(1);
    expect(d.text).toContain(lab('split.reason.locked'));
    expect(screen.queryByText(lab('zones.list.empty'))).toBeNull();
  });

  it('sin detectar apunta al texto del editor; con un bloqueo del informe, al motivo del bloqueo (una sola vez)', async () => {
    render(<SplitForBedPanel open onClose={() => undefined} />);
    pickZones();
    expect(describedText().text).toBe(lab('zones.list.empty'));
    nextReport = () => report([zone('z1', true), zone('z2', true)], {
      canCut: false, cutBlockers: ['MESH_INVALID'], warnings: [{ code: 'MESH_INVALID', params: {} } as never],
    });
    await detect();
    const d = describedText();
    expect(d.text).toContain(lab('zones.blocker.MESH_INVALID'));
    // El aviso de bordes abiertos sale una sola vez (el bloqueo), no también como advertencia.
    expect(screen.queryByText(lab('zones.warning.MESH_INVALID'))).toBeNull();
    expect(document.body.textContent?.match(/bordes abiertos/g)).toHaveLength(1);
  });
});

describe('aviso de zonas que no caben', () => {
  it('junto a «Cortar por zonas» avisa cuántas no caben y deja cortar igual', async () => {
    render(<SplitForBedPanel open onClose={() => undefined} />);
    pickZones();
    await detect();
    expect(screen.getByTestId('zones-oversized-note').textContent).toBe(lab('zones.footer.oversized', { count: 1 }));
    expect(lab('zones.footer.oversized', { count: 1 })).toContain('1 zona no cabe');
    expect(cutButton().disabled).toBe(false);
  });

  it('con todas las zonas cabiendo no hay aviso', async () => {
    nextReport = () => report([zone('z1', true), zone('z2', true)]);
    render(<SplitForBedPanel open onClose={() => undefined} />);
    pickZones();
    await detect();
    expect(screen.queryByTestId('zones-oversized-note')).toBeNull();
  });
});

describe('aviso de cuerpos sueltos enteros', () => {
  it('dice cuántos quedaron enteros y que se dividen con «Volver a dividir», sin bloquear el corte', async () => {
    nextReport = () => report([zone('z1', true), zone('z2', true), zone('z3', true)], {
      warnings: [{ code: 'ZONES_BODIES_KEPT_WHOLE', zones: ['z2', 'z3'], params: { count: 2 } }],
    });
    render(<SplitForBedPanel open onClose={() => undefined} />);
    pickZones();
    await detect();
    const text = lab('zones.warning.ZONES_BODIES_KEPT_WHOLE', { count: 2 });
    expect(text).toContain('2 cuerpos sueltos quedaron enteros');
    expect(text).toContain(lab('zones.redivide'));
    expect(screen.getByText(text).getAttribute('role')).toBe('status');
    expect(cutButton().disabled).toBe(false);
    expect(lab('zones.warning.ZONES_BODIES_KEPT_WHOLE', { count: 1 })).toContain('1 cuerpo suelto quedó entero');
  });
});

describe('recálculo por cama que falla', () => {
  it('muestra el error y «Reintentar», no se queda recalculando, y al reintentar vuelve a dejar cortar', async () => {
    render(<SplitForBedPanel open onClose={() => undefined} />);
    pickZones();
    await detect();
    failNext = true;
    const width = screen.getByLabelText(t('es', 'split.bedWidth')) as HTMLInputElement;
    fireEvent.focus(width);
    fireEvent.change(width, { target: { value: '300' } });
    fireEvent.keyDown(width, { key: 'Enter' });
    const retry = await screen.findByRole('button', { name: lab('zones.recalc.retry') }, { timeout: 3000 });
    expect(screen.getAllByRole('alert').map((a) => a.textContent).join(' ')).toContain('Sin memoria');
    expect(document.body.textContent).toContain(lab('zones.reason.recalcFailed'));
    expect(document.body.textContent).not.toContain(lab('zones.reason.recalculating'));
    expect(cutButton().disabled).toBe(true);
    // Las zonas y su lista siguen (nada se pierde).
    expect(document.querySelectorAll('.kura-zones-row')).toHaveLength(2);
    fireEvent.click(retry);
    await vi.waitFor(() => expect(cutButton().disabled).toBe(false));
    expect(screen.queryByRole('button', { name: lab('zones.recalc.retry') })).toBeNull();
  });
});

describe('«Aplicar corte» con campos inválidos', () => {
  it('queda deshabilitado con texto inválido en la posición y manda el valor que se ve al corregirlo', async () => {
    render(<SplitForBedPanel open onClose={() => undefined} />);
    pickZones();
    await detect();
    fireEvent.click(screen.getByLabelText(lab('zones.list.mark', { name: 'Núcleo' })));
    fireEvent.click(screen.getByRole('button', { name: lab('zones.cutOwn') }));
    const position = screen.getByLabelText(lab('split.manual.position')) as HTMLInputElement;
    const apply = () => screen.getByRole('button', { name: lab('zones.cutOwn.apply') }) as HTMLButtonElement;
    fireEvent.focus(position);
    fireEvent.change(position, { target: { value: 'abc' } });
    fireEvent.keyDown(position, { key: 'Enter' });
    expect(apply().disabled).toBe(true);
    expect(apply().title).toBe(lab('zones.cutOwn.invalidTip'));
    const before = calls.length;
    fireEvent.click(apply());
    expect(calls).toHaveLength(before);
    fireEvent.change(position, { target: { value: '12.5' } });
    fireEvent.keyDown(position, { key: 'Enter' });
    expect(apply().disabled).toBe(false);
    fireEvent.click(apply());
    await vi.waitFor(() => expect(calls.length).toBe(before + 1));
    expect((calls[before].params.edits as Array<Record<string, unknown>>).at(-1)).toMatchObject({ type: 'cut', zone: 'z1', axis: 'z', positionMm: 12.5 });
  });
});

describe('plurales', () => {
  it('«1 zona, 0 fronteras» y «1 marcada» en singular; en plural con 2', async () => {
    nextReport = () => report([zone('z1', true)]);
    render(<SplitForBedPanel open onClose={() => undefined} />);
    pickZones();
    await detect();
    expect(screen.getByTestId('zones-summary').textContent).toBe('1 zona, 0 fronteras');
    fireEvent.click(screen.getByLabelText(lab('zones.list.mark', { name: 'Zona 1' })));
    expect(document.body.textContent).toContain('1 marcada');
    expect(document.body.textContent).not.toContain('1 marcadas');
  });

  it('con varias zonas y fronteras usa el plural', async () => {
    render(<SplitForBedPanel open onClose={() => undefined} />);
    pickZones();
    await detect();
    expect(screen.getByTestId('zones-summary').textContent).toBe('2 zonas, 1 frontera');
  });

  it('las formas de los 6 idiomas se resuelven sin llaves sueltas', () => {
    for (const lang of ['es', 'en', 'de', 'fr', 'hi', 'zh'] as const) {
      for (const count of [1, 2]) {
        const text = t(lang, 'zones.panel.summary', { zones: count, boundaries: count }) + t(lang, 'zones.marked', { n: count }) + t(lang, 'zones.footer.oversized', { count });
        expect(text, `${lang} ${count}`).not.toMatch(/[{}?]/);
      }
    }
  });
});

describe('renombrar una zona desde la interfaz', () => {
  const nameField = () => screen.getByLabelText(lab('zones.list.name', { id: 'z1' })) as HTMLInputElement;
  const renames = () => calls.filter((c) => Array.isArray(c.params.edits) && (c.params.edits as Array<{ type: string }>).some((e) => e.type === 'rename'));

  it('Intro guarda el nombre como edición rename', async () => {
    render(<SplitForBedPanel open onClose={() => undefined} />);
    pickZones();
    await detect();
    fireEvent.change(nameField(), { target: { value: 'Torso' } });
    fireEvent.keyDown(nameField(), { key: 'Enter' });
    await vi.waitFor(() => expect(renames()).toHaveLength(1));
    expect((renames()[0].params.edits as unknown[]).at(-1)).toEqual({ type: 'rename', zone: 'z1', name: 'Torso' });
  });

  it('salir del campo también guarda, y Escape descarta lo escrito', async () => {
    render(<SplitForBedPanel open onClose={() => undefined} />);
    pickZones();
    await detect();
    fireEvent.change(nameField(), { target: { value: 'Pecho' } });
    fireEvent.keyDown(nameField(), { key: 'Escape' });
    expect(nameField().value).toBe('Núcleo');
    fireEvent.blur(nameField());
    expect(renames()).toHaveLength(0);
    fireEvent.change(nameField(), { target: { value: 'Pecho' } });
    fireEvent.blur(nameField());
    await vi.waitFor(() => expect(renames()).toHaveLength(1));
    expect((renames()[0].params.edits as unknown[]).at(-1)).toEqual({ type: 'rename', zone: 'z1', name: 'Pecho' });
  });

  it('un nombre vacío no se guarda y vuelve al anterior', async () => {
    render(<SplitForBedPanel open onClose={() => undefined} />);
    pickZones();
    await detect();
    fireEvent.change(nameField(), { target: { value: '   ' } });
    fireEvent.keyDown(nameField(), { key: 'Enter' });
    expect(nameField().value).toBe('Núcleo');
    expect(renames()).toHaveLength(0);
  });
});

describe('capa de colores y la malla', () => {
  const layer = () => document.querySelector('[name="split-zones-layer"]');

  it('no pinta etiquetas que no son de la malla que se dibuja (huella distinta)', async () => {
    render(<><SplitForBedPanel open onClose={() => undefined} /><ModuleViewportLayers /></>);
    pickZones();
    await detect();
    expect(layer()).not.toBeNull();
    // El objeto cambió de malla después de detectar (mismo número de triángulos, otra geometría): la huella ya no coincide
    // y la capa se quita aunque la cantidad de etiquetas cuadre.
    act(() => {
      const [obj] = useKuraStore.getState().objects;
      useKuraStore.setState({ objects: [{ ...obj, mesh: { positions: new Float32Array([1, 2, 3]), indices: new Uint32Array() } }] } as never);
    });
    expect(layer()).toBeNull();
  });
});
