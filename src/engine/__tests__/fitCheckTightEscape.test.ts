/**
 * @file src/engine/__tests__/fitCheckTightEscape.test.ts
 * @description Consejo de «Comprobar encaje» con holgura menor que la deseada y sin contacto: si mover la pieza hacia
 * donde se aconseja le quita la holgura del otro lado (cavidad cerrada, agujero pasante o ciego, ranura), solo se ofrece
 * agrandar el hueco (`fitCheck.rec.tightEnclosed`); junto a una pared o un rincón abiertos, o descentrada con espacio de
 * sobra, se sigue ofreciendo separar. También giradas y con mallas que no cierran.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { Manifold } from 'manifold-3d';
import { internalDirectionOfUser, type AxisDirection } from '../../core/scene/displayAxes';
import type { SceneObject, Vec3 } from '../../types/kura';
import { runFitCheck } from '../fitCheck';
import { initManifoldEngine } from '../manifoldKernel';
import { solidObject, TURN, turned } from './fitCheckTestUtils';

type Wasm = Awaited<ReturnType<typeof initManifoldEngine>>;
/** Anfitrión (A) y pieza (B), en el mismo marco. */
type Build = (W: Wasm) => [Manifold, Manifold];

const cut = (a: Manifold, b: Manifold) => {
  const out = a.subtract(b);
  a.delete();
  b.delete();
  return out;
};

/** Pieza de 20 en una cavidad cerrada con `gap` de holgura por lado, corrida `shift`. */
const inCavity = (gap: number, shift: Vec3 = [0, 0, 0]): Build => (W) => [
  cut(W.Manifold.cube([40, 40, 40], true), W.Manifold.cube([20 + 2 * gap, 20 + 2 * gap, 20 + 2 * gap], true)),
  W.Manifold.cube([20, 20, 20], true).translate(shift),
];

/** Eje de radio 5 centrado en un agujero pasante o ciego de un bloque, con `gap` de holgura. */
const shaft = (gap: number, through: boolean, shift: Vec3 = [0, 0, 0]): Build => (W) => [
  cut(W.Manifold.cube([30, 30, 20], true), W.Manifold.cylinder(40, 5 + gap, 5 + gap, 96, false).translate([0, 0, through ? -20 : -5])),
  W.Manifold.cylinder(30, 5, 5, 96, false).translate([shift[0], shift[1], through ? -15 : -5 + gap]),
];

async function advice(build: Build, options: { target?: number; rotation?: Vec3; open?: boolean; swap?: boolean } = {}) {
  const [host, piece] = build(await initManifoldEngine());
  const rotation = options.rotation ?? [0, 0, 0];
  let objects: SceneObject[] = [solidObject('Hueco', host), solidObject('Pieza', piece)]
    .map((o) => ({ ...o, rotation, position: turned(o.position, rotation) }));
  // Sin sus dos últimos triángulos la malla no cierra: la holgura se mide igual, por superficies.
  if (options.open) objects = objects.map((o) => ({ ...o, mesh: { ...o.mesh, indices: o.mesh.indices.slice(0, -6) } }));
  if (options.swap) objects.reverse();
  const p = (await runFitCheck({ objects, options: { clearanceTargetMm: options.target ?? 0.25 } })).pairs[0];
  expect(p.status).toBe('tight');
  return p;
}

const ENCLOSED = 'fitCheck.rec.tightEnclosed';
const SEPARATE = 'fitCheck.rec.tight';

describe('encaje justo: pieza encerrada', () => {
  it.each<[string, Build, Parameters<typeof advice>[1]]>([
    ['centrada en una cavidad cerrada', inCavity(0.2), {}],
    ['centrada en una cavidad, orden inverso', inCavity(0.2), { swap: true }],
    ['centrada en una cavidad girada', inCavity(0.2), { rotation: TURN }],
    ['centrada en una cavidad de malla abierta', inCavity(0.2), { open: true }],
    ['eje en un agujero pasante', shaft(0.2, true), {}],
    ['eje en un agujero pasante girado', shaft(0.15, true), { rotation: TURN }],
    ['eje en un agujero ciego', shaft(0.2, false), {}],
    ['eje en un agujero pasante, holgura deseada amplia', shaft(0.2, true), { target: 0.6 }],
    ['descentrada, pero sin holgura total para las dos caras', inCavity(0.2, [0.1, 0, 0]), {}],
    ['placa delgada en una ranura, holgura deseada mayor que su espesor', (W) => [
      cut(W.Manifold.cube([40, 40, 20], true), W.Manifold.cube([1.4, 30, 10], true)),
      W.Manifold.cube([1, 20, 5], true),
    ], { target: 2 }],
    ['en una ranura abierta por arriba y por los extremos', (W) => [
      cut(W.Manifold.cube([40, 40, 20], true), W.Manifold.cube([10.3, 50, 30], true).translate([0, 0, 10])),
      W.Manifold.cube([10, 20, 20], true).translate([0, 0, 10.5]),
    ], {}],
  ])('%s: solo agrandar el hueco', async (_name, build, options) => {
    const p = await advice(build, options);
    expect(p.recommendation!.key).toBe(ENCLOSED);
    expect(p.recommendation!.params).not.toHaveProperty('direction');
  });
});

describe('encaje justo: pieza que sí se puede mover', () => {
  it.each<[string, Build, Parameters<typeof advice>[1], string]>([
    ['junto a una pared abierta', (W) => [W.Manifold.cube([5, 40, 40], true), W.Manifold.cube([20, 20, 20], true).translate([12.6, 0, 0])], {}, '-x'],
    ['junto a una pared abierta girada', (W) => [W.Manifold.cube([5, 40, 40], true), W.Manifold.cube([20, 20, 20], true).translate([12.6, 0, 0])], { rotation: TURN }, ''],
    ['en un rincón abierto con dos caras justas', (W) => [
      cut(W.Manifold.cube([40, 40, 40]), W.Manifold.cube([40, 40, 40]).translate([5, 5, -1]).scale([1, 1, 1.5])),
      W.Manifold.cube([20, 20, 20]).translate([5.1, 5.12, 5]),
    ], {}, '-x'],
    ['descentrada con espacio de sobra del otro lado', inCavity(1, [0.9, 0, 0]), {}, '+x'],
    ['eje pegado a un lado de un agujero ancho', shaft(1, true, [0.9, 0, 0]), {}, '+x'],
  ])('%s: sigue ofreciendo separar', async (_name, build, options, direction) => {
    const p = await advice(build, options);
    expect(p.recommendation!.key).toBe(SEPARATE);
    const internal = internalDirectionOfUser(p.recommendation!.params.direction as AxisDirection);
    if (direction) expect(internal).toBe(direction);
  });
});
