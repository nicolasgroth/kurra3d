/**
 * @file src/engine/detail/detailEdges.ts
 * @description Aristas de la malla original de «Detallar»: medias aristas opuestas, ángulo entre normales de cada
 * arista, aristas vivas por ángulo (media arista `3·tri + k`, de `triVerts[3t+k]` a la siguiente), la
 * flecha que el facetado de cada triángulo explica (la que la guarda admite) y las regiones protegidas.
 *
 * Flecha admitida por triángulo (fórmula de la guarda): una superficie que gira un ángulo θ a lo largo de un tramo D
 * se separa de la cuerda D·tan(θ/4)/2 ≈ D·θ/8. Cada arista lisa h del triángulo (ángulo θh entre sus normales) dobla
 * la superficie a través de ella, sobre el ancho del triángulo medido desde esa arista (su altura, 2·área/Lh). El
 * triángulo admite `DETAIL_SAG_MARGIN · Σ (altura_h · θh / 8)` sobre sus aristas lisas: la suma cubre el centro de un
 * cuadrilátero que se curva en dos sentidos. Cero si todas sus aristas son vivas (una cara plana entre aristas vivas no
 * debe moverse). Quien llama suma la tolerancia pedida. Medido (`detailGuard.test.ts`): la esfera 24×12 admite 0,51 y
 * se separa 0,33; el polo admite 0,29 y se separa 0,18; el chaflán largo admite 2,8 y se infla 3,5 (se protege).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

/** Holgura sobre la flecha que explica el facetado (ver la cabecera). */
export const DETAIL_SAG_MARGIN = 1.5;

/** Malla de Manifold (posiciones en las 3 primeras propiedades). */
export interface RawMesh {
  numProp: number;
  vertProperties: Float32Array;
  triVerts: Uint32Array;
}

/** Topología y ángulos de la malla original. */
export interface EdgeInfo {
  triCount: number;
  /** Media arista opuesta de cada media arista (−1 si la arista está abierta). */
  opposite: Int32Array;
  /** Ángulo entre normales (radianes) de cada media arista. */
  dihedral: Float64Array;
  /** Largo de la arista de cada media arista (mm). */
  edgeLength: Float64Array;
  /** Área de cada triángulo (mm²). */
  area: Float64Array;
  /** Normal unitaria de cada triángulo. */
  normals: Float64Array;
}

/** Media arista `k` del triángulo `t`: de `triVerts[3t+k]` a `triVerts[3t+(k+1)%3]`. */
export function buildEdgeInfo(mesh: RawMesh): EdgeInfo {
  const { numProp: n, vertProperties: V, triVerts: T } = mesh;
  const triCount = T.length / 3;
  const normals = new Float64Array(triCount * 3);
  const edgeLength = new Float64Array(triCount * 3);
  const area = new Float64Array(triCount);
  for (let t = 0; t < triCount; t++) {
    const a = T[t * 3] * n, b = T[t * 3 + 1] * n, c = T[t * 3 + 2] * n;
    const ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2];
    const vx = V[c] - V[a], vy = V[c + 1] - V[a + 1], vz = V[c + 2] - V[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    area[t] = l / 2;
    normals[t * 3] = nx / l;
    normals[t * 3 + 1] = ny / l;
    normals[t * 3 + 2] = nz / l;
    edgeLength[t * 3] = Math.hypot(ux, uy, uz);
    edgeLength[t * 3 + 1] = Math.hypot(V[c] - V[b], V[c + 1] - V[b + 1], V[c + 2] - V[b + 2]);
    edgeLength[t * 3 + 2] = Math.hypot(vx, vy, vz);
  }
  const numVert = V.length / n;
  const byKey = new Map<number, number>();
  for (let h = 0; h < triCount * 3; h++) {
    const t = (h / 3) | 0, k = h % 3;
    byKey.set(T[h] * numVert + T[t * 3 + ((k + 1) % 3)], h);
  }
  const opposite = new Int32Array(triCount * 3).fill(-1);
  const dihedral = new Float64Array(triCount * 3);
  for (let h = 0; h < triCount * 3; h++) {
    const t = (h / 3) | 0, k = h % 3;
    const o = byKey.get(T[t * 3 + ((k + 1) % 3)] * numVert + T[h]);
    if (o === undefined) continue;
    opposite[h] = o;
    const u = ((o / 3) | 0) * 3;
    const d = normals[t * 3] * normals[u] + normals[t * 3 + 1] * normals[u + 1] + normals[t * 3 + 2] * normals[u + 2];
    dihedral[h] = Math.acos(Math.min(1, Math.max(-1, d)));
  }
  return { triCount, opposite, dihedral, edgeLength, area, normals };
}

/** Medias aristas vivas por ángulo (ambas mitades de cada arista) y cuántas aristas son. */
export function sharpByAngle(info: EdgeInfo, sharpAngleDeg: number): { halfedges: Uint8Array; edges: number } {
  const limit = (sharpAngleDeg * Math.PI) / 180;
  const halfedges = new Uint8Array(info.triCount * 3);
  let count = 0;
  for (let h = 0; h < halfedges.length; h++) {
    if (info.opposite[h] >= 0 && info.dihedral[h] > limit) {
      halfedges[h] = 1;
      count++;
    }
  }
  return { halfedges, edges: count / 2 };
}

/** Flecha que admite cada triángulo original (mm), sin la tolerancia. */
export function sagAllowance(info: EdgeInfo, sharp: Uint8Array): Float64Array {
  const out = new Float64Array(info.triCount);
  for (let t = 0; t < info.triCount; t++) {
    let sag = 0;
    for (let k = 0; k < 3; k++) {
      const h = t * 3 + k;
      if (sharp[h] || info.opposite[h] < 0 || info.edgeLength[h] <= 0) continue;
      const width = (2 * info.area[t]) / info.edgeLength[h];
      sag += (width * info.dihedral[h]) / 8;
    }
    out[t] = DETAIL_SAG_MARGIN * sag;
  }
  return out;
}

/** Marca vivas las aristas de los triángulos marcados (ambas mitades) en `sharp`; devuelve cuántas aristas agregó. */
export function sharpenTriangles(info: EdgeInfo, sharp: Uint8Array, triangles: Uint8Array): number {
  let added = 0;
  for (let t = 0; t < info.triCount; t++) {
    if (!triangles[t]) continue;
    for (let k = 0; k < 3; k++) {
      const h = t * 3 + k, o = info.opposite[h];
      if (o < 0 || sharp[h]) continue;
      sharp[h] = 1;
      sharp[o] = 1;
      added++;
    }
  }
  return added;
}

/** Grupos conexos (por aristas) de los triángulos marcados. */
export function countRegions(info: EdgeInfo, triangles: Uint8Array): number {
  const seen = new Uint8Array(info.triCount);
  const stack: number[] = [];
  let regions = 0;
  for (let s = 0; s < info.triCount; s++) {
    if (!triangles[s] || seen[s]) continue;
    regions++;
    seen[s] = 1;
    stack.push(s);
    while (stack.length) {
      const t = stack.pop() as number;
      for (let k = 0; k < 3; k++) {
        const o = info.opposite[t * 3 + k];
        if (o < 0) continue;
        const u = (o / 3) | 0;
        if (triangles[u] && !seen[u]) {
          seen[u] = 1;
          stack.push(u);
        }
      }
    }
  }
  return regions;
}
