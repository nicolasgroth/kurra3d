/**
 * @file src/components/__tests__/cameraReturn.test.ts
 * @description Regla de la cámara al salir de la vista temporal que abre Ahuecar: vuelve a donde estaba si nadie la
 * movió, y se respeta la de la persona si la giró, la acercó o eligió otra vista.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { CameraReturn, type CameraPose } from '../viewport/cameraReturn';

const pose = (x: number, target = 0): CameraPose => ({ position: [x, 80, 200], target: [target, 10, 0] });
const HOME = pose(200);
const CLOSE = pose(60);

/** Abre la vista desde `HOME`, pide su encuadre y (salvo que se interrumpa) llega a `CLOSE`. */
function opened(arrive = true): CameraReturn {
  const camera = new CameraReturn();
  camera.enter(HOME);
  camera.onRequest();
  camera.onMove(HOME);
  if (arrive) camera.settle(CLOSE);
  return camera;
}

describe('cámara de la vista temporal', () => {
  it('sin tocarla, al salir vuelve a donde estaba', () => {
    expect(opened().leave(CLOSE)).toEqual(HOME);
    // Un redondeo de los controles no cuenta como movimiento.
    expect(opened().leave(pose(60.01))).toEqual(HOME);
  });

  it('si la persona la movió, se queda la suya', () => {
    expect(opened().leave(pose(90))).toBeNull();
    expect(opened().leave(pose(60, 15))).toBeNull();
  });

  it('salir antes de que termine el encuadre también vuelve', () => {
    expect(opened(false).leave(pose(120))).toEqual(HOME);
  });

  it('interrumpir el encuadre con un giro, o pedir otra vista, cuenta como moverla', () => {
    const turned = opened(false);
    turned.settle(pose(120));
    expect(turned.leave(pose(140))).toBeNull();
    const asked = opened(false);
    asked.onRequest();
    asked.onMove(pose(120));
    asked.settle(pose(-50));
    expect(asked.leave(pose(-50))).toBeNull();
  });

  it('un pedido que no llega a mover la cámara no cuenta', () => {
    const camera = opened(false);
    camera.onRequest();
    camera.settle(CLOSE);
    expect(camera.leave(CLOSE)).toEqual(HOME);
  });

  it('volver a pedir la vista estando abierta conserva el origen, o toma el que eligió la persona', () => {
    const same = opened();
    same.enter(CLOSE);
    expect(same.leave(CLOSE)).toEqual(HOME);
    const moved = opened();
    moved.enter(pose(90));
    moved.onRequest();
    moved.onMove(pose(90));
    moved.settle(CLOSE);
    expect(moved.leave(CLOSE)).toEqual(pose(90));
  });

  it('sin vista temporal no mueve nada, y cada vista empieza de cero', () => {
    const camera = opened();
    camera.leave(CLOSE);
    camera.onRequest();
    camera.onMove(CLOSE);
    camera.settle(CLOSE);
    expect(camera.leave(CLOSE)).toBeNull();
    camera.enter(pose(300));
    expect(camera.leave(pose(10))).toEqual(pose(300));
  });
});
