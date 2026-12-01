/**
 * @file src/engine/section/sliceMesh.ts
 * @description Corte de una malla con un plano: cruza cada triángulo con el plano y encadena los segmentos en
 * contornos, marcando los que no cierran (malla abierta). Trabaja en el espacio local del objeto (el plano se lleva
 * a local con la transpuesta de rotación y escala) para no copiar la malla: solo los puntos de corte pasan a mundo.
 * Los segmentos se encadenan por arista (pareja de vértices soldados por posición), no por coordenadas, así que un
 * plano que pasa justo por vértices no rompe los contornos. Un vértice sobre el plano cuenta del lado que pide
 * `onPlaneSide` (por defecto el positivo); `onPlane` avisa si hubo alguno, para medir también del otro lado.
 * Cada segmento sale orientado según el sentido de su triángulo, y cada contorno dice si se recorrió en ese sentido
 * (`winding`), así la sección distingue un borde exterior de un hueco aunque la malla tenga cáscaras superpuestas.
 * Un punto donde se tocan dos lazos (arista compartida por cuatro caras) parte el recorrido en lazos simples.
 * Lineal en triángulos; los contornos salen en ejes internos y en mm.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import type { MeshData, Vec3 } from '../../types/kura';
import type { SectionPlane } from './sectionPlane';

/** Objeto ubicado: malla local y su transformación (como `SceneObject`). */
export interface PlacedMesh {
  mesh: Pick<MeshData, 'positions' | 'indices'>;
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
}

/** Contorno de la sección: puntos de mundo (x, y, z internos) en orden; `closed` si vuelve al inicio. */
export interface SectionContour {
  points: Float64Array;
  closed: boolean;
  /**
   * 1 si el recorrido sigue el sentido de los triángulos (n × normal de cara) en todos sus tramos, −1 si va en contra
   * en todos, 0 si se mezclan (triángulos con sentido inconsistente).
   */
  winding: number;
}

/** Resultado de un corte: contornos y si algún vértice quedó justo sobre el plano. */
export interface SliceResult {
  contours: SectionContour[];
  onPlane: boolean;
}

/** Tope de vértices soldados para la clave numérica de arista (lo × BASE + hi < 2^53). */
const KEY_BASE = 2 ** 26;
/** Rejilla de soldadura por posición (mm locales): une copias de un vértice que difieren en el último decimal. */
const WELD_GRID = 1e4;
/** Distancia bajo la cual un vértice está sobre el plano (mm). */
const ON_PLANE_MM = 1e-9;

/** Matriz de mundo del objeto (misma composición que `applyTransformToMesh` y el visor). */
function worldMatrix(obj: PlacedMesh): Float64Array {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(obj.position[0], obj.position[1], obj.position[2]),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(obj.rotation[0], obj.rotation[1], obj.rotation[2], 'XYZ')),
    new THREE.Vector3(obj.scale[0], obj.scale[1], obj.scale[2]),
  );
  return Float64Array.from(m.elements);
}

/** Corta la malla con el plano y devuelve sus contornos en mundo (vértices sobre el plano del lado `onPlaneSide`). */
export function sliceMesh(obj: PlacedMesh, plane: SectionPlane, onPlaneSide: 1 | -1 = 1): SliceResult {
  const P = obj.mesh.positions, I = obj.mesh.indices;
  const e = worldMatrix(obj);
  const [nx, ny, nz] = plane.normal;
  // Plano en local: d(q) = (Mᵀ n)·q − (offset − n·t), igual a la distancia con signo en mundo.
  const lx = e[0] * nx + e[1] * ny + e[2] * nz;
  const ly = e[4] * nx + e[5] * ny + e[6] * nz;
  const lz = e[8] * nx + e[9] * ny + e[10] * nz;
  const lo = plane.offset - (e[12] * nx + e[13] * ny + e[14] * nz);

  const vertexCount = P.length / 3;
  const dist = new Float64Array(vertexCount);
  const positive = new Uint8Array(vertexCount);
  let onPlane = false;
  for (let v = 0, k = 0; v < vertexCount; v++, k += 3) {
    const d = lx * P[k] + ly * P[k + 1] + lz * P[k + 2] - lo;
    // Casi sobre el plano cuenta como sobre él: las copias de un vértice quedan del mismo lado.
    if (Math.abs(d) < ON_PLANE_MM) {
      dist[v] = 0;
      positive[v] = onPlaneSide > 0 ? 1 : 0;
      onPlane = true;
    } else {
      dist[v] = d;
      positive[v] = d > 0 ? 1 : 0;
    }
  }

  // Soldadura por posición (rejilla de 0,1 µm), solo de los vértices de triángulos que cruzan el plano.
  const weldByIndex = new Map<number, number>();
  const weldByPosition = new Map<string, number>();
  const weld = (v: number): number => {
    let id = weldByIndex.get(v);
    if (id === undefined) {
      const key = `${Math.round(P[v * 3] * WELD_GRID)},${Math.round(P[v * 3 + 1] * WELD_GRID)},${Math.round(P[v * 3 + 2] * WELD_GRID)}`;
      id = weldByPosition.get(key);
      if (id === undefined) {
        id = weldByPosition.size;
        weldByPosition.set(key, id);
      }
      weldByIndex.set(v, id);
    }
    return id;
  };

  // Nodo = arista cruzada (clave de su pareja soldada) con su punto de corte; segmento = pareja de nodos.
  const nodeOfEdge = new Map<number, number>();
  const nodePoints: number[] = [];
  const segA: number[] = [];
  const segB: number[] = [];

  const crossEdge = (a: number, b: number): number => {
    const wa = weld(a), wb = weld(b);
    const key = wa < wb ? wa * KEY_BASE + wb : wb * KEY_BASE + wa;
    let node = nodeOfEdge.get(key);
    if (node === undefined) {
      // Orden canónico (por id soldado) para que los dos triángulos de la arista den el mismo punto.
      const [p, q] = wa < wb ? [a, b] : [b, a];
      const dp = dist[p], dq = dist[q];
      const t = dp / (dp - dq);
      const x = P[p * 3] + t * (P[q * 3] - P[p * 3]);
      const y = P[p * 3 + 1] + t * (P[q * 3 + 1] - P[p * 3 + 1]);
      const z = P[p * 3 + 2] + t * (P[q * 3 + 2] - P[p * 3 + 2]);
      node = nodePoints.length / 3;
      nodePoints.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
      nodeOfEdge.set(key, node);
    }
    return node;
  };

  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2];
    // Un vértice sobre el plano cuenta del lado pedido (perturbación simbólica).
    const sa = positive[a], sb = positive[b], sc = positive[c];
    if (sa === sb && sb === sc) continue;
    // El vértice solo de su lado y las dos aristas que lo unen a los otros (rotación que conserva el sentido).
    const [solo, o1, o2] = sa !== sb && sa !== sc ? [a, b, c] : sb !== sa && sb !== sc ? [b, c, a] : [c, a, b];
    const n1 = crossEdge(solo, o1), n2 = crossEdge(solo, o2);
    if (n1 === n2) continue;
    // Orientado a lo largo de n × (normal de la cara): de n1 a n2 si el vértice solo está del lado positivo.
    if (positive[solo]) {
      segA.push(n1);
      segB.push(n2);
    } else {
      segA.push(n2);
      segB.push(n1);
    }
  }
  return { contours: chainSegments(nodePoints, segA, segB), onPlane };
}

/**
 * Encadena segmentos (parejas de nodos) en contornos. Un lazo cierra si todos sus nodos tienen grado par (2, o 4
 * donde se tocan dos lazos); un nodo de grado impar (extremo suelto o unión de tres) deja el contorno abierto. Al
 * volver a un nodo ya recorrido se separa ese lazo, así cada contorno cerrado es un lazo simple.
 */
function chainSegments(points: readonly number[], segA: readonly number[], segB: readonly number[]): SectionContour[] {
  const nodeCount = points.length / 3;
  const segCount = segA.length;
  // Adyacencia en CSR: segmentos de cada nodo.
  const degree = new Uint32Array(nodeCount);
  for (let s = 0; s < segCount; s++) {
    degree[segA[s]]++;
    degree[segB[s]]++;
  }
  const start = new Uint32Array(nodeCount + 1);
  for (let n = 0; n < nodeCount; n++) start[n + 1] = start[n] + degree[n];
  const fill = start.slice(0, nodeCount);
  const incident = new Uint32Array(segCount * 2);
  for (let s = 0; s < segCount; s++) {
    incident[fill[segA[s]]++] = s;
    incident[fill[segB[s]]++] = s;
  }
  const used = new Uint8Array(segCount);
  const nextSegment = (node: number): number => {
    for (let i = start[node]; i < start[node + 1]; i++) if (!used[incident[i]]) return incident[i];
    return -1;
  };

  const contours: SectionContour[] = [];
  const emit = (nodes: readonly number[], forward: readonly boolean[], closed: boolean) => {
    const out = new Float64Array(nodes.length * 3);
    nodes.forEach((n, i) => out.set([points[n * 3], points[n * 3 + 1], points[n * 3 + 2]], i * 3));
    const along = forward.filter(Boolean).length;
    const winding = along === forward.length ? 1 : along === 0 ? -1 : 0;
    contours.push({ points: out, closed, winding });
  };
  const walk = (from: number, firstSeg: number) => {
    // Camino actual: nodos, si cada tramo siguió el sentido de su segmento y la posición de cada nodo en el camino.
    const path = [from];
    const forward: boolean[] = [];
    const at = new Map<number, number>([[from, 0]]);
    let node = from, seg = firstSeg;
    while (seg >= 0) {
      used[seg] = 1;
      forward.push(segA[seg] === node);
      node = segA[seg] === node ? segB[seg] : segA[seg];
      const k = at.get(node);
      if (k === undefined) {
        at.set(node, path.length);
        path.push(node);
      } else {
        // Volvió a un nodo del camino: de ahí en adelante es un lazo.
        const loop = path.splice(k + 1);
        for (const n of loop) at.delete(n);
        loop.unshift(node);
        const loopForward = forward.splice(k);
        emit(loop, loopForward, loop.length >= 3 && loop.every((n) => degree[n] % 2 === 0));
      }
      seg = nextSegment(node);
    }
    if (path.length > 1) emit(path, forward, false);
  };

  // Primero las cadenas que empiezan en un extremo suelto o una unión (malla abierta o no manifold).
  for (let n = 0; n < nodeCount; n++) {
    if (degree[n] === 2) continue;
    for (let seg = nextSegment(n); seg >= 0; seg = nextSegment(n)) walk(n, seg);
  }
  // Después los lazos.
  for (let s = 0; s < segCount; s++) if (!used[s]) walk(segA[s], s);
  return contours;
}
