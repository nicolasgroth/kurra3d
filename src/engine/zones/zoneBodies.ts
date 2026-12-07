/**
 * @file src/engine/zones/zoneBodies.ts
 * @description Cuerpos sueltos de la malla para «Ramas» de «Dividir por zonas» (consulta 18, «Solo el principal»):
 * triángulos, área, volumen encerrado (con signo: suma de a·(b×c)/6 de sus triángulos, medido desde un vértice del
 * propio cuerpo; una cavidad da negativo) y si tiene aristas abiertas, en una sola pasada. Con dos o más cuerpos
 * sobre el 1 % del área total solo el principal se divide en ramas; los demás quedan enteros (y la persona los divide
 * con «Volver a dividir»). Principal: el de mayor
 * volumen en valor absoluto; si alguno de esos cuerpos tiene aristas abiertas (su volumen no vale), el de mayor área;
 * empate, el de menor índice. Se elige siempre en la malla completa, nunca en la copia reducida.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { compareZoneIds, ZONE_MIN_AREA_FRACTION, type ZoneLabeling } from './zoneLabeling';
import type { ZoneTopology } from './zoneTopology';
import type { ZoneWarning } from './zoneTypes';

export interface ZoneBodies {
  /** Triángulos de cada cuerpo suelto (índice = `shellOfTri`), en orden. */
  tris: number[][];
  area: Float64Array;
  /** Volumen encerrado con signo (mm³): positivo con las caras hacia afuera, negativo en una cavidad. */
  volume: Float64Array;
  /** 1 si el cuerpo tiene alguna arista abierta. */
  open: Uint8Array;
}

/**
 * Diferencia relativa bajo la que dos medidas se consideran iguales (empate: gana el menor índice). Las posiciones son
 * float32: dos copias idénticas de un cuerpo en lugares distintos difieren en su redondeo (cerca de 1e-7 relativo aun
 * con el volumen medido desde un origen propio), así que la tolerancia queda holgada sobre eso.
 */
const TIE = 1e-6;

export function zoneBodies(topo: ZoneTopology): ZoneBodies {
  const n = topo.shellCount;
  const tris: number[][] = Array.from({ length: n }, () => []);
  const area = new Float64Array(n);
  const volume = new Float64Array(n);
  const open = new Uint8Array(n);
  // Origen propio de cada cuerpo (un vértice suyo): el volumen de una superficie cerrada no depende del origen, y medido
  // cerca del cuerpo no arrastra el error de redondeo de sus coordenadas absolutas (dos copias iguales empatan).
  const origin = new Float64Array(3 * n).fill(NaN);
  const P = topo.positions;
  const I = topo.indices;
  for (let t = 0; t < topo.triangleCount; t++) {
    const s = topo.shellOfTri[t];
    tris[s].push(t);
    area[s] += topo.triArea[t];
    const a = 3 * I[3 * t], b = 3 * I[3 * t + 1], c = 3 * I[3 * t + 2];
    if (Number.isNaN(origin[3 * s])) for (let k = 0; k < 3; k++) origin[3 * s + k] = P[a + k];
    const ox = origin[3 * s], oy = origin[3 * s + 1], oz = origin[3 * s + 2];
    const ax = P[a] - ox, ay = P[a + 1] - oy, az = P[a + 2] - oz;
    const bx = P[b] - ox, by = P[b + 1] - oy, bz = P[b + 2] - oz;
    const cx = P[c] - ox, cy = P[c + 1] - oy, cz = P[c + 2] - oz;
    volume[s] += (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
    if (topo.triNbr[3 * t] < 0 || topo.triNbr[3 * t + 1] < 0 || topo.triNbr[3 * t + 2] < 0) open[s] = 1;
  }
  return { tris, area, volume, open };
}

/** Cuerpos con el 1 % o más del área total (los únicos que pueden dar zonas propias). */
function candidates(topo: ZoneTopology, bodies: ZoneBodies): number[] {
  const minArea = ZONE_MIN_AREA_FRACTION * topo.totalArea;
  const out: number[] = [];
  for (let s = 0; s < bodies.area.length; s++) if (bodies.area[s] >= minArea) out.push(s);
  return out;
}

/** Cuerpo principal (ver cabecera), o −1 si ningún cuerpo llega al 1 % del área. */
export function mainBodyIndex(topo: ZoneTopology, bodies: ZoneBodies = zoneBodies(topo)): number {
  const list = candidates(topo, bodies);
  const byArea = list.some((s) => bodies.open[s] === 1);
  const measure = (s: number) => (byArea ? bodies.area[s] : Math.abs(bodies.volume[s]));
  let best = -1;
  for (const s of list) {
    if (best < 0 || measure(s) - measure(best) > TIE * Math.max(measure(s), measure(best))) best = s;
  }
  return best;
}

/**
 * Cuerpos que «Ramas» deja enteros por la regla del principal y que el aviso nombra: los de 1 % o más del área que no
 * son el principal, sin las cavidades (cuerpos cerrados de volumen negativo: no son una pieza que dividir).
 */
export function keptWholeBodies(topo: ZoneTopology, bodies: ZoneBodies): number[] {
  const main = mainBodyIndex(topo, bodies);
  return candidates(topo, bodies).filter((s) => s !== main && (bodies.open[s] === 1 || bodies.volume[s] > 0));
}

/** Cuerpo suelto del que `tris` es exactamente el conjunto de triángulos (todos y nada más), o −1. */
export function wholeBodyOf(topo: ZoneTopology, bodies: ZoneBodies, tris: readonly number[]): number {
  if (tris.length === 0) return -1;
  const s = topo.shellOfTri[tris[0]];
  if (bodies.tris[s].length !== tris.length) return -1;
  for (const t of tris) if (topo.shellOfTri[t] !== s) return -1;
  return s;
}

/**
 * Aviso de los cuerpos que «Ramas» dejó enteros y que siguen enteros después de las ediciones (uno ya dividido deja de
 * contarse), con sus ids en orden; `null` si no queda ninguno. Se calcula de la malla y las etiquetas finales, así que
 * no depende de si la detección base vino del caché.
 */
export function keptWholeWarning(topo: ZoneTopology, bodies: ZoneBodies, labeling: ZoneLabeling): ZoneWarning | null {
  const kept = keptWholeBodies(topo, bodies);
  if (kept.length === 0) return null;
  const size = new Int32Array(labeling.ids.length);
  for (let t = 0; t < topo.triangleCount; t++) size[labeling.labels[t]]++;
  const zones: string[] = [];
  for (const s of kept) {
    const tris = bodies.tris[s];
    const label = labeling.labels[tris[0]];
    if (size[label] === tris.length && tris.every((t) => labeling.labels[t] === label)) zones.push(labeling.ids[label]);
  }
  if (zones.length === 0) return null;
  zones.sort(compareZoneIds);
  return { code: 'ZONES_BODIES_KEPT_WHOLE', zones, params: { count: zones.length } };
}
