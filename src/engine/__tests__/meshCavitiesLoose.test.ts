/**
 * @file src/engine/__tests__/meshCavitiesLoose.test.ts
 * @description `bodiesWithCavities` informa cuántas cavidades sueltas descartó (`onLooseCavities`): una cáscara de
 * volumen negativo que no está dentro de ningún cuerpo (una parte al revés) sí cuenta; la cavidad de un cuerpo no, ni
 * siquiera si ese cuerpo se descarta por volumen chico; con `keepLooseCavities` no se descarta y tampoco cuenta. El
 * resultado es el mismo con y sin la llamada.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import type { MeshData } from '../../types/kura';
import { initManifoldEngine, meshDataToManifold } from '../manifoldKernel';
import { bodiesWithCavities } from '../meshCavities';
import { caseMesh, damagedSpheres, hollowSphere } from '../split/__tests__/crossedShellsFixtures';

let w: ManifoldToplevel;
beforeAll(async () => {
  w = await initManifoldEngine();
});

/** Volúmenes de los cuerpos y cavidades sueltas informadas, para una malla y un volumen mínimo. */
function run(mesh: MeshData, minVolume: number, keepLooseCavities = false) {
  const source = meshDataToManifold(w, mesh);
  const calls: number[] = [];
  const bodies = bodiesWithCavities(w, source.decompose(), minVolume, { keepLooseCavities, onLooseCavities: (n) => calls.push(n) });
  const plain = bodiesWithCavities(w, source.decompose(), minVolume, { keepLooseCavities });
  const volumes = bodies.map((b) => Math.round(b.volume()));
  const same = plain.map((b) => Math.round(b.volume()));
  for (const m of [source, ...bodies, ...plain]) m.delete();
  return { volumes, same, calls };
}

describe('bodiesWithCavities: cavidades sueltas descartadas', () => {
  it('una parte al revés suelta se informa con su cantidad y no cambia el resultado', () => {
    const r = run(damagedSpheres(w), 1e-6);
    expect(r.calls).toEqual([1]);
    expect(r.volumes).toHaveLength(1);
    expect(r.volumes).toEqual(r.same);
  });

  it('la cavidad de un cuerpo no se informa', () => {
    const r = run(caseMesh(w, hollowSphere), 1e-6);
    expect(r.calls).toEqual([]);
    expect(r.volumes).toHaveLength(1);
  });

  it('la cavidad cuyo cuerpo se descartó por volumen chico se va con él y no se informa', () => {
    const r = run(caseMesh(w, hollowSphere), 1e9);
    expect(r.calls).toEqual([]);
    expect(r.volumes).toEqual([]);
  });

  it('con keepLooseCavities la parte al revés queda como cuerpo y no se informa', () => {
    const r = run(damagedSpheres(w), 1e-6, true);
    expect(r.calls).toEqual([]);
    expect(r.volumes).toHaveLength(2);
  });
});
