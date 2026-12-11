/**
 * @file src/components/__tests__/projectFileLimitNotice.test.tsx
 * @description El aviso de «no cabe en un archivo de proyecto» aparece en el pie apenas la escena supera un límite
 * real del `.kura`, deja un solo mensaje al aparecer (no uno por cada cambio) y se va cuando la escena vuelve a caber.
 * Un historial de pintura que no cabe entero ya no lo dispara: sale una sola vez por proyecto abierto el aviso de modelo
 * grande con los pasos que guardará el archivo (en es y en), de nuevo tras Nuevo, y nunca en un modelo chico.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { ProjectFileLimitNotice } from '../ProjectFileLimitNotice';
import { MAX_TOTAL_TRIANGLES, MAX_TRIANGLES_PER_MESH } from '../../project/codecLimits';
import type { HistoryStep } from '../../store/historySteps';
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
/** Mensajes de información emitidos (la lista visible puede reemplazar uno anterior por otro igual de tipo). */
const emitted = new Map<string, { kind: string; text: string }>();
useKuraStore.subscribe((state) => state.toasts.forEach((m) => emitted.set(m.id, m)));
const infos = () => [...emitted.values()].filter((m) => m.kind === 'info');

/** Trazos de pintura sobre `obj` (para la cuenta del archivo, cada uno es una malla nueva de la pieza). */
const strokes = (obj: SceneObject, count: number): HistoryStep[] => Array.from({ length: count }, () => ({
  kind: 'paintDelta', objectId: obj.id, indices: obj.mesh.indices,
  delta: { triangleCount: obj.stats.triangles, faces: new Uint32Array(1), palette: ['#ff0000'], before: new Uint16Array(1), after: new Uint16Array(1), beforePainted: false, afterPainted: true },
}) as HistoryStep);

afterEach(() => {
  cleanup();
  useKuraStore.setState({ objects: [], past: [], future: [], toasts: [] });
  emitted.clear();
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

  it('un historial que no cabe entero no dispara el aviso del pie: avisa una vez por proyecto los pasos que guardará', () => {
    // Pieza de 2 millones: en el archivo caben la escena y 9 trazos (cada uno cuenta la pieza entera).
    const grande = object('grande', 2_000_000);
    const fitting = Math.floor(MAX_TOTAL_TRIANGLES / 2_000_000) - 1;
    useKuraStore.setState({ language: 'es', objects: [grande], past: strokes(grande, 3), future: [], toasts: [] });
    render(<ProjectFileLimitNotice />);
    expect(infos()).toHaveLength(0);

    act(() => useKuraStore.setState({ past: strokes(grande, 15) }));
    expect(screen.queryByTestId('project-file-limit')).toBeNull();
    expect(warnings()).toHaveLength(0);
    expect(infos().map((m) => m.text)).toEqual([
      `Modelo grande: el archivo del proyecto guardará solo los últimos ${fitting} pasos de Deshacer. En esta sesión el historial sigue completo.`,
    ]);

    // Más trazos en el mismo proyecto: no se repite.
    act(() => useKuraStore.setState({ past: strokes(grande, 16) }));
    act(() => useKuraStore.setState({ past: strokes(grande, 17) }));
    expect(infos()).toHaveLength(1);

    // Otro proyecto (Nuevo, Abrir y Recuperar cambian el borrador): vuelve a avisar, en el idioma activo.
    act(() => useKuraStore.setState({ language: 'en', projectDraftId: 'otro-proyecto', past: strokes(grande, 2) }));
    expect(infos()).toHaveLength(1);
    act(() => useKuraStore.setState({ past: strokes(grande, 12) }));
    expect(infos().at(-1)?.text).toBe(
      `Large model: the project file will keep only the last ${fitting} Undo steps. In this session the history stays complete.`,
    );
    expect(infos()).toHaveLength(2);
  });

  it('un modelo chico con muchos trazos no avisa', () => {
    const chica = object('chica', 20_000);
    useKuraStore.setState({ language: 'es', objects: [chica], past: strokes(chica, 60), future: [], toasts: [], projectDraftId: 'chico' });
    render(<ProjectFileLimitNotice />);
    expect(infos()).toHaveLength(0);
    expect(screen.queryByTestId('project-file-limit')).toBeNull();
  });
});
