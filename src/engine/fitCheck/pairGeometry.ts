/**
 * @file src/engine/fitCheck/pairGeometry.ts
 * @description Fase fina exacta de "Comprobar encaje" para un par: interferencia con Manifold
 * (`intersect`: volumen exacto en mm³, caja de la zona y área de su superficie). Cada parte separada de la
 * intersección (`decompose`) se mide por su cuenta con su espesor real (`overlapThickness.ts`): una parte más delgada
 * que `FIT_MIN_OVERLAP_MM` es contacto y no cuenta (ni su volumen ni su zona), salvo que su borde entero esté sobre
 * las dos piezas a la vez y tenga cuerpo (copias encimadas): entonces es choque. Holgura como distancia
 * mínima entre superficies con `three-mesh-bvh` (`closestPointToGeometry`, BVH contra BVH, acotada por
 * el tope de búsqueda). Todo en ejes internos; la conversión a ejes del usuario se hace al armar el informe.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import type { Manifold } from 'manifold-3d';
import type { MeshBVH } from 'three-mesh-bvh';
import type { PreparedBody } from './fitBodies';
import { FIT_MIN_OVERLAP_MM, overlapThickness } from './overlapThickness';

/** Volumen por debajo del cual un cruce se considera roce (mm³). */
export const FIT_MIN_VOLUME_MM3 = 1e-6;

export interface InternalInterference {
  volumeMm3: number;
  zone: THREE.Box3;
  /** Área de la superficie de la zona (mm²); permite estimar el espesor de un cruce delgado. */
  areaMm2: number;
  approximate: boolean;
  crossingTriangles?: number;
  /** Espesor real del cruce (mm); solo en el cálculo exacto (el aproximado usa el lado menor de la zona). */
  depthMm?: number;
  /**
   * Hacia dónde mover A para salir del solape: normal media de las caras de cada pieza metidas en la otra (unitario,
   * ejes internos; ver `overlapThickness.ts`). Solo en el cálculo exacto; `null` si las normales se anulan.
   */
  pushA?: THREE.Vector3 | null;
}

/**
 * Cota del espesor de una parte por su forma: 2·volumen ÷ área. En una lámina de espesor t vale t (un poco menos por
 * los bordes) y nunca más; en un cuerpo macizo es del orden de su ancho.
 */
export function coincidentThickness(volumeMm3: number, areaMm2: number): number {
  return areaMm2 > 0 ? (2 * volumeMm3) / areaMm2 : 0;
}

function minSide(box: THREE.Box3): number {
  const s = box.getSize(new THREE.Vector3());
  return Math.min(s.x, s.y, s.z);
}

/**
 * Intersección exacta de dos sólidos cerrados; `null` si no hay volumen común o si todas sus partes son más delgadas
 * que `FIT_MIN_OVERLAP_MM` (contacto). `surfaces` da los BVH de las superficies de `a` y `b` (perezoso: solo se piden
 * si hay intersección).
 */
export function exactInterference(a: Manifold, b: Manifold, surfaces: () => readonly [MeshBVH, MeshBVH]): InternalInterference | null {
  const inter = a.intersect(b);
  try {
    if (!(inter.volume() > FIT_MIN_VOLUME_MM3)) return null;
    const [bvhA, bvhB] = surfaces();
    const parts = inter.decompose();
    try {
      let volumeMm3 = 0;
      let areaMm2 = 0;
      let depthMm = 0;
      let pushA: THREE.Vector3 | null = null;
      const zone = new THREE.Box3();
      for (const part of parts) {
        const volume = part.volume();
        if (!(volume > FIT_MIN_VOLUME_MM3)) continue;
        const depth = overlapThickness(part.getMesh(), bvhA, bvhB);
        const bb = part.boundingBox();
        const partZone = new THREE.Box3(new THREE.Vector3(...bb.min), new THREE.Vector3(...bb.max));
        const area = part.surfaceArea();
        if (depth.thicknessMm < FIT_MIN_OVERLAP_MM) {
          // Todo el borde de la parte está sobre las dos piezas a la vez (copias encimadas): no hay punto metido que
          // medir. Si la parte tiene cuerpo (2·volumen ÷ área, que nunca pasa del espesor de una lámina), es choque.
          if (!(coincidentThickness(volume, area) >= FIT_MIN_OVERLAP_MM)) continue;
          depth.thicknessMm = minSide(partZone);
        }
        volumeMm3 += volume;
        areaMm2 += area;
        zone.union(partZone);
        if (depth.thicknessMm > depthMm) {
          depthMm = depth.thicknessMm;
          pushA = depth.pushA;
        }
      }
      if (depthMm === 0) return null;
      return { volumeMm3, zone, areaMm2, approximate: false, depthMm, pushA };
    } finally {
      for (const part of parts) part.delete();
    }
  } finally {
    inter.delete();
  }
}

const IDENTITY = new THREE.Matrix4();

/** Caja de un triángulo de un cuerpo (índice de triángulo de su malla). */
function triangleBox(body: PreparedBody, tri: number): THREE.Box3 | null {
  if (!(tri >= 0 && tri < body.triangles)) return null;
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  for (let k = 0; k < 3; k++) {
    const i = body.indices[3 * tri + k] * 3;
    box.expandByPoint(v.set(body.positions[i], body.positions[i + 1], body.positions[i + 2]));
  }
  return box;
}

/**
 * Punto de contacto cuando three-mesh-bvh da distancia 0 entre dos triángulos coplanares que se cruzan: en ese caso
 * no llena el segmento de cruce y los puntos quedan en (0, 0, 0). Se usa el centro de lo común entre las cajas de los
 * dos triángulos que se tocan (está sobre el plano compartido); si no se pueden leer, el de las cajas de las piezas.
 * Los índices que guarda la búsqueda son del orden del BVH (`indirect`): se resuelven a índices de la malla.
 */
function coplanarContactPoint(a: PreparedBody, b: PreparedBody, faceA: number, faceB: number): THREE.Vector3 {
  const resolve = (body: PreparedBody, i: number) => (i >= 0 && body.bvh.indirect ? body.bvh.resolveTriangleIndex(i) : i);
  const ta = triangleBox(a, resolve(a, faceA));
  const tb = triangleBox(b, resolve(b, faceB));
  const common = ta && tb ? ta.clone().intersect(tb) : null;
  if (common && !common.isEmpty()) return common.getCenter(new THREE.Vector3());
  return a.box.clone().intersect(b.box).getCenter(new THREE.Vector3());
}

/**
 * Distancia mínima entre las superficies de A y B y los puntos más cercanos (en A y en B), o `null`
 * si supera `searchMm`. Funciona también con mallas abiertas. Con distancia 0 entre caras coplanares, el punto sale
 * de los triángulos que se tocan (`coplanarContactPoint`), nunca del origen.
 */
export function closestPoints(a: PreparedBody, b: PreparedBody, searchMm: number): { distance: number; onA: THREE.Vector3; onB: THREE.Vector3 } | null {
  const hitA = { point: new THREE.Vector3(), distance: Infinity, faceIndex: -1 };
  const hitB = { point: new THREE.Vector3(), distance: Infinity, faceIndex: -1 };
  // B se recorre contra el BVH de A; ambos en mundo, de ahí la identidad.
  const res = a.bvh.closestPointToGeometry(b.geometry, IDENTITY, hitA, hitB, 0, searchMm);
  if (!res || !Number.isFinite(hitA.distance) || hitA.distance > searchMm) return null;
  if (hitA.distance === 0 && hitA.point.lengthSq() === 0 && hitB.point.lengthSq() === 0) {
    const p = coplanarContactPoint(a, b, hitA.faceIndex, hitB.faceIndex);
    return { distance: 0, onA: p, onB: p.clone() };
  }
  return { distance: hitA.distance, onA: hitA.point.clone(), onB: hitB.point.clone() };
}
