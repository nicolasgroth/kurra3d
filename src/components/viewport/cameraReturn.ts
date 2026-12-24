/**
 * @file src/components/viewport/cameraReturn.ts
 * @description Memoria de la cámara mientras dura la vista temporal que abre Ahuecar: guarda dónde estaba antes de
 * abrirla y, al salir, dice si hay que devolverla. Si la persona la movió desde que terminó el encuadre de esa vista
 * (giro, zoom, botón de vista…), se respeta la suya. Sin React ni Three: `CameraController` le pasa las poses.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Vec3 } from '../../core/scene/cameraFraming';

export interface CameraPose {
  position: Vec3;
  target: Vec3;
}

/** Diferencia, relativa a la distancia de la cámara, desde la que se considera movida. */
const MOVED_RATIO = 1e-3;

const distance = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function samePose(a: CameraPose, b: CameraPose): boolean {
  const slack = MOVED_RATIO * Math.max(1, distance(a.position, a.target));
  return distance(a.position, b.position) <= slack && distance(a.target, b.target) <= slack;
}

export class CameraReturn {
  /** Dónde estaba antes de abrir la vista; `null` si no hay vista temporal. */
  private home: CameraPose | null = null;
  /** Dónde la dejó el encuadre de la vista; `null` mientras llega. */
  private framed: CameraPose | null = null;
  /** Ya se pidió el encuadre propio de la vista: el siguiente pedido es de otro. */
  private requested = false;
  /** El pedido vigente no es el encuadre de la vista. */
  private foreign = false;

  private untouched(current: CameraPose): boolean {
    return this.framed === null || samePose(this.framed, current);
  }

  /** Se abre la vista (o se vuelve a pedir estando abierta: si la persona movió la cámara, vale la suya). */
  enter(current: CameraPose): void {
    if (this.home === null || !this.untouched(current)) this.home = current;
    this.framed = null;
    this.requested = false;
    this.foreign = false;
  }

  /** Alguien pide mover la cámara: el primero tras abrir es el encuadre de la vista; los demás son de la persona. */
  onRequest(): void {
    this.foreign = this.requested;
    this.requested = true;
  }

  /** La cámara empieza a moverse por un pedido (puede no hacerlo: lo pedido ya estaba a la vista). */
  onMove(current: CameraPose): void {
    if (this.foreign) this.settle(current);
  }

  /** Terminó el encuadre de la vista, o la persona lo interrumpió. */
  settle(current: CameraPose): void {
    if (this.home !== null && this.framed === null) this.framed = current;
  }

  /** Se sale de la vista: la pose a la que hay que volver, o `null` si la cámara se queda donde está. */
  leave(current: CameraPose): CameraPose | null {
    const back = this.untouched(current) ? this.home : null;
    this.home = null;
    this.framed = null;
    return back;
  }
}
