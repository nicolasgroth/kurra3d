/**
 * @file src/store/modules/__tests__/detailMemory.test.ts
 * @description Criterio 10 del lote 1 de «Detallar» en la app: con el crecimiento de memoria del WASM rechazado
 * (`devGrowLimit`), `detail_mesh` responde `ENGINE_OUT_OF_MEMORY`, la escena y el historial quedan iguales y la
 * operación siguiente funciona. Archivo propio: instala el rechazo antes de que el motor envuelva `grow`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, describe, expect, it } from 'vitest';
import type { DetailMeshResponse } from '../../../core/bus/detailSchema';
import { installGrowRefusal, setGrowRefusal } from '../../../engine/devGrowLimit';
import { uvSphere } from '../../../engine/__tests__/detailFixtures';
import { makeObject } from '../../../engine/__tests__/geometryTestUtils';
import { discardManifoldModule } from '../../../engine/manifoldKernel';
import { useKuraStore } from '../../useKuraStore';
import { store } from '../../__tests__/storeTestUtils';
import { setModuleEnabled } from '../moduleActions';
import { runCommand, useModuleTestEnvironment } from './moduleTestUtils';

// Antes de que el motor envuelva `grow`: el rechazo llega como uno de la plataforma.
installGrowRefusal();

const INITIAL_HEAP = 16 * 1024 * 1024;
/** Esfera grande con tolerancia fina: la subdivisión llega a cientos de miles de triángulos y tiene que crecer. */
const HEAVY = { objectId: 'pieza', toleranceMm: 0.005, maxTriangles: 400_000 };

useModuleTestEnvironment();

describe('detail_mesh con la memoria del WASM agotada (criterio 10)', () => {
  afterEach(() => setGrowRefusal(null));

  it('da ENGINE_OUT_OF_MEMORY, la escena y el historial quedan iguales y la operación siguiente funciona', async () => {
    useKuraStore.setState({ objects: [{ ...makeObject('pieza', uvSphere(60, 24, 12)), name: 'Pieza' }] });
    setModuleEnabled('kura.detail', true);
    const before = store().objects;
    discardManifoldModule(); // heap inicial: la subdivisión tiene que crecer
    setGrowRefusal({ aboveBytes: INITIAL_HEAP });
    const failed = await runCommand('detail_mesh', HEAVY);
    expect(failed).toMatchObject({ ok: false, errorCode: 'ENGINE_OUT_OF_MEMORY' });
    expect(store().objects).toBe(before);
    expect(store().past).toHaveLength(0);
    expect(store().busyOperation).toBeNull();

    setGrowRefusal(null);
    const ok = await runCommand('detail_mesh', HEAVY);
    expect(ok.ok, ok.error).toBe(true);
    expect((ok.result as DetailMeshResponse).applied).toBe(true);
    expect(store().objects[0].mesh.indices.length).toBeGreaterThan(before[0].mesh.indices.length);
    expect(store().past).toHaveLength(1);
  }, 120_000);
});
