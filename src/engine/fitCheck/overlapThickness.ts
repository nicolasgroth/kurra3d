/**
 * @file src/engine/fitCheck/overlapThickness.ts
 * @description Espesor real de un solape de "Comprobar encaje": qué tan hondo se mete una pieza en la otra, medido
 * desde la superficie. Es la mayor distancia entre un punto de la superficie de la intersección y la superficie de la
 * pieza de la que ese punto no viene (cada punto del borde de A ∩ B está sobre A o sobre B; su distancia a la otra es
 * cuánto se metió). Así una lámina inclinada o curva mide su espesor y no el de su caja.
 *
 * Método: se muestrean los vértices y los centros de los triángulos de la intersección contra el BVH de cada pieza
 * (`closestPointToPoint` de three-mesh-bvh, con corte temprano: una muestra que no puede superar el piso se descarta
 * apenas encuentra un triángulo más cerca). Una pasada gruesa con piso en la mitad del mejor valor elige, con su valor
 * real, los triángulos más hondos; la pasada completa solo mide entera la muestra que supera al mejor. Como el máximo
 * suele quedar en el interior de una cara (los vértices de la zona tocan las dos superficies), los triángulos más
 * hondos se afinan con una búsqueda por patrón en coordenadas baricéntricas. Una intersección muy grande se muestrea
 * con paso (`MAX_SAMPLED_TRIANGLES`) para acotar el tiempo. La dirección para sacar A sale de la normal media de las
 * caras de cada pieza metidas en la otra (no del punto más hondo, que en un empate apunta a cualquier lado).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import type { MeshBVH } from 'three-mesh-bvh';

/**
 * Espesor mínimo de un solape para contarlo como choque (mm). Uno más delgado es contacto: astillas numéricas de caras
 * coplanares o cáscaras que ya se tocan en el modelo. No es una opción del usuario.
 */
export const FIT_MIN_OVERLAP_MM = 0.01;

/** Triángulos de la intersección que se muestrean como máximo (más, y se toman con paso). */
export const MAX_SAMPLED_TRIANGLES = 3000;
/** Triángulos de la pasada gruesa (con piso en la mitad del mejor valor). */
const COARSE_TRIANGLES = 256;
/** Triángulos más hondos que se afinan. */
const REFINE_TRIANGLES = 6;
/** Medias del paso de la búsqueda por patrón (paso inicial ¼ del triángulo). */
const REFINE_HALVINGS = 12;
/** Tope de movimientos por paso de la búsqueda por patrón. */
const REFINE_MOVES = 32;
/** Distancia (mm) bajo la que un punto se considera sobre una superficie (ruido de float32 de las mallas). */
const ON_SURFACE_MM = 1e-3;
/** La normal media cuenta si su largo supera esta fracción del área de las caras que la forman. */
const PUSH_MIN_FRACTION = 0.05;

/** Superficie cerrada de una parte de la intersección (como la entrega Manifold `getMesh`). */
export interface OverlapSurface {
  vertProperties: ArrayLike<number>;
  numProp: number;
  triVerts: ArrayLike<number>;
}

export interface OverlapDepth {
  /** Espesor real del solape (mm). */
  thicknessMm: number;
  /**
   * Hacia dónde mover A para salir del solape (unitario, ejes internos): normal media de las caras de B metidas en A
   * menos la de las caras de A metidas en B, ponderada por área. `null` si se anulan (una pieza rodeada por la otra).
   */
  pushA: THREE.Vector3 | null;
}

type Bary = [number, number, number];

/**
 * Penetración en un punto: distancia a la superficie de la pieza de la que el punto no viene. Con `aOffset`, A está
 * corrido esa cantidad respecto de su BVH (pruebas de «separa»): el punto se lleva al marco del BVH antes de medir.
 */
class DepthProbe {
  private readonly hit = { point: new THREE.Vector3(), distance: Infinity, faceIndex: -1 };
  private readonly inA = new THREE.Vector3();
  constructor(private readonly a: MeshBVH, private readonly b: MeshBVH, private readonly aOffset?: THREE.Vector3) {}

  private pointInA(p: THREE.Vector3): THREE.Vector3 {
    return this.aOffset ? this.inA.subVectors(p, this.aOffset) : p;
  }

  /** Penetración exacta en `p` si supera `floor`; si no, −1 (corte temprano: no se sabe cuánto es, solo que ≤ piso). */
  depth(p: THREE.Vector3, floor: number): number {
    return Math.max(this.side(this.a, this.pointInA(p), floor), this.side(this.b, p, floor));
  }

  private side(bvh: MeshBVH, p: THREE.Vector3, floor: number): number {
    // Con piso, la búsqueda para en el primer triángulo más cerca que él: esa distancia ya no es la mínima.
    const d = bvh.closestPointToPoint(p, this.hit, floor)?.distance ?? 0;
    return d >= floor ? d : -1;
  }

  /** Si `p` está sobre la superficie de A y sobre la de B (consulta acotada: barata). */
  sides(p: THREE.Vector3): { onA: boolean; onB: boolean } {
    return { onA: this.near(this.a, this.pointInA(p)), onB: this.near(this.b, p) };
  }

  private near(bvh: MeshBVH, p: THREE.Vector3): boolean {
    // El tope solo poda cajas: el triángulo hallado puede quedar más lejos, de ahí la comparación.
    const hit = bvh.closestPointToPoint(p, this.hit, ON_SURFACE_MM, ON_SURFACE_MM);
    return hit !== null && hit.distance <= ON_SURFACE_MM;
  }
}

/** Los `REFINE_TRIANGLES` triángulos más hondos (valor real y punto de partida). */
class TopTriangles {
  readonly items: Array<{ value: number; tri: number; bary: Bary }> = [];
  offer(value: number, tri: number, bary: Bary): void {
    const found = this.items.find((it) => it.tri === tri);
    if (found) {
      if (value > found.value) Object.assign(found, { value, bary });
      return;
    }
    if (this.items.length < REFINE_TRIANGLES) {
      this.items.push({ value, tri, bary });
      return;
    }
    let low = 0;
    for (let i = 1; i < this.items.length; i++) if (this.items[i].value < this.items[low].value) low = i;
    if (value > this.items[low].value) this.items[low] = { value, tri, bary };
  }
}

const THIRD: Bary = [1 / 3, 1 / 3, 1 / 3];
const CORNERS: readonly Bary[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const STEPS: readonly Bary[] = [[1, -1, 0], [-1, 1, 0], [1, 0, -1], [-1, 0, 1], [0, 1, -1], [0, -1, 1]];

/**
 * Espesor real de una parte cerrada de la intersección A ∩ B. `a` y `b` son los BVH de las superficies con las que
 * se calculó la intersección (las mismas copias simplificadas, si se usaron). `aOffset`: cuánto se corrió A respecto
 * de su BVH (sin él, A está donde su BVH).
 */
export function overlapThickness(surface: OverlapSurface, a: MeshBVH, b: MeshBVH, aOffset?: THREE.Vector3): OverlapDepth {
  const { vertProperties: vp, numProp, triVerts } = surface;
  const triCount = Math.floor(triVerts.length / 3);
  if (triCount === 0) return { thicknessMm: 0, pushA: null };
  const probe = new DepthProbe(a, b, aOffset);
  const top = new TopTriangles();
  const pa = new THREE.Vector3(), pb = new THREE.Vector3(), pc = new THREE.Vector3(), p = new THREE.Vector3();
  const corner = (v: number, out: THREE.Vector3) => out.set(vp[v * numProp], vp[v * numProp + 1], vp[v * numProp + 2]);
  const at = (t: number, w: readonly number[], out: THREE.Vector3) => {
    corner(triVerts[3 * t], pa);
    corner(triVerts[3 * t + 1], pb);
    corner(triVerts[3 * t + 2], pc);
    return out.set(0, 0, 0).addScaledVector(pa, w[0]).addScaledVector(pb, w[1]).addScaledVector(pc, w[2]);
  };

  let best = 0;
  const sample = (t: number, w: Bary, floor: number) => {
    const d = probe.depth(at(t, w, p), floor);
    if (d < 0) return;
    best = Math.max(best, d);
    top.offer(d, t, w);
  };

  // Pasada gruesa: piso en la mitad del mejor valor, para elegir con su valor real los triángulos a afinar.
  const stride = Math.max(1, Math.ceil(triCount / MAX_SAMPLED_TRIANGLES));
  const coarse = Math.max(stride, Math.ceil(triCount / COARSE_TRIANGLES));
  for (let t = 0; t < triCount; t += coarse) sample(t, THIRD, 0.5 * best);

  // Pasada completa: solo se mide entera la muestra que supera al mejor. De paso, la normal media para empujar A.
  const seen = new Uint8Array(Math.floor(vp.length / numProp));
  const push = new THREE.Vector3(), areaN = new THREE.Vector3(), edge = new THREE.Vector3();
  let pushArea = 0;
  for (let t = 0; t < triCount; t += stride) {
    if (t % coarse !== 0) sample(t, THIRD, best);
    for (let k = 0; k < 3; k++) {
      const v = triVerts[3 * t + k];
      if (seen[v]) continue;
      seen[v] = 1;
      sample(t, CORNERS[k], best);
    }
    // Normal hacia fuera de la intersección por el doble del área; las caras de las dos piezas a la vez no cuentan.
    const { onA, onB } = probe.sides(at(t, THIRD, p));
    if (onA === onB) continue;
    areaN.subVectors(pb, pa).cross(edge.subVectors(pc, pa));
    push.addScaledVector(areaN, onB ? 1 : -1);
    pushArea += areaN.length();
  }

  // Afinado: búsqueda por patrón dentro de cada triángulo hondo (el máximo suele quedar dentro de una cara).
  const w = [0, 0, 0];
  for (const item of top.items) {
    const cur = [...item.bary];
    let value = item.value;
    let step = 0.25;
    for (let h = 0; h < REFINE_HALVINGS; h++, step /= 2) {
      let moved = true;
      for (let m = 0; moved && m < REFINE_MOVES; m++) {
        moved = false;
        for (const s of STEPS) {
          for (let k = 0; k < 3; k++) w[k] = cur[k] + step * s[k];
          if (w[0] < 0 || w[1] < 0 || w[2] < 0) continue;
          const d = probe.depth(at(item.tri, w, p), value);
          if (d > value) {
            value = d;
            for (let k = 0; k < 3; k++) cur[k] = w[k];
            moved = true;
          }
        }
      }
    }
    best = Math.max(best, value);
  }
  const pushA = pushArea > 0 && push.length() > PUSH_MIN_FRACTION * pushArea ? push.normalize() : null;
  return { thicknessMm: best, pushA };
}
