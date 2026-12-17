/**
 * @file src/store/__tests__/sceneBoxesFresh.store.test.ts
 * @description Criterios 2 y 3 de «importar sin pausa». (2) Importar, mover, girar, escalar, espejar, duplicar,
 * deshacer, rehacer, apoyar, centrar y pintar nunca dejan una caja vieja: con la caché llena antes de cada paso, la
 * caja de cada pieza sigue igual al cálculo completo. (3) Los avisos de borde de cama (`checkObjectsOutOfBounds`,
 * `sceneBedStatus`/`platesBedStatus`/`outOfBoundsIds`, `bedStatusOf`) y de piezas que se tocan (`boxesOverlap`,
 * `touchingHoleScope`) dan lo mismo con las cajas guardadas que con el cálculo de antes: `meshBox` se sustituye en
 * la prueba por un interruptor que elige entre la implementación nueva y la copia de antes (`legacyBoxes.ts`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PRINTER_PROFILES, type SceneObject } from '../../types/kura';
import type { ScenePlate } from '../../types/plates';
import { resetStore, store } from './storeTestUtils';

const mode = vi.hoisted(() => ({ legacy: false }));

vi.mock('../../core/scene/meshBox', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../core/scene/meshBox')>();
  const old = await import('../../core/scene/__tests__/legacyBoxes');
  return {
    ...real,
    meshLocalBox: (p: Float32Array) => (mode.legacy ? old.legacyLocalBox(p) : real.meshLocalBox(p)),
    meshLocalBox3: (p: Float32Array, t: import('three').Box3) => (mode.legacy ? old.legacyLocalBox3(p, t) : real.meshLocalBox3(p, t)),
    placedBox: (o: Parameters<typeof real.placedBox>[0]) => (mode.legacy ? old.legacyWorldBox(o) : real.placedBox(o)),
    exactWorldBounds: (o: Parameters<typeof real.exactWorldBounds>[0]) => (mode.legacy ? old.legacyWorldBounds(o) : real.exactWorldBounds(o)),
  };
});

// Importados después del mock: usan el interruptor.
const { exactWorldBounds, placedBox, meshLocalBox } = await import('../../core/scene/meshBox');
const { BOX_TOLERANCE_MM, boxDrift, legacyLocalBox } = await import('../../core/scene/__tests__/legacyBoxes');
const { checkObjectsOutOfBounds } = await import('../../components/viewport/viewportHelpers');
const { sceneBedStatus, platesBedStatus, outOfBoundsIds } = await import('../../components/viewport/plateBedStatus');
const { bedStatusOf } = await import('../../components/split/splitAssembledStatus');
const { boxesOverlap } = await import('../../core/scene/overlap');
const { touchingHoleScope } = await import('../../core/scene/sceneRules');
const { computeSelectionBounds } = await import('../../utils/selectionBounds');

type Box = [[number, number, number], [number, number, number]];
const TRIS = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];

/** STL ASCII con cajas cerradas. */
function boxesStl(boxes: Box[]): ArrayBuffer {
  const lines = ['solid c'];
  for (const [a, b] of boxes) {
    const v = [[a[0], a[1], a[2]], [b[0], a[1], a[2]], [b[0], b[1], a[2]], [a[0], b[1], a[2]], [a[0], a[1], b[2]], [b[0], a[1], b[2]], [b[0], b[1], b[2]], [a[0], b[1], b[2]]];
    for (const [i, j, k] of TRIS) lines.push('facet normal 0 0 0', 'outer loop', ...[i, j, k].map((n) => `vertex ${v[n].join(' ')}`), 'endloop', 'endfacet');
  }
  lines.push('endsolid c');
  return new TextEncoder().encode(lines.join('\n')).buffer as ArrayBuffer;
}

const profile = { ...DEFAULT_PRINTER_PROFILES[0], showPrintVolume: true, bedWidthMm: 220, bedDepthMm: 220, maxHeightMm: 250 };
const plates: ScenePlate[] = [
  { id: 'p1', name: 'Placa 1', origin: [0, 0] },
  { id: 'p2', name: 'Placa 2', origin: [240, 0], bed: { name: 'Chica', widthMm: 180, depthMm: 180, heightMm: 180 } },
];

/** Llena la caché de cada pieza (con la implementación nueva). */
function warm(objects: readonly SceneObject[]) {
  mode.legacy = false;
  for (const o of objects) {
    placedBox(o);
    exactWorldBounds(o);
    meshLocalBox(o.mesh.positions);
  }
}

/** Ninguna caja guardada difiere del cálculo completo. */
function expectFresh(step: string) {
  mode.legacy = false;
  for (const o of store().objects) {
    expect(boxDrift(o, placedBox(o), exactWorldBounds(o)), `${step}: ${o.name}`).toBeLessThan(BOX_TOLERANCE_MM);
    const local = meshLocalBox(o.mesh.positions);
    const ref = legacyLocalBox(o.mesh.positions);
    expect(local && [...local.min, ...local.max], `${step}: caja local de ${o.name}`).toEqual(ref && [...ref.min, ...ref.max]);
  }
}

/** Todos los avisos de cama y de contacto, calculados con un modo de cajas. */
function warnings(objects: SceneObject[], legacy: boolean) {
  mode.legacy = legacy;
  const withPlates = objects.map((o, i) => ({ ...o, plateRef: i % 2 === 0 ? 'p1' : 'p2' }));
  const holes = objects.filter((_, i) => i % 2 === 1);
  const solids = objects.filter((_, i) => i % 2 === 0);
  const out = {
    outOfBounds: checkObjectsOutOfBounds(objects, profile),
    perObject: objects.map((o) => checkObjectsOutOfBounds([o], profile)),
    bedStatus: bedStatusOf(objects, profile),
    sceneStatus: sceneBedStatus(objects, profile),
    platesStatus: platesBedStatus(withPlates, profile, plates),
    sceneStatusPlates: sceneBedStatus(withPlates, profile, plates),
    outIds: outOfBoundsIds(withPlates, profile, plates, () => true),
    overlaps: objects.flatMap((a, i) => objects.slice(i + 1).map((b) => boxesOverlap(a, b))),
    holeScope: (({ solids: s, holes: h }) => [s.map((o) => o.id), h.map((o) => o.id)])(touchingHoleScope(solids, holes)),
    selection: computeSelectionBounds(objects),
  };
  mode.legacy = false;
  return out;
}

function expectSameWarnings(step: string) {
  const objects = store().objects;
  const legacy = warnings(objects, true);
  const fresh = warnings(objects, false);
  const { selection: selL, ...restL } = legacy;
  const { selection: selF, ...restF } = fresh;
  expect(restF, step).toEqual(restL);
  const flat = (s: typeof selL) => (s ? [...s.min, ...s.max] : null);
  if (!selL) expect(selF, step).toBeNull();
  else flat(selF)!.forEach((v, i) => expect(Math.abs(v - flat(selL)![i]), step).toBeLessThan(BOX_TOLERANCE_MM));
  return fresh;
}

const byName = (name: string) => store().objects.find((o) => o.name === name)!;

describe('cajas guardadas: nunca viejas y mismos avisos que el cálculo completo', () => {
  beforeEach(async () => {
    await resetStore();
    mode.legacy = false;
  });

  it('recorre importar, mover, girar, escalar, espejar, duplicar, deshacer, rehacer, apoyar, centrar y pintar', async () => {
    await store().importModelFiles(
      [
        { name: 'a.stl', read: async () => boxesStl([[[0, 0, 0], [40, 20, 30]]]) },
        { name: 'b.stl', read: async () => boxesStl([[[0, 0, 0], [30, 30, 30]], [[50, 0, 0], [60, 10, 10]]]) },
      ],
      { placement: 'original' },
    );
    expect(store().objects).toHaveLength(2);
    const seen = new Set<string>();
    const step = (name: string, run: () => void) => {
      warm(store().objects);
      run();
      expectFresh(name);
      const w = expectSameWarnings(name);
      seen.add(JSON.stringify([w.outOfBounds, w.overlaps]));
    };
    step('importar', () => {});
    const a = byName('a');
    const b = byName('b');
    // Al borde de la cama (220 mm): la pieza A (40 mm) queda justo adentro y luego justo afuera.
    step('mover al borde', () => store().setObjectTransform(a.id, { position: [89.9, 0, 0] }, true));
    step('mover fuera', () => store().setObjectTransform(a.id, { position: [90.2, 0, 0] }, true));
    step('mover encima de B', () => store().setObjectTransform(b.id, { position: [95, 0, 5] }, true));
    step('girar', () => store().setObjectTransform(a.id, { rotation: [0, Math.PI / 4, 0] }, true));
    step('girar otra vez (misma malla)', () => store().setObjectTransform(a.id, { rotation: [0.3, Math.PI / 4, 0.1] }, true));
    step('mover girada', () => store().setObjectTransform(a.id, { position: [0, 0, 0] }, true));
    step('escalar', () => store().setObjectTransform(b.id, { scale: [2, 1.5, 0.5] }, true));
    step('escala en espejo', () => store().setObjectTransform(b.id, { scale: [-1, 1, 1] }, true));
    step('espejar (malla nueva)', () => void store().mirrorObject(a.id, 'x'));
    step('duplicar', () => void store().duplicateObjects([a.id, b.id]));
    step('mover la copia', () => {
      const copy = store().objects[store().objects.length - 1];
      store().setObjectTransform(copy.id, { position: [-100, 0, -100] }, true);
    });
    step('deshacer', () => store().undo());
    step('deshacer otra vez', () => store().undo());
    step('rehacer', () => store().redo());
    step('apoyar en la cama', () => store().dropObjectToBed(byName('b').id));
    step('centrar en la cama', () => store().centerObjectOnBed(byName('a').id));
    step('pintar', () => store().paintObjectSurface(byName('b').id, null, 0, 'brush'));
    step('deshacer la pintura', () => store().undo());
    // El recorrido pasó por estados con y sin avisos.
    expect(seen.size).toBeGreaterThan(1);
  });

  it('avisos de cama con piezas giradas al borde, igual que el cálculo completo', async () => {
    await store().importModelFiles([{ name: 'c.stl', read: async () => boxesStl([[[0, 0, 0], [100, 10, 10]]]) }], { placement: 'original' });
    const c = store().objects[0];
    const results = new Set<boolean>();
    for (const angle of [0, 0.2, 0.5, 0.9, Math.PI / 2, 2.4]) {
      for (const x of [55, 60, 64.9, 65.1, 100]) {
        store().setObjectTransform(c.id, { position: [x, 0, 0], rotation: [0, angle, 0] }, false);
        const w = expectSameWarnings(`ángulo ${angle}, x ${x}`);
        results.add(w.outOfBounds);
        expectFresh(`ángulo ${angle}, x ${x}`);
      }
    }
    expect(results).toEqual(new Set([true, false]));
  });
});
