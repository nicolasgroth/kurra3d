/**
 * @file src/engine/fitCheck/pairGeometry.ts
 * @description Fase fina exacta de "Comprobar encaje" para un par: interferencia con Manifold
 * (`intersect`: volumen exacto en mm³, caja de la zona y área de su superficie). Cada parte separada de la
 * intersección (`decompose`) se mide por su cuenta con su espesor real (`overlapThickness.ts`): una parte más delgada
 * que `FIT_MIN_OVERLAP_MM` es contacto y no cuenta (ni su volumen ni su zona). Holgura como distancia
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
  /** Hacia dónde mover A para sacar el punto más hondo (unitario, ejes internos); solo en el cálculo exacto. */
  pushA?: THREE.Vector3 | null;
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
        if (depth.thicknessMm < FIT_MIN_OVERLAP_MM) continue;
        volumeMm3 += volume;
        areaMm2 += part.surfaceArea();
        const bb = part.boundingBox();
        zone.union(new THREE.Box3(new THREE.Vector3(...bb.min), new THREE.Vector3(...bb.max)));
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

/**
 * Distancia mínima entre las superficies de A y B y los puntos más cercanos (en A y en B), o `null`
 * si supera `searchMm`. Funciona también con mallas abiertas.
 */
export function closestPoints(a: PreparedBody, b: PreparedBody, searchMm: number): { distance: number; onA: THREE.Vector3; onB: THREE.Vector3 } | null {
  const hitA = { point: new THREE.Vector3(), distance: Infinity, faceIndex: -1 };
  const hitB = { point: new THREE.Vector3(), distance: Infinity, faceIndex: -1 };
  // B se recorre contra el BVH de A; ambos en mundo, de ahí la identidad.
  const res = a.bvh.closestPointToGeometry(b.geometry, IDENTITY, hitA, hitB, 0, searchMm);
  if (!res || !Number.isFinite(hitA.distance) || hitA.distance > searchMm) return null;
  return { distance: hitA.distance, onA: hitA.point.clone(), onB: hitB.point.clone() };
}
