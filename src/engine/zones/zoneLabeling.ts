/**
 * @file src/engine/zones/zoneLabeling.ts
 * @description Etiquetas de zona sobre los triángulos soldados y la limpieza que se aplica después de cada paso: toda
 * zona es un conjunto conexo de triángulos; un trozo de menos del 1 % del área total se funde con la vecina con la que
 * comparte más borde, y un trozo mayor pasa a ser zona propia (`<id>.<n>`). Un cuerpo suelto diminuto sin vecinas
 * queda como zona propia (no hay con quién fundirlo sin romper la conexidad). Un trozo pequeño aislado por la propia
 * malla (todos sus bordes abiertos o no manifold, sin vecina por arista) sigue con la zona en la que estaba: es la
 * única excepción a la conexidad, porque no hay frontera por la que unirlo a otra. También el orden de los ids (`z2`
 * antes de `z2.1` y de `z10`) y la clave de un par de zonas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { EngineError } from '../engineErrors';
import type { Plane } from './zoneLinalg';
import type { ZoneTopology } from './zoneTopology';

/** Fracción del área total bajo la que un trozo se funde con su vecina. */
export const ZONE_MIN_AREA_FRACTION = 0.01;

/** Zonas de una malla: etiqueta por triángulo soldado (índice en `ids`) y planos de los cortes propios por par. */
export interface ZoneLabeling {
  labels: Int32Array;
  /** Id de cada etiqueta; `''` = etiqueta sin uso. */
  ids: string[];
  /** Plano exacto de la frontera entre dos zonas creada por un corte propio (clave `pairKey`). */
  cutPlanes: Map<string, Plane>;
}

/** Compara ids por sus números: z1 < z2 < z2.1 < z2.2 < z10. */
export function compareZoneIds(a: string, b: string): number {
  const pa = a.slice(1).split('.').map(Number);
  const pb = b.slice(1).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if (pa[i] === undefined) return -1;
    if (pb[i] === undefined) return 1;
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

/** Clave de un par de zonas, sin orden. */
export const pairKey = (a: string, b: string) => (compareZoneIds(a, b) <= 0 ? `${a}|${b}` : `${b}|${a}`);

/** Primer id hijo libre de `parent` (`z2.1`, `z2.2`…). */
export function nextChildId(parent: string, used: ReadonlySet<string>): string {
  for (let n = 1; ; n++) {
    const id = `${parent}.${n}`;
    if (!used.has(id)) return id;
  }
}

/** Área de cada etiqueta. */
export function labelAreas(topo: ZoneTopology, labeling: ZoneLabeling): Float64Array {
  const out = new Float64Array(labeling.ids.length);
  for (let t = 0; t < topo.triangleCount; t++) out[labeling.labels[t]] += topo.triArea[t];
  return out;
}

/**
 * Deja cada zona conexa y sin trozos bajo el 1 % del área total (ver cabecera). Modifica `labeling` y lo devuelve.
 * Los ids nuevos de trozos grandes son hijos de la zona de la que salieron. `maxPasses` acota las pasadas (por
 * omisión, el tope justificado abajo); si no alcanza, `ZONES_CLEANUP_FAILED`.
 */
export function enforceConnectedZones(topo: ZoneTopology, labeling: ZoneLabeling, maxPasses?: number): ZoneLabeling {
  // Un trozo puede fundirse con otro que después se funde con un tercero: se repite hasta que nada cambie. Cada pasada
  // que cambia algo funde un trozo con una vecina (baja en uno o más el número de componentes) o da id propio a un
  // trozo grande (una sola vez por componente: después es la mayor de su id), así que bastan 2 × componentes + 1.
  let pass = cleanupPass(topo, labeling);
  const cap = maxPasses ?? 2 * pass.components + 1;
  for (let n = 1; pass.changed; n++) {
    if (n >= cap) throw new EngineError('ZONES_CLEANUP_FAILED', { passes: n });
    pass = cleanupPass(topo, labeling);
  }
  // Al salir, cada id es una sola componente, salvo trozos pequeños aislados por la malla (ver cabecera).
  if (!pass.connected) throw new EngineError('ZONES_CLEANUP_FAILED', { passes: cap });
  dropUnusedIds(labeling);
  return labeling;
}

interface CleanupPass {
  /** Cambió alguna etiqueta. */
  changed: boolean;
  /** Componentes (zona conexa) al empezar la pasada. */
  components: number;
  /** Cada id era una sola componente al empezar, sin contar trozos pequeños aislados por la malla. */
  connected: boolean;
}

/**
 * Una pasada de limpieza. Un trozo bajo el mínimo sin vecinas de otra zona (un cuerpo suelto diminuto entero, o un
 * trozo que la malla deja sin aristas compartidas) queda como está.
 */
function cleanupPass(topo: ZoneTopology, labeling: ZoneLabeling): CleanupPass {
  const T = topo.triangleCount;
  let changed = false;
  const { labels } = labeling;
  const minArea = ZONE_MIN_AREA_FRACTION * topo.totalArea;
  const comp = new Int32Array(T).fill(-1);
  const compArea: number[] = [];
  const compLabel: number[] = [];
  const compTris: number[][] = [];
  for (let s = 0; s < T; s++) {
    if (comp[s] >= 0) continue;
    const id = compArea.length;
    const tris = [s];
    comp[s] = id;
    let area = 0;
    for (let h = 0; h < tris.length; h++) {
      const t = tris[h];
      area += topo.triArea[t];
      for (let e = 0; e < 3; e++) {
        const u = topo.triNbr[3 * t + e];
        if (u >= 0 && comp[u] < 0 && labels[u] === labels[s]) {
          comp[u] = id;
          tris.push(u);
        }
      }
    }
    compArea.push(area);
    compLabel.push(labels[s]);
    compTris.push(tris);
  }
  // La mayor componente de cada zona conserva su id.
  const main = new Map<number, number>();
  for (let c = 0; c < compArea.length; c++) {
    const prev = main.get(compLabel[c]);
    if (prev === undefined || compArea[c] > compArea[prev]) main.set(compLabel[c], c);
  }
  const used = new Set(labeling.ids.filter(Boolean));
  const fragments: number[] = [];
  const extras = [...compArea.keys()].filter((c) => main.get(compLabel[c]) !== c).sort((a, b) => compArea[b] - compArea[a] || a - b);
  let isolated = 0;
  for (const c of extras) {
    if (compArea[c] < minArea) {
      fragments.push(c);
      continue;
    }
    const id = nextChildId(labeling.ids[compLabel[c]], used);
    used.add(id);
    labeling.ids.push(id);
    const label = labeling.ids.length - 1;
    for (const t of compTris[c]) labels[t] = label;
    changed = true;
  }
  // Zonas enteras bajo el mínimo también son trozos.
  for (const c of main.values()) if (compArea[c] < minArea) fragments.push(c);
  fragments.sort((a, b) => compArea[a] - compArea[b] || a - b);
  for (const c of fragments) {
    const own = labels[compTris[c][0]];
    const shared = new Map<number, number>();
    for (const t of compTris[c]) {
      for (let e = 0; e < 3; e++) {
        const u = topo.triNbr[3 * t + e];
        if (u < 0 || labels[u] === own) continue;
        const a = 3 * topo.indices[3 * t + e];
        const b = 3 * topo.indices[3 * t + ((e + 1) % 3)];
        const P = topo.positions;
        const len = Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]);
        shared.set(labels[u], (shared.get(labels[u]) ?? 0) + len);
      }
    }
    let target = -1;
    for (const [label, len] of shared) {
      if (target < 0 || len > shared.get(target)! || (len === shared.get(target)! && label < target)) target = label;
    }
    if (target < 0) {
      if (main.get(compLabel[c]) !== c) isolated++;
      continue;
    }
    for (const t of compTris[c]) labels[t] = target;
    changed = true;
  }
  return { changed, components: compArea.length, connected: extras.length === isolated };
}

/** Marca como sin uso (`''`) las etiquetas que ya no tienen triángulos y quita sus planos de corte. */
export function dropUnusedIds(labeling: ZoneLabeling): void {
  const alive = new Uint8Array(labeling.ids.length);
  for (let t = 0; t < labeling.labels.length; t++) alive[labeling.labels[t]] = 1;
  labeling.ids.forEach((id, i) => {
    if (!alive[i]) labeling.ids[i] = '';
  });
  const ids = new Set(labeling.ids.filter(Boolean));
  for (const key of [...labeling.cutPlanes.keys()]) {
    const [a, b] = key.split('|');
    if (!ids.has(a) || !ids.has(b)) labeling.cutPlanes.delete(key);
  }
}
