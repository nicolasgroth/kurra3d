/**
 * @file src/core/scene/subtractContact.ts
 * @description ¿Un negativo le quita volumen a un sólido? Respuesta para decirlo antes de restar, sin hacer la resta.
 * Primero descarta por cajas; a los pares que se cruzan les busca, con un BVH por malla (three-mesh-bvh, MIT), una
 * arista de una pieza que atraviese una cara de la otra, o una parte de una metida dentro de la otra. Solo afirma lo que
 * demuestra: si las superficies apenas se apoyan (un tapón del diámetro exacto del hueco), la malla está abierta o es
 * muy densa, responde «maybe» y decide la resta. Se recuerda por malla y posición relativa: mover las dos piezas juntas
 * o repintar no recalcula.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import { MeshBVH, type ExtendedTriangle } from 'three-mesh-bvh';
import type { MeshData, SceneObject } from '../../types/kura';
import { placementMatrix } from './meshBox';
import { boxesOverlap } from './overlap';

/** `cuts`: la resta quita volumen. `none`: no quita nada. `maybe`: se sabrá al aplicar. */
export type SubtractContact = 'cuts' | 'none' | 'maybe';

type Placed = Pick<SceneObject, 'mesh' | 'position' | 'rotation' | 'scale'> & { stats?: Pick<SceneObject['stats'], 'isManifold'> };

/** Triángulos por malla hasta los que se comprueba en el hilo principal (el BVH se arma una vez por malla). */
export const CONTACT_MAX_TRIANGLES = 50_000;
/** Pares de triángulos revisados como máximo por comprobación (dos superficies casi pegadas los agotan). */
const MAX_PAIRS = 20_000;
/** Cuerpos sueltos por malla que se prueban uno a uno; con más, no se afirma nada. */
const MAX_BODIES = 64;
/** Caras de cada pieza que se prueban cuando las superficies se apoyan o no se alcanzó a revisarlas. */
const WITNESS_FACES = 64;
/** Tolerancias relativas a la diagonal de la malla: bajo `TOUCH` dos superficies están apoyadas. */
const TOUCH = 1e-5;
const INSET = 1e-4;

interface Prepared {
  indices: MeshData['indices'];
  bvh: MeshBVH;
  diagonal: number;
  /** Un vértice de cada cuerpo suelto (`null`: demasiados). */
  seeds: number[] | null;
}

const preparedCache = new WeakMap<Float32Array, Prepared>();

/** Primer vértice de cada componente conexa de la malla. */
function bodySeeds(mesh: MeshData): number[] | null {
  const parent = new Int32Array(mesh.positions.length / 3).fill(-1);
  const find = (v: number) => {
    let root = v;
    while (parent[root] !== root) root = parent[root];
    while (parent[v] !== root) [v, parent[v]] = [parent[v], root];
    return root;
  };
  const { indices } = mesh;
  for (let i = 0; i < indices.length; i++) if (parent[indices[i]] < 0) parent[indices[i]] = indices[i];
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const a = find(indices[t]);
    parent[find(indices[t + 1])] = a;
    parent[find(indices[t + 2])] = a;
  }
  const seeds: number[] = [];
  for (let v = 0; v < parent.length; v++) {
    if (parent[v] !== v) continue;
    if (seeds.length === MAX_BODIES) return null;
    seeds.push(v);
  }
  return seeds;
}

function prepare(mesh: MeshData): Prepared {
  const cached = preparedCache.get(mesh.positions);
  if (cached && cached.indices === mesh.indices) return cached;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
  // Copia del índice: el BVH reordena el suyo.
  geometry.setIndex(new THREE.BufferAttribute(Uint32Array.from(mesh.indices), 1));
  const bvh = new MeshBVH(geometry);
  const diagonal = bvh.getBoundingBox(new THREE.Box3()).getSize(new THREE.Vector3()).length();
  const prepared = { indices: mesh.indices, bvh, diagonal, seeds: bodySeeds(mesh) };
  preparedCache.set(mesh.positions, prepared);
  return prepared;
}

const ray = new THREE.Ray();
/** Dirección poco alineada con ejes y caras típicas. */
const DIRECTION = new THREE.Vector3(0.4713, 0.6197, 0.6275).normalize();

/**
 * Punto dentro de la malla cerrada: por paridad de cortes o porque salen más caras de las que entran. La paridad sola
 * falla donde se enciman dos cuerpos de una pieza combinada (dos salidas); la cuenta con signo, con caras al revés. Una
 * arista compartida cuenta una vez.
 */
function inside(body: Prepared, point: THREE.Vector3): boolean {
  ray.origin.copy(point);
  ray.direction.copy(DIRECTION);
  const hits = body.bvh.raycast(ray, THREE.DoubleSide)
    .map((h) => ({ distance: h.distance, sign: Math.sign(h.face!.normal.dot(DIRECTION)) }))
    .sort((a, b) => a.distance - b.distance);
  const same = body.diagonal * 1e-6;
  let crossings = 0;
  let winding = 0;
  let last = -Infinity;
  let signs: number[] = [];
  for (const { distance, sign } of hits) {
    if (distance - last > same) {
      crossings += 1;
      signs = [];
    }
    if (!signs.includes(sign)) {
      signs.push(sign);
      winding += sign;
    }
    last = distance;
  }
  return crossings % 2 === 1 || winding !== 0;
}

const n = new THREE.Vector3(), x = new THREE.Vector3(), bary = new THREE.Vector3();

/** Una arista de `t` atraviesa el interior de `face`, con sus extremos claramente a cada lado. */
function pierces(t: ExtendedTriangle, face: ExtendedTriangle, eps: number): boolean {
  face.getNormal(n);
  if (n.lengthSq() < 0.5) return false;
  const corners = [t.a, t.b, t.c];
  const d = corners.map((p) => x.subVectors(p, face.a).dot(n));
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3;
    if (!((d[i] > eps && d[j] < -eps) || (d[i] < -eps && d[j] > eps))) continue;
    x.lerpVectors(corners[i], corners[j], d[i] / (d[i] - d[j]));
    if (face.getBarycoord(x, bary) && Math.min(bary.x, bary.y, bary.z) > 1e-6) return true;
  }
  return false;
}

/** Un punto apenas por dentro de una cara de `from` que también está dentro de `into`: hay volumen común. */
function hasWitness(from: Prepared, into: Prepared, toInto: THREE.Matrix4): boolean {
  const { position } = from.bvh.geometry.attributes;
  const index = from.bvh.geometry.index!;
  const faces = index.count / 3;
  const step = Math.max(1, Math.floor(faces / WITNESS_FACES));
  const tri = new THREE.Triangle();
  const p = new THREE.Vector3();
  for (let f = 0; f < faces; f += step) {
    tri.setFromAttributeAndIndices(position, index.getX(3 * f), index.getX(3 * f + 1), index.getX(3 * f + 2));
    tri.getNormal(n);
    // Hacia adentro; si no, hacia el otro lado (una malla importada puede traer las caras al revés).
    for (const side of [-1, 1]) {
      tri.getMidpoint(p).addScaledVector(n, side * INSET * from.diagonal);
      if (inside(from, p) && inside(into, p.applyMatrix4(toInto))) return true;
    }
  }
  return false;
}

/** Algún cuerpo suelto de `from` empieza dentro de `into` (sin superficies que se crucen, está dentro completo). */
function startsInside(from: Prepared, into: Prepared, toInto: THREE.Matrix4): boolean {
  const { position } = from.bvh.geometry.attributes;
  return from.seeds!.some((v) => inside(into, new THREE.Vector3().fromBufferAttribute(position, v).applyMatrix4(toInto)));
}

function exactContact(a: Prepared, b: Prepared, closed: boolean, holeToSolid: THREE.Matrix4): SubtractContact {
  const eps = TOUCH * a.diagonal;
  let cuts = false;
  let touches = false;
  let pairs = 0;
  // Las funciones de three-mesh-bvh entregan los dos triángulos ya en el marco del sólido.
  a.bvh.bvhcast(b.bvh, holeToSolid, {
    intersectsTriangles: (ta, tb) => {
      pairs += 1;
      cuts = pierces(tb, ta, eps) || pierces(ta, tb, eps);
      if (!cuts && !touches) touches = ta.intersectsTriangle(tb);
      return cuts || pairs > MAX_PAIRS;
    },
  });
  if (cuts) return 'cuts';
  // De aquí en adelante se pregunta qué queda dentro de qué: exige mallas cerradas.
  if (!closed) return 'maybe';
  const solidToHole = holeToSolid.clone().invert();
  if (touches || pairs > MAX_PAIRS) return hasWitness(b, a, holeToSolid) || hasWitness(a, b, solidToHole) ? 'cuts' : 'maybe';
  if (!a.seeds || !b.seeds) return 'maybe';
  return startsInside(b, a, holeToSolid) || startsInside(a, b, solidToHole) ? 'cuts' : 'none';
}

/** Respuestas por par de mallas y posición relativa (varias por par: los duplicados comparten malla, y un arrastre deja las suyas). */
const answers = new WeakMap<Prepared, WeakMap<Prepared, Map<string, SubtractContact>>>();
const MAX_ANSWERS = 512;

const trianglesOf = (o: Placed) => o.mesh.indices.length / 3;

/** Contacto real de `hole` con `solid`, los dos donde están en la escena. */
export function subtractContact(solid: Placed, hole: Placed): SubtractContact {
  if (!boxesOverlap(solid, hole)) return 'none';
  if (Math.max(trianglesOf(solid), trianglesOf(hole)) > CONTACT_MAX_TRIANGLES) return 'maybe';
  const toSolid = placementMatrix(solid.position, solid.rotation, solid.scale);
  if (Math.abs(toSolid.determinant()) < 1e-12) return 'maybe';
  const holeToSolid = toSolid.invert().multiply(placementMatrix(hole.position, hole.rotation, hole.scale));
  const a = prepare(solid.mesh);
  const b = prepare(hole.mesh);
  const closed = solid.stats?.isManifold !== false && hole.stats?.isManifold !== false;
  let byHole = answers.get(a);
  if (!byHole) answers.set(a, (byHole = new WeakMap()));
  let known = byHole.get(b);
  if (!known) byHole.set(b, (known = new Map()));
  const key = `${closed}|${holeToSolid.elements.map((e) => e.toPrecision(9)).join()}`;
  let answer = known.get(key);
  if (!answer) {
    if (known.size >= MAX_ANSWERS) known.clear();
    known.set(key, (answer = exactContact(a, b, closed, holeToSolid)));
  }
  return answer;
}
