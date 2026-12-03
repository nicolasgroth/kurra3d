/**
 * @file src/engine/zones/zoneGeodesic.ts
 * @description Distancia geodésica aproximada sobre la malla (Dijkstra por las aristas, con montículo binario y
 * borrado perezoso), desde uno o varios vértices, limitada a un subconjunto de vértices y a una distancia tope; y el
 * largo de los lazos de nivel de esa distancia (suma de los segmentos donde cada triángulo cruza el nivel), que
 * usa la detección por ramas para encontrar cuellos y uniones.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ZoneTopology } from './zoneTopology';

export interface GeodesicOptions {
  /** Solo se recorren los vértices con `allowed[v] = 1` (sin él, todos). */
  allowed?: Uint8Array;
  /** Distancia tope: no se asienta ningún vértice más lejos. */
  maxDistance?: number;
  /**
   * Se detiene en cuanto todos estos vértices quedan asentados y la distancia supera `beyond(d)` (`d` = la del
   * último de ellos). Sirve para medir hasta una frontera y un poco más sin recorrer toda la malla.
   */
  until?: { vertices: ArrayLike<number>; beyond: (d: number) => number };
}

/** Distancias desde `sources` (Infinity = no alcanzado). */
export function geodesicDistances(topo: ZoneTopology, sources: ArrayLike<number>, options: GeodesicOptions = {}): Float64Array {
  const { positions: P, indices: I, vtStart, vtTri } = topo;
  const V = topo.vertexCount;
  const dist = new Float64Array(V).fill(Infinity);
  const done = new Uint8Array(V);
  const allowed = options.allowed;
  let limit = options.maxDistance ?? Infinity;
  let pending = -1;
  let waiting: Uint8Array | null = null;
  if (options.until) {
    waiting = new Uint8Array(V);
    pending = 0;
    for (let i = 0; i < options.until.vertices.length; i++) {
      const v = options.until.vertices[i];
      if (!waiting[v]) {
        waiting[v] = 1;
        pending++;
      }
    }
  }

  let keys = new Float64Array(1024);
  let vals = new Int32Array(1024);
  let size = 0;
  const push = (k: number, v: number) => {
    if (size === keys.length) {
      const k2 = new Float64Array(size * 2);
      k2.set(keys);
      keys = k2;
      const v2 = new Int32Array(size * 2);
      v2.set(vals);
      vals = v2;
    }
    let i = size++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (keys[p] < k || (keys[p] === k && vals[p] <= v)) break;
      keys[i] = keys[p];
      vals[i] = vals[p];
      i = p;
    }
    keys[i] = k;
    vals[i] = v;
  };
  const pop = (): number => {
    const top = vals[0];
    const k = keys[--size];
    const x = vals[size];
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= size) break;
      if (c + 1 < size && (keys[c + 1] < keys[c] || (keys[c + 1] === keys[c] && vals[c + 1] < vals[c]))) c++;
      if (keys[c] > k || (keys[c] === k && vals[c] >= x)) break;
      keys[i] = keys[c];
      vals[i] = vals[c];
      i = c;
    }
    keys[i] = k;
    vals[i] = x;
    return top;
  };

  for (let i = 0; i < sources.length; i++) {
    const s = sources[i];
    if (allowed && !allowed[s]) continue;
    if (dist[s] !== 0) {
      dist[s] = 0;
      push(0, s);
    }
  }
  while (size > 0) {
    const d0 = keys[0];
    if (d0 > limit) break;
    const v = pop();
    if (done[v]) continue;
    done[v] = 1;
    if (waiting && waiting[v]) {
      waiting[v] = 0;
      if (--pending === 0) limit = Math.min(limit, options.until!.beyond(dist[v]));
    }
    const px = P[3 * v], py = P[3 * v + 1], pz = P[3 * v + 2];
    const dv = dist[v];
    for (let k = vtStart[v]; k < vtStart[v + 1]; k++) {
      const t = 3 * vtTri[k];
      for (let e = 0; e < 3; e++) {
        const u = I[t + e];
        if (u === v || done[u] || (allowed && !allowed[u])) continue;
        const dx = P[3 * u] - px, dy = P[3 * u + 1] - py, dz = P[3 * u + 2] - pz;
        // sqrt y no hypot: es el bucle más caliente de la detección y hypot cuesta varias veces más.
        const nd = dv + Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (nd < dist[u]) {
          dist[u] = nd;
          push(nd, u);
        }
      }
    }
  }
  // Lo que quedó en el montículo sin asentar (más allá del tope) no cuenta como alcanzado.
  for (let v = 0; v < V; v++) if (!done[v]) dist[v] = Infinity;
  return dist;
}

/**
 * Largo de los lazos de nivel `levels` (ascendentes) de `dist`, sumando sobre los triángulos `tris` (todos si se
 * omite) que tienen sus tres vértices alcanzados. Con `centers` (3 por nivel, en cero) deja además el centro de cada
 * lazo (promedio de sus segmentos por largo; `NaN` si el nivel no corta nada).
 */
export function levelPerimeters(
  topo: ZoneTopology,
  dist: Float64Array,
  levels: readonly number[],
  tris?: ArrayLike<number>,
  centers?: Float64Array,
): Float64Array {
  const { positions: P, indices: I } = topo;
  const out = new Float64Array(levels.length);
  if (levels.length === 0) return out;
  const lo = levels[0];
  const hi = levels[levels.length - 1];
  const step = levels.length > 1 ? (hi - lo) / (levels.length - 1) : 1;
  const n = tris ? tris.length : topo.triangleCount;
  const pt = (a: number, b: number, l: number, o: number[]) => {
    const da = dist[a];
    const f = (l - da) / (dist[b] - da);
    o[0] = P[3 * a] + f * (P[3 * b] - P[3 * a]);
    o[1] = P[3 * a + 1] + f * (P[3 * b + 1] - P[3 * a + 1]);
    o[2] = P[3 * a + 2] + f * (P[3 * b + 2] - P[3 * a + 2]);
  };
  const p = [0, 0, 0];
  const q = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const t = tris ? tris[i] : i;
    // Los tres vértices ordenados por distancia (a ≤ b ≤ c), sin comparador: se llama por cada triángulo.
    let a = I[3 * t], b = I[3 * t + 1], c = I[3 * t + 2];
    if (!Number.isFinite(dist[a]) || !Number.isFinite(dist[b]) || !Number.isFinite(dist[c])) continue;
    if (dist[b] < dist[a] || (dist[b] === dist[a] && b < a)) [a, b] = [b, a];
    if (dist[c] < dist[b] || (dist[c] === dist[b] && c < b)) [b, c] = [c, b];
    if (dist[b] < dist[a] || (dist[b] === dist[a] && b < a)) [a, b] = [b, a];
    const da = dist[a], db = dist[b], dc = dist[c];
    if (dc <= lo || da >= hi || dc === da) continue;
    const first = Math.max(0, Math.ceil((da - lo) / step - 1e-9));
    for (let j = first; j < levels.length; j++) {
      const l = levels[j];
      if (l >= dc) break;
      if (l <= da) continue;
      // El nivel corta a-c siempre, y a-b o b-c según de qué lado de b quede.
      pt(a, c, l, p);
      if (l < db) pt(a, b, l, q);
      else pt(b, c, l, q);
      const len = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      out[j] += len;
      if (centers) for (let k = 0; k < 3; k++) centers[3 * j + k] += (len * (p[k] + q[k])) / 2;
    }
  }
  if (centers) for (let j = 0; j < levels.length; j++) for (let k = 0; k < 3; k++) centers[3 * j + k] = out[j] > 0 ? centers[3 * j + k] / out[j] : NaN;
  return out;
}
