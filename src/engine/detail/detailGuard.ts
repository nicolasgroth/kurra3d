/**
 * @file src/engine/detail/detailGuard.ts
 * @description Medición de la guarda de «Detallar». Cada triángulo nuevo se atribuye a la cara original de la que
 * salió: el `faceID` que Manifold conserva al subdividir, que agrupa los triángulos coplanares (no se puede numerar por
 * triángulo: `smoothOut` trata como arista entre caras la que separa dos `faceID` distintos y cambia las tangentes). Se
 * mide sobre sus vértices y su centroide de dos formas:
 * - **Flecha**: altura sobre el plano de su cara original. Es lo que el facetado explica y lo que se compara con lo
 *   admitido (`sagAllowance` + tolerancia, el mayor de los triángulos de la cara). No usa la distancia al más cercano:
 *   una tapa plana que llega hasta el borde ya redondeado de un cilindro se extiende en su propio plano (distancia > 0,
 *   flecha 0) y no está inflada.
 * - **Desvío**: distancia a la superficie original (`three-mesh-bvh`, modo indirecto para no reordenar sus índices).
 *   Su máximo es el `maxDeviationMm` del informe y es lo que se compara con el desvío máximo pedido, si se dio.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import type { EdgeInfo, RawMesh } from './detailEdges';

/** Caras originales (grupos coplanares de `faceID`) con lo que la guarda necesita de cada una. */
export interface FaceGroups {
  /** Grupo de cada `faceID` de Manifold. */
  byFaceId: Map<number, number>;
  /** Grupo de cada triángulo original. */
  ofTriangle: Uint32Array;
  /** Normal unitaria del plano de cada grupo (la de su triángulo más grande). */
  normals: Float64Array;
  /** Un punto del plano de cada grupo. */
  anchors: Float64Array;
  /** Flecha admitida por grupo (mm). */
  allowed: Float64Array;
  count: number;
}

export interface GuardMeasure {
  /** Mayor distancia medida (mm) a la malla original. */
  maxDeviationMm: number;
  /** Grupos (caras originales) que se pasaron de lo admitido. */
  offending: Uint8Array;
  offendingCount: number;
}

/** Posiciones xyz compactas de una malla de Manifold. */
export function positionsOf(mesh: RawMesh): Float32Array {
  if (mesh.numProp === 3) return mesh.vertProperties;
  const n = mesh.vertProperties.length / mesh.numProp;
  const out = new Float32Array(n * 3);
  for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) out[v * 3 + k] = mesh.vertProperties[v * mesh.numProp + k];
  return out;
}

/** BVH de la malla original que no reordena sus triángulos. */
export function originalBvh(mesh: RawMesh): MeshBVH {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(positionsOf(mesh), 3));
  g.setIndex(new BufferAttribute(mesh.triVerts.slice(), 1));
  return new MeshBVH(g, { indirect: true });
}

/** Agrupa los triángulos originales por `faceID`; cada grupo admite la mayor flecha de sus triángulos. */
export function buildFaceGroups(mesh: RawMesh, faceID: Uint32Array, info: EdgeInfo, triAllowed: Float64Array): FaceGroups {
  const byFaceId = new Map<number, number>();
  const ofTriangle = new Uint32Array(info.triCount);
  for (let t = 0; t < info.triCount; t++) {
    let g = byFaceId.get(faceID[t]);
    if (g === undefined) byFaceId.set(faceID[t], (g = byFaceId.size));
    ofTriangle[t] = g;
  }
  const count = byFaceId.size;
  const normals = new Float64Array(count * 3), anchors = new Float64Array(count * 3);
  const allowed = new Float64Array(count), bestArea = new Float64Array(count).fill(-1);
  const P = positionsOf(mesh), T = mesh.triVerts;
  for (let t = 0; t < info.triCount; t++) {
    const g = ofTriangle[t];
    const a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, c = T[t * 3 + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    if (area <= bestArea[g]) continue;
    bestArea[g] = area;
    for (let k = 0; k < 3; k++) {
      normals[g * 3 + k] = info.normals[t * 3 + k];
      anchors[g * 3 + k] = P[a + k];
    }
  }
  for (let t = 0; t < info.triCount; t++) allowed[ofTriangle[t]] = Math.max(allowed[ofTriangle[t]], triAllowed[t]);
  return { byFaceId, ofTriangle, normals, anchors, allowed, count };
}

/** Mide `refined` (con el `faceID` de cada triángulo nuevo) contra la original. */
export function measureAgainstOriginal(
  refined: RawMesh,
  faceID: Uint32Array,
  groups: FaceGroups,
  bvh: MeshBVH,
  cap: number | null,
): GuardMeasure {
  const P = positionsOf(refined), I = refined.triVerts;
  const { normals: N, anchors: A, allowed } = groups;
  const offending = new Uint8Array(groups.count);
  const p = new Vector3();
  const target = { point: new Vector3(), distance: 0, faceIndex: 0 };
  const distance = () => bvh.closestPointToPoint(p, target)?.distance ?? 0;
  const vertexDist = new Float64Array(P.length / 3);
  for (let v = 0; v < vertexDist.length; v++) {
    p.set(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
    vertexDist[v] = distance();
  }
  let worst = 0, offendingCount = 0;
  for (let t = 0; t < I.length / 3; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    p.set((P[a] + P[b] + P[c]) / 3, (P[a + 1] + P[b + 1] + P[c + 1]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3);
    const d = Math.max(distance(), vertexDist[a / 3], vertexDist[b / 3], vertexDist[c / 3]);
    if (d > worst) worst = d;
    const g = groups.byFaceId.get(faceID[t]);
    if (g === undefined || offending[g]) continue;
    const nx = N[g * 3], ny = N[g * 3 + 1], nz = N[g * 3 + 2], ox = A[g * 3], oy = A[g * 3 + 1], oz = A[g * 3 + 2];
    const height = (x: number, y: number, z: number) => Math.abs((x - ox) * nx + (y - oy) * ny + (z - oz) * nz);
    const sag = Math.max(height(p.x, p.y, p.z), height(P[a], P[a + 1], P[a + 2]), height(P[b], P[b + 1], P[b + 2]), height(P[c], P[c + 1], P[c + 2]));
    if (sag > allowed[g] || (cap !== null && d > cap)) {
      offending[g] = 1;
      offendingCount++;
    }
  }
  return { maxDeviationMm: worst, offending, offendingCount };
}

/** Las caras marcadas más las que tocan a alguna de ellas por una arista (un anillo de caras vecinas). */
export function withNeighborFaces(info: EdgeInfo, groups: FaceGroups, faces: Uint8Array): Uint8Array {
  const out = faces.slice();
  for (let h = 0; h < info.triCount * 3; h++) {
    const o = info.opposite[h];
    if (o < 0 || !faces[groups.ofTriangle[(h / 3) | 0]]) continue;
    out[groups.ofTriangle[(o / 3) | 0]] = 1;
  }
  return out;
}
