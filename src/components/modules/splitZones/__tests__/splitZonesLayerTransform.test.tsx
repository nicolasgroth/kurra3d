/**
 * @file src/components/modules/splitZones/__tests__/splitZonesLayerTransform.test.tsx
 * @description Capa de colores de «Por zonas» con el objeto fuera del origen: el motor detecta sobre la malla en mundo,
 * así que la capa compara la huella en mundo; con el objeto movido, girado o escalado antes de «Detectar» la figura se
 * colorea. Si el objeto se mueve o gira después de detectar, lo detectado se olvida (como al cambiar método o
 * sensibilidad): no queda una lista sin colores.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DetectZonesReport } from '../../../../core/bus/splitZonesSchema';
import { worldMeshOf } from '../../../../engine/measure/objectMeasure';
import { zonesMeshFingerprint } from '../../../../engine/zones/zoneFingerprint';
import { t } from '../../../../i18n';
import { setRequestedModule } from '../../../../store/modules/moduleStore';
import { resetZonesPanel, useSplitZonesPanel } from '../../../../store/modules/splitZones/splitZonesPanel';
import { rememberRequestLabels, resetSplitZonesSession } from '../../../../store/modules/splitZones/splitZonesSession';
import { useKuraStore } from '../../../../store/useKuraStore';
import { fakeBox } from '../../../../test/fakeObjects';
import type { SceneObject, Vec3 } from '../../../../types/kura';
import { SplitForBedPanel } from '../../../split/SplitForBedPanel';
import { ModuleViewportLayers } from '../../ModuleViewportLayers';

/** Tetraedro cerrado de 4 triángulos (la capa solo pinta si hay una etiqueta por triángulo). */
const TETRA = {
  positions: new Float32Array([0, 0, 0, 10, 0, 0, 0, 10, 0, 0, 0, 10]),
  indices: new Uint32Array([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]),
};
const zone = (id: string): DetectZonesReport['zones'][number] => ({
  id, name: null, color: '#ef4444', areaMm2: 1, areaPct: 100, triangles: 4, sizeMm: [10, 10, 10], pieceSizeMm: [10, 10, 10], fits: true, status: 'ok',
});

/** Como el motor: la huella del informe es la de la malla en mundo del objeto. */
const bus = vi.fn(async (req: { id: string; command: string; params: Record<string, unknown> }) => {
  const obj = useKuraStore.getState().objects[0];
  const rep = {
    objectId: obj.id, method: 'branches', sensitivity: 0.1, meshFingerprint: zonesMeshFingerprint(worldMeshOf(obj)),
    zones: [zone('z1')], boundaries: [], warnings: [], canCut: true, cutBlockers: [], mesh: { triangles: 4, shells: 1, openEdges: 0 },
  } as unknown as DetectZonesReport;
  rememberRequestLabels(req.id, new Int32Array(4));
  return { id: req.id, ok: true, result: rep };
});

const placed = (position: Vec3, rotation: Vec3 = [0, 0, 0], scale: Vec3 = [1, 1, 1]): SceneObject => ({
  ...fakeBox('a', 'Muñeco', 10), mesh: TETRA, position, rotation, scale,
});
const layer = () => document.querySelector('[name="split-zones-layer"]');
const rows = () => document.querySelectorAll('.kura-zones-row');

async function openAndDetect() {
  render(<><SplitForBedPanel open onClose={() => undefined} /><ModuleViewportLayers /></>);
  fireEvent.change(screen.getByLabelText(t('es', 'split.strategy')), { target: { value: 'zones' } });
  fireEvent.click(screen.getByRole('button', { name: t('es', 'zones.panel.detect') }));
  await screen.findByTestId('zones-summary');
}

function setObject(obj: SceneObject) {
  act(() => useKuraStore.setState({ objects: [obj] } as never));
}

beforeEach(() => {
  bus.mockClear();
  act(() => {
    setRequestedModule('kura.split-zones', true);
    resetZonesPanel();
    useKuraStore.setState({
      language: 'es', objects: [placed([0, 0, 0])], selectedIds: ['a'], busyOperation: null,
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

describe('capa de colores con el objeto fuera del origen', () => {
  it('movido antes de detectar: la figura se colorea', async () => {
    setObject(placed([40, 5, -20]));
    await openAndDetect();
    expect(rows()).toHaveLength(1);
    expect(layer()).not.toBeNull();
  });

  it('girado y escalado antes de detectar: la figura se colorea', async () => {
    setObject(placed([0, 0, 0], [0.4, 1.1, 0], [1.5, 1, 2]));
    await openAndDetect();
    expect(layer()).not.toBeNull();
  });

  it('mover o girar después de detectar olvida lo detectado: sin lista vieja ni capa', async () => {
    await openAndDetect();
    expect(layer()).not.toBeNull();
    setObject(placed([15, 0, 0]));
    expect(rows()).toHaveLength(0);
    expect(layer()).toBeNull();
    expect(useSplitZonesPanel.getState().result).toBeNull();
    expect(screen.getByText(t('es', 'zones.list.empty'))).toBeTruthy();
    // Se puede volver a detectar con el objeto en su lugar nuevo, y girarlo después también lo olvida.
    fireEvent.click(screen.getByRole('button', { name: t('es', 'zones.panel.detect') }));
    await screen.findByTestId('zones-summary');
    expect(layer()).not.toBeNull();
    setObject(placed([15, 0, 0], [0, 0.5, 0]));
    expect(useSplitZonesPanel.getState().result).toBeNull();
  });

  it('cambiar algo que no es la malla ni la transformación no olvida lo detectado', async () => {
    await openAndDetect();
    act(() => useKuraStore.setState({ objects: [{ ...useKuraStore.getState().objects[0], color: '#000000' }] } as never));
    expect(rows()).toHaveLength(1);
    expect(layer()).not.toBeNull();
  });
});
