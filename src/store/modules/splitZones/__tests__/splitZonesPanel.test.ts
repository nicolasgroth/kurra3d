/**
 * @file src/store/modules/splitZones/__tests__/splitZonesPanel.test.ts
 * @description Estado y acciones del panel de «Por zonas» con el bus simulado: renombrar la misma zona dos veces deja un
 * solo paso; `ZONES_STALE` olvida lo detectado y deja el aviso; una respuesta que llega después de cerrar el panel se
 * ignora (sin resultado ni error); cambiar método o sensibilidad olvida lo detectado y las ediciones y el corte mandan la
 * receta con que se detectó lo mostrado; cambiar la cama vuelve a resolver la misma receta; el panel usa solo su propia
 * respuesta (nunca el último `detect_zones` de otro cliente) y cerrarlo no reinicia la sesión compartida.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DetectZonesReport } from '../../../../core/bus/splitZonesSchema';
import type { KuraCommandRequest } from '../../../../types/kura';
import {
  bedKeyOf, cutByZones, detectZonesNow, editZones, redetectForBed, resetZonesPanel, setZonesMethod, setZonesSensitivity, undoZoneEdit,
  useSplitZonesPanel, type RunCommand, type ZonesBedArgs,
} from '../splitZonesPanel';
import { rememberRequestLabels, resetSplitZonesSession, useSplitZonesSession } from '../splitZonesSession';

const BED: ZonesBedArgs = { widthMm: 256, depthMm: 256, heightMm: 256, marginMm: 5 };
const zone = (id: string) => ({ id, name: null, color: '#ef4444', areaMm2: 1, areaPct: 50, triangles: 1, sizeMm: [1, 1, 1] as [number, number, number], pieceSizeMm: [1, 1, 1] as [number, number, number], fits: true, status: 'ok' as const });
const makeReport = (fingerprint = 'fp'): DetectZonesReport => ({
  objectId: 'a', method: 'branches', sensitivity: 0.1, meshFingerprint: fingerprint, zones: [zone('z1'), zone('z2')], boundaries: [], warnings: [],
  canCut: true, cutBlockers: [], mesh: { triangles: 0, shells: 1, openEdges: 0 } as never,
});

let sent: KuraCommandRequest[];
/** Responde como el bus: guarda el resultado en la sesión compartida y las etiquetas por id de petición, y devuelve el informe. */
const okRun: RunCommand = async (req) => {
  sent.push(req);
  if (req.command === ('split_by_zones' as never)) return { id: 'x', ok: true, result: { dryRun: false, parts: [{ id: 'p' }] } };
  const report = makeReport();
  useSplitZonesSession.setState({ result: { objectId: 'a', meshFingerprint: 'fp', recipe: { method: 'branches', sensitivity: 0.1, edits: [] }, labels: new Int32Array(0), report } });
  rememberRequestLabels(req.id, new Int32Array([0, 1]));
  return { id: 'x', ok: true, result: report };
};
const params = (i: number) => sent[i].params as Record<string, unknown>;
const panel = () => useSplitZonesPanel.getState();

beforeEach(() => {
  sent = [];
  resetZonesPanel();
  resetSplitZonesSession();
});
afterEach(() => {
  resetZonesPanel();
  resetSplitZonesSession();
});

describe('panel de zonas (store)', () => {
  it('renombrar la misma zona dos veces deja un solo paso y «deshacer» lo quita entero', async () => {
    await detectZonesNow(okRun, 'a', BED);
    await editZones(okRun, 'a', BED, { type: 'merge', zones: ['z1', 'z2'] });
    await editZones(okRun, 'a', BED, { type: 'rename', zone: 'z1', name: 'Torso' });
    await editZones(okRun, 'a', BED, { type: 'rename', zone: 'z1', name: 'Tronco' });
    expect(panel().result?.edits).toEqual([{ type: 'merge', zones: ['z1', 'z2'] }, { type: 'rename', zone: 'z1', name: 'Tronco' }]);
    await editZones(okRun, 'a', BED, { type: 'rename', zone: 'z2', name: 'Otra' });
    expect(panel().result?.edits).toHaveLength(3);
    await undoZoneEdit(okRun, 'a', BED);
    expect(panel().result?.edits).toHaveLength(2);
  });

  it('una edición que falla deja la receta como estaba', async () => {
    await detectZonesNow(okRun, 'a', BED);
    const failing: RunCommand = async () => ({ id: 'x', ok: false, error: 'No son vecinas', errorCode: 'ZONES_NOT_ADJACENT' });
    expect(await editZones(failing, 'a', BED, { type: 'merge', zones: ['z1', 'z2'] })).toBe(false);
    expect(panel().result?.edits).toEqual([]);
    expect(panel().error).toEqual({ message: 'No son vecinas', code: 'ZONES_NOT_ADJACENT' });
    expect(panel().phase).toBe('idle');
  });

  it('ZONES_STALE olvida lo detectado, deja el aviso y no toca la sesión compartida', async () => {
    await detectZonesNow(okRun, 'a', BED);
    const stale: RunCommand = async () => ({ id: 'x', ok: false, error: 'Las zonas eran de otra versión', errorCode: 'ZONES_STALE' });
    await editZones(stale, 'a', BED, { type: 'redivide', zone: 'z1' });
    expect(panel().result).toBeNull();
    expect(panel().error?.code).toBe('ZONES_STALE');
    expect(useSplitZonesSession.getState().result).not.toBeNull();
  });

  it('una respuesta que llega después de cerrar el panel se ignora: sin resultado ni error', async () => {
    let release: (v: Awaited<ReturnType<RunCommand>>) => void = () => undefined;
    let lastId = '';
    const slow: RunCommand = (req) => new Promise((resolve) => { lastId = req.id; release = resolve; });
    const pending = detectZonesNow(slow, 'a', BED);
    expect(panel().phase).toBe('detecting');
    resetZonesPanel();
    release({ id: 'x', ok: false, error: 'Falló tarde', errorCode: 'ZONES_STALE' });
    expect(await pending).toBe(false);
    expect(panel().error).toBeNull();
    expect(panel().phase).toBe('idle');
    // Tampoco una respuesta buena que llega tarde deja resultado.
    const pending2 = detectZonesNow(slow, 'a', BED);
    resetZonesPanel();
    const report = makeReport();
    useSplitZonesSession.setState({ result: { objectId: 'a', meshFingerprint: 'fp', recipe: { method: 'branches', sensitivity: 0.1, edits: [] }, labels: new Int32Array(0), report } });
    rememberRequestLabels(lastId, new Int32Array([0, 1]));
    release({ id: 'x', ok: true, result: report });
    await pending2;
    expect(panel().result).toBeNull();
  });

  it('cambiar método o sensibilidad olvida lo detectado; el corte y las ediciones no usan una receta que no se detectó', async () => {
    await detectZonesNow(okRun, 'a', BED);
    setZonesSensitivity(0.3);
    expect(panel().result).toBeNull();
    sent = [];
    expect(await editZones(okRun, 'a', BED, { type: 'merge', zones: ['z1', 'z2'] })).toBe(false);
    expect(await cutByZones(okRun, 'a', BED, null, {})).toBeNull();
    expect(sent).toHaveLength(0);
    await detectZonesNow(okRun, 'a', BED);
    setZonesMethod('seams');
    expect(panel().result).toBeNull();
    setZonesMethod('branches');
    await detectZonesNow(okRun, 'a', BED);
    // Cambiar a lo mismo no olvida nada.
    setZonesSensitivity(0.3);
    expect(panel().result).not.toBeNull();
  });

  it('las ediciones y el corte mandan la receta y la huella con que se detectó lo mostrado', async () => {
    setZonesSensitivity(0.25);
    await detectZonesNow(okRun, 'a', BED);
    expect(params(0)).toMatchObject({ method: 'branches', sensitivity: 0.25 });
    expect(params(0).meshFingerprint).toBeUndefined();
    await editZones(okRun, 'a', BED, { type: 'redivide', zone: 'z2' });
    expect(params(1)).toMatchObject({ sensitivity: 0.25, meshFingerprint: 'fp', edits: [{ type: 'redivide', zone: 'z2' }] });
    await cutByZones(okRun, 'a', BED, null, { labels: 'none' });
    expect(sent[2].command).toBe('split_by_zones');
    expect(params(2)).toMatchObject({ sensitivity: 0.25, meshFingerprint: 'fp', connectorType: 'none', labels: 'none', edits: [{ type: 'redivide', zone: 'z2' }] });
  });

  it('cambiar la cama vuelve a resolver la misma receta con la cama nueva', async () => {
    await detectZonesNow(okRun, 'a', BED);
    await editZones(okRun, 'a', BED, { type: 'redivide', zone: 'z1' });
    const bigger = { ...BED, widthMm: 400 };
    await redetectForBed(okRun, 'a', bigger);
    expect(params(2)).toMatchObject({ bed: bigger, meshFingerprint: 'fp', edits: [{ type: 'redivide', zone: 'z1' }] });
    expect(panel().result?.bedKey).toContain('400');
  });

  it('toma las etiquetas de su propia petición: lo que otro cliente guarde en la sesión después no las cambia', async () => {
    const own = new Int32Array([1, 0, 1]);
    const racing: RunCommand = async (req) => {
      rememberRequestLabels(req.id, own);
      useSplitZonesSession.setState({ result: { objectId: 'a', meshFingerprint: 'otro', recipe: { method: 'seams', sensitivity: 0.4, edits: [] }, labels: new Int32Array([9]), report: makeReport('otro') } });
      return { id: 'x', ok: true, result: makeReport() };
    };
    expect(await detectZonesNow(racing, 'a', BED)).toBe(true);
    expect(panel().result?.labels).toBe(own);
    expect(panel().result?.meshFingerprint).toBe('fp');
  });

  it('una respuesta sin las etiquetas de su petición no se confirma: error con código del bus y sin resultado', async () => {
    const noLabels: RunCommand = async () => ({ id: 'x', ok: true, result: makeReport() });
    expect(await detectZonesNow(noLabels, 'a', BED)).toBe(false);
    expect(panel().result).toBeNull();
    expect(panel().error).toEqual({ message: '', code: 'failed' });
  });

  it('no parte una segunda operación mientras hay una en curso', async () => {
    let release: (v: Awaited<ReturnType<RunCommand>>) => void = () => undefined;
    const slow: RunCommand = () => new Promise((resolve) => { release = resolve; });
    const first = detectZonesNow(slow, 'a', BED);
    expect(await detectZonesNow(okRun, 'a', BED)).toBe(false);
    expect(await cutByZones(okRun, 'a', BED, null, {})).toBeNull();
    expect(sent).toHaveLength(0);
    release({ id: 'x', ok: false, error: 'fin', errorCode: 'failed' });
    await first;
  });

  it('si el recálculo por cama falla queda anotado para reintentar y la receta con sus ediciones sigue; el reintento lo limpia', async () => {
    await detectZonesNow(okRun, 'a', BED);
    await editZones(okRun, 'a', BED, { type: 'redivide', zone: 'z1' });
    const bigger = { ...BED, widthMm: 400 };
    const failing: RunCommand = async () => ({ id: 'x', ok: false, error: 'Sin memoria', errorCode: 'failed' });
    expect(await redetectForBed(failing, 'a', bigger)).toBe(false);
    expect(panel().recalcFailedBed).toBe(bedKeyOf(bigger));
    expect(panel().error?.message).toBe('Sin memoria');
    expect(panel().result?.edits).toEqual([{ type: 'redivide', zone: 'z1' }]);
    expect(await redetectForBed(okRun, 'a', bigger)).toBe(true);
    expect(panel().recalcFailedBed).toBeNull();
    expect(panel().result?.bedKey).toBe(bedKeyOf(bigger));
  });

  it('cerrar el panel no reinicia lo que otro cliente detectó', async () => {
    await detectZonesNow(okRun, 'a', BED);
    const spy = vi.fn();
    const unsub = useSplitZonesSession.subscribe(spy);
    resetZonesPanel();
    unsub();
    expect(spy).not.toHaveBeenCalled();
    expect(useSplitZonesSession.getState().result).not.toBeNull();
  });
});
