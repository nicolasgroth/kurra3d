/**
 * @file src/components/inspector/__tests__/tinyShellsNote.test.tsx
 * @description Botón «Quitar diminutos» junto a «N cuerpos sueltos diminutos»: en el estado «Malla» de una malla cerrada
 * y limpia (sigue con el visto, los diminutos no son un defecto) y en el diagnóstico del panel de análisis; el botón
 * repara con `removeTinyShells: true`. Sin diminutos no aparece.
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
import { MeshRepairSummary } from '../MeshRepairSummary';
import { MeshStatusStat } from '../MeshStatusStat';

const diagnosis = (over: Partial<MeshDiagnosis>): MeshDiagnosis => ({
  triangles: 2196, closed: true, clean: true, boundaryEdges: 0, holeCount: 0, holes: [], nonManifoldEdges: 0, misorientedEdges: 0,
  invertedShells: 0, unverifiedShells: 0, duplicateFaces: 0, degenerateFaces: 0, shells: 61, tinyShells: 0,
  openEdgeSegments: new Float32Array(0), ...over,
});

function setup(d: MeshDiagnosis, over: { locked?: boolean; busy?: string } = {}) {
  const obj = { ...fakeBox('a', 'A'), locked: over.locked ?? false };
  const repair = vi.fn(async () => null);
  useKuraStore.setState({
    language: 'es', objects: [obj], selectedIds: ['a'], busyOperation: over.busy ?? null, diagnoseObjectMesh: vi.fn(async () => null), repairObjectMesh: repair,
    meshDiagnosis: { objectId: 'a', mesh: obj.mesh, diagnosis: d, highlight: false },
  } as never);
  return { obj, repair };
}

afterEach(cleanup);

describe('Quitar diminutos', () => {
  it('malla cerrada y limpia con 60 diminutos: la línea, el botón y el visto verde', async () => {
    const { obj, repair } = setup(diagnosis({ tinyShells: 60 }));
    render(<MeshStatusStat primary={obj} />);
    const root = screen.getByTestId('mesh-status');
    expect(root.querySelector('.kura-badge-ok')).not.toBeNull();
    expect(screen.getByTestId('tiny-shells-note').textContent).toContain('60 cuerpos sueltos diminutos');
    expect(screen.queryByRole('button', { name: t('es', 'repair.action') })).toBeNull();
    await act(async () => {
      screen.getByRole('button', { name: t('es', 'repair.tiny.action') }).click();
    });
    expect(repair).toHaveBeenCalledWith('a', { removeTinyShells: true });
  });

  it('sin diminutos no aparece', () => {
    const { obj } = setup(diagnosis({}));
    render(<MeshStatusStat primary={obj} />);
    expect(screen.queryByTestId('tiny-shells-note')).toBeNull();
  });

  it('en el diagnóstico del panel de análisis, junto a la línea', async () => {
    const { obj, repair } = setup(diagnosis({ closed: false, clean: false, boundaryEdges: 4, holeCount: 1, tinyShells: 3 }));
    render(<MeshRepairSummary primary={obj} />);
    const note = screen.getByTestId('tiny-shells-note');
    expect(note.textContent).toContain('3 cuerpos sueltos diminutos');
    await act(async () => {
      note.querySelector('button')!.click();
    });
    expect(repair).toHaveBeenCalledWith('a', { removeTinyShells: true });
  });

  it('el botón queda desactivado con la pieza bloqueada o con una operación en curso', () => {
    for (const over of [{ locked: true }, { busy: 'repair' }]) {
      const { obj } = setup(diagnosis({ tinyShells: 60 }), over);
      render(<MeshStatusStat primary={obj} />);
      expect(screen.getByRole('button', { name: t('es', 'repair.tiny.action') }).hasAttribute('disabled')).toBe(true);
      cleanup();
    }
  });
});
