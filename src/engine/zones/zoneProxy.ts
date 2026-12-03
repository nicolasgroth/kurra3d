/**
 * @file src/engine/zones/zoneProxy.ts
 * @description Copia reducida para buscar ramas en mallas grandes (criterio 11 de «Dividir por zonas»). Sobre unos
 * 300 mil triángulos (meshoptimizer, MIT, la misma librería de Simplificar; WASM embebido, igual en Node y en el
 * Worker) corren la distancia geodésica, la persistencia y el barrido de planos. Se reduce con `simplifySloppy`
 * (agrupa vértices cercanos): medido el 3-dic-2026, tarda 0,4 s en 1,2 M triángulos contra 2,2 s de `simplify`, y en
 * el busto da las mismas 4 zonas que la malla completa; sus defectos de topología solo afectan a la copia, porque el
 * resultado se arma y se comprueba en la completa. Luego cada rama se aplica a la malla
 * completa en el mismo orden: si tiene plano, la parte conexa del lado de su punta (el borde queda exactamente en el
 * plano); si no, sus triángulos llevados desde la copia por el vértice conservado más cercano. La comprobación de
 * planitud, pureza y completitud (`planZones`) se hace después, una vez, sobre la malla completa.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { MeshoptSimplifier } from 'meshoptimizer';
import { ensureMeshopt } from '../simplify/meshoptDecimate';
import type { Plane } from './zoneLinalg';
import { floodTriangles, planeSide } from './zoneLeafRefine';
import { topologyOfWelded, type ZoneTopology } from './zoneTopology';

/** Triángulos de la copia: sobre esto se reduce antes de buscar ramas. */
export const ZONE_PROXY_TRIANGLES = 300_000;
/** Un cuerpo suelto con menos triángulos se analiza directo en la malla completa (es barato y exacto). */
export const ZONE_PROXY_SMALL_SHELL = 20_000;
/** Error sin límite para meshoptimizer (FLT_MAX): manda la cantidad de triángulos. */
const NO_ERROR_LIMIT = 3.4e38;

export interface ZoneProxy {
  topo: ZoneTopology;
  /** Vértice de la malla completa de cada vértice de la copia (la copia solo conserva vértices de la completa). */
  fullVertex: Uint32Array;
  /** Cuerpo suelto de la malla completa al que pertenece cada triángulo de la copia. */
  fullShellOfTri: Int32Array;
}

/** Una rama reclamada, en orden: su punta (vértice) y su plano de unión, o `null` si quedó como salió. */
export interface BranchClaim {
  tip: number;
  plane: Plane | null;
}

/** Ramas sobre un conjunto de triángulos: etiqueta local (−1 fuera, 0 = resto, 1.. = ramas) y cómo se reclamó cada una. */
export interface BranchSplit {
  local: Int32Array;
  count: number;
  claims: BranchClaim[];
}

/** Copia de `full` con unos `target` triángulos, o `null` si ya es más chica. */
export async function buildZoneProxy(full: ZoneTopology, target = ZONE_PROXY_TRIANGLES): Promise<ZoneProxy | null> {
  if (full.triangleCount <= target) return null;
  await ensureMeshopt();
  const [out] = MeshoptSimplifier.simplifySloppy(full.indices, full.positions, 3, null, 3 * target, NO_ERROR_LIMIT);
  const remap = new Int32Array(full.vertexCount).fill(-1);
  const kept: number[] = [];
  const indices = new Uint32Array(out.length);
  for (let k = 0; k < out.length; k++) {
    const v = out[k];
    if (remap[v] < 0) {
      remap[v] = kept.length;
      kept.push(v);
    }
    indices[k] = remap[v];
  }
  const fullVertex = Uint32Array.from(kept);
  const positions = new Float32Array(3 * kept.length);
  for (let i = 0; i < kept.length; i++) for (let k = 0; k < 3; k++) positions[3 * i + k] = full.positions[3 * kept[i] + k];
  const triangles = indices.length / 3;
  const source = new Uint32Array(triangles);
  for (let t = 0; t < triangles; t++) source[t] = t;
  const topo = topologyOfWelded(positions, indices, source, indices);
  const fullShellOfTri = new Int32Array(triangles);
  for (let t = 0; t < triangles; t++) {
    const v = fullVertex[indices[3 * t]];
    fullShellOfTri[t] = full.shellOfTri[full.vtTri[full.vtStart[v]]];
  }
  return { topo, fullVertex, fullShellOfTri };
}

/** Etiqueta de cada vértice de la copia: la de más área entre sus triángulos de la región (empate: la menor). */
function proxyVertexLabels(proxy: ZoneProxy, local: Int32Array): Int32Array {
  const { topo } = proxy;
  const out = new Int32Array(topo.vertexCount).fill(-1);
  const labels: number[] = [];
  const areas: number[] = [];
  for (let v = 0; v < topo.vertexCount; v++) {
    labels.length = 0;
    areas.length = 0;
    for (let k = topo.vtStart[v]; k < topo.vtStart[v + 1]; k++) {
      const t = topo.vtTri[k];
      const l = local[t];
      if (l < 0) continue;
      const j = labels.indexOf(l);
      if (j < 0) {
        labels.push(l);
        areas.push(topo.triArea[t]);
      } else areas[j] += topo.triArea[t];
    }
    let best = -1;
    for (let j = 0; j < labels.length; j++) {
      if (best < 0 || areas[j] > areas[best] || (areas[j] === areas[best] && labels[j] < labels[best])) best = j;
    }
    if (best >= 0) out[v] = labels[best];
  }
  return out;
}

/**
 * Etiqueta de la copia llevada a los triángulos `fullTris`: cada vértice toma la del vértice conservado más cercano
 * (en saltos por aristas, dentro de la región) y cada triángulo la mayoría de sus vértices.
 */
function carriedLabels(full: ZoneTopology, fullTris: readonly number[], proxy: ZoneProxy, local: Int32Array): Int32Array {
  const I = full.indices;
  const inRegion = new Uint8Array(full.vertexCount);
  for (const t of fullTris) for (let k = 0; k < 3; k++) inRegion[I[3 * t + k]] = 1;
  const vertexLabel = new Int32Array(full.vertexCount).fill(-1);
  const queue = new Int32Array(full.vertexCount);
  let tail = 0;
  const fromProxy = proxyVertexLabels(proxy, local);
  for (let pv = 0; pv < fromProxy.length; pv++) {
    const v = proxy.fullVertex[pv];
    if (fromProxy[pv] < 0 || !inRegion[v] || vertexLabel[v] >= 0) continue;
    vertexLabel[v] = fromProxy[pv];
    queue[tail++] = v;
  }
  for (let head = 0; head < tail; head++) {
    const v = queue[head];
    for (let k = full.vtStart[v]; k < full.vtStart[v + 1]; k++) {
      const t = full.vtTri[k];
      for (let e = 0; e < 3; e++) {
        const u = I[3 * t + e];
        if (!inRegion[u] || vertexLabel[u] >= 0) continue;
        vertexLabel[u] = vertexLabel[v];
        queue[tail++] = u;
      }
    }
  }
  const out = new Int32Array(full.triangleCount).fill(-1);
  for (const t of fullTris) {
    const a = vertexLabel[I[3 * t]], b = vertexLabel[I[3 * t + 1]], c = vertexLabel[I[3 * t + 2]];
    out[t] = Math.max(0, a === b || a === c ? a : b === c ? b : a);
  }
  return out;
}

/**
 * Las ramas halladas en la copia (`split`, sobre sus triángulos) aplicadas a `fullTris` en el mismo orden y con las
 * mismas reglas que en `branchSplit`: con plano, la parte conexa del lado de la punta que nadie reclamó (si queda vacía
 * o pasa de la mitad del área, la rama va como salió); sin plano, sus triángulos llevados desde la copia.
 */
export function transferBranchSplit(full: ZoneTopology, fullTris: readonly number[], proxy: ZoneProxy, split: BranchSplit): BranchSplit {
  const carried = carriedLabels(full, fullTris, proxy, split.local);
  const local = new Int32Array(full.triangleCount).fill(-1);
  let allowedArea = 0;
  for (const t of fullTris) {
    local[t] = 0;
    allowedArea += full.triArea[t];
  }
  const claims: BranchClaim[] = [];
  let count = 1;
  split.claims.forEach((claim, i) => {
    const label = i + 1;
    let taken: number[] = [];
    if (claim.plane) {
      const plane = claim.plane;
      const tip = proxy.fullVertex[claim.tip];
      const seeds: number[] = [];
      for (let k = full.vtStart[tip]; k < full.vtStart[tip + 1]; k++) seeds.push(full.vtTri[k]);
      taken = floodTriangles(full, seeds, (t) => local[t] === 0 && planeSide(full, plane, t) > 0);
      let area = 0;
      for (const t of taken) area += full.triArea[t];
      if (area > 0.5 * allowedArea) taken = [];
    }
    const planar = taken.length > 0;
    if (!planar) taken = fullTris.filter((t) => carried[t] === label && local[t] === 0);
    if (taken.length === 0) return;
    for (const t of taken) local[t] = count;
    claims.push({ tip: proxy.fullVertex[claim.tip], plane: planar ? claim.plane : null });
    count++;
  });
  return { local, count, claims };
}
