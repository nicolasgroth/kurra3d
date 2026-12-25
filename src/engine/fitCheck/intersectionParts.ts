/**
 * @file src/engine/fitCheck/intersectionParts.ts
 * @description Partes de una intersección A ∩ B de "Comprobar encaje", cada una con sus cavidades. `decompose()` entrega
 * la superficie de un hueco cerrado como un cuerpo aparte de volumen negativo: cuando una pieza queda encerrada en una
 * cavidad cerrada de otra que la roza por todos lados, la intersección es una cáscara hueca y saldría como la pieza
 * encerrada entera más una «cavidad» suelta. Aquí cada cavidad vuelve al cuerpo que la encierra (`cavityHosts` de
 * `meshCavities.ts`, por contención real) y la parte se mide entera: volumen con signo sumado (el del cruce real), área
 * de todas sus superficies y la superficie combinada para el espesor (`overlapThickness` acepta cualquier superficie
 * cerrada; se juntan las mallas sin booleanos). Las partes se ordenan por la cota de espesor 2·volumen ÷ área (de mayor
 * a menor; empate, por volumen) para que las astillas más delgadas que el mínimo no consuman el tope de partes medidas.
 * `enclosesPart` dice si alguna parte es hueca (una pieza envuelta por el cruce: el consejo no ofrece moverla).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import type { Manifold } from 'manifold-3d';
import { cavityHosts } from '../cavityAssignment';
import type { OverlapSurface } from './overlapThickness';

/**
 * Cota del espesor de una parte por su forma: 2·volumen ÷ área. En una lámina de espesor t vale t (un poco menos por
 * los bordes) y nunca más; en un cuerpo macizo es del orden de su ancho.
 */
export function coincidentThickness(volumeMm3: number, areaMm2: number): number {
  return areaMm2 > 0 ? (2 * volumeMm3) / areaMm2 : 0;
}

/** Una parte de la intersección: un cuerpo con las cavidades que encierra. */
export interface IntersectionPart {
  /** Volumen del cuerpo menos el de sus cavidades (mm³). */
  volume: number;
  /** Área de la superficie exterior más la de sus cavidades (mm²). */
  area: number;
  /** Cavidades que encierra (una parte hueca envuelve a una pieza: moverla no la saca). */
  cavities: number;
  /** Caja del cuerpo (la de sus cavidades queda dentro). */
  box: THREE.Box3;
  /** Superficie cerrada de la parte (exterior y cavidades juntas); se arma al pedirla. */
  surface: () => OverlapSurface;
}

/** Junta las superficies de varios cuerpos en una sola malla (solo posiciones). */
function mergedSurface(members: readonly Manifold[]): OverlapSurface {
  const meshes = members.map((m) => m.getMesh());
  const verts = meshes.reduce((n, g) => n + g.vertProperties.length / g.numProp, 0);
  const tris = meshes.reduce((n, g) => n + g.triVerts.length, 0);
  const vertProperties = new Float32Array(3 * verts);
  const triVerts = new Uint32Array(tris);
  let v = 0, t = 0;
  for (const g of meshes) {
    const count = g.vertProperties.length / g.numProp;
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < 3; k++) vertProperties[3 * (v + i) + k] = g.vertProperties[i * g.numProp + k];
    }
    for (let i = 0; i < g.triVerts.length; i++) triVerts[t + i] = g.triVerts[i] + v;
    v += count;
    t += g.triVerts.length;
  }
  return { vertProperties, numProp: 3, triVerts };
}

/**
 * Partes de `comps` (de `decompose()` de la intersección), cada cuerpo con sus cavidades, con volumen neto sobre
 * `minVolume`, ordenadas por 2·volumen ÷ área de mayor a menor y acotadas a `maxParts`. Un cuerpo o una cavidad de
 * volumen absoluto bajo `minVolume` no se agrupa (ruido), y una cavidad sin cuerpo que la encierre se descarta. No
 * libera `comps` (las superficies se leen de ellos al pedirlas).
 */
export function intersectionParts(comps: readonly Manifold[], minVolume: number, maxParts: number): IntersectionPart[] {
  const significant = comps.map((part) => ({ part, volume: part.volume() })).filter((c) => Math.abs(c.volume) > minVolume);
  const host = cavityHosts(significant.map((c) => c.part), significant.map((c) => c.volume));
  const groups = new Map<number, number[]>();
  significant.forEach((c, i) => {
    if (c.volume > 0) groups.set(i, [i, ...(groups.get(i) ?? [])]);
    else if (host[i] !== i) groups.set(host[i], [...(groups.get(host[i]) ?? []), i]);
  });
  const parts: IntersectionPart[] = [];
  for (const [body, list] of groups) {
    const members = list.map((i) => significant[i]);
    const volume = members.reduce((s, c) => s + c.volume, 0);
    if (!(volume > minVolume)) continue;
    const area = members.reduce((s, c) => s + c.part.surfaceArea(), 0);
    const bb = significant[body].part.boundingBox();
    parts.push({
      volume,
      area,
      cavities: members.length - 1,
      box: new THREE.Box3(new THREE.Vector3(...bb.min), new THREE.Vector3(...bb.max)),
      surface: () => (members.length === 1 ? members[0].part.getMesh() : mergedSurface(members.map((c) => c.part))),
    });
  }
  return parts
    .sort((p, q) => coincidentThickness(q.volume, q.area) - coincidentThickness(p.volume, p.area) || q.volume - p.volume)
    .slice(0, maxParts);
}

/** Si alguna parte de la intersección `inter` es hueca (trae cavidades con volumen sobre `minVolume`). No libera `inter`. */
export function enclosesPart(inter: Manifold, minVolume: number): boolean {
  const comps = inter.decompose();
  try {
    if (!comps.some((c) => c.volume() < -minVolume)) return false;
    return intersectionParts(comps, minVolume, Infinity).some((p) => p.cavities > 0);
  } finally {
    for (const c of comps) c.delete();
  }
}
