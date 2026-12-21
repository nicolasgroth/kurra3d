/**
 * @file src/engine/__tests__/objZUp.test.ts
 * @description OBJ con Z arriba: la exportación usa la misma conversión que el STL (posiciones y
 * normales), la caja de un OBJ y de un STL de la misma escena coinciden, un OBJ de Kurra vuelve a la
 * misma posición con sus colores, y los OBJ con cabecera `Y-up` o sin cabecera se leen como antes.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeAll, describe, expect, it } from 'vitest';
import type { MeshData, SceneObject, Vec3 } from '../../types/kura';
import { BRAND } from '../../brand';
import { createPrimitiveMesh, initManifoldEngine } from '../index';
import { exportMeshToOBJ, exportSceneToBinarySTL, exportSceneToOBJ, readOBJ, readOBJBuffer } from '../ioFormats';
import { applyTransformToMesh } from '../primitives';

type Box = [number, number, number, number, number, number];

function sceneObject(name: string, mesh: MeshData, color: string, position: Vec3, rotation: Vec3 = [0, 0, 0]): SceneObject {
  return {
    id: name, name, source: 'primitive', position, rotation, scale: [1, 1, 1], color,
    role: 'solid', visible: true, locked: false, mesh,
    stats: { triangles: mesh.indices.length / 3, vertices: mesh.positions.length / 3, volumeMm3: 0, surfaceAreaMm2: 0, dimensionsMm: [0, 0, 0], isManifold: true },
  } as SceneObject;
}

function boxOf(points: number[]): Box {
  const b: Box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < points.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      b[k] = Math.min(b[k], points[i + k]);
      b[k + 3] = Math.max(b[k + 3], points[i + k]);
    }
  }
  return b;
}

/** Vértices `v x y z` crudos del texto OBJ. */
const objVertices = (text: string) =>
  text.split('\n').filter((l) => l.startsWith('v ')).flatMap((l) => l.slice(2).trim().split(/\s+/).slice(0, 3).map(Number));
/** Normales `vn x y z` crudas del texto OBJ. */
const objNormals = (text: string) =>
  text.split('\n').filter((l) => l.startsWith('vn ')).map((l) => l.slice(3).trim().split(/\s+/).map(Number));

/** Vértices crudos de un STL binario (sin la conversión de lectura). */
function stlVertices(bytes: Uint8Array): number[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tris = view.getUint32(80, true);
  const out: number[] = [];
  for (let t = 0; t < tris; t++) {
    const base = 84 + t * 50 + 12;
    for (let k = 0; k < 9; k++) out.push(view.getFloat32(base + k * 4, true));
  }
  return out;
}

/** Volumen con signo (positivo si las caras miran hacia afuera). */
function signedVolume(mesh: MeshData): number {
  const p = mesh.positions;
  const ix = mesh.indices;
  let v = 0;
  for (let t = 0; t < ix.length; t += 3) {
    const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
    v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1])
      - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c])
      + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
  }
  return v / 6;
}

const expectBoxClose = (a: Box, b: Box, digits = 3) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], digits));

let scene: SceneObject[];
let cube: MeshData;

beforeAll(async () => {
  await initManifoldEngine();
  cube = await createPrimitiveMesh('box', { width: 20, height: 10, depth: 6 });
  const painted: MeshData = { ...cube, faceColors: Array.from({ length: cube.indices.length / 3 }, (_, t) => (t < 4 ? '#ff0000' : '#00ff00')) };
  const cyl = await createPrimitiveMesh('cylinder', { radius: 4, height: 12, segments: 24 });
  scene = [
    sceneObject('Caja', painted, '#0000ff', [20, 5, -10], [0, 0.4, 0]),
    sceneObject('Cilindro', cyl, '#ffaa00', [-15, 0, 8]),
  ];
});

describe('OBJ con Z arriba', () => {
  it('la cabecera dice Z-up, con y sin marca', () => {
    expect(exportSceneToOBJ(scene, 'x').obj.split('\n')[0]).toBe('# Wavefront OBJ Export (Units: mm, Z-up)');
    expect(exportMeshToOBJ(cube, 'c', BRAND).split('\n')[0]).toBe(`# ${BRAND.name} by ${BRAND.author} — Wavefront OBJ Export (Units: mm, Z-up)`);
  });

  it('la caja del OBJ y la del STL de la misma escena coinciden (vértices crudos)', () => {
    const objBox = boxOf(objVertices(exportSceneToOBJ(scene, 'x').obj));
    const stlBox = boxOf(stlVertices(exportSceneToBinarySTL(scene)));
    expectBoxClose(objBox, stlBox);
    // La altura de escena (Y) pasa a Z, y la profundidad (Z) pasa a −Y.
    const worldBox = boxOf(scene.flatMap((o) => Array.from(applyTransformToMesh(o.mesh, o.position, o.rotation, o.scale).positions)));
    expect(objBox[2]).toBeCloseTo(worldBox[1], 3);
    expect(objBox[5]).toBeCloseTo(worldBox[4], 3);
    expect(objBox[1]).toBeCloseTo(-worldBox[5], 3);
    expect(objBox[4]).toBeCloseTo(-worldBox[2], 3);
  });

  it('exportMeshToOBJ convierte posiciones y normales (x, y, z) → (x, −z, y)', () => {
    const text = exportMeshToOBJ(cube, 'c');
    const v = objVertices(text);
    for (let i = 0; i < cube.positions.length; i += 3) {
      expect(v[i]).toBeCloseTo(cube.positions[i], 4);
      expect(v[i + 1]).toBeCloseTo(-cube.positions[i + 2], 4);
      expect(v[i + 2]).toBeCloseTo(cube.positions[i + 1], 4);
    }
    const n = objNormals(text);
    expect(n.length).toBe(cube.positions.length / 3);
    const src = cube.normals!;
    n.forEach(([x, y, z], k) => {
      expect(x).toBeCloseTo(src[k * 3], 4);
      expect(y).toBeCloseTo(-src[k * 3 + 2], 4);
      expect(z).toBeCloseTo(src[k * 3 + 1], 4);
    });
  });

  it('ida y vuelta de un OBJ de Kurra: misma caja de mundo, colores y triángulos', () => {
    const { obj, mtl } = exportSceneToOBJ(scene, 'escena', BRAND);
    const model = readOBJ(obj, 'escena.obj', { mtlText: mtl });
    expect(model.parts.length).toBe(2);
    scene.forEach((o, i) => {
      const world = applyTransformToMesh(o.mesh, o.position, o.rotation, o.scale);
      const part = model.parts[i];
      expectBoxClose(boxOf(Array.from(part.mesh.positions)), boxOf(Array.from(world.positions)));
      expect(part.mesh.indices.length).toBe(world.indices.length);
      expect(signedVolume(part.mesh)).toBeCloseTo(signedVolume(world), 2);
    });
    expect(new Set(model.parts[0].mesh.faceColors)).toEqual(new Set(['#ff0000', '#00ff00']));
    expect(model.parts[1].color).toBe('#ffaa00');
    expect(model.parts.every((p) => p.openEdges === 0)).toBe(true);
  });

  it('colores por vértice también vuelven en Z-up', () => {
    const text = [
      '# Wavefront OBJ Export (Units: mm, Z-up)',
      'v 0 0 0 1 0 0', 'v 10 0 0 1 0 0', 'v 0 10 0 1 0 0', 'v 0 0 10 1 0 0',
      'f 1 3 2', 'f 1 2 4', 'f 1 4 3', 'f 2 3 4',
    ].join('\n');
    const part = readOBJ(text).parts[0];
    expect(part.color).toBe('#ff0000');
    expectBoxClose(boxOf(Array.from(part.mesh.positions)), [0, 0, -10, 10, 10, 0]);
    // La rotación conserva la orientación: el tetraedro sigue con volumen positivo (normales afuera).
    expect(signedVolume(part.mesh)).toBeGreaterThan(0);
  });

  it('OBJ con cabecera Y-up o sin cabecera: posiciones crudas como antes', () => {
    const body = ['v 1 2 3', 'v 4 2 3', 'v 1 5 3', 'v 1 2 7', 'f 1 3 2', 'f 1 2 4', 'f 1 4 3', 'f 2 3 4'];
    const expected: Box = [1, 2, 3, 4, 5, 7];
    for (const header of [[], ['# Wavefront OBJ Export (Units: mm, Y-up)'], [`# ${BRAND.name} — Wavefront OBJ Export (Units: mm, Y-up)`], ['# Blender 4.2']]) {
      const part = readOBJ([...header, ...body].join('\n')).parts[0];
      expect(boxOf(Array.from(part.mesh.positions))).toEqual(expected);
    }
    const late = readOBJ(['# otro programa', '# Wavefront OBJ Export (Units: mm, Z-up)', ...body].join('\n')).parts[0];
    expect(boxOf(Array.from(late.mesh.positions))).toEqual(expected);
  });

  it('con BOM y CRLF la cabecera Z-up se reconoce igual (texto y buffer)', () => {
    const { obj, mtl } = exportSceneToOBJ(scene, 'escena', BRAND);
    const plain = readOBJ(obj, 'escena.obj', { mtlText: mtl });
    const crlf = '\uFEFF' + obj.replace(/\n/g, '\r\n');
    const fromText = readOBJ(crlf, 'escena.obj', { mtlText: mtl });
    const bytes = new TextEncoder().encode(crlf);
    const fromBuffer = readOBJBuffer(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, 'escena.obj', { mtlText: mtl });
    for (const model of [fromText, fromBuffer]) {
      expect(model.parts.length).toBe(plain.parts.length);
      model.parts.forEach((p, i) => {
        expectBoxClose(boxOf(Array.from(p.mesh.positions)), boxOf(Array.from(plain.parts[i].mesh.positions)));
        expect(p.mesh.faceColors).toEqual(plain.parts[i].mesh.faceColors);
      });
    }
    // Y-up con BOM y CRLF: sigue crudo como antes
    const yUp = '\uFEFF' + ['# Wavefront OBJ Export (Units: mm, Y-up)', 'v 1 2 3', 'v 4 2 3', 'v 1 5 3', 'v 1 2 7', 'f 1 3 2', 'f 1 2 4', 'f 1 4 3', 'f 2 3 4'].join('\r\n');
    expect(boxOf(Array.from(readOBJ(yUp).parts[0].mesh.positions))).toEqual([1, 2, 3, 4, 5, 7]);
  });
});
