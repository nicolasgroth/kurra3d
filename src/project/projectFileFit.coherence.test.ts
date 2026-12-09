/**
 * @file src/project/projectFileFit.coherence.test.ts
 * @description El estimador de «¿cabe en un .kura?» y el códec cuentan lo mismo. Con el tope de importación reducido
 * a 1000 triángulos (los topes de geometría del `.kura` se derivan de él), se codifican de verdad escenas a cada lado
 * de los límites: malla compartida, trazos de pintura en el historial (cada uno es una malla nueva en el archivo) y
 * piezas sobre el tope. Si el estimador dice que cabe, `encodeProject` no lanza `too-large`; si dice que no cabe por un
 * conteo, sí lo lanza.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it, vi } from 'vitest';

vi.mock('../engine/operationLimits', async (importActual) => {
  const actual = await importActual<typeof import('../engine/operationLimits')>();
  return { ...actual, MODEL_IO_LIMITS: { ...actual.MODEL_IO_LIMITS, maxTriangles: 1000 } };
});

const { computeMeshStats } = await import('../engine/primitives');
const { diffFaceColors } = await import('../engine/paint/colorDelta');
const { captureProject, projectFileExcessOf } = await import('../store/projectDocument');
const { useKuraStore } = await import('../store/useKuraStore');
const { MAX_TOTAL_TRIANGLES, MAX_TRIANGLES_PER_MESH } = await import('./codecLimits');
const { encodeProject } = await import('./projectCodec');
const { isExactExcess } = await import('./projectFileFit');
type SceneObject = import('../types/kura').SceneObject;
type MeshData = import('../types/kura').MeshData;
type HistoryStep = import('../store/historySteps').HistoryStep;

/** Tira de `n` triángulos (válida para el códec: índices en rango, coordenadas finitas). */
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

/** Trazo de pintura sobre `obj`: pinta una cara más que el anterior. */
function paint(obj: SceneObject, k: number): { step: HistoryStep; painted: SceneObject } {
  const faces = obj.mesh.indices.length / 3;
  const after = { ...obj.mesh, faceColors: Array.from({ length: faces }, (_, i) => (i <= k ? '#ff0000' : '#808080')) };
  const delta = diffFaceColors(obj.mesh, after, obj.color)!;
  return { step: { kind: 'paintDelta', objectId: obj.id, indices: obj.mesh.indices, delta } as HistoryStep, painted: { ...obj, mesh: after } };
}

function verdict(objects: SceneObject[], past: HistoryStep[]) {
  useKuraStore.setState({ objects, past, future: [], selectedIds: [], groups: [], plates: [] });
  const state = useKuraStore.getState();
  const excess = projectFileExcessOf(state);
  let code: string | null = null;
  try { encodeProject(captureProject(state)); } catch (error) { code = (error as { code?: string }).code ?? 'other'; }
  return { excess, code };
}

describe('el estimador y el códec cuentan lo mismo', () => {
  it('los topes derivados quedan chicos en esta prueba', () => {
    expect(MAX_TRIANGLES_PER_MESH).toBe(2000);
    expect(MAX_TOTAL_TRIANGLES).toBe(4000);
  });

  const cases: Array<[string, () => { objects: SceneObject[]; past: HistoryStep[] }]> = [
    ['una pieza justo en el tope', () => ({ objects: [object('a', strip(2000))], past: [] })],
    ['una pieza sobre el tope', () => ({ objects: [object('a', strip(2001))], past: [] })],
    ['malla compartida por muchas piezas', () => {
      const mesh = strip(1500);
      return { objects: Array.from({ length: 6 }, (_, i) => object(`c${i}`, mesh)), past: [] };
    }],
    ['piezas distintas sobre el total', () => ({ objects: Array.from({ length: 3 }, (_, i) => object(`d${i}`, strip(1500, i * 5000))), past: [] })],
    ['el original en el historial y piezas que caben', () => ({
      objects: [object('p1', strip(900)), object('p2', strip(900, 5000))], past: [snapshot([object('orig', strip(1800, 9000))])],
    })],
    ['trazos de pintura que caben', () => {
      let obj = object('pintada', strip(1000));
      const past: HistoryStep[] = [];
      for (let k = 0; k < 2; k++) { const { step, painted } = paint(obj, k); past.push(step); obj = painted; }
      return { objects: [obj], past };
    }],
    ['trazos de pintura que superan el total', () => {
      let obj = object('pintada', strip(1000));
      const past: HistoryStep[] = [];
      for (let k = 0; k < 4; k++) { const { step, painted } = paint(obj, k); past.push(step); obj = painted; }
      return { objects: [obj], past };
    }],
  ];

  it.each(cases)('%s', (_, build) => {
    const { objects, past } = build();
    const { excess, code } = verdict(objects, past);
    if (excess === null) expect(code).toBeNull();
    else if (isExactExcess(excess)) expect(code).toBe('too-large');
  });

  it('cubre los dos lados: algunos casos caben y otros no', () => {
    const results = cases.map(([, build]) => { const { objects, past } = build(); return verdict(objects, past).excess === null; });
    expect(results).toContain(true);
    expect(results).toContain(false);
  });
});
