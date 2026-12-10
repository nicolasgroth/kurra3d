/**
 * @file src/components/__tests__/projectFileLimitNotice.test.tsx
 * @description El aviso de «no cabe en un archivo de proyecto» aparece en el pie apenas la escena supera un límite
 * real del `.kura`, deja un solo mensaje al aparecer (no uno por cada cambio) y se va cuando la escena vuelve a caber.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { ProjectFileLimitNotice } from '../ProjectFileLimitNotice';
import { MAX_TRIANGLES_PER_MESH } from '../../project/codecLimits';
import { useKuraStore } from '../../store/useKuraStore';
import type { MeshData, SceneObject } from '../../types/kura';

const mesh = (triangles: number): MeshData => ({
  positions: { length: triangles * 3, byteLength: triangles * 6 } as unknown as Float32Array,
  indices: { length: triangles * 3, byteLength: triangles * 12 } as unknown as Uint32Array,
});
const object = (id: string, triangles: number): SceneObject => ({
  id, name: id, source: 'imported', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], color: '#808080',
  role: 'solid', visible: true, locked: false, mesh: mesh(triangles),
  stats: { triangles, vertices: triangles / 2, isManifold: true, volumeMm3: 1, dimensionsMm: [1, 1, 1] },
});
const warnings = () => useKuraStore.getState().toasts.filter((m) => m.kind === 'warning');

afterEach(() => {
  cleanup();
  useKuraStore.setState({ objects: [], past: [], future: [], toasts: [] });
});

describe('aviso de que la escena no cabe en un archivo de proyecto', () => {
  it('aparece al superar el límite, avisa una vez y se va al volver a caber', () => {
    useKuraStore.setState({ language: 'es', objects: [object('chica', 1000)], past: [], future: [], toasts: [] });
    render(<ProjectFileLimitNotice />);
    expect(screen.queryByTestId('project-file-limit')).toBeNull();

    act(() => useKuraStore.setState({ objects: [object('enorme', MAX_TRIANGLES_PER_MESH + 2)] }));
    const notice = screen.getByTestId('project-file-limit');
    expect(notice.textContent).toContain('No cabe en un archivo de proyecto');
    expect(notice.textContent).toContain('«enorme»');
    expect(notice.textContent).toContain('Exporta las piezas');
    expect(warnings()).toHaveLength(1);

    act(() => useKuraStore.setState({ objects: [object('enorme', MAX_TRIANGLES_PER_MESH + 4)] }));
    expect(warnings()).toHaveLength(1);

    act(() => useKuraStore.setState({ objects: [object('chica', 1000)] }));
    expect(screen.queryByTestId('project-file-limit')).toBeNull();
  });
});
