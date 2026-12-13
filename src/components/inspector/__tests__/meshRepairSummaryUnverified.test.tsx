/**
 * @file src/components/inspector/__tests__/meshRepairSummaryUnverified.test.tsx
 * @description Estado de la malla en el panel de análisis (`MeshRepairSummary`): cuando quedan partes con la orientación
 * sin verificar lo dice en simple, con la cantidad y sin «Sólido cerrado»; con 0 no muestra nada nuevo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MeshDiagnosis } from '../../../engine';
import { t } from '../../../i18n';
import { useKuraStore } from '../../../store/useKuraStore';
import { fakeBox } from '../../../test/fakeObjects';
import { MeshRepairSummary } from '../MeshRepairSummary';

const diagnosis = (over: Partial<MeshDiagnosis>): MeshDiagnosis => ({
  triangles: 1200, closed: true, clean: true, boundaryEdges: 0, holeCount: 0, holes: [], nonManifoldEdges: 0, misorientedEdges: 0,
  invertedShells: 0, unverifiedShells: 0, duplicateFaces: 0, degenerateFaces: 0, shells: 100, tinyShells: 0,
  openEdgeSegments: new Float32Array(0), ...over,
});

function show(d: MeshDiagnosis) {
  const obj = fakeBox('a', 'A');
  useKuraStore.setState({
    language: 'es', objects: [obj], busyOperation: null, diagnoseObjectMesh: vi.fn(async () => null), repairObjectMesh: vi.fn(async () => null),
    meshDiagnosis: { objectId: 'a', mesh: obj.mesh, diagnosis: d },
  } as never);
  render(<MeshRepairSummary primary={obj} />);
  return screen.getByTestId('mesh-repair-summary').textContent ?? '';
}

afterEach(cleanup);

describe('MeshRepairSummary: partes sin verificar', () => {
  it('con 0 no muestra nada nuevo', () => {
    const text = show(diagnosis({}));
    expect(text).toContain(t('es', 'repair.diag.closed'));
    expect(text).not.toContain('sin verificar');
  });

  it('con partes sin verificar lo dice con la cantidad y no afirma sólido cerrado', () => {
    const text = show(diagnosis({ clean: false, unverifiedShells: 484 }));
    expect(text).toContain(t('es', 'repair.diag.unverified', { count: '484' }));
    expect(text).not.toContain(t('es', 'repair.diag.closed'));
  });
});
