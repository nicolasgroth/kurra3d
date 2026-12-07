/**
 * @file src/engine/zones/__tests__/zoneFixtures.ts
 * @description Figuras de prueba de «Dividir por zonas», armadas con Manifold dentro de la prueba (mm, en ejes del
 * usuario con Z hacia arriba y convertidas a los ejes internos del motor, Y arriba): el muñeco del lote 1 (torso,
 * cuello, cabeza, piernas, hombros y brazos con codo), la pieza mecánica (caja con tres cilindros salientes), una
 * esfera, un toroide pegado a una caja por dos puntos, una caja con un saliente diminuto, la pieza mecánica con un
 * pellizco (dos cubos que se tocan por una arista) y el muñeco con malla gruesa
 * para las pruebas que cortan. También pasa coordenadas entre los dos sistemas de ejes para comparar con los criterios.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { initManifoldEngine, manifoldToMeshData, meshDataToManifold } from '../../manifoldKernel';
import type { MeshData, Vec3 } from '../../../types/kura';

/** Punto del usuario (X derecha, Y fondo, Z arriba) en ejes internos (X, Z, −Y). */
export const toInternal = (p: Vec3): Vec3 => [p[0], p[2], -p[1]];
/** Punto interno en ejes del usuario. */
export const toUser = (p: Vec3): Vec3 => [p[0], -p[2], p[1]];

const SEGMENTS = 48;

/** Cilindro vertical (Z del usuario) de radio `r` entre `z0` y `z1`, centrado en (x, y). */
function zCylinder(wasm: ManifoldToplevel, r: number, z0: number, z1: number, x = 0, y = 0, segments = SEGMENTS): Manifold {
  return wasm.Manifold.cylinder(z1 - z0, r, r, segments, false).translate([x, y, z0]);
}

/** Cilindro horizontal (X del usuario) de radio `r` entre `x0` y `x1`, a la altura `z`. */
function xCylinder(wasm: ManifoldToplevel, r: number, x0: number, x1: number, z: number, segments = SEGMENTS): Manifold {
  return wasm.Manifold.cylinder(x1 - x0, r, r, segments, false).rotate([0, 90, 0]).translate([x0, 0, z]);
}

/** Malla de un sólido de Manifold armado en ejes del usuario, pasada a ejes internos. */
function toMesh(solid: Manifold): MeshData {
  const mesh = manifoldToMeshData(solid);
  const p = mesh.positions;
  for (let i = 0; i < p.length; i += 3) {
    const y = p[i + 1];
    p[i + 1] = p[i + 2];
    p[i + 2] = -y;
  }
  return { positions: p, indices: mesh.indices };
}

/** Arma el sólido y lo refina a aristas de `edgeMm` como máximo (las mallas reales son densas). */
async function build(make: (wasm: ManifoldToplevel) => Manifold, edgeMm = 2): Promise<MeshData> {
  const wasm = await initManifoldEngine();
  const solid = make(wasm);
  const fine = solid.refineToLength(edgeMm);
  try {
    return toMesh(fine);
  } finally {
    solid.delete();
    fine.delete();
  }
}

/**
 * Muñeco del criterio 1: torso r 20 entre z 40 y 100; cuello r 6 entre z 98 y 112; cabeza r 14 en z 124; piernas r 8
 * en x ±10 entre z 0 y 42; hombros r 6 en z 88 de x ±18 a ±30; brazos r 6 en x ±30 entre z 30 y 92 (a 4 mm del
 * torso) con un codo de r 4,5 en z 60.
 */
export function mannequinMesh(segments = SEGMENTS, edgeMm = 2): Promise<MeshData> {
  return build((wasm) => {
    const parts: Manifold[] = [
      zCylinder(wasm, 20, 40, 100, 0, 0, segments),
      zCylinder(wasm, 6, 98, 112, 0, 0, segments),
      wasm.Manifold.sphere(14, segments).translate([0, 0, 124]),
    ];
    for (const s of [-1, 1]) {
      parts.push(zCylinder(wasm, 8, 0, 42, 10 * s, 0, segments));
      parts.push(s < 0 ? xCylinder(wasm, 6, -30, -18, 88, segments) : xCylinder(wasm, 6, 18, 30, 88, segments));
      for (const [r, z0, z1] of [[6, 30, 57], [4.5, 56, 64], [6, 63, 92]]) parts.push(zCylinder(wasm, r, z0, z1, 30 * s, 0, segments));
    }
    const out = wasm.Manifold.union(parts);
    for (const p of parts) p.delete();
    return out;
  }, edgeMm);
}

let coarse: Promise<MeshData> | null = null;
/**
 * El mismo muñeco (mismas medidas) con malla gruesa: 24 lados y aristas de 3 mm, unos 15 mil triángulos en vez de
 * 45 mil. Da las mismas 6 zonas con fronteras limpias y corta sin astillas; lo usan las pruebas de `npm test` que
 * cortan o dividen, para que la suite no cargue la máquina. Se arma una vez por archivo de prueba y cada llamada
 * recibe su copia.
 */
export async function coarseMannequinMesh(): Promise<MeshData> {
  coarse ??= mannequinMesh(24, 3);
  const mesh = await coarse;
  return { positions: mesh.positions.slice(), indices: mesh.indices.slice() };
}

/** Pieza mecánica del criterio 2: caja de 60 mm con tres cilindros salientes (arriba, a la derecha y al frente). */
export function mechanicalMesh(): Promise<MeshData> {
  return build((wasm) => {
    const parts: Manifold[] = [
      wasm.Manifold.cube([60, 60, 60], true),
      zCylinder(wasm, 10, 29, 55),
      xCylinder(wasm, 8, 29, 50, 0),
      wasm.Manifold.cylinder(21, 8, 8, SEGMENTS, false).rotate([90, 0, 0]).translate([0, -29, 0]),
    ];
    const out = wasm.Manifold.union(parts);
    for (const p of parts) p.delete();
    return out;
  });
}

/**
 * La pieza mecánica con dos cubos de 10 mm que se tocan por una arista pegados a la cara de abajo (cubo A en
 * [-10,-10,-40] y B en [0,0,-40], ejes del usuario), unidos con Manifold: un pellizco dentro de la zona de la caja
 * (cerrada por índice, una arista no-manifold al soldar). Con ramas 0,1 da 4 zonas y la pieza `z2` sale pellizcada.
 */
export async function pinchedMechanicalMesh(): Promise<MeshData> {
  const wasm = await initManifoldEngine();
  const a = wasm.Manifold.cube([10, 10, 10]).translate([-10, -10, -40]);
  const b = wasm.Manifold.cube([10, 10, 10]).translate([0, 0, -40]);
  const cubes = a.add(b);
  const c = manifoldToMeshData(cubes);
  a.delete();
  b.delete();
  cubes.delete();
  for (let i = 0; i < c.positions.length; i += 3) {
    const [x, y, z] = toInternal([c.positions[i], c.positions[i + 1], c.positions[i + 2]]);
    c.positions[i] = x;
    c.positions[i + 1] = y;
    c.positions[i + 2] = z;
  }
  const box = meshDataToManifold(wasm, await mechanicalMesh());
  const extra = meshDataToManifold(wasm, c);
  const all = box.add(extra);
  try {
    return manifoldToMeshData(all);
  } finally {
    box.delete();
    extra.delete();
    all.delete();
  }
}

/** Esfera de radio `r` centrada en el origen. */
export function sphereMesh(r = 30): Promise<MeshData> {
  return build((wasm) => wasm.Manifold.sphere(r, 96));
}

/**
 * Caja de 80 × 40 × 20 con un toroide (radio 22, tubo 4) de eje Y del usuario centrado en la cara de arriba: la mitad
 * de abajo queda dentro de la caja y la de arriba forma un asa pegada a la caja por dos puntos.
 */
export function handleOnBoxMesh(edgeMm = 2): Promise<MeshData> {
  return build((wasm) => {
    const box = wasm.Manifold.cube([80, 40, 20], true).translate([0, 0, 10]);
    const ring = torus(wasm, 22, 4);
    const handle = ring.rotate([90, 0, 0]).translate([0, 0, 20]);
    const out = box.add(handle);
    box.delete();
    ring.delete();
    handle.delete();
    return out;
  }, edgeMm);
}

/** Toroide por revolución de un círculo (Manifold no trae uno hecho). */
function torus(wasm: ManifoldToplevel, major: number, minor: number): Manifold {
  const circle: Array<[number, number]> = [];
  for (let i = 0; i < 24; i++) {
    const a = (2 * Math.PI * i) / 24;
    circle.push([major + minor * Math.cos(a), minor * Math.sin(a)]);
  }
  return wasm.Manifold.revolve([circle], 96);
}

/** Caja de 40 mm con un saliente diminuto (cubito de 1,5 mm) en una cara. */
export function boxWithNubMesh(): Promise<MeshData> {
  return build((wasm) => {
    const box = wasm.Manifold.cube([40, 40, 40], true);
    const nub = wasm.Manifold.cube([1.5, 1.5, 1.5], true).translate([0, 0, 20.5]);
    const out = box.add(nub);
    box.delete();
    nub.delete();
    return out;
  });
}

/**
 * Bloque con una rama, en aristas de 3 mm: caja de 40 × 40 × 24 con un cilindro r 7 de 36 mm de alto sobre su cara de
 * arriba. Detección rápida (pruebas del plan sin cortar); la caja se reparte en zonas que forman un ciclo.
 */
export function branchOnBlockMesh(): Promise<MeshData> {
  return build((wasm) => {
    const box = wasm.Manifold.cube([40, 40, 24], true);
    const arm = wasm.Manifold.cylinder(36, 7, 7, 32, false).translate([0, 0, 11]);
    const out = box.add(arm);
    box.delete();
    arm.delete();
    return out;
  }, 3);
}

/**
 * Base con relieve, suelta: placa de 60 × 60 × 5 con tres pernos (r 4, 14 mm de alto) sobre su cara de arriba,
 * centrada en `x` (ejes del usuario). Sola, «Ramas» la reparte en varias zonas.
 */
export function reliefBaseMesh(x = 110): Promise<MeshData> {
  return build((wasm) => {
    const parts: Manifold[] = [wasm.Manifold.cube([60, 60, 5], true).translate([x, 0, 2.5])];
    for (const [dx, dy] of [[-18, -18], [18, -18], [0, 18]]) parts.push(zCylinder(wasm, 4, 4, 18, x + dx, dy, 24));
    const out = wasm.Manifold.union(parts);
    for (const p of parts) p.delete();
    return out;
  }, 3);
}

/**
 * Cuerpo delgado, suelto: varilla en T de r 2 (palo de 90 mm de alto y travesaño de 50 mm arriba), centrada en `x`
 * (ejes del usuario). Sola, «Ramas» la reparte en varias zonas.
 */
export function thinBodyMesh(x = -90): Promise<MeshData> {
  return build((wasm) => {
    const parts: Manifold[] = [zCylinder(wasm, 2, 0, 90, x, 0, 16), xCylinder(wasm, 2, x - 25, x + 25, 88, 16)];
    const out = wasm.Manifold.union(parts);
    for (const p of parts) p.delete();
    return out;
  }, 2);
}

/** Una sola malla con los cuerpos de `meshes` (sueltos: no comparten vértices). */
export function concatMeshes(...meshes: MeshData[]): MeshData {
  const positions = new Float32Array(meshes.reduce((s, m) => s + m.positions.length, 0));
  const indices = new Uint32Array(meshes.reduce((s, m) => s + m.indices.length, 0));
  let p = 0;
  let i = 0;
  for (const m of meshes) {
    const base = p / 3;
    positions.set(m.positions, p);
    for (let k = 0; k < m.indices.length; k++) indices[i + k] = m.indices[k] + base;
    p += m.positions.length;
    i += m.indices.length;
  }
  return { positions, indices };
}

/** Mínimo y máximo de Z del usuario de los vértices de la lista. */
export function userZRange(mesh: MeshData, vertices: Iterable<number>): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of vertices) {
    const z = mesh.positions[3 * v + 1];
    if (z < lo) lo = z;
    if (z > hi) hi = z;
  }
  return [lo, hi];
}
