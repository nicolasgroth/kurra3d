/**
 * @file src/project/projectFileFit.test.ts
 * @description ¿Cabe la escena en un `.kura`? Los topes del formato no quedan bajo lo que la app deja importar y
 * dividir (y Rust usa el mismo tope de bytes); la estimación detecta cada límite real (bytes, triángulos por pieza y
 * totales, objetos), cuenta una vez la malla compartida y cada trazo de pintura del historial como malla nueva; guardar
 * una escena que no cabe termina al tiro, con el motivo, y un Worker colgado da un mensaje claro.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { MODEL_IO_LIMITS } from '../engine/operationLimits';
import type { HistoryStep } from '../store/historySteps';
import { useKuraStore } from '../store/useKuraStore';
import type { MeshData, SceneObject } from '../types/kura';
import { MAX_MESHES, MAX_OBJECTS, MAX_TOTAL_TRIANGLES, MAX_TRIANGLES_PER_MESH } from './codecLimits';
import * as codecClient from './projectCodecClient';
import { projectFileExcess, projectFileExcessText } from './projectFileFit';
import { MAX_PROJECT_BYTES, ProjectCodecError } from './projectSchema';
import rust from '../../src-tauri/src/project_files.rs?raw';

/**
 * Malla «de mentira» con `triangles` triángulos: solo largos, sin memoria. Soldada, ½ vértice por triángulo; sin
 * soldar (`loose`), 3 (así pesa más por triángulo y el tope de bytes llega antes que el de triángulos).
 */
function fakeMesh(triangles: number, colors = false, loose = false): MeshData {
  const vertices = loose ? triangles * 3 : Math.ceil(triangles / 2);
  return {
    positions: { length: vertices * 3, byteLength: vertices * 12 } as unknown as Float32Array,
    indices: { length: triangles * 3, byteLength: triangles * 12 } as unknown as Uint32Array,
    ...(colors ? { faceColors: { length: triangles } as unknown as string[] } : {}),
  };
}

const object = (id: string, mesh: MeshData): SceneObject => ({
  id, name: id, source: 'imported', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], color: '#808080',
  role: 'solid', visible: true, locked: false, mesh,
  stats: { triangles: mesh.indices.length / 3, vertices: mesh.positions.length / 3, isManifold: true, volumeMm3: 1, dimensionsMm: [1, 1, 1] },
});
const snapshot = (objects: SceneObject[]): HistoryStep => ({ objects, selectedIds: [] });
const MAX_IMPORT = MODEL_IO_LIMITS.maxTriangles;

describe('topes del .kura frente a lo que la app deja importar', () => {
  it('la malla más grande importable, dividida y con la original en el historial, cabe', () => {
    expect(MAX_TRIANGLES_PER_MESH).toBeGreaterThanOrEqual(MAX_IMPORT);
    expect(MAX_TOTAL_TRIANGLES).toBeGreaterThanOrEqual(2 * MAX_IMPORT);
    // Piezas: lo mismo que la original más un 5 % de tapas y conectores, en 10 piezas; la original en el historial.
    const original = object('original', fakeMesh(MAX_IMPORT));
    const pieces = Array.from({ length: 10 }, (_, i) => object(`p${i}`, fakeMesh(Math.ceil((MAX_IMPORT * 1.05) / 10))));
    expect(projectFileExcess(pieces, [snapshot([original])])).toBeNull();
  });

  it('el caso que fallaba (1,25 millones en el historial y 10 piezas) cabe', () => {
    const pieces = Array.from({ length: 10 }, (_, i) => object(`p${i}`, fakeMesh(130_000)));
    expect(projectFileExcess(pieces, [snapshot([object('saitama', fakeMesh(1_246_402))])])).toBeNull();
  });
});

describe('la app de escritorio usa el mismo tope', () => {
  it('MAX_PROJECT_BYTES de Rust es el mismo de la web', () => {
    const match = /MAX_PROJECT_BYTES: usize = (\d+) \* 1024 \* 1024;/.exec(rust);
    expect(Number(match?.[1]) * 1024 * 1024).toBe(MAX_PROJECT_BYTES);
  });
});

describe('projectFileExcess', () => {
  it('detecta una pieza con más triángulos que los que admite el archivo', () => {
    const excess = projectFileExcess([object('gigante', fakeMesh(MAX_TRIANGLES_PER_MESH + 2))], []);
    expect(excess).toMatchObject({ kind: 'mesh', name: 'gigante', triangles: MAX_TRIANGLES_PER_MESH + 2, max: MAX_TRIANGLES_PER_MESH });
  });

  it('detecta la geometría total y los bytes, y cuenta una sola vez la malla compartida', () => {
    const shared = fakeMesh(MAX_IMPORT);
    const copies = Array.from({ length: 20 }, (_, i) => object(`c${i}`, shared));
    expect(projectFileExcess(copies, [])).toBeNull();
    const many = Array.from({ length: 5 }, (_, i) => object(`m${i}`, fakeMesh(MAX_IMPORT)));
    expect(projectFileExcess(many, [])?.kind).toBe('geometry');
    const colored = Array.from({ length: 3 }, (_, i) => object(`k${i}`, fakeMesh(MAX_IMPORT, true, true)));
    const bytes = projectFileExcess(colored, []);
    expect(bytes?.kind).toBe('bytes');
    expect(bytes && bytes.kind === 'bytes' && bytes.bytes).toBeGreaterThan(MAX_PROJECT_BYTES);
  });

  it('cuenta el historial: una escena que cabe deja de caber con mallas distintas en sus pasos', () => {
    const now = [object('a', fakeMesh(MAX_IMPORT, true, true))];
    expect(projectFileExcess(now, [])).toBeNull();
    expect(projectFileExcess(now, [snapshot([object('b', fakeMesh(MAX_IMPORT, true, true))]), snapshot([object('c', fakeMesh(MAX_IMPORT, true, true))])])?.kind).toBe('bytes');
  });

  it('un trazo de pintura del historial cuenta como una malla nueva de la pieza pintada', () => {
    const now = [object('a', fakeMesh(MAX_IMPORT * 2, true))];
    expect(projectFileExcess(now, [])).toBeNull();
    const paint = { kind: 'paintDelta', objectId: 'a', indices: now[0].mesh.indices, delta: {} } as unknown as HistoryStep;
    expect(projectFileExcess(now, [paint])).toBeNull();
    // Escena más 2 trazos: 3 mallas del doble de lo importable superan el total (4 veces lo importable).
    expect(projectFileExcess(now, [paint, paint])).toEqual({ kind: 'geometry', triangles: 3 * 2 * MAX_IMPORT, max: MAX_TOTAL_TRIANGLES });
  });

  it('detecta más objetos de los que admite el archivo', () => {
    const mesh = fakeMesh(4);
    const objects = Array.from({ length: MAX_OBJECTS + 1 }, (_, i) => object(`o${i}`, mesh));
    expect(projectFileExcess(objects, [])).toEqual({ kind: 'objects', count: MAX_OBJECTS + 1, max: MAX_OBJECTS });
  });

  it('el texto dice el motivo con cifras y qué hacer', () => {
    const text = projectFileExcessText('es', { kind: 'bytes', bytes: 700 * 1024 * 1024, max: MAX_PROJECT_BYTES });
    expect(text).toContain('700 MB');
    expect(text).toContain('512 MB');
    expect(text).toContain('Exporta las piezas');
    // Bytes es una estimación: «probable», no «no va a funcionar»; un conteo exacto sí lo afirma.
    expect(text).toContain('Es probable');
    const exact = projectFileExcessText('es', { kind: 'meshes', count: MAX_MESHES + 1, max: MAX_MESHES });
    expect(exact).toContain('mallas distintas');
    expect(exact).toContain('no va a funcionar');
  });
});

describe('guardar una escena que no cabe', () => {
  afterEach(() => useKuraStore.setState({ objects: [], past: [], future: [], toasts: [] }));

  it('si el Worker deja de responder, el mensaje lo dice en lenguaje claro', async () => {
    vi.spyOn(codecClient, 'encodeProjectAsync').mockRejectedValueOnce(new ProjectCodecError('stalled'));
    useKuraStore.setState({ language: 'es', engineReady: true, busyOperation: null, objects: [object('chica', fakeMesh(10))], past: [], future: [], toasts: [] });
    expect(await useKuraStore.getState().saveProject()).toBe(false);
    expect(useKuraStore.getState().toasts.at(-1)?.text).toContain('dejó de avanzar');
  });

  it('termina al tiro con el motivo, sin preparar ni comprimir el proyecto', async () => {
    const encode = vi.spyOn(codecClient, 'encodeProjectAsync');
    useKuraStore.setState({ language: 'es', engineReady: true, busyOperation: null, objects: [object('gigante', fakeMesh(MAX_TRIANGLES_PER_MESH + 2))], past: [], future: [], toasts: [] });
    expect(await useKuraStore.getState().saveProject()).toBe(false);
    expect(encode).not.toHaveBeenCalled();
    const toast = useKuraStore.getState().toasts.at(-1);
    expect(toast?.kind).toBe('error');
    expect(toast?.text).toContain('gigante');
    expect(useKuraStore.getState().projectBusy).toBe(false);
  });
});
