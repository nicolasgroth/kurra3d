/**
 * @file src/engine/__tests__/meshCavitiesCompose.test.ts
 * @description `composeWithCavities` libera cada temporal de Manifold exactamente una vez, también cuando falla una
 * construcción intermedia (composición de sólidos, cada tapón, composición de tapones, resta), y nunca libera `parts`.
 * Sin fallos, el resultado sigue igual: el volumen del sólido con su hueco y un solo cuerpo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { initManifoldEngine } from '../manifoldKernel';
import { composeWithCavities, solidBodyCount } from '../meshCavities';

/** Sólido falso: cuenta sus `delete()` y puede fallar al restar. */
class FakeSolid {
  deletes = 0;
  constructor(readonly name: string, private readonly vol: number, private readonly fail: Set<string>) {}
  volume() { return this.vol; }
  getMesh() { return { numProp: 3, vertProperties: new Float32Array(9), triVerts: new Uint32Array([0, 1, 2]), runIndex: undefined, runOriginalID: undefined }; }
  subtract(_other: FakeSolid) {
    if (this.fail.has('subtract')) throw new Error('subtract');
    return new FakeSolid('result', 1, this.fail);
  }
  delete() { this.deletes++; }
}

/** Motor falso: registra todo lo que crea; `fail` dice qué construcción falla (`compose:1`, `plug:2`, `subtract`...). */
function fakeWasm(fail: Set<string>) {
  const created: FakeSolid[] = [];
  let composes = 0;
  let plugs = 0;
  const make = (name: string) => {
    const m = new FakeSolid(name, 1, fail);
    created.push(m);
    return m;
  };
  const wasm = {
    Mesh: class { constructor(readonly opts: unknown) {} },
    Manifold: class {
      constructor() {
        plugs++;
        if (fail.has(`plug:${plugs}`)) throw new Error(`plug:${plugs}`);
        return make(`plug:${plugs}`);
      }
      static compose() {
        composes++;
        if (fail.has(`compose:${composes}`)) throw new Error(`compose:${composes}`);
        return make(`compose:${composes}`);
      }
    },
  };
  return { wasm: wasm as unknown as ManifoldToplevel, created };
}

/** Dos sólidos y tres huecos: compose:1 junta los sólidos, plug:1..3 son los tapones, compose:2 junta los tapones. */
const FAILS = ['compose:1', 'plug:1', 'plug:2', 'plug:3', 'compose:2', 'subtract'];

describe('composeWithCavities libera sus temporales', () => {
  it.each([...FAILS, 'ninguno'])('falla en %s: cada temporal se libera una vez y parts no', (point) => {
    const fail = new Set([point]);
    const parts = [new FakeSolid('a', 10, fail), new FakeSolid('b', 5, fail), new FakeSolid('h1', -1, fail), new FakeSolid('h2', -1, fail), new FakeSolid('h3', -1, fail)];
    const { wasm, created } = fakeWasm(fail);
    const run = () => composeWithCavities(wasm, parts as unknown as Manifold[]);
    if (point === 'ninguno') {
      const out = run() as unknown as FakeSolid;
      expect(out.deletes).toBe(0);
    } else expect(run).toThrow(point);
    for (const p of parts) expect(p.deletes).toBe(0);
    for (const m of created) expect([m.name, m.deletes]).toEqual([m.name, 1]);
  });

  it('con un solo hueco no compone tapones y libera el tapón una vez', () => {
    const fail = new Set(['subtract']);
    const parts = [new FakeSolid('a', 10, fail), new FakeSolid('h', -1, fail)];
    const { wasm, created } = fakeWasm(fail);
    expect(() => composeWithCavities(wasm, parts as unknown as Manifold[])).toThrow('subtract');
    expect(created.map((m) => [m.name, m.deletes])).toEqual([['compose:1', 1], ['plug:1', 1]]);
  });
});

describe('composeWithCavities sin fallos', () => {
  let w: ManifoldToplevel;
  beforeAll(async () => {
    w = await initManifoldEngine();
  });

  it('cubo de 20 mm con hueco de 10 mm y un cubo aparte: mismo volumen y cuerpos', () => {
    const outer = w.Manifold.cube([20, 20, 20], true);
    const inner = w.Manifold.cube([10, 10, 10], true);
    const hollow = outer.subtract(inner);
    const small = w.Manifold.cube([5, 5, 5], true);
    const other = small.translate([40, 0, 0]);
    const parts = [...hollow.decompose(), other];
    try {
      expect(parts.filter((m) => m.volume() < 0)).toHaveLength(1);
      const out = composeWithCavities(w, parts);
      try {
        expect(out.volume()).toBeCloseTo(8000 - 1000 + 125, 3);
        expect(solidBodyCount(out)).toBe(2);
      } finally {
        out.delete();
      }
      for (const p of parts) expect(p.volume()).not.toBeNaN();
    } finally {
      for (const m of [...parts, small, hollow, inner, outer]) m.delete();
    }
  });
});
