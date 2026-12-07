/**
 * @file src/store/modules/__tests__/splitZonesBodies.test.ts
 * @description «Dividir por zonas» con dos cuerpos sueltos en la app (consulta 18): el comando `detect_zones` da lo mismo
 * que el camino sin app (`detectZonesInProcess`, el del servidor MCP), con la base entera y el aviso
 * `ZONES_BODIES_KEPT_WHOLE`, y al volver a dividirla, sin aviso. La receta (con sus ediciones) vive solo en la sesión
 * del panel: el `.kura` que se guarda no la lleva, así que una receta vieja nunca vuelve desde un archivo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { detectZonesInProcess } from '../../../core/bus/splitZonesSchema';
import { makeObject } from '../../../engine/__tests__/geometryTestUtils';
import { coarseMannequinMesh, concatMeshes, reliefBaseMesh } from '../../../engine/zones/__tests__/zoneFixtures';
import { decodeProject, encodeProject } from '../../../project/projectCodec';
import { captureProject } from '../../projectDocument';
import { useKuraStore } from '../../useKuraStore';
import { store } from '../../__tests__/storeTestUtils';
import { setModuleEnabled } from '../moduleActions';
import { useSplitZonesSession } from '../splitZones/splitZonesSession';
import { runCommand, useModuleTestEnvironment } from './moduleTestUtils';

useModuleTestEnvironment();

type Report = { zones: Array<{ id: string }>; warnings: Array<{ code: string; zones?: string[]; params?: Record<string, unknown> }> };

describe('detect_zones con dos cuerpos sueltos en la app', () => {
  it('da lo mismo que sin la app, con la base entera y su aviso, y el .kura no guarda la receta', async () => {
    useKuraStore.setState({ objects: [makeObject('dos', concatMeshes(await coarseMannequinMesh(), await reliefBaseMesh()))] });
    setModuleEnabled('kura.split-zones', true);
    const first = await runCommand('detect_zones', { objectId: 'dos' });
    expect(first.ok).toBe(true);
    expect(first.result).toEqual(await detectZonesInProcess({ objectId: 'dos' }, () => store().objects[0]));
    const kept = (first.result as Report).warnings.find((w) => w.code === 'ZONES_BODIES_KEPT_WHOLE');
    expect(kept?.params).toEqual({ count: 1 });

    const params = { objectId: 'dos', edits: [{ type: 'redivide', zone: kept!.zones![0] }] };
    const again = await runCommand('detect_zones', params);
    expect(again.result).toEqual(await detectZonesInProcess(params, () => store().objects[0]));
    expect((again.result as Report).warnings.some((w) => w.code === 'ZONES_BODIES_KEPT_WHOLE')).toBe(false);
    expect(useSplitZonesSession.getState().result?.recipe.edits).toEqual(params.edits);

    // Lo que se guarda en el `.kura`: ni la receta, ni sus ediciones, ni el aviso, ni la huella de la detección.
    const saved = decodeProject(encodeProject(captureProject(store())));
    const json = JSON.stringify(saved, (_k, v: unknown) => (ArrayBuffer.isView(v) ? undefined : v));
    expect(json).not.toMatch(/redivide|ZONES_BODIES_KEPT_WHOLE|branches/);
    expect(json).not.toContain(useSplitZonesSession.getState().result!.meshFingerprint);
  }, 60_000);
});
