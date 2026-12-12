/**
 * @file src/engine/simplify/meshoptDecimate.ts
 * @description Decimación de Simplificar con meshoptimizer (`MeshoptSimplifier.simplify`, MIT) y limpieza con
 * Manifold. La entrada es la malla soldada del sólido original; si la pieza tiene colores por cara, cada vértice se
 * duplica por color para que meshoptimizer trate los bordes entre colores como costuras (las conserva y las colapsa
 * solo a lo largo de sí mismas). La salida se vuelve a soldar a los vértices originales, se quitan triángulos
 * degenerados y se reconstruye el sólido con Manifold (que descarta los pares de caras opuestas que meshoptimizer
 * deja en 5 de 8 modelos medidos). Si Manifold no lo acepta (estado distinto de NoError, vacío o sin volumen), el
 * intento vale null: nunca se entrega una malla que no pasó esa verificación. El WASM de meshoptimizer viene
 * embebido en su JS, así que carga igual en el Worker del navegador y en Node (servidor MCP).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { MeshoptSimplifier } from 'meshoptimizer';
import { weldVertices } from '../manifoldKernel';

/** Espera a que el WASM de meshoptimizer esté listo (una sola vez por proceso). */
export async function ensureMeshopt(): Promise<void> {
  await MeshoptSimplifier.ready;
}

/** Entrada preparada para meshoptimizer a partir del sólido original. */
export interface MeshoptInput {
  /** Posiciones (con los vértices de borde entre colores duplicados). */
  positions: Float32Array;
  indices: Uint32Array;
  /** Vértice soldado original de cada vértice de `positions`. */
  canon: Uint32Array;
  /** Posiciones soldadas originales (las que se usan al reconstruir). */
  canonPositions: Float32Array;
  /** `originalID` de Manifold (color) de cada vértice de `positions`, o null sin colores. */
  vertexRun: Uint32Array | null;
  triangles: number;
}

/**
 * Prepara la entrada desde `original` (posiciones en las 3 primeras propiedades). Con `withColors`, los vértices se
 * duplican por `originalID` de su triángulo (costuras de color).
 */
export function meshoptInputOf(original: Manifold, withColors: boolean): MeshoptInput {
  const raw = original.getMesh();
  const n = raw.numVert, np = raw.numProp;
  const canonPositions = new Float32Array(n * 3);
  for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) canonPositions[v * 3 + k] = raw.vertProperties[v * np + k];
  const tri = new Uint32Array(raw.triVerts);
  const triangles = tri.length / 3;
  const runs = raw.runOriginalID, runIndex = raw.runIndex;
  if (!withColors || !runs || !runIndex || runs.length <= 1) {
    const canon = new Uint32Array(n);
    for (let v = 0; v < n; v++) canon[v] = v;
    return { positions: canonPositions, indices: tri, canon, canonPositions, vertexRun: null, triangles };
  }
  // Duplica cada vértice por color: clave (vértice, color) → vértice nuevo.
  const keyToVert = new Map<number, number>();
  const canonList: number[] = [];
  const runList: number[] = [];
  const indices = new Uint32Array(tri.length);
  const colorSlots = runs.length;
  for (let r = 0; r < runs.length; r++) {
    const start = runIndex[r], end = runIndex[r + 1];
    for (let i = start; i < end; i++) {
      const v = tri[i];
      const key = v * colorSlots + r;
      let nv = keyToVert.get(key);
      if (nv === undefined) {
        nv = canonList.length;
        keyToVert.set(key, nv);
        canonList.push(v);
        runList.push(runs[r]);
      }
      indices[i] = nv;
    }
  }
  const canon = Uint32Array.from(canonList);
  const positions = new Float32Array(canon.length * 3);
  for (let i = 0; i < canon.length; i++) for (let k = 0; k < 3; k++) positions[i * 3 + k] = canonPositions[canon[i] * 3 + k];
  return { positions, indices, canon, canonPositions, vertexRun: Uint32Array.from(runList), triangles };
}

/** Resultado crudo de meshoptimizer: índices sobre `input.positions` y su `result_error` (unidades de la malla). */
export interface MeshoptOutput {
  indices: Uint32Array;
  resultError: number;
}

/** Error sin límite para meshoptimizer (FLT_MAX). */
const NO_ERROR_LIMIT = 3.4e38;

/**
 * Corre meshoptimizer: `targetTriangles` (0 = sin meta de cantidad) y `errorLocal` (Infinity = sin límite), con
 * `ErrorAbsolute` para que el error esté en unidades de la malla. `lock` (1 por vértice de `input.positions`) fija
 * vértices que no se pueden mover ni quitar.
 */
export function runMeshopt(input: MeshoptInput, targetTriangles: number, errorLocal: number, lock?: Uint8Array | null): MeshoptOutput {
  const err = Number.isFinite(errorLocal) ? Math.max(0, errorLocal) : NO_ERROR_LIMIT;
  // meshoptimizer exige meta ≤ índices de entrada.
  const target = Math.min(input.indices.length, Math.max(0, Math.round(targetTriangles)) * 3);
  const [indices, resultError] = lock
    ? MeshoptSimplifier.simplifyWithAttributes(input.indices, input.positions, 3, new Float32Array(0), 0, [], lock, target, err, ['ErrorAbsolute'])
    : MeshoptSimplifier.simplify(input.indices, input.positions, 3, target, err, ['ErrorAbsolute']);
  return { indices, resultError };
}

/**
 * Reconstruye el sólido de una salida de meshoptimizer: suelda a los vértices originales, quita triángulos
 * degenerados, agrupa por color (`runOriginalID`) y construye con Manifold. null si Manifold no lo acepta, queda
 * vacío o sin volumen. El llamador libera el sólido devuelto.
 */
export function solidFromMeshopt(wasm: ManifoldToplevel, input: MeshoptInput, out: Uint32Array): Manifold | null {
  const triCount = out.length / 3;
  if (triCount < 4) return null;
  const remap = new Int32Array(input.canonPositions.length / 3).fill(-1);
  const used: number[] = [];
  const kept: number[] = [];
  const keptRun: number[] = [];
  for (let t = 0; t < triCount; t++) {
    const a = input.canon[out[t * 3]], b = input.canon[out[t * 3 + 1]], c = input.canon[out[t * 3 + 2]];
    if (a === b || b === c || c === a) continue;
    for (const v of [a, b, c]) {
      if (remap[v] < 0) { remap[v] = used.length; used.push(v); }
    }
    kept.push(remap[a], remap[b], remap[c]);
    if (input.vertexRun) keptRun.push(input.vertexRun[out[t * 3]]);
  }
  if (kept.length < 12) return null;
  const vertProperties = new Float32Array(used.length * 3);
  used.forEach((v, i) => { for (let k = 0; k < 3; k++) vertProperties[i * 3 + k] = input.canonPositions[v * 3 + k]; });
  const triVerts = Uint32Array.from(kept);
  const runs = input.vertexRun ? Uint32Array.from(keptRun) : null;
  // 1) Tal cual; 2) cosiendo bordes casi coincidentes (`Mesh.merge`); 3) soldando a 1e-4 mm (como `meshDataToManifold`),
  // conservando el color de cada triángulo. Medido en tinker sin reparar al 50 %: meshoptimizer deja 30 aristas
  // abiertas y 66 caras repetidas; solo el paso 3 lo vuelve un sólido válido.
  const direct = construct(wasm, vertProperties, triVerts, runs, 'none') ?? construct(wasm, vertProperties, triVerts, runs, 'ifChanged');
  if (direct) return direct;
  const welded = weldVertices(vertProperties, triVerts, 1e-4);
  const weldedRuns = runs ? Uint32Array.from(welded.triangleSource, (t) => runs[t]) : null;
  return welded.indices.length >= 12 ? construct(wasm, welded.positions, welded.indices, weldedRuns, 'always') : null;
}

/** Construye (cosiendo bordes según `merge`) y verifica con Manifold (NoError, no vacío, volumen > 0); null si no pasa. */
function construct(wasm: ManifoldToplevel, vertProperties: Float32Array, tris: Uint32Array, triRun: Uint32Array | null, merge: 'none' | 'ifChanged' | 'always'): Manifold | null {
  let triVerts = tris;
  let runIndex: Uint32Array | undefined;
  let runOriginalID: Uint32Array | undefined;
  if (triRun) {
    // Manifold espera los triángulos agrupados en tramos por `originalID` creciente.
    const order = Array.from({ length: triRun.length }, (_, i) => i).sort((x, y) => triRun[x] - triRun[y] || x - y);
    const sorted = new Uint32Array(tris.length);
    const idx: number[] = [0];
    const ids: number[] = [];
    order.forEach((t, i) => {
      sorted.set(tris.subarray(t * 3, t * 3 + 3), i * 3);
      if (i === 0 || triRun[t] !== triRun[order[i - 1]]) {
        if (i > 0) idx.push(i * 3);
        ids.push(triRun[t]);
      }
    });
    idx.push(sorted.length);
    triVerts = sorted;
    runIndex = Uint32Array.from(idx);
    runOriginalID = Uint32Array.from(ids);
  }
  let solid: Manifold;
  try {
    const mesh = new wasm.Mesh({ numProp: 3, vertProperties, triVerts, runIndex, runOriginalID });
    // `merge` dice si cosió algo: en el paso 2, si no cambió nada, repetir el paso 1 no sirve.
    if (merge !== 'none' && !mesh.merge() && merge === 'ifChanged') return null;
    solid = new wasm.Manifold(mesh);
  } catch {
    return null;
  }
  if (solid.status() !== 'NoError' || solid.isEmpty() || solid.numTri() === 0 || !(solid.volume() > 0)) {
    solid.delete();
    return null;
  }
  return dropFlatBodies(wasm, solid);
}

/**
 * Cuerpos de volumen ~0 (bajo `SIMPLIFY_FLAT_BODY_REL` del total) que la decimación deja como láminas colapsadas:
 * se descartan. Medido el 28-nov-2026: frieren al 20 % dejaba un cuerpo extra de 20 triángulos y 0,00 mm³.
 */
export const SIMPLIFY_FLAT_BODY_REL = 1e-6;

/**
 * Descarta los cuerpos de volumen bajo `SIMPLIFY_FLAT_BODY_REL` del total (`solid` queda en manos de la función: lo
 * devuelve o lo libera). `byAbsVolume`: compara |volumen|, para «Sin pérdida», donde la astilla puede ser un hueco de
 * volumen negativo (pelusa) y un hueco de verdad (volumen negativo grande) debe quedar; la vía con pérdida compara el
 * volumen con signo, como siempre.
 */
export function dropFlatBodies(wasm: ManifoldToplevel, solid: Manifold, byAbsVolume = false): Manifold {
  const parts = solid.decompose();
  if (parts.length <= 1) {
    for (const p of parts) p.delete();
    return solid;
  }
  const min = SIMPLIFY_FLAT_BODY_REL * Math.abs(solid.volume());
  const keep = parts.filter((p) => (byAbsVolume ? Math.abs(p.volume()) : p.volume()) > min);
  if (keep.length === parts.length || keep.length === 0) {
    for (const p of parts) p.delete();
    return solid;
  }
  try {
    return wasm.Manifold.compose(keep);
  } finally {
    for (const p of parts) p.delete();
    solid.delete();
  }
}
