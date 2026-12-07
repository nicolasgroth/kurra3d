/**
 * @file src/engine/zones/zoneEdits.ts
 * @description Ediciones de la receta de zonas sobre las etiquetas: unir (las zonas elegidas, que deben formar un
 * conjunto conexo, pasan a ser una con el id menor), volver a dividir (`zN.1`, `zN.2`… por área; en «Ramas», una zona
 * que es un cuerpo suelto entero se divide como lo haría la detección, con la sensibilidad de la receta si la edición
 * no trae otra), corte propio (un
 * plano de cortes a mano parte la zona según el lado de cada triángulo; esa frontera guarda el plano exacto) y
 * renombrar. Un id que no existe, una zona repetida en una unión o un corte que no parte la zona es un error tipado,
 * nunca se ignora. La vecindad entre zonas se arma en una sola pasada por los triángulos. Después de
 * cada paso se limpia (zonas conexas y sin trozos bajo el 1 %); un corte cuyo lado queda bajo el 1 % (la limpieza lo
 * fundiría y la zona cambiaría de id en silencio) también es un error tipado.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Vec3 } from '../../types/kura';
import { EngineError } from '../engineErrors';
import { cutNormal } from '../split/splitManualCuts';
import { AXIS_INDEX } from '../split/splitSections';
import type { SplitManualCut } from '../split/splitTypes';
import { wholeBodyOf, type ZoneBodies } from './zoneBodies';
import { redivideByNarrowing, redivideWholeBody, redivideZone, type RedivideOutcome } from './zoneDetect';
import { compareZoneIds, enforceConnectedZones, nextChildId, pairKey, type ZoneLabeling } from './zoneLabeling';
import type { Plane } from './zoneLinalg';
import { ZONE_PROXY_SMALL_SHELL, type ZoneProxy } from './zoneProxy';
import type { ZoneTopology } from './zoneTopology';
import type { ZoneEdit, ZoneWarning } from './zoneTypes';

/** Etiqueta del id `zone` en la edición `edit` (error tipado si no existe). */
function labelOf(labeling: ZoneLabeling, zone: string, edit: number): number {
  const label = zone ? labeling.ids.indexOf(zone) : -1;
  if (label < 0) throw new EngineError('ZONES_UNKNOWN_ZONE', { zone: String(zone).slice(0, 32), edit });
  return label;
}

function trianglesOf(labeling: ZoneLabeling, label: number): number[] {
  const out: number[] = [];
  for (let t = 0; t < labeling.labels.length; t++) if (labeling.labels[t] === label) out.push(t);
  return out;
}

const areaOf = (topo: ZoneTopology, tris: readonly number[]) => tris.reduce((s, t) => s + topo.triArea[t], 0);

/** Plano de un corte a mano (ejes internos) que pasa por el centro de la caja de la malla en los otros dos ejes. */
export function manualCutPlane(topo: ZoneTopology, cut: SplitManualCut): Plane {
  const normal = cutNormal(cut.axis, cut.tiltDeg ?? [0, 0]);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const P = topo.positions;
  for (let i = 0; i < P.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      if (P[i + k] < min[k]) min[k] = P[i + k];
      if (P[i + k] > max[k]) max[k] = P[i + k];
    }
  }
  const p = [0, 1, 2].map((k) => (min[k] + max[k]) / 2) as Vec3;
  p[AXIS_INDEX[cut.axis]] = cut.positionMm;
  return { normal, offset: normal[0] * p[0] + normal[1] * p[1] + normal[2] * p[2] };
}

/** Grafo de vecindad entre zonas (comparten al menos una arista), en una sola pasada por los triángulos. */
function zoneAdjacency(topo: ZoneTopology, labeling: ZoneLabeling): Map<number, Set<number>> {
  const out = new Map<number, Set<number>>();
  const { labels } = labeling;
  for (let t = 0; t < topo.triangleCount; t++) {
    const a = labels[t];
    for (let e = 0; e < 3; e++) {
      const u = topo.triNbr[3 * t + e];
      if (u < 0 || labels[u] === a) continue;
      let set = out.get(a);
      if (!set) out.set(a, (set = new Set()));
      set.add(labels[u]);
    }
  }
  return out;
}

/** Pasa los planos de corte de `oldId` a quien ahora limita con cada vecina (si es una sola; si no, se descartan). */
function remapPlanesAfterSplit(topo: ZoneTopology, labeling: ZoneLabeling, oldId: string, children: number[]): void {
  let adjacency: Map<number, Set<number>> | undefined;
  for (const [key, plane] of [...labeling.cutPlanes]) {
    const [a, b] = key.split('|');
    if (a !== oldId && b !== oldId) continue;
    labeling.cutPlanes.delete(key);
    const other = labeling.ids.indexOf(a === oldId ? b : a);
    adjacency ??= zoneAdjacency(topo, labeling);
    const graph = adjacency;
    const touching = children.filter((c) => graph.get(c)?.has(other));
    if (touching.length === 1) labeling.cutPlanes.set(pairKey(labeling.ids[touching[0]], labeling.ids[other]), plane);
  }
}

/** Reparte `parts` (≥ 2) de la zona `label` en zonas hijas `<id>.1…` por área decreciente. */
function assignChildren(topo: ZoneTopology, labeling: ZoneLabeling, label: number, parts: number[][]): number[] {
  const parent = labeling.ids[label];
  const used = new Set(labeling.ids.filter(Boolean));
  const ordered = parts.map((p, i) => ({ p, i, a: areaOf(topo, p) })).sort((x, y) => y.a - x.a || x.i - y.i);
  const children: number[] = [];
  for (const { p } of ordered) {
    const id = nextChildId(parent, used);
    used.add(id);
    labeling.ids.push(id);
    const child = labeling.ids.length - 1;
    for (const t of p) labeling.labels[t] = child;
    children.push(child);
  }
  labeling.ids[label] = '';
  remapPlanesAfterSplit(topo, labeling, parent, children);
  return children;
}

function merge(topo: ZoneTopology, labeling: ZoneLabeling, zones: readonly string[], edit: number): void {
  const labels = zones.map((z) => labelOf(labeling, z, edit));
  // Una zona repetida no se une consigo misma: sería una edición que no hace nada.
  const repeated = labels.findIndex((l, i) => labels.indexOf(l) !== i);
  if (repeated >= 0) throw new EngineError('ZONES_MERGE_REPEATED', { zone: zones[repeated].slice(0, 32), edit });
  // Deben formar un conjunto conexo: si no, la limpieza las volvería a separar y la unión no haría nada.
  const adjacency = zoneAdjacency(topo, labeling);
  const chosen = new Set(labels);
  const reached = new Set([labels[0]]);
  for (const queue = [labels[0]]; queue.length > 0; ) {
    for (const n of adjacency.get(queue.pop()!) ?? []) {
      if (chosen.has(n) && !reached.has(n)) {
        reached.add(n);
        queue.push(n);
      }
    }
  }
  if (reached.size !== labels.length) {
    throw new EngineError('ZONES_NOT_ADJACENT', { zones: labels.map((l) => labeling.ids[l]).join(', '), edit });
  }
  const keep = labels.reduce((a, b) => (compareZoneIds(labeling.ids[a], labeling.ids[b]) <= 0 ? a : b));
  const gone = new Set(labels.filter((l) => l !== keep).map((l) => labeling.ids[l]));
  for (let t = 0; t < labeling.labels.length; t++) if (chosen.has(labeling.labels[t])) labeling.labels[t] = keep;
  const planes = new Map<string, Plane>();
  const clash = new Set<string>();
  for (const [key, plane] of labeling.cutPlanes) {
    const [a, b] = key.split('|').map((id) => (gone.has(id) ? labeling.ids[keep] : id));
    if (a === b) continue;
    const k = pairKey(a, b);
    if (planes.has(k)) clash.add(k);
    planes.set(k, plane);
  }
  for (const k of clash) planes.delete(k);
  labeling.cutPlanes = planes;
  for (const l of labels) if (l !== keep) labeling.ids[l] = '';
}

/**
 * Cuerpos sueltos de la malla, para que «Volver a dividir» un cuerpo entero siga el camino de la detección por ramas
 * (solo en «Ramas»). `proxy` da la copia reducida de la detección (la misma, o armada recién si la base vino del caché).
 */
export interface WholeBodyRedivide {
  bodies: ZoneBodies;
  proxy: () => Promise<ZoneProxy | null>;
}

/**
 * Vuelve a dividir la zona `tris`. Si es un cuerpo suelto entero (y hay `whole`), como lo haría la detección con
 * `sensitivity ?? baseSensitivity`; si eso da una sola zona, o no es un cuerpo entero, como siempre (sus ramas desde la
 * frontera con `sensitivity ?? baseSensitivity / 2`, o su estrechamiento).
 */
async function redivide(
  topo: ZoneTopology, labeling: ZoneLabeling, tris: number[], sensitivity: number | undefined, baseSensitivity: number, whole?: WholeBodyRedivide,
): Promise<RedivideOutcome> {
  const shell = whole ? wholeBodyOf(topo, whole.bodies, tris) : -1;
  if (whole && shell >= 0) {
    const proxy = tris.length > ZONE_PROXY_SMALL_SHELL ? await whole.proxy() : null;
    const parts = redivideWholeBody(topo, tris, shell, sensitivity ?? baseSensitivity, proxy);
    if (parts) return { parts };
    // Con la sensibilidad pedida ya se buscaron sus ramas: solo falta el estrechamiento.
    if (sensitivity !== undefined) return redivideByNarrowing(topo, tris);
  }
  return redivideZone(topo, labeling, tris, sensitivity ?? baseSensitivity / 2);
}

/** Aplica `edits` a `labeling` (ids ya asignados). Devuelve los avisos y los nombres de las ediciones `rename`. */
export async function applyZoneEdits(
  topo: ZoneTopology,
  labeling: ZoneLabeling,
  edits: readonly ZoneEdit[],
  baseSensitivity: number,
  whole?: WholeBodyRedivide,
): Promise<{ warnings: ZoneWarning[]; names: Map<string, string> }> {
  const warnings: ZoneWarning[] = [];
  const names = new Map<string, string>();
  for (const [i, edit] of edits.entries()) {
    switch (edit.type) {
      case 'merge':
        merge(topo, labeling, edit.zones, i);
        break;
      case 'redivide': {
        const label = labelOf(labeling, edit.zone, i);
        const tris = trianglesOf(labeling, label);
        const outcome = await redivide(topo, labeling, tris, edit.sensitivity, baseSensitivity, whole);
        if (outcome.parts.length < 2) {
          warnings.push({ code: 'ZONES_NO_NARROWING', zones: [edit.zone], params: { reason: outcome.reason ?? 'no-narrowing', edit: i } });
          break;
        }
        assignChildren(topo, labeling, label, outcome.parts);
        break;
      }
      case 'cut': {
        const label = labelOf(labeling, edit.zone, i);
        const plane = manualCutPlane(topo, edit.cut);
        const sides: number[][] = [[], []];
        for (const t of trianglesOf(labeling, label)) {
          const c = 3 * t;
          const s = plane.normal[0] * topo.triCentroid[c] + plane.normal[1] * topo.triCentroid[c + 1] + plane.normal[2] * topo.triCentroid[c + 2] - plane.offset;
          sides[s > 0 ? 0 : 1].push(t);
        }
        if (sides.some((s) => s.length === 0)) throw new EngineError('ZONES_CUT_OUTSIDE', { zone: edit.zone, edit: i });
        const [a, b] = assignChildren(topo, labeling, label, sides);
        labeling.cutPlanes.set(pairKey(labeling.ids[a], labeling.ids[b]), plane);
        enforceConnectedZones(topo, labeling);
        // La limpieza fundió un lado con una vecina: el corte no deja dos zonas.
        if (!labeling.ids[a] || !labeling.ids[b]) throw new EngineError('ZONES_CUT_TOO_SMALL', { zone: edit.zone, edit: i });
        break;
      }
      case 'rename':
        labelOf(labeling, edit.zone, i);
        names.set(edit.zone, edit.name);
        break;
    }
    enforceConnectedZones(topo, labeling);
    // Un nombre de una zona que dejó de existir (unida o dividida) ya no aplica.
    for (const id of [...names.keys()]) if (!labeling.ids.includes(id)) names.delete(id);
  }
  return { warnings, names };
}
