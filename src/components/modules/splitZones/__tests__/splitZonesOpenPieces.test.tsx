/**
 * @file src/components/modules/splitZones/__tests__/splitZonesOpenPieces.test.tsx
 * @description Pregunta por piezas abiertas del panel de «Por zonas» con el bus simulado: si el corte responde con la
 * pregunta, el panel no cierra, lista cada pieza (zona, «abierta», aristas y agujero mayor) con «Cortar igual» y «No
 * cortar»; «Cortar igual» repite `split_by_zones` con `onOpenPieces: 'cut'` y cierra; «No cortar» descarta la pregunta
 * sin llamar al motor ni tocar la escena; mientras la pregunta está a la vista, «Cortar por zonas» queda deshabilitado con
 * su motivo (`aria-describedby`) y vuelve a su estado normal al responder; el corte normal no manda `onOpenPieces`; las claves nuevas existen en los 6
 * idiomas. Si la pieza además pierde sus parámetros, hay una sola pregunta: la de piezas abiertas lo dice, y sin piezas
 * abiertas se pregunta por los parámetros con el corte ya calculado y todavía sin aplicar.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DetectZonesReport } from '../../../../core/bus/splitZonesSchema';
import { zonesMeshFingerprint } from '../../../../engine/zones/zoneFingerprint';
import { t, type TranslationKey } from '../../../../i18n';
import { setRequestedModule } from '../../../../store/modules/moduleStore';
import { resetZonesPanel } from '../../../../store/modules/splitZones/splitZonesPanel';
import { prepareCut, rememberRequestLabels, resetSplitZonesSession, takeCut } from '../../../../store/modules/splitZones/splitZonesSession';
import { useKuraStore } from '../../../../store/useKuraStore';
import { fakeBox } from '../../../../test/fakeObjects';
import { SplitForBedPanel } from '../../../split/SplitForBedPanel';

type Zone = DetectZonesReport['zones'][number];
const zone = (id: string, name: string | null): Zone => ({
  id, name, color: '#ef4444', areaMm2: 100, areaPct: 50, triangles: 10, sizeMm: [20, 30, 40], pieceSizeMm: [40, 30, 20], fits: true, status: 'ok',
});
const REPORT = (): DetectZonesReport => ({
  objectId: 'a', method: 'branches', sensitivity: 0.1, meshFingerprint: zonesMeshFingerprint(useKuraStore.getState().objects[0].mesh),
  zones: [zone('z1', 'Núcleo'), zone('z2', null)], boundaries: [], warnings: [], canCut: true, cutBlockers: [],
  mesh: { triangles: 0, shells: 1, openEdges: 0 } as never,
});

const QUESTION = {
  dryRun: false, applied: false,
  question: {
    reason: 'open-pieces', param: 'onOpenPieces', answers: ['cut', 'cancel'],
    pieces: [{ zone: { id: 'z2', name: null }, problem: 'open', openEdges: 12, holeSizeMm: 18.46 }],
  },
};

const { asksParamsLoss, confirmParamsLoss } = useKuraStore.getState();
let calls: Array<{ command: string; params: Record<string, unknown> }>;
const bus = vi.fn(async (req: { id: string; command: string; params: Record<string, unknown> }) => {
  calls.push({ command: req.command, params: req.params });
  if (req.command === 'detect_zones') {
    rememberRequestLabels(req.id, new Int32Array(0));
    return { id: 'x', ok: true, result: REPORT() };
  }
  if (req.params.onOpenPieces === 'cut') return { id: 'x', ok: true, result: { dryRun: false, applied: true, plan: REPORT(), parts: [{ id: 'p1' }, { id: 'p2' }] } };
  return { id: 'x', ok: true, result: { ...QUESTION, plan: REPORT() } };
});

const label = (key: string, params?: Record<string, string | number>) => t('es', key as TranslationKey, params);
const cutButton = () => screen.getByRole('button', { name: label('zones.execute') });
const open = async (onClose = () => undefined) => {
  render(<SplitForBedPanel open onClose={onClose} />);
  fireEvent.change(screen.getByLabelText(t('es', 'split.strategy')), { target: { value: 'zones' } });
  fireEvent.click(screen.getByRole('button', { name: label('zones.panel.detect') }));
  await screen.findByTestId('zones-summary');
  fireEvent.click(cutButton());
  return screen.findByTestId('zones-open-pieces');
};

beforeEach(() => {
  calls = [];
  bus.mockClear();
  act(() => {
    setRequestedModule('kura.split-zones', true);
    resetZonesPanel();
    useKuraStore.setState({
      language: 'es', objects: [fakeBox('a', 'Muñeco', 40)], selectedIds: ['a'], busyOperation: null,
      customBedDimensions: { width: 256, depth: 256, height: 256 }, requestSplitPlan: vi.fn(), executeCommand: bus, asksParamsLoss, confirmParamsLoss,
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

describe('pregunta por piezas abiertas', () => {
  it('el corte normal no manda onOpenPieces y, al preguntar, lista la pieza con su zona, problema y agujero, y no cierra', async () => {
    const onClose = vi.fn();
    const box = await open(onClose);
    expect(calls[calls.length - 1].command).toBe('split_by_zones');
    expect(calls[calls.length - 1].params.onOpenPieces).toBeUndefined();
    const item = within(box).getByTestId('zones-open-piece');
    expect(item.textContent).toBe(label('zones.openPieces.item', { zone: t('es', 'object.name.zone', { n: '2' }), edges: 12, size: '18,5' }));
    expect(item.textContent).toMatch(/abierta/);
    expect(within(box).getByRole('button', { name: label('zones.openPieces.cut') })).toBeTruthy();
    expect(within(box).getByRole('button', { name: label('zones.openPieces.cancel') })).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('«Cortar igual» repite el corte con onOpenPieces cut y cierra el panel', async () => {
    const onClose = vi.fn();
    const box = await open(onClose);
    fireEvent.click(within(box).getByRole('button', { name: label('zones.openPieces.cut') }));
    await vi.waitFor(() => expect(onClose).toHaveBeenCalled());
    const last = calls[calls.length - 1];
    expect(last.command).toBe('split_by_zones');
    expect(last.params.onOpenPieces).toBe('cut');
  });

  it('«No cortar» cierra la pregunta sin llamar al motor ni tocar la escena', async () => {
    const before = useKuraStore.getState().objects;
    const box = await open();
    const sent = calls.length;
    fireEvent.click(within(box).getByRole('button', { name: label('zones.openPieces.cancel') }));
    expect(screen.queryByTestId('zones-open-pieces')).toBeNull();
    expect(calls).toHaveLength(sent);
    expect(useKuraStore.getState().objects).toBe(before);
    // El panel sigue con sus zonas y se puede volver a cortar.
    expect(document.querySelectorAll('.kura-zones-row')).toHaveLength(2);
    expect((cutButton() as HTMLButtonElement).disabled).toBe(false);
  });

  it('las dos respuestas se operan con teclado', async () => {
    const box = await open();
    const cut = within(box).getByRole('button', { name: label('zones.openPieces.cut') });
    cut.focus();
    expect(document.activeElement).toBe(cut);
    expect((cut as HTMLButtonElement).tagName).toBe('BUTTON');
    expect(cut.getAttribute('title')).toBe(label('zones.openPieces.cutTip'));
  });
});

describe('«Cortar por zonas» mientras está la pregunta', () => {
  const reasonText = () => label('split.blocked', { reason: label('zones.reason.answerOpenPieces') });
  const expectBlocked = () => {
    const button = cutButton() as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    const describedBy = button.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy!)?.textContent).toBe(reasonText());
  };
  const expectNormal = () => {
    const button = cutButton() as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    expect(button.getAttribute('aria-describedby')).toBeNull();
    expect(screen.queryByText(reasonText())).toBeNull();
  };

  it('queda deshabilitado con su motivo a la vista y «No cortar» lo devuelve a su estado normal', async () => {
    const box = await open();
    expectBlocked();
    const sent = calls.length;
    fireEvent.click(cutButton());
    expect(calls).toHaveLength(sent);
    fireEvent.click(within(box).getByRole('button', { name: label('zones.openPieces.cancel') }));
    expectNormal();
  });

  it('«Cortar igual» también lo devuelve a su estado normal', async () => {
    const box = await open();
    expectBlocked();
    fireEvent.click(within(box).getByRole('button', { name: label('zones.openPieces.cut') }));
    await vi.waitFor(() => expect(screen.queryByTestId('zones-open-pieces')).toBeNull());
    await vi.waitFor(expectNormal);
  });
});

describe('una pieza que perdería sus parámetros: una sola pregunta', () => {
  const PARTS = [{ id: 'p1' }, { id: 'p2' }];
  let confirm: ReturnType<typeof vi.fn>;
  let openPieces: boolean;
  /** Cortes que llegaron al bus: calcular sin aplicar (`hold`), aplicar lo calculado (`apply`) o un corte normal (`cut`). */
  let cuts: string[];

  const start = async (answer: boolean | Promise<boolean>, onClose = () => undefined) => {
    confirm = vi.fn(async () => answer);
    cuts = [];
    const held = { obj: useKuraStore.getState().objects[0], result: {} as never };
    const executeCommand = async (req: Parameters<typeof bus>[0]) => {
      if (req.command === 'detect_zones') return bus(req);
      const prepared = takeCut(req.id);
      cuts.push(prepared === 'hold' ? 'hold' : prepared === held ? 'apply' : 'cut');
      if (openPieces && req.params.onOpenPieces !== 'cut') return { id: 'x', ok: true, result: { ...QUESTION, plan: REPORT() } };
      if (prepared === 'hold') prepareCut(req.id, held);
      return { id: 'x', ok: true, result: { dryRun: false, applied: prepared !== 'hold', plan: REPORT(), parts: PARTS } };
    };
    act(() => useKuraStore.setState({ asksParamsLoss: () => true, confirmParamsLoss: confirm, executeCommand } as never));
    render(<SplitForBedPanel open onClose={onClose} />);
    fireEvent.change(screen.getByLabelText(t('es', 'split.strategy')), { target: { value: 'zones' } });
    fireEvent.click(screen.getByRole('button', { name: label('zones.panel.detect') }));
    await screen.findByTestId('zones-summary');
    fireEvent.click(cutButton());
  };

  it('con piezas abiertas, la pregunta del panel lo dice todo y «Cortar igual» no vuelve a preguntar', async () => {
    openPieces = true;
    const onClose = vi.fn();
    await start(true, onClose);
    const box = await screen.findByTestId('zones-open-pieces');
    expect(within(box).getByTestId('zones-open-params').textContent).toContain('«Muñeco» dejará de editarse por parámetros');
    fireEvent.click(within(box).getByRole('button', { name: label('zones.openPieces.cut') }));
    await vi.waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(cuts).toEqual(['hold', 'cut']);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('sin piezas abiertas, pregunta por los parámetros una vez y aplica lo ya calculado', async () => {
    openPieces = false;
    const onClose = vi.fn();
    await start(true, onClose);
    await vi.waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(cuts).toEqual(['hold', 'apply']);
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('zones-open-pieces')).toBeNull();
  });

  it('mientras se pregunta el panel no dice que está cortando ni deja cortar de nuevo', async () => {
    openPieces = false;
    let reply!: (ok: boolean) => void;
    await start(new Promise<boolean>((r) => (reply = r)));
    await vi.waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(t('es', 'zones.panel.cutting'))).toBeNull();
    expect((cutButton() as HTMLButtonElement).disabled).toBe(true);
    await act(async () => reply(false));
    expect((cutButton() as HTMLButtonElement).disabled).toBe(false);
  });

  it('decir que no deja el panel abierto y listo para volver a cortar', async () => {
    openPieces = false;
    const onClose = vi.fn();
    await start(false, onClose);
    await vi.waitFor(() => expect(confirm).toHaveBeenCalled());
    await vi.waitFor(() => expect((cutButton() as HTMLButtonElement).disabled).toBe(false));
    expect(cuts).toEqual(['hold']);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('sin parámetros que perder, la pregunta por piezas abiertas no los nombra', async () => {
    const box = await open();
    expect(within(box).queryByTestId('zones-open-params')).toBeNull();
  });
});

describe('textos de la pregunta', () => {
  const KEYS = ['title', 'intro', 'item', 'cut', 'cutTip', 'cancel', 'cancelTip'].map((k) => `zones.openPieces.${k}`) as TranslationKey[];
  it.each(['es', 'en', 'de', 'fr', 'hi', 'zh'] as const)('%s tiene todas las claves', (lang) => {
    for (const key of KEYS) {
      const text = t(lang, key, { count: 2, zone: 'Z', edges: 3, size: '4' });
      expect(text).not.toBe(key);
      expect(text.length).toBeGreaterThan(0);
    }
  });
});
