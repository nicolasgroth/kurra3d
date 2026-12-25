/**
 * @file src/engine/fitCheck/cutContact.ts
 * @description ¿Dos piezas se tocan por una cara con área, o solo en una arista o un punto? Lo usa Comprobar encaje
 * para las piezas del mismo corte que no son pareja (las diagonales de una rejilla de Dividir): si solo se tocan donde
 * se cruzan los cortes, no son un problema de holgura; y para cualquier par que se toca sin que nada lo trabe
 * (`standApart`). Geometría pura, sin suponer cortes alineados a los ejes: el
 * contacto con área exige triángulos casi paralelos y enfrentados (normales opuestas) a menos de `gapMm` uno del otro;
 * el área es la de la intersección de cada par proyectado al plano del primero (recorte de polígonos convexos,
 * Sutherland–Hodgman). Se mide por contacto separado, porque una mesa apoya en patas chicas y lejanas
 * entre sí: hay área si en alguno el ancho medio (área ÷ diagonal de ese contacto) supera `minWidthMm`. Los
 * pares candidatos salen de la fase ancha de cada BVH, acotada a la zona donde las cajas se cruzan.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import type { Manifold } from 'manifold-3d';
import { ExtendedTriangle } from 'three-mesh-bvh';
import type { PreparedBody } from './fitBodies';

/** Normales opuestas: coseno del ángulo entre una y la opuesta de la otra (≈ 10°). */
const OPPOSED_COS = 0.985;
/** Tope de triángulos de A en la zona de contacto; más, y se supone contacto con área (no cambia el resultado). */
export const CUT_CONTACT_MAX_TRIANGLES = 20_000;

type P2 = [number, number];

/** Área con signo de un polígono 2D. */
function area2(poly: readonly P2[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length];
    s += x1 * y2 - x2 * y1;
  }
  return s / 2;
}

/** Recorte de `subject` por el triángulo convexo `clip` (antihorario). */
function clipConvex(subject: readonly P2[], clip: readonly P2[]): P2[] {
  let out: P2[] = [...subject];
  for (let i = 0; i < clip.length && out.length; i++) {
    const [ax, ay] = clip[i], [bx, by] = clip[(i + 1) % clip.length];
    const side = (p: P2) => (bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax);
    const input = out;
    out = [];
    for (let j = 0; j < input.length; j++) {
      const p = input[j], q = input[(j + 1) % input.length];
      const sp = side(p), sq = side(q);
      if (sp >= 0) out.push(p);
      if ((sp >= 0) !== (sq >= 0)) {
        const t = sp / (sp - sq);
        out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
      }
    }
  }
  return out;
}

/** Parte del polígono convexo `poly` a no más de `eps` del plano que pasa por `origin` con normal `n`. */
function nearPlane(poly: readonly THREE.Vector3[], origin: THREE.Vector3, n: THREE.Vector3, eps: number): THREE.Vector3[] {
  let out = [...poly];
  for (const sign of [1, -1]) {
    const room = (p: THREE.Vector3) => eps - sign * ((p.x - origin.x) * n.x + (p.y - origin.y) * n.y + (p.z - origin.z) * n.z);
    const input = out;
    out = [];
    for (let j = 0; j < input.length; j++) {
      const p = input[j], q = input[(j + 1) % input.length];
      const rp = room(p), rq = room(q);
      if (rp >= 0) out.push(p);
      if ((rp >= 0) !== (rq >= 0)) out.push(p.clone().lerp(q, rp / (rp - rq)));
    }
  }
  return out;
}

/** Un trozo de contacto: un par de triángulos enfrentados. */
interface Patch { areaMm2: number; box: THREE.Box3 }

/** Separación bajo la que dos trozos son del mismo contacto (mm): lo que puede correr el redondeo. */
const SAME_CONTACT_MM = 1e-3;

const wideEnough = ({ areaMm2, box }: Patch, minWidthMm: number): boolean =>
  areaMm2 > minWidthMm * Math.max(box.min.distanceTo(box.max), 1e-6);

/** Junta los trozos que se tocan: un contacto por zona separada. Barre en X para no comparar todos contra todos. */
function separateContacts(patches: readonly Patch[]): Patch[] {
  const parent = patches.map((_, i) => i);
  const root = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  const order = patches.map((_, i) => i).sort((p, q) => patches[p].box.min.x - patches[q].box.min.x);
  const grown = patches.map((p) => p.box.clone().expandByScalar(SAME_CONTACT_MM));
  let open: number[] = [];
  for (const i of order) {
    open = open.filter((k) => grown[k].max.x >= patches[i].box.min.x);
    for (const k of open) if (grown[k].intersectsBox(patches[i].box)) parent[root(i)] = root(k);
    open.push(i);
  }
  const zones = new Map<number, Patch>();
  patches.forEach((patch, i) => {
    const zone = zones.get(root(i));
    if (!zone) zones.set(root(i), { areaMm2: patch.areaMm2, box: patch.box.clone() });
    else {
      zone.areaMm2 += patch.areaMm2;
      zone.box.union(patch.box);
    }
  });
  return [...zones.values()];
}

const ccw = (t: P2[]): P2[] => (area2(t) < 0 ? [t[0], t[2], t[1]] : t);

/**
 * Si A y B se tocan (a menos de `gapMm`) por alguna zona con área: ancho medio mayor que `minWidthMm`. false si solo se
 * tocan en aristas o puntos.
 */
export function contactHasArea(a: PreparedBody, b: PreparedBody, gapMm: number, minWidthMm: number): boolean {
  const eps = Math.max(gapMm, 1e-4);
  // Agrandadas antes de cruzarlas: con una separación real entre las piezas, las cajas a secas no comparten nada.
  const zone = a.box.clone().expandByScalar(eps).intersect(b.box.clone().expandByScalar(eps));
  if (zone.isEmpty()) return false;

  const nA = new THREE.Vector3(), nB = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3();
  const triBox = new THREE.Box3();
  const tmp = new THREE.Vector3();
  const patches: Patch[] = [];
  let visited = 0;
  let overBudget = false;
  let enough = false;
  // Copia propia del triángulo de A: la búsqueda anidada en B puede reutilizar los triángulos del recorrido.
  const triA = new ExtendedTriangle();

  const pairArea = (ta: ExtendedTriangle, tb: ExtendedTriangle): void => {
    tb.getNormal(nB);
    if (nA.dot(nB) > -OPPOSED_COS) return;
    // Solo la parte de B a menos de `eps` del plano de A: una cara grande apenas inclinada toca por una franja ancha.
    const near = nearPlane([tb.a, tb.b, tb.c], ta.a, nA, eps);
    if (near.length < 3) return;
    const to2 = (p: THREE.Vector3): P2 => {
      tmp.subVectors(p, ta.a);
      return [tmp.dot(u), tmp.dot(v)];
    };
    const flat = near.map(to2);
    const poly = clipConvex(area2(flat) < 0 ? flat.reverse() : flat, ccw([to2(ta.a), to2(ta.b), to2(ta.c)]));
    if (poly.length < 3) return;
    const s = Math.abs(area2(poly));
    if (!(s > 0)) return;
    const patch: Patch = { areaMm2: s, box: new THREE.Box3() };
    for (const [x, y] of poly) patch.box.expandByPoint(tmp.copy(ta.a).addScaledVector(u, x).addScaledVector(v, y));
    patches.push(patch);
    // Un solo par ya basta: no hace falta seguir.
    enough ||= wideEnough(patch, minWidthMm);
  };

  a.bvh.shapecast({
    intersectsBounds: (box) => box.intersectsBox(zone),
    intersectsTriangle: (hit) => {
      if (++visited > CUT_CONTACT_MAX_TRIANGLES) {
        overBudget = true;
        return true;
      }
      const ta = triA;
      ta.copy(hit);
      triBox.makeEmpty().expandByPoint(ta.a).expandByPoint(ta.b).expandByPoint(ta.c);
      if (!triBox.intersectsBox(zone)) return false;
      ta.getNormal(nA);
      if (nA.lengthSq() < 0.5) return false;
      u.subVectors(ta.b, ta.a).normalize();
      v.crossVectors(nA, u);
      triBox.expandByScalar(eps);
      b.bvh.shapecast({
        intersectsBounds: (box) => box.intersectsBox(triBox),
        intersectsTriangle: (tb) => {
          pairArea(ta, tb);
          return enough;
        },
      });
      return enough;
    },
  });
  return overBudget || enough || separateContacts(patches).some((zone) => wideEnough(zone, minWidthMm));
}

/** Volumen en común de dos envolventes bajo el que solo se tocan (mm³, y fracción de la menor). */
const APART_MIN_MM3 = 1e-3;
const APART_REL = 1e-5;

/**
 * Si un plano separa las dos piezas (sus envolventes convexas no comparten volumen): están una al lado de la otra. Una
 * espiga en su agujero que toca la pared con sus aristas no lo cumple: ahí el contacto sí es un encaje. Es una prueba
 * prudente: dos piezas cóncavas que solo comparten una arista, pero con las envolventes cruzadas, tampoco lo cumplen.
 */
export function standApart(a: Manifold, b: Manifold): boolean {
  const temps: Manifold[] = [];
  const own = (m: Manifold): Manifold => {
    temps.push(m);
    return m;
  };
  try {
    const hullA = own(a.hull()), hullB = own(b.hull());
    return own(hullA.intersect(hullB)).volume() <= Math.max(APART_MIN_MM3, APART_REL * Math.min(hullA.volume(), hullB.volume()));
  } finally {
    for (const m of temps) m.delete();
  }
}
