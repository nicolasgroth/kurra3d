/**
 * @file src/store/modules/__tests__/splitZonesModule.test.ts
 * @description Criterio 10 de «Dividir por zonas» (lote 1), lado de la app: el módulo `kura.split-zones` nace apagado
 * (`detect_zones` responde `module-disabled`); encendido, el comando da las 6 zonas del muñeco en ejes del usuario
 * (igual que `detectZonesInProcess`, el camino del servidor MCP sin app),
 * sin tocar la escena ni el historial; rechaza parámetros fuera de rango, un objeto o una zona que no existen y una
 * huella vieja (`ZONES_STALE`); dos detecciones a la vez sobre objetos distintos responden las dos, y si el módulo se
 * apaga mientras calcula responde `module-disabled` y olvida la sesión.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { detectZonesInProcess } from '../../../core/bus/splitZonesSchema';
import { makeObject } from '../../../engine/__tests__/geometryTestUtils';
import { boxWithNubMesh, mannequinMesh } from '../../../engine/zones/__tests__/zoneFixtures';
import { useKuraStore } from '../../useKuraStore';
import { store } from '../../__tests__/storeTestUtils';
import { setModuleEnabled } from '../moduleActions';
import { isModuleEnabled } from '../moduleStore';
import { expectRequestLabels, takeRequestLabels, useSplitZonesSession } from '../splitZones/splitZonesSession';
import { runCommand, useModuleTestEnvironment } from './moduleTestUtils';

const ID = 'kura.split-zones';

useModuleTestEnvironment();

async function withMannequin(): Promise<void> {
  useKuraStore.setState({ objects: [makeObject('muneco', await mannequinMesh())] });
}

describe('detect_zones en la app', () => {
  it('nace apagado: responde module-disabled y no calcula', async () => {
    await withMannequin();
    expect(isModuleEnabled(ID)).toBe(false);
    const res = await runCommand('detect_zones', { objectId: 'muneco' });
    expect(res).toMatchObject({ ok: false, errorCode: 'module-disabled' });
    expect(useSplitZonesSession.getState().result).toBeNull();
  });

  it('encendido: 6 zonas del muñeco en ejes del usuario, sin tocar la escena ni el historial', async () => {
    await withMannequin();
    setModuleEnabled(ID, true);
    const before = store().objects;
    const params = { objectId: 'muneco', bed: { widthMm: 50, depthMm: 50, heightMm: 50 } };
    const res = await runCommand('detect_zones', params);
    expect(res.ok).toBe(true);
    // Lo mismo que el servidor MCP sin app (su prueba compara la herramienta con esta misma referencia).
    expect(res.result).toEqual(await detectZonesInProcess(params, () => store().objects[0]));
    const report = res.result as { zones: Array<{ id: string; sizeMm: number[]; status: string }>; boundaries: Array<{ status: string }>; meshFingerprint: string; canCut: boolean };
    expect(report.zones).toHaveLength(6);
    // El núcleo (z1) es lo más alto: Z del usuario es su tercera medida (del torso a la cabeza, unos 100 mm).
    expect(report.zones[0].sizeMm[2]).toBeGreaterThan(report.zones[0].sizeMm[1]);
    expect(report.boundaries.every((b) => b.status === 'ok')).toBe(true);
    expect(report.zones.filter((z) => z.status === 'too-big')).toHaveLength(3);
    expect(report.canCut).toBe(true);
    expect(store().objects).toBe(before);
    expect(store().past).toHaveLength(0);
    const session = useSplitZonesSession.getState().result;
    expect(session?.objectId).toBe('muneco');
    expect(session?.meshFingerprint).toBe(report.meshFingerprint);
    expect(session?.labels.length).toBe(store().objects[0].mesh.indices.length / 3);
    // Una petición que no emitió el panel (aquí, la de la prueba) no deja etiquetas guardadas.
    expect(takeRequestLabels('t_detect_zones')).toBeUndefined();
    // Las de una petición que el panel espera quedan por su id (las recoge una sola vez) y la respuesta no las lleva.
    expectRequestLabels('t_detect_zones');
    expect((await runCommand('detect_zones', params)).ok).toBe(true);
    expect(takeRequestLabels('t_detect_zones')).toBe(useSplitZonesSession.getState().result?.labels);
    expect(takeRequestLabels('t_detect_zones')).toBeUndefined();
    expect(JSON.stringify(res.result)).not.toContain('labels');
  }, 60_000);

  it('rechaza fuera de rango, objeto o zona que no existe y una huella vieja', async () => {
    await withMannequin();
    setModuleEnabled(ID, true);
    expect(await runCommand('detect_zones', { objectId: 'muneco', sensitivity: 0.9 })).toMatchObject({ ok: false, errorCode: 'invalid-params' });
    expect(await runCommand('detect_zones', { objectId: 'muneco', edits: [{ type: 'merge', zones: ['z1'] }] }))
      .toMatchObject({ ok: false, errorCode: 'invalid-params' });
    expect(await runCommand('detect_zones', { objectId: 'muneco', bogus: 1 })).toMatchObject({ ok: false, errorCode: 'invalid-params' });
    expect(await runCommand('detect_zones', { objectId: 'nada' })).toMatchObject({ ok: false, errorCode: 'not-found' });
    expect(await runCommand('detect_zones', { objectId: 'muneco', edits: [{ type: 'redivide', zone: 'z9' }] }))
      .toMatchObject({ ok: false, errorCode: 'ZONES_UNKNOWN_ZONE' });
    const first = await runCommand('detect_zones', { objectId: 'muneco' });
    const fingerprint = (first.result as { meshFingerprint: string }).meshFingerprint;
    expect(await runCommand('detect_zones', { objectId: 'muneco', meshFingerprint: fingerprint })).toMatchObject({ ok: true });
    useKuraStore.setState({ objects: store().objects.map((o) => ({ ...o, position: [5, 0, 0] })) });
    const stale = await runCommand('detect_zones', { objectId: 'muneco', meshFingerprint: fingerprint });
    expect(stale).toMatchObject({ ok: false, errorCode: 'ZONES_STALE' });
  }, 60_000);

  it('dos detecciones a la vez sobre objetos distintos responden las dos', async () => {
    useKuraStore.setState({ objects: [makeObject('caja', await boxWithNubMesh()), makeObject('otra', await boxWithNubMesh(), { position: [80, 0, 0] })] });
    setModuleEnabled(ID, true);
    const [a, b] = await Promise.all([runCommand('detect_zones', { objectId: 'caja' }), runCommand('detect_zones', { objectId: 'otra' })]);
    expect(a).toMatchObject({ ok: true, result: { objectId: 'caja' } });
    expect(b).toMatchObject({ ok: true, result: { objectId: 'otra' } });
  }, 60_000);

  it('apagar el módulo mientras calcula responde module-disabled y olvida la sesión', async () => {
    await withMannequin();
    setModuleEnabled(ID, true);
    const pending = runCommand('detect_zones', { objectId: 'muneco' });
    setModuleEnabled(ID, false);
    expect(await pending).toMatchObject({ ok: false, errorCode: 'module-disabled' });
    expect(useSplitZonesSession.getState().result).toBeNull();
  }, 60_000);
});
