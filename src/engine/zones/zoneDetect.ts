/**
 * @file src/engine/zones/zoneDetect.ts
 * @description Detección inicial de zonas. «Ramas» (por defecto, para figuras): solo el cuerpo suelto principal
 * (`zoneBodies.ts`: el de mayor volumen) se divide, con distancia geodésica desde el vértice más cercano al centro de
 * su superficie, ramas por persistencia (`zonePersistence.ts`) con umbral `sensibilidad × distancia máxima`, y la
 * frontera de cada rama llevada a un plano en su unión con el cuerpo (`zoneLeafRefine.ts`); lo demás del cuerpo es su
 * núcleo. Cada uno de los demás cuerpos sueltos queda como una zona entera (consulta 18, «Solo el principal»).
 * «Costuras» (piezas mecánicas): `detectStructuralRegions` de `engine/segmentation` sin cambios. También «Volver a
 * dividir» una zona: ramas dentro de ella con raíz en su frontera y la sensibilidad pedida, o su estrechamiento si no
 * aparece ninguna rama; y un cuerpo suelto entero, con el mismo camino de la detección (`redivideWholeBody`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { SceneObject } from '../../types/kura';
import { detectStructuralRegions } from '../segmentation/detection';
import { geodesicDistances } from './zoneGeodesic';
import { mainBodyIndex, zoneBodies, type ZoneBodies } from './zoneBodies';
import { enforceConnectedZones, ZONE_MIN_AREA_FRACTION, type ZoneLabeling } from './zoneLabeling';
import { findNarrowing, refineLeaf, type NarrowingResult } from './zoneLeafRefine';
import type { Plane } from './zoneLinalg';
import { persistenceLeaves } from './zonePersistence';
import { transferBranchSplit, ZONE_PROXY_SMALL_SHELL, type BranchClaim, type BranchSplit, type ZoneProxy } from './zoneProxy';
import { SectionScratch } from './zoneSection';
import type { ZoneTopology } from './zoneTopology';

/** Vértices de un conjunto de triángulos (máscara y lista). */
function verticesOf(topo: ZoneTopology, tris: readonly number[]): { mask: Uint8Array; list: number[] } {
  const mask = new Uint8Array(topo.vertexCount);
  const list: number[] = [];
  for (const t of tris) {
    for (let k = 0; k < 3; k++) {
      const v = topo.indices[3 * t + k];
      if (!mask[v]) {
        mask[v] = 1;
        list.push(v);
      }
    }
  }
  return { mask, list };
}

/** Vértice más cercano al centro de superficie de `tris`. */
function centerVertex(topo: ZoneTopology, tris: readonly number[], vertices: readonly number[]): number {
  const c = [0, 0, 0];
  let area = 0;
  for (const t of tris) {
    const a = topo.triArea[t];
    area += a;
    for (let k = 0; k < 3; k++) c[k] += a * topo.triCentroid[3 * t + k];
  }
  if (area > 0) for (let k = 0; k < 3; k++) c[k] /= area;
  let best = vertices[0];
  let bestD = Infinity;
  const P = topo.positions;
  for (const v of vertices) {
    const d = (P[3 * v] - c[0]) ** 2 + (P[3 * v + 1] - c[1]) ** 2 + (P[3 * v + 2] - c[2]) ** 2;
    if (d < bestD) {
      bestD = d;
      best = v;
    }
  }
  return best;
}

/**
 * Ramas de `tris` medidas desde `sources` (o desde el centro de superficie) con persistencia mínima
 * `sensitivity × distancia máxima`. Cada rama se lleva a su plano de unión; si no se puede, queda como salió.
 */
function branchSplit(
  topo: ZoneTopology,
  tris: readonly number[],
  sensitivity: number,
  sources?: readonly number[],
  scratch = new SectionScratch(topo),
): BranchSplit {
  const local = new Int32Array(topo.triangleCount).fill(-1);
  for (const t of tris) local[t] = 0;
  const { mask, list } = verticesOf(topo, tris);
  if (list.length === 0) return { local, count: 1, claims: [] };
  const roots = sources && sources.length > 0 ? sources : [centerVertex(topo, tris, list)];
  const dist = geodesicDistances(topo, roots, { allowed: mask });
  let maxD = 0;
  for (const v of list) if (Number.isFinite(dist[v]) && dist[v] > maxD) maxD = dist[v];
  const { leafOfVertex, leaves } = persistenceLeaves(topo, dist, list, sensitivity * maxD);
  if (leaves.length === 0) return { local, count: 1, claims: [] };

  // Triángulo → hoja por voto de sus vértices (mayoría; empate, el primero).
  const leafTris: number[][] = leaves.map(() => []);
  for (const t of tris) {
    const a = leafOfVertex[topo.indices[3 * t]], b = leafOfVertex[topo.indices[3 * t + 1]], c = leafOfVertex[topo.indices[3 * t + 2]];
    const z = a === b || a === c ? a : b === c ? b : a;
    if (z >= 0) leafTris[z].push(t);
  }
  let allowedArea = 0;
  for (const t of tris) allowedArea += topo.triArea[t];
  // Las ramas más persistentes eligen primero.
  const order = leaves.map((_, i) => i).sort((i, j) => leaves[j].birth - leaves[j].death - (leaves[i].birth - leaves[i].death) || i - j);
  let count = 1;
  const claims: BranchClaim[] = [];
  for (const i of order) {
    if (local[topo.vtTri[topo.vtStart[leaves[i].tip]]] > 0) continue;
    const refined = refineLeaf(topo, {
      leafTris: leafTris[i], tip: leaves[i].tip, allowedVertices: mask,
      allowedTriangle: (t) => local[t] === 0, allowedArea,
    }, scratch);
    const claim = refined ? refined.triangles : leafTris[i].filter((t) => local[t] === 0);
    if (claim.length === 0) continue;
    for (const t of claim) local[t] = count;
    claims.push({ tip: leaves[i].tip, plane: refined ? refined.plane : null });
    count++;
  }
  return { local, count, claims };
}

/**
 * Ramas de un cuerpo suelto entero (`shell`, con sus triángulos `tris`), como en la detección: con `proxy` y un cuerpo
 * no pequeño, se buscan en la copia reducida y se aplican a la malla completa; si no, en la malla completa.
 */
function bodyBranchSplit(topo: ZoneTopology, tris: readonly number[], shell: number, sensitivity: number, proxy: ZoneProxy | null): BranchSplit {
  if (proxy && tris.length > ZONE_PROXY_SMALL_SHELL) {
    const proxyTris: number[] = [];
    for (let t = 0; t < proxy.topo.triangleCount; t++) if (proxy.fullShellOfTri[t] === shell) proxyTris.push(t);
    if (proxyTris.length > 0) return transferBranchSplit(topo, tris, proxy, branchSplit(proxy.topo, proxyTris, sensitivity));
  }
  return branchSplit(topo, tris, sensitivity);
}

/**
 * Zonas por ramas de toda la malla: el cuerpo principal con sus ramas y su núcleo; cada otro cuerpo suelto, una zona
 * entera. Ids provisionales. Con `proxy` (malla grande), las ramas del principal, si no es pequeño, se buscan en la
 * copia reducida y se aplican a la malla completa.
 */
export function detectBranchZones(
  topo: ZoneTopology, sensitivity: number, proxy: ZoneProxy | null = null, bodies: ZoneBodies = zoneBodies(topo),
): ZoneLabeling {
  const labels = new Int32Array(topo.triangleCount);
  const ids: string[] = [];
  // Un cuerpo bajo el 1 % del área nunca es el principal: queda entero sin medir nada (así mil motas no cuestan mil
  // recorridos de la malla), igual que los demás cuerpos sueltos.
  const main = mainBodyIndex(topo, bodies);
  bodies.tris.forEach((tris, s) => {
    const base = ids.length;
    if (s !== main) {
      ids.push(`s${base}`);
      for (const t of tris) labels[t] = base;
      return;
    }
    const { local, count } = bodyBranchSplit(topo, tris, s, sensitivity, proxy);
    for (let k = 0; k < count; k++) ids.push(`s${base + k}`);
    for (const t of tris) labels[t] = base + local[t];
  });
  return enforceConnectedZones(topo, { labels, ids, cutPlanes: new Map() });
}

/** Zonas por costuras (`detectStructuralRegions` sin cambios). Ids provisionales; lo no asignado se limpia. */
export async function detectSeamZones(topo: ZoneTopology, obj: SceneObject): Promise<ZoneLabeling> {
  const result = await detectStructuralRegions(obj);
  const original = new Int32Array(topo.originalIndices.length / 3).fill(-1);
  result.regions.forEach((r, i) => {
    for (const f of r.faceIndices) original[f] = i;
  });
  const ids = result.regions.map((_, i) => `s${i}`);
  const unassigned = ids.length;
  ids.push(`s${unassigned}`);
  const labels = new Int32Array(topo.triangleCount);
  for (let t = 0; t < topo.triangleCount; t++) {
    const r = original[topo.triangleSource[t]];
    labels[t] = r >= 0 ? r : unassigned;
  }
  return enforceConnectedZones(topo, { labels, ids, cutPlanes: new Map() });
}

/** Resultado de volver a dividir: la etiqueta local de cada triángulo de la zona, o el aviso si no se pudo. */
export interface RedivideOutcome {
  /** Partes (≥ 2) de la zona, en triángulos; vacío si no se pudo dividir. */
  parts: number[][];
  /** Plano del estrechamiento, si se usó. */
  plane?: Plane;
  reason?: NarrowingResult['reason'];
}

/** Vuelve a dividir `zoneTris`: ramas con raíz en su frontera, o su estrechamiento (ver cabecera). */
export function redivideZone(topo: ZoneTopology, labeling: ZoneLabeling, zoneTris: readonly number[], sensitivity: number): RedivideOutcome {
  const label = labeling.labels[zoneTris[0]];
  const boundary = new Set<number>();
  for (const t of zoneTris) {
    for (let e = 0; e < 3; e++) {
      const u = topo.triNbr[3 * t + e];
      if (u >= 0 && labeling.labels[u] !== label) {
        boundary.add(topo.indices[3 * t + e]);
        boundary.add(topo.indices[3 * t + ((e + 1) % 3)]);
      }
    }
  }
  const sources = [...boundary].sort((a, b) => a - b);
  const split = branchSplit(topo, zoneTris, sensitivity, sources);
  const parts = partsOf(split, zoneTris);
  if (bigParts(topo, parts) >= 2) return { parts };
  return redivideByNarrowing(topo, zoneTris, sources);
}

/** Partes de `zoneTris` según la etiqueta local de `split` (sin las vacías). */
function partsOf(split: BranchSplit, zoneTris: readonly number[]): number[][] {
  const parts: number[][] = Array.from({ length: split.count }, () => []);
  for (const t of zoneTris) parts[split.local[t]].push(t);
  return parts.filter((p) => p.length > 0);
}

/** Cuántas partes llegan al 1 % del área total (las demás las funde la limpieza). */
function bigParts(topo: ZoneTopology, parts: readonly number[][]): number {
  const minArea = ZONE_MIN_AREA_FRACTION * topo.totalArea;
  return parts.filter((p) => p.reduce((s, t) => s + topo.triArea[t], 0) >= minArea).length;
}

/** Estrechamiento de `zoneTris` medido desde `sources` (su frontera; sin frontera, desde su centro de superficie). */
export function redivideByNarrowing(topo: ZoneTopology, zoneTris: readonly number[], sources: readonly number[] = []): RedivideOutcome {
  const minArea = ZONE_MIN_AREA_FRACTION * topo.totalArea;
  const { mask, list } = verticesOf(topo, zoneTris);
  const fromBoundary = geodesicDistances(topo, sources.length > 0 ? sources : [centerVertex(topo, zoneTris, list)], { allowed: mask });
  const narrowing = findNarrowing(topo, fromBoundary, zoneTris);
  if (!narrowing.plane) return { parts: [], reason: narrowing.reason };
  const plane = narrowing.plane;
  const sides: number[][] = [[], []];
  for (const t of zoneTris) {
    const s = plane.normal[0] * topo.triCentroid[3 * t] + plane.normal[1] * topo.triCentroid[3 * t + 1] + plane.normal[2] * topo.triCentroid[3 * t + 2] - plane.offset;
    sides[s > 0 ? 0 : 1].push(t);
  }
  if (sides.some((s) => s.reduce((a, t) => a + topo.triArea[t], 0) < minArea)) return { parts: [], reason: 'no-narrowing' };
  return { parts: sides, plane };
}

/**
 * Vuelve a dividir un cuerpo suelto entero (`shell`) por el mismo camino de la detección (misma copia reducida si es
 * grande, misma limpieza después): da las zonas que la detección daría para ese cuerpo con `sensitivity`. `null` si
 * daría una sola zona (quien llama sigue como con cualquier otra zona).
 */
export function redivideWholeBody(
  topo: ZoneTopology, zoneTris: readonly number[], shell: number, sensitivity: number, proxy: ZoneProxy | null,
): number[][] | null {
  const parts = partsOf(bodyBranchSplit(topo, zoneTris, shell, sensitivity, proxy), zoneTris);
  return bigParts(topo, parts) >= 2 ? parts : null;
}
