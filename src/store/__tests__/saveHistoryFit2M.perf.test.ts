/**
 * @file src/store/__tests__/saveHistoryFit2M.perf.test.ts
 * @description Criterio 1 a escala real (solo con `npm run test:perf`): una pieza de 2 millones de triángulos con 15
 * trazos de pintura de 50 mil caras (y otro caso con 12 deshechos) se captura, codifica y decodifica: trae la escena
 * completa y los trazos más recientes que caben (9 con los topes de hoy). Mide también lo que cuesta el recorte que
 * cabe al mover una pieza (lo recalcula el aviso del pie en cada cambio de la escena). Umbrales holgados, en ms.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { diffFaceColors } from '../../engine/paint/colorDelta';
import { computeMeshStats } from '../../engine/primitives';
import { MAX_TOTAL_TRIANGLES } from '../../project/codecLimits';
import { projectFileExcess } from '../../project/projectFileFit';
import { decodeProject, encodeProject } from '../../project/projectCodec';
import type { MeshData, SceneObject } from '../../types/kura';
import type { HistoryStep } from '../historySteps';
import { captureProject, fileHistoryFitOf, projectFileExcessOf } from '../projectDocument';
import { useKuraStore } from '../useKuraStore';

const TRIANGLES = 2_000_000;
const STROKE_FACES = 50_000;
const BASE = '#808080';

/** Tira de `n` triángulos. */
function strip(n: number): MeshData {
  const positions = new Float32Array((n + 2) * 3);
  for (let i = 0; i < n + 2; i++) { positions[i * 3] = i * 0.01; positions[i * 3 + 1] = i % 2; }
  const indices = new Uint32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const at = i * 3;
    indices[at] = i;
    indices[at + 1] = i % 2 ? i + 2 : i + 1;
    indices[at + 2] = i % 2 ? i + 1 : i + 2;
  }
  return { positions, indices };
}

/** 15 trazos; el trazo k pinta de rojo las caras [k·50 000, (k+1)·50 000). */
function paintedScene(count: number) {
  const mesh = strip(TRIANGLES);
  let obj: SceneObject = {
    id: 'grande', name: 'grande', source: 'imported', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], color: BASE,
    role: 'solid', visible: true, locked: false, mesh, stats: computeMeshStats(mesh),
  };
  const states: SceneObject[] = [obj];
  const steps: HistoryStep[] = [];
  for (let k = 0; k < count; k++) {
    const colors = obj.mesh.faceColors ? obj.mesh.faceColors.slice() : new Array<string>(TRIANGLES).fill(BASE);
    colors.fill('#ff0000', k * STROKE_FACES, (k + 1) * STROKE_FACES);
    const after = { ...obj.mesh, faceColors: colors };
    steps.push({ kind: 'paintDelta', objectId: obj.id, indices: obj.mesh.indices, delta: diffFaceColors(obj.mesh, after, obj.color)! } as HistoryStep);
    obj = { ...obj, mesh: after };
    states.push(obj);
  }
  return { steps, states };
}

const red = (o: { objects: SceneObject[] }) => (o.objects[0].mesh.faceColors ?? []).reduce((n, c) => n + (c === '#ff0000' ? 1 : 0), 0) / STROKE_FACES;

describe('guardar un modelo de 2 millones pintado', () => {
  const fitting = Math.floor(MAX_TOTAL_TRIANGLES / TRIANGLES) - 1;
  const { steps, states } = paintedScene(15);

  it('15 trazos: guarda la escena y los trazos más recientes que caben', () => {
    useKuraStore.setState({ objects: [states[15]], past: steps, future: [], selectedIds: [], groups: [], plates: [] });
    let t0 = performance.now();
    const fit = fileHistoryFitOf(useKuraStore.getState());
    const fitMs = performance.now() - t0;
    expect(fit.droppedToFit).toBe(15 - fitting);
    t0 = performance.now();
    const doc = captureProject(useKuraStore.getState());
    const captureMs = performance.now() - t0;
    t0 = performance.now();
    const bytes = encodeProject(doc);
    const encodeMs = performance.now() - t0;
    t0 = performance.now();
    const decoded = decodeProject(bytes);
    const decodeMs = performance.now() - t0;
    expect(red(decoded)).toBe(15);
    expect(decoded.objects[0].mesh.indices.length / 3).toBe(TRIANGLES);
    // El estado antes de cada trazo conservado: los 9 más recientes (6 … 14 trazos pintados).
    expect(decoded.past.map(red)).toEqual(Array.from({ length: fitting }, (_, i) => 15 - fitting + i));

    // Mover la pieza (otro arreglo de objetos, el mismo historial): lo que paga el aviso del pie en cada cambio.
    const moves = 20;
    const moved = Array.from({ length: moves }, (_, i) => [{ ...states[15], position: [i, 0, 0] as [number, number, number] }]);
    t0 = performance.now();
    const future: HistoryStep[] = [];
    for (const objects of moved) expect(projectFileExcessOf({ objects, past: steps, future })).toBeNull();
    const moveMs = (performance.now() - t0) / moves;
    // Referencia: un solo recorrido de la cuenta del archivo (lo que costaba el aviso del pie antes de este cambio).
    t0 = performance.now();
    for (const objects of moved) projectFileExcess(objects, steps.slice(-fitting), []);
    const onceMs = (performance.now() - t0) / moves;
    console.log(`[2M pintado] recorte ${fitMs.toFixed(1)} ms; captura ${Math.round(captureMs)} ms; codificar ${Math.round(encodeMs)} ms; `
      + `decodificar ${Math.round(decodeMs)} ms; ${(bytes.byteLength / 1e6).toFixed(1)} MB; recorte al mover ${moveMs.toFixed(2)} ms (una cuenta: ${onceMs.toFixed(2)} ms)`);
    expect(moveMs).toBeLessThan(5);
  }, 300_000);

  it('con 12 trazos deshechos: el último del pasado y los primeros del futuro', () => {
    useKuraStore.setState({ objects: [states[3]], past: steps.slice(0, 3), future: steps.slice(3), selectedIds: [], groups: [], plates: [] });
    const decoded = decodeProject(encodeProject(captureProject(useKuraStore.getState())));
    expect(red(decoded)).toBe(3);
    // Caben `fitting` pasos: se descartan primero los del pasado más antiguos (queda el último) y luego los del futuro
    // más lejanos. El futuro guarda el estado tras rehacer cada trazo.
    expect(decoded.past.map(red)).toEqual([2]);
    expect(decoded.future.map(red)).toEqual(Array.from({ length: fitting - 1 }, (_, i) => 4 + i));
  }, 300_000);
});
