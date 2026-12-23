/**
 * @file src/core/scene/__tests__/boxOutOfView.test.ts
 * @description Caja fuera del área libre del visor: los seis planos, detrás de la cámara, los márgenes que tapan las
 * barras y las cajas vistas a medias, con cámara en perspectiva y ortográfica.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { ViewInsets } from '../cameraFraming';
import { isBoxOutOfView } from '../boxOutOfView';

const NO_INSETS: ViewInsets = { top: 0, bottom: 0, left: 0, right: 0 };

/** Cámara en z = 100 mirando al origen (hacia −z). */
function viewProjection(camera: THREE.PerspectiveCamera | THREE.OrthographicCamera): THREE.Matrix4 {
  camera.position.set(0, 0, 100);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  return new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
}
// Apertura de 90°: a 100 de distancia se ve de −100 a 100 en los dos ejes.
const perspective = viewProjection(new THREE.PerspectiveCamera(90, 1, 1, 1000));
const orthographic = viewProjection(new THREE.OrthographicCamera(-100, 100, 100, -100, 1, 1000));

/** Caja de lado 10 centrada en el punto. */
const at = (x: number, y: number, z: number, half = 5) => ({
  min: [x - half, y - half, z - half] as [number, number, number],
  max: [x + half, y + half, z + half] as [number, number, number],
});

describe.each([['perspectiva', perspective], ['ortográfica', orthographic]])('cámara %s', (_name, vp) => {
  const out = (box: ReturnType<typeof at>, insets = NO_INSETS) => isBoxOutOfView(box, vp, insets);

  it('en el centro está a la vista', () => expect(out(at(0, 0, 0))).toBe(false));

  it.each([
    ['izquierda', at(-120, 0, 0)],
    ['derecha', at(120, 0, 0)],
    ['abajo', at(0, -120, 0)],
    ['arriba', at(0, 120, 0)],
    ['más cerca que el plano cercano', at(0, 0, 99.6, 0.2)],
    ['más allá del plano lejano', at(0, 0, -950)],
    ['detrás de la cámara', at(0, 0, 200)],
    ['detrás de la cámara y a un lado', at(80, 0, 200)],
  ])('%s: fuera', (_side, box) => expect(out(box)).toBe(true));

  it.each([
    ['izquierda', at(-100, 0, 0)],
    ['derecha', at(100, 0, 0)],
    ['abajo', at(0, -100, 0)],
    ['arriba', at(0, 100, 0)],
    ['plano cercano', at(0, 0, 99)],
    ['plano lejano', at(0, 0, -900)],
  ])('a medias por %s: cuenta como a la vista', (_side, box) => expect(out(box)).toBe(false));

  it('una caja que envuelve la cámara o todo el visor está a la vista', () => {
    expect(out(at(0, 0, 100, 50))).toBe(false);
    expect(out(at(0, 0, 0, 400))).toBe(false);
  });

  it.each([
    ['left', at(-80, 0, 0)],
    ['right', at(80, 0, 0)],
    ['bottom', at(0, -80, 0)],
    ['top', at(0, 80, 0)],
  ] as const)('el margen %s tapa lo que queda debajo, y solo ese lado', (edge, box) => {
    expect(out(box)).toBe(false);
    // 20 % del lienzo = 40 de los 200 visibles: queda libre hasta 60.
    expect(out(box, { ...NO_INSETS, [edge]: 0.2 })).toBe(true);
    const others = { top: 0.2, bottom: 0.2, left: 0.2, right: 0.2, [edge]: 0 };
    expect(out(box, others)).toBe(false);
  });

  it('una caja que asoma del margen está a la vista', () => {
    expect(out(at(62, 0, 0), { ...NO_INSETS, right: 0.2 })).toBe(false);
  });
});

it('en perspectiva el corte lateral depende de la distancia', () => {
  expect(isBoxOutOfView(at(120, 0, 0), perspective, NO_INSETS)).toBe(true);
  expect(isBoxOutOfView(at(120, 0, -100), perspective, NO_INSETS)).toBe(false);
});
