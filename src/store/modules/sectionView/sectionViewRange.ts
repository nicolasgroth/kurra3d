/**
 * @file src/store/modules/sectionView/sectionViewRange.ts
 * @description Recorrido de «Posición» de la Vista de corte: de un extremo al otro de lo visible a lo largo del eje
 * del plano (ejes del usuario). El horizontal conserva el recorrido de siempre (de la cama al tope de la impresora o
 * de la pieza más alta); los demás proyectan las cajas de mundo de las piezas visibles sobre el eje, con 1 mm de
 * margen. También da el centro de lo visible. Las cajas se guardan por objeto (cada cambio es un objeto nuevo).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type * as THREE from 'three';
import { worldBox } from '../../../core/scene/overlap';
import { sectionPlaneOf, type SectionViewSpec } from '../../../engine/section';
import type { PrinterProfile, SceneObject } from '../../../types/kura';

const boxes = new WeakMap<SceneObject, THREE.Box3 | null>();

function cachedBox(obj: SceneObject): THREE.Box3 | null {
  if (!boxes.has(obj)) boxes.set(obj, worldBox(obj));
  return boxes.get(obj) ?? null;
}

export interface SectionRange {
  min: number;
  max: number;
}

/** Recorrido de la posición del plano para la orientación pedida. */
export function sectionPositionRange(
  objects: readonly SceneObject[],
  spec: Pick<SectionViewSpec, 'orientation' | 'tiltDeg' | 'turnDeg'>,
  printerProfile: Pick<PrinterProfile, 'maxHeightMm' | 'bedWidthMm' | 'bedDepthMm'>,
): SectionRange {
  const visible = objects.filter((o) => o.visible);
  if (spec.orientation === 'horizontal') {
    let top = printerProfile.maxHeightMm;
    for (const obj of visible) {
      const box = cachedBox(obj);
      if (box && box.max.y > top) top = Math.ceil(box.max.y);
    }
    return { min: 0, max: Math.max(40, top) };
  }
  const { normal } = sectionPlaneOf({ ...spec, positionMm: 0 });
  let min = Infinity, max = -Infinity;
  for (const obj of visible) {
    const box = cachedBox(obj);
    if (!box) continue;
    for (let corner = 0; corner < 8; corner++) {
      const x = corner & 1 ? box.max.x : box.min.x;
      const y = corner & 2 ? box.max.y : box.min.y;
      const z = corner & 4 ? box.max.z : box.min.z;
      const d = normal[0] * x + normal[1] * y + normal[2] * z;
      if (d < min) min = d;
      if (d > max) max = d;
    }
  }
  if (!Number.isFinite(min)) {
    const half = Math.max(printerProfile.bedWidthMm, printerProfile.bedDepthMm) / 2;
    return { min: -half, max: half };
  }
  return { min: Math.floor(min - 1), max: Math.ceil(max + 1) };
}

/** Centro de la caja de todas las piezas visibles (ejes internos), o el origen si no hay ninguna. */
export function visibleCenter(objects: readonly SceneObject[]): [number, number, number] {
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const obj of objects) {
    if (!obj.visible) continue;
    const box = cachedBox(obj);
    if (!box) continue;
    lo = [Math.min(lo[0], box.min.x), Math.min(lo[1], box.min.y), Math.min(lo[2], box.min.z)];
    hi = [Math.max(hi[0], box.max.x), Math.max(hi[1], box.max.y), Math.max(hi[2], box.max.z)];
  }
  if (!Number.isFinite(lo[0])) return [0, 0, 0];
  return [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
}
