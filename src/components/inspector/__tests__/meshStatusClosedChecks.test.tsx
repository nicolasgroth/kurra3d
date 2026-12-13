/**
 * @file src/components/inspector/__tests__/meshStatusClosedChecks.test.tsx
 * @description Estado «Malla» del inspector para una malla cerrada (`MeshStatusStat`): pide el diagnóstico en segundo
 * plano; si trae partes al revés o sin verificar lo dice en simple, sin el visto verde y con «Reparar malla»; si no,
 * se ve como siempre («Cerrada» con el visto y sin botones). El diagnóstico se pide una vez por versión de la malla.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MeshDiagnosis } from '../../../engine';
import { t } from '../../../i18n';
import { useKuraStore } from '../../../store/useKuraStore';
import { fakeBox } from '../../../test/fakeObjects';
import { MeshStatusStat } from '../MeshStatusStat';

const diagnosis = (over: Partial<MeshDiagnosis>): MeshDiagnosis => ({
  triangles: 12, closed: true, clean: true, boundaryEdges: 0, holeCount: 0, holes: [], nonManifoldEdges: 0, misorientedEdges: 0,
  invertedShells: 0, unverifiedShells: 0, duplicateFaces: 0, degenerateFaces: 0, shells: 500, tinyShells: 0,
  openEdgeSegments: new Float32Array(0), ...over,
});

function show(d: MeshDiagnosis | null) {
  const obj = fakeBox('a', 'A');
  const diagnose = vi.fn(async () => null);
  useKuraStore.setState({
    language: 'es', objects: [obj], selectedIds: ['a'], busyOperation: null, diagnoseObjectMesh: diagnose, repairObjectMesh: vi.fn(async () => null),
    meshDiagnosis: d ? { objectId: 'a', mesh: obj.mesh, diagnosis: d, highlight: false } : null,
  } as never);
  render(<MeshStatusStat primary={obj} />);
  return { root: screen.getByTestId('mesh-status'), diagnose };
}

afterEach(cleanup);

describe('estado de la malla cerrada', () => {
  it('sin diagnóstico todavía: lo pide en segundo plano y se ve como siempre', () => {
    const { root, diagnose } = show(null);
    expect(diagnose).toHaveBeenCalledWith('a', { highlight: false, background: true });
    expect(root.querySelector('.kura-badge-ok')?.textContent).toBe(t('es', 'realesUi.mesh.closed'));
    expect(root.querySelector('button')).toBeNull();
  });

  it('diagnóstico limpio: «Cerrada» con el visto, sin avisos ni botones', () => {
    const { root, diagnose } = show(diagnosis({}));
    expect(diagnose).not.toHaveBeenCalled();
    expect(root.querySelector('.kura-badge-ok')?.textContent).toBe(t('es', 'realesUi.mesh.closed'));
    expect(screen.queryByTestId('mesh-status-notes')).toBeNull();
    expect(root.querySelector('button')).toBeNull();
  });

  it('4 partes al revés: lo dice, sin visto verde, y ofrece Reparar', async () => {
    const { root } = show(diagnosis({ invertedShells: 4, clean: false }));
    expect(root.querySelector('.kura-badge-ok')).toBeNull();
    expect(root.querySelector('.kura-badge-warn')?.textContent).toBe(t('es', 'realesUi.mesh.closed'));
    expect(screen.getByTestId('mesh-status-notes').textContent).toBe('4 partes al revés');
    const repair = useKuraStore.getState().repairObjectMesh as ReturnType<typeof vi.fn>;
    await act(async () => {
      screen.getByRole('button', { name: t('es', 'repair.action') }).click();
    });
    expect(repair).toHaveBeenCalledWith('a');
  });

  it('partes sin verificar: lo dice con la cantidad', () => {
    show(diagnosis({ unverifiedShells: 12, clean: false }));
    expect(screen.getByTestId('mesh-status-notes').textContent).toBe(t('es', 'repair.diag.unverified', { count: '12' }));
  });
});
