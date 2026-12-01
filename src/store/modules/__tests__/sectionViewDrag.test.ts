/**
 * @file src/store/modules/__tests__/sectionViewDrag.test.ts
 * @description Trabajo por paso del deslizador de la Vista de corte (hallazgo 1 de la ronda 1): mover el plano en
 * horizontal o en vertical y cambiar de orientación no vuelve a recorrer las mallas (la caja de cada pieza se mide una
 * vez), no corta ninguna malla (la tapa se calcula aparte, al soltar) y cuesta lo mismo con una pieza grande que con
 * una chica. Un arrastre del plano horizontal (que vive en el proyecto) escribe un solo borrador de recuperación al
 * final, con la posición final: el borrador sigue guardando `sectionPlane` sin reescribirse en cada paso.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStore } from 'zustand/vanilla';
import * as overlap from '../../../core/scene/overlap';
import { makeObject } from '../../../engine/__tests__/geometryTestUtils';
import { boxMesh, sphereMesh } from '../../../engine/section/__tests__/sectionFixtures';
import * as slicing from '../../../engine/section/sliceMesh';
import { startProjectRecovery } from '../../../project/projectRecoveryAutosave';
import { writeRecoveryDocument } from '../../../project/recoveryDraftStore';
import { fakeBox } from '../../../test/fakeObjects';
import { captureProject, useKuraStore, type KuraStoreState } from '../../useKuraStore';
import { resetStore, store } from '../../__tests__/storeTestUtils';
import { applySectionViewPatch } from '../sectionView/sectionViewCommands';
import { sectionPositionRange } from '../sectionView/sectionViewRange';
import { effectiveSectionView, resetSectionViewSession, useSectionViewSession } from '../sectionView/sectionViewSession';

vi.mock('../../../core/scene/overlap', async (original) => {
  const real = await original<typeof import('../../../core/scene/overlap')>();
  return { ...real, worldBox: vi.fn(real.worldBox) };
});
vi.mock('../../../engine/section/sliceMesh', async (original) => {
  const real = await original<typeof import('../../../engine/section/sliceMesh')>();
  return { ...real, sliceMesh: vi.fn(real.sliceMesh) };
});
vi.mock('../../../project/recoveryDraftStore', async (original) => ({
  ...(await original<typeof import('../../../project/recoveryDraftStore')>()),
  writeRecoveryDocument: vi.fn(),
  cleanupRecoveryStorage: vi.fn(async () => ({ removedBlocks: 0, removedDrafts: 0 })),
}));
vi.mock('../../../project/projectRecoveryStorage', () => ({ discardRecoveryDraft: vi.fn(async () => true) }));

const STEPS = 200;

/** Un paso del deslizador como lo hace el panel: cambia la posición y vuelve a pedir el recorrido. */
function drag(from: number, step: number) {
  for (let i = 0; i < STEPS; i++) {
    applySectionViewPatch(store(), { positionMm: from + i * step });
    const s = store();
    sectionPositionRange(s.objects, effectiveSectionView(s, useSectionViewSession.getState()).spec, s.printerProfile);
  }
}

beforeEach(async () => {
  resetSectionViewSession();
  await resetStore();
  useKuraStore.setState({ sectionPlane: { enabled: true, heightMm: 25 } });
  vi.mocked(overlap.worldBox).mockClear();
  vi.mocked(slicing.sliceMesh).mockClear();
});
afterEach(() => resetSectionViewSession());

describe('trabajo por paso del deslizador (hallazgo 1)', () => {
  it('mover el plano y cambiar de orientación no recorre las mallas ni corta ninguna', () => {
    useKuraStore.setState({ objects: [makeObject('a', boxMesh(20), { position: [0, 10, 0] }), makeObject('b', sphereMesh(10), { position: [40, 10, 0] })] });
    drag(0, 0.1);
    applySectionViewPatch(store(), { orientation: 'front' });
    drag(-10, 0.1);
    applySectionViewPatch(store(), { orientation: 'tilted', tiltDeg: 30 });
    drag(-10, 0.1);
    // Una medición de caja por pieza en todo el arrastre (queda guardada por objeto) y ningún corte.
    expect(vi.mocked(overlap.worldBox).mock.calls.length).toBeLessThanOrEqual(2);
    expect(slicing.sliceMesh).not.toHaveBeenCalled();
  });

  it('el costo por paso no depende del tamaño de la malla', () => {
    useKuraStore.setState({ objects: [makeObject('grande', sphereMesh(25, 512), { position: [0, 25, 0] })] });
    drag(0, 0.25); // calienta y mide la caja una vez
    const t0 = performance.now();
    drag(0, 0.25);
    applySectionViewPatch(store(), { orientation: 'side' });
    drag(-20, 0.2);
    const perStep = (performance.now() - t0) / (2 * STEPS);
    expect(perStep).toBeLessThan(2);
  });
});

describe('borrador de recuperación durante un arrastre (hallazgo 1)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(writeRecoveryDocument).mockReset();
    vi.mocked(writeRecoveryDocument).mockResolvedValue({ blocksWritten: 0, bytesWritten: 0, historyDropped: false });
  });
  afterEach(() => vi.useRealTimers());

  it('cien pasos del plano horizontal escriben un solo borrador, con la posición final', async () => {
    const initial = { ...useKuraStore.getInitialState(), engineReady: true, objects: [fakeBox('a', 'Caja 1')] };
    const vanilla = createStore<KuraStoreState>()(() => ({ ...initial, savedProject: captureProject(initial) }));
    const controller = startProjectRecovery(vi.fn(), vanilla);
    for (let i = 1; i <= 100; i++) {
      vanilla.setState({ sectionPlane: { enabled: true, heightMm: i / 2 } });
      await vi.advanceTimersByTimeAsync(20);
    }
    expect(writeRecoveryDocument).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1500);
    expect(writeRecoveryDocument).toHaveBeenCalledOnce();
    expect(vi.mocked(writeRecoveryDocument).mock.calls[0][1]).toMatchObject({ sectionPlane: { enabled: true, heightMm: 50 } });
    controller.stop();
  });
});
