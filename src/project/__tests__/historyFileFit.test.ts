/**
 * @file src/project/__tests__/historyFileFit.test.ts
 * @description Recorte del historial para el `.kura` que además cabe en el archivo (`fitHistoryForFile`): con el tope
 * de importación reducido a 1000 triángulos (total del archivo: 4000), los trazos de pintura que no caben se descartan
 * del más antiguo del pasado al más lejano del futuro, quedan los más recientes que caben (y no uno menos), puede quedar
 * en cero pasos, y si la escena sola no cabe se devuelve el recorte habitual con el exceso de siempre. Si cabe, devuelve
 * los mismos arreglos que `trimHistoryForFile`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it, vi } from 'vitest';

vi.mock('../../engine/operationLimits', async (importActual) => {
  const actual = await importActual<typeof import('../../engine/operationLimits')>();
  return { ...actual, MODEL_IO_LIMITS: { ...actual.MODEL_IO_LIMITS, maxTriangles: 1000 } };
});

const { computeMeshStats } = await import('../../engine/primitives');
const { diffFaceColors } = await import('../../engine/paint/colorDelta');
const { trimHistoryForFile } = await import('../historyBudget');
const { fitHistoryForFile } = await import('../historyFileFit');
const { projectFileExcess } = await import('../projectFileFit');
const { MAX_TOTAL_TRIANGLES } = await import('../codecLimits');
type SceneObject = import('../../types/kura').SceneObject;
type MeshData = import('../../types/kura').MeshData;
type HistoryStep = import('../../store/historySteps').HistoryStep;

function strip(n: number, dx = 0): MeshData {
  const positions = new Float32Array((n + 2) * 3);
  for (let i = 0; i < n + 2; i++) positions.set([i + dx, i % 2, 0], i * 3);
  const indices = new Uint32Array(n * 3);
  for (let i = 0; i < n; i++) indices.set(i % 2 ? [i, i + 2, i + 1] : [i, i + 1, i + 2], i * 3);
  return { positions, indices };
}
const object = (id: string, mesh: MeshData): SceneObject => ({
  id, name: id, source: 'imported', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], color: '#808080',
  role: 'solid', visible: true, locked: false, mesh, stats: computeMeshStats(mesh),
});
const snapshot = (objects: SceneObject[]): HistoryStep => ({ objects, selectedIds: [] });

/** `count` trazos sobre una pieza de `triangles` triángulos: el pasado (más antiguo primero) y la pieza pintada. */
function strokes(triangles: number, count: number) {
  let obj = object('pintada', strip(triangles));
  const past: HistoryStep[] = [];
  for (let k = 0; k < count; k++) {
    const faces = obj.mesh.indices.length / 3;
    const after = { ...obj.mesh, faceColors: Array.from({ length: faces }, (_, i) => (i <= k ? '#ff0000' : '#808080')) };
    const delta = diffFaceColors(obj.mesh, after, obj.color)!;
    past.push({ kind: 'paintDelta', objectId: obj.id, indices: obj.mesh.indices, delta } as HistoryStep);
    obj = { ...obj, mesh: after };
  }
  return { objects: [obj], past };
}

describe('recorte del historial que cabe en el archivo', () => {
  it('el total del archivo queda en 4000 triángulos en esta prueba', () => {
    expect(MAX_TOTAL_TRIANGLES).toBe(4000);
  });

  it('si cabe, devuelve los mismos arreglos que el recorte habitual y no descarta nada', () => {
    const { objects, past } = strokes(1000, 2);
    const future: HistoryStep[] = [];
    const base = trimHistoryForFile(past, future);
    const fit = fitHistoryForFile(objects, past, future);
    expect(fit.past).toBe(base.past);
    expect(fit.future).toBe(base.future);
    expect(fit.droppedToFit).toBe(0);
    expect(fit.excess).toBeNull();
  });

  it('con 15 trazos conserva los 3 más recientes (los que caben) y no uno menos', () => {
    const { objects, past } = strokes(1000, 15);
    expect(projectFileExcess(objects, past, [])).not.toBeNull();
    const fit = fitHistoryForFile(objects, past, []);
    expect(fit.excess).toBeNull();
    expect(fit.past).toEqual(past.slice(-3));
    expect(fit.future).toEqual([]);
    expect(fit.droppedToFit).toBe(12);
    // Uno más ya no cabe: es el máximo.
    expect(projectFileExcess(objects, past.slice(-4), [])).not.toBeNull();
  });

  it('con trazos deshechos descarta el pasado antiguo hasta dejar uno, luego el futuro más lejano', () => {
    const { objects: painted, past: all } = strokes(1000, 10);
    // Seis hechos (pasado) y cuatro deshechos (futuro): la escena está en el estado del sexto trazo.
    const past = all.slice(0, 6);
    const future = all.slice(6);
    const objects = [{ ...painted[0], mesh: { ...painted[0].mesh, faceColors: Array.from({ length: 1000 }, (_, i) => (i <= 5 ? '#ff0000' : '#808080')) } }];
    const fit = fitHistoryForFile(objects, past, future);
    expect(fit.excess).toBeNull();
    // Caben 3 pasos: el último del pasado y los dos primeros del futuro.
    expect(fit.past).toEqual(past.slice(-1));
    expect(fit.future).toEqual(future.slice(0, 2));
    expect(fit.droppedToFit).toBe(7);
  });

  it('puede quedar en cero pasos', () => {
    const { objects, past } = strokes(2000, 3);
    // La pieza de 2000 triángulos y un trazo (otra malla de 2000) ya suman 4000; dos no caben. Con otra pieza de 1000
    // ni un trazo cabe.
    const scene = [...objects, object('otra', strip(1000, 9000))];
    const fit = fitHistoryForFile(scene, past, []);
    expect(fit.excess).toBeNull();
    expect(fit.past).toEqual([]);
    expect(fit.future).toEqual([]);
    expect(fit.droppedToFit).toBe(3);
  });

  it('si la escena sola no cabe, devuelve el recorte habitual y el exceso de siempre', () => {
    const { objects, past } = strokes(1000, 3);
    const scene = [...objects, object('b', strip(1500, 5000)), object('c', strip(1600, 9000))];
    const base = trimHistoryForFile(past, []);
    const fit = fitHistoryForFile(scene, past, []);
    expect(fit.past).toBe(base.past);
    expect(fit.droppedToFit).toBe(0);
    expect(fit.excess).toEqual(projectFileExcess(scene, base.past, base.future));
    expect(fit.excess?.kind).toBe('geometry');
  });

  it('respeta primero el recorte habitual de 40 pasos (y no lo cuenta como descartado por no caber)', () => {
    const scene = [object('a', strip(10))];
    const past = Array.from({ length: 45 }, () => snapshot(scene));
    const fit = fitHistoryForFile(scene, past, []);
    expect(fit.past).toHaveLength(40);
    expect(fit.droppedToFit).toBe(0);
  });
});
