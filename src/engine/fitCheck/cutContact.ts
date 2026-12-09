/**
 * @file src/engine/fitCheck/cutContact.ts
 * @description ¿Dos piezas se tocan por una cara con área, o solo en una arista o un punto? Lo usa Comprobar encaje
 * para las piezas del mismo corte que no son pareja (las diagonales de una rejilla de Dividir): si solo se tocan donde
 * se cruzan los cortes, no son un problema de holgura. Geometría pura, sin suponer cortes alineados a los ejes: el
 * contacto con área exige triángulos casi paralelos y enfrentados (normales opuestas) a menos de `gapMm` uno del otro;
 * el área es la de la intersección de cada par proyectado al plano del primero (recorte de polígonos convexos,
 * Sutherland–Hodgman). Hay área si su ancho medio (área ÷ diagonal de la zona de contacto) supera `minWidthMm`. Los
 * pares candidatos salen de la fase ancha de cada BVH, acotada a la zona donde las cajas se cruzan.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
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

const ccw = (t: P2[]): P2[] => (area2(t) < 0 ? [t[0], t[2], t[1]] : t);

/**
 * Si A y B se tocan (a menos de `gapMm`) por una zona con área: ancho medio mayor que `minWidthMm`. false si solo se
 * tocan en aristas o puntos.
 */
export function contactHasArea(a: PreparedBody, b: PreparedBody, gapMm: number, minWidthMm: number): boolean {
  const eps = Math.max(gapMm, 1e-4);
  const zone = a.box.clone().intersect(b.box).expandByScalar(eps);
  if (zone.isEmpty()) return false;
  const zoneDiag = zone.getSize(new THREE.Vector3()).length();

  const nA = new THREE.Vector3(), nB = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3();
  const triBox = new THREE.Box3();
  const contact = new THREE.Box3();
  const tmp = new THREE.Vector3();
  let area = 0;
  let visited = 0;
  let overBudget = false;
  let enough = false;
  // Copia propia del triángulo de A: la búsqueda anidada en B puede reutilizar los triángulos del recorrido.
  const triA = new ExtendedTriangle();

  const pairArea = (ta: ExtendedTriangle, tb: ExtendedTriangle): void => {
    tb.getNormal(nB);
    if (nA.dot(nB) > -OPPOSED_COS) return;
    for (const p of [tb.a, tb.b, tb.c]) if (Math.abs(tmp.subVectors(p, ta.a).dot(nA)) > eps) return;
    const to2 = (p: THREE.Vector3): P2 => {
      tmp.subVectors(p, ta.a);
      return [tmp.dot(u), tmp.dot(v)];
    };
    const poly = clipConvex(ccw([to2(tb.a), to2(tb.b), to2(tb.c)]), ccw([to2(ta.a), to2(ta.b), to2(ta.c)]));
    if (poly.length < 3) return;
    const s = Math.abs(area2(poly));
    if (!(s > 0)) return;
    area += s;
    for (const [x, y] of poly) contact.expandByPoint(tmp.copy(ta.a).addScaledVector(u, x).addScaledVector(v, y));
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
          return false;
        },
      });
      // Ya hay más área que la que cabe con el ancho mínimo en toda la zona: no hace falta seguir.
      enough = area > minWidthMm * zoneDiag;
      return enough;
    },
  });
  if (overBudget || enough) return true;
  if (contact.isEmpty()) return false;
  return area > minWidthMm * Math.max(contact.getSize(tmp).length(), 1e-6);
}
