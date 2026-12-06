/**
 * @file src/engine/detail/detailBodies.ts
 * @description Cuerpos protegidos enteros de «Detallar»: un cuerpo conexo cuyas caras quedaron todas protegidas sale con
 * sus triángulos originales (posiciones, índices y colores tal cual) en vez de con sus caras planas subdivididas. Aquí
 * se etiquetan los cuerpos de la malla original, se decide cuáles quedaron protegidos enteros y se arma la malla final:
 * los triángulos refinados de los demás cuerpos más los originales de esos, agrupados por color (`runOriginalID`) como
 * Manifold los pide.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { EdgeInfo } from './detailEdges';
import type { FaceGroups } from './detailGuard';

/** Cuerpo conexo (por aristas) de cada triángulo original, y cuántos hay. */
export function bodyLabels(info: EdgeInfo): { ofTriangle: Int32Array; count: number } {
  const ofTriangle = new Int32Array(info.triCount).fill(-1);
  let count = 0;
  const stack: number[] = [];
  for (let s = 0; s < info.triCount; s++) {
    if (ofTriangle[s] >= 0) continue;
    ofTriangle[s] = count;
    stack.push(s);
    while (stack.length) {
      const t = stack.pop() as number;
      for (let k = 0; k < 3; k++) {
        const o = info.opposite[t * 3 + k];
        if (o < 0) continue;
        const u = (o / 3) | 0;
        if (ofTriangle[u] < 0) {
          ofTriangle[u] = count;
          stack.push(u);
        }
      }
    }
    count++;
  }
  return { ofTriangle, count };
}

/**
 * Cuerpo de cada grupo de caras (−1 si un grupo toca más de un cuerpo) y los cuerpos que quedan con sus triángulos
 * originales: todas sus caras marcadas y ningún grupo compartido con otro cuerpo.
 */
export function protectedBodies(
  groups: FaceGroups,
  bodies: { ofTriangle: Int32Array; count: number },
  marked: Uint8Array,
): { groupBody: Int32Array; keepOriginal: Uint8Array } {
  const groupBody = new Int32Array(groups.count).fill(-2);
  const keepOriginal = new Uint8Array(bodies.count).fill(1);
  for (let t = 0; t < groups.ofTriangle.length; t++) {
    const g = groups.ofTriangle[t], b = bodies.ofTriangle[t];
    groupBody[g] = groupBody[g] === -2 || groupBody[g] === b ? b : -1;
    if (!marked[g]) keepOriginal[b] = 0;
  }
  for (let t = 0; t < groups.ofTriangle.length; t++) {
    if (groupBody[groups.ofTriangle[t]] === -1) keepOriginal[bodies.ofTriangle[t]] = 0;
  }
  return { groupBody, keepOriginal };
}

/** Malla de Manifold con lo que se arma: posiciones xyz, triángulos, `faceID` y corridas de color. */
export interface RunMesh {
  vertProperties: Float32Array;
  numProp: number;
  triVerts: Uint32Array;
  faceID: Uint32Array;
  runIndex: Uint32Array;
  runOriginalID: Uint32Array;
}

/** `originalID` de cada triángulo según sus corridas. */
function triangleRuns(mesh: RunMesh): Uint32Array {
  const out = new Uint32Array(mesh.triVerts.length / 3);
  for (let r = 0; r < mesh.runOriginalID.length; r++) {
    const end = r + 1 < mesh.runIndex.length ? mesh.runIndex[r + 1] : mesh.triVerts.length;
    for (let i = mesh.runIndex[r] / 3; i < end / 3; i++) out[i] = mesh.runOriginalID[r];
  }
  return out;
}

/**
 * Malla final: los triángulos de `refined` que cumplen `keepRefined` y los de `original` que cumplen `keepOriginal`
 * (con sus vértices copiados al final), ordenados por `originalID`. Las posiciones de `refined` son xyz compactas.
 */
export function assembleBodies(
  refined: RunMesh,
  keepRefined: (t: number) => boolean,
  original: RunMesh,
  keepOriginal: (t: number) => boolean,
): Omit<RunMesh, 'numProp'> & { numProp: 3 } {
  const refinedVerts = refined.vertProperties.length / 3;
  const op = original.numProp, originalVerts = original.vertProperties.length / op;
  const vertProperties = new Float32Array((refinedVerts + originalVerts) * 3);
  vertProperties.set(refined.vertProperties);
  for (let v = 0; v < originalVerts; v++) {
    for (let k = 0; k < 3; k++) vertProperties[(refinedVerts + v) * 3 + k] = original.vertProperties[v * op + k];
  }
  // Triángulos que quedan: [fuente, índice, originalID].
  const picked: Array<[0 | 1, number, number]> = [];
  const runsR = triangleRuns(refined), runsO = triangleRuns(original);
  for (let t = 0; t < runsR.length; t++) if (keepRefined(t)) picked.push([0, t, runsR[t]]);
  for (let t = 0; t < runsO.length; t++) if (keepOriginal(t)) picked.push([1, t, runsO[t]]);
  picked.sort((a, b) => a[2] - b[2]);
  const triVerts = new Uint32Array(picked.length * 3), faceID = new Uint32Array(picked.length);
  const runIndex: number[] = [], runOriginalID: number[] = [];
  picked.forEach(([src, t, id], i) => {
    const mesh = src === 0 ? refined : original, offset = src === 0 ? 0 : refinedVerts;
    for (let k = 0; k < 3; k++) triVerts[i * 3 + k] = mesh.triVerts[t * 3 + k] + offset;
    faceID[i] = mesh.faceID[t];
    if (i === 0 || picked[i - 1][2] !== id) {
      runIndex.push(i * 3);
      runOriginalID.push(id);
    }
  });
  runIndex.push(triVerts.length);
  return {
    numProp: 3,
    vertProperties,
    triVerts,
    faceID,
    runIndex: new Uint32Array(runIndex),
    runOriginalID: new Uint32Array(runOriginalID),
  };
}
