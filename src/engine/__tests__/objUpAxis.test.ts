/**
 * @file src/engine/__tests__/objUpAxis.test.ts
 * @description Eje hacia arriba al exportar OBJ: Z (por defecto) da el archivo de siempre, byte a byte; Y escribe la
 * pieza en las coordenadas de la escena, con vértices y normales girados lo mismo, caras hacia afuera y cabecera
 * `Y-up`. Con los dos ejes la pieza vuelve al mismo lugar, y un OBJ sin nuestra cabecera queda marcado al leerlo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { MeshData, SceneObject } from '../../types/kura';
import { BRAND } from '../../brand';
import { exportSceneFiles } from '../../core/operations/engineTasks';
import { exportMeshToOBJ, exportSceneToOBJ, readOBJ } from '../ioFormats';
import { declaredObjUpAxis, OBJ_UP_AXES } from '../io/objUpAxis';
import { applyTransformToMesh } from '../primitives';

/** Tetraedro asimétrico (ningún eje mide lo mismo): lados 10 (X), 20 (Y, altura) y 30 (Z), caras hacia afuera. */
const wedge = (): MeshData => ({
  positions: new Float32Array([0, 0, 0, 10, 0, 0, 0, 20, 0, 0, 0, 30]),
  indices: new Uint32Array([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]),
  normals: new Float32Array([-1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]),
});

const sceneObject = (over: Partial<SceneObject> = {}): SceneObject => ({
  id: 'w', name: 'Cuña 1', source: 'primitive', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], color: '#ff8000',
  role: 'solid', visible: true, locked: false, mesh: wedge(),
  stats: { triangles: 4, vertices: 4, volumeMm3: 1000, surfaceAreaMm2: 0, dimensionsMm: [10, 20, 30], isManifold: true },
  ...over,
} as SceneObject);

const rows = (text: string, tag: string) =>
  text.split('\n').filter((l) => l.startsWith(`${tag} `)).map((l) => l.slice(tag.length + 1).split(' ').map(Number));

function signedVolume(points: number[][], faces: number[][]): number {
  let v = 0;
  for (const [i, j, k] of faces) {
    const [a, b, c] = [points[i], points[j], points[k]];
    v += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  }
  return v / 6;
}

const Z_FILE = [
  '# Wavefront OBJ Export (Units: mm, Z-up)', 'mtllib cuna.mtl', 'o Cuña_1',
  'v 0 0 0', 'v 10 0 0', 'v 0 0 20', 'v 0 -30 0',
  'usemtl kura_ff8000', 'f 1 3 2', 'f 1 2 4', 'f 1 4 3', 'f 2 3 4', '',
].join('\n');

describe('exportar OBJ con el eje elegido', () => {
  it('Z es el valor por defecto y da el archivo de siempre, byte a byte', () => {
    expect(exportSceneToOBJ([sceneObject()], 'cuna').obj).toBe(Z_FILE);
    expect(exportSceneToOBJ([sceneObject()], 'cuna', undefined, 'z').obj).toBe(Z_FILE);
    expect(exportMeshToOBJ(wedge(), 'c')).toBe(exportMeshToOBJ(wedge(), 'c', undefined, 'z'));
  });

  it('Y deja la altura en Y, dice Y-up en la cabecera y solo cambia los vértices', () => {
    const { obj, mtl } = exportSceneToOBJ([sceneObject()], 'cuna', undefined, 'y');
    const expected = Z_FILE.replace('Z-up', 'Y-up').replace('v 0 0 20', 'v 0 20 0').replace('v 0 -30 0', 'v 0 0 30');
    expect(obj).toBe(expected);
    expect(mtl).toBe(exportSceneToOBJ([sceneObject()], 'cuna').mtl);
    expect(exportSceneToOBJ([sceneObject()], 'cuna', BRAND, 'y').obj.split('\n')[0]).toBe(
      `# ${BRAND.name} by ${BRAND.author} — Wavefront OBJ Export (Units: mm, Y-up)`,
    );
  });

  it('entre Z e Y, vértices y normales giran lo mismo y las caras siguen hacia afuera', () => {
    const z = exportMeshToOBJ(wedge(), 'c', undefined, 'z');
    const y = exportMeshToOBJ(wedge(), 'c', undefined, 'y');
    for (const tag of ['v', 'vn']) {
      // (x, y, z) con Z arriba es (x, z, −y) con Y arriba.
      expect(rows(y, tag)).toEqual(rows(z, tag).map(([a, b, c]) => [a, c, -b + 0]));
      expect(rows(y, tag)).toHaveLength(4);
    }
    const facesOf = (text: string) => text.split('\n').filter((l) => l.startsWith('f ')).map((l) => l.slice(2).split(' ').map((v) => parseInt(v, 10) - 1));
    expect(facesOf(y)).toEqual(facesOf(z));
    expect(signedVolume(rows(y, 'v'), facesOf(y))).toBeCloseTo(1000, 6);
    expect(signedVolume(rows(z, 'v'), facesOf(z))).toBeCloseTo(1000, 6);
  });

  it.each(OBJ_UP_AXES)('ida y vuelta con %s arriba: una pieza asimétrica, girada y movida queda igual', (upAxis) => {
    const piece = sceneObject({ position: [12, 3, -7], rotation: [0.3, 0.7, -0.2], scale: [1, 1.5, 0.5] });
    const { obj, mtl } = exportSceneToOBJ([piece], 'cuna', BRAND, upAxis);
    const model = readOBJ(obj, 'cuna.obj', { mtlText: mtl });
    const world = applyTransformToMesh(piece.mesh, piece.position, piece.rotation, piece.scale);
    const back = model.parts[0].mesh;
    // Vértice a vértice en el orden de las caras: posición, tamaño y orientación a la vez.
    expect(back.indices).toHaveLength(world.indices.length);
    back.indices.forEach((v, i) => {
      for (let k = 0; k < 3; k++) expect(back.positions[v * 3 + k]).toBeCloseTo(world.positions[world.indices[i] * 3 + k], 4);
    });
    expect(model.parts[0].color).toBe('#ff8000');
    expect(model.assumedUpAxis).toBeUndefined();
  });

  it('la tarea de exportar pasa el eje al OBJ, y los demás formatos no cambian con él', async () => {
    const files = async (format: 'obj' | 'stl' | 'ply', objUpAxis?: 'z' | 'y') =>
      (await exportSceneFiles({ format, targets: [sceneObject()], baseName: 'cuna', unitSystem: 'mm', ...(objUpAxis ? { objUpAxis } : {}) })).files;
    const head = async (axis?: 'z' | 'y') => new TextDecoder().decode((await files('obj', axis))[0].data).split('\n')[0];
    expect(await head()).toMatch(/Z-up\)$/);
    expect(await head('z')).toMatch(/Z-up\)$/);
    expect(await head('y')).toMatch(/Y-up\)$/);
    for (const format of ['stl', 'ply'] as const) expect(await files(format, 'y')).toEqual(await files(format));
  });
});

describe('leer el eje de un OBJ', () => {
  const body = ['v 0 0 0', 'v 10 0 0', 'v 0 20 0', 'v 0 0 30', 'f 1 3 2', 'f 1 2 4', 'f 1 4 3', 'f 2 3 4'];

  it('sin nuestra cabecera se lee con Y arriba y queda marcado; con ella, no', () => {
    for (const header of [[], ['# Blender 4.2'], ['# otro programa', '# Wavefront OBJ Export (Units: mm, Z-up)']]) {
      const model = readOBJ([...header, ...body].join('\n'));
      expect(model.assumedUpAxis).toBe('y');
      expect(Math.max(...Array.from(model.parts[0].mesh.positions).filter((_, i) => i % 3 === 1))).toBe(20);
    }
    for (const axis of ['Z', 'Y']) {
      expect(readOBJ([`# Wavefront OBJ Export (Units: mm, ${axis}-up)`, ...body].join('\n')).assumedUpAxis).toBeUndefined();
    }
  });

  it('declaredObjUpAxis: solo la primera línea con contenido, con o sin marca, BOM y CRLF', () => {
    expect(declaredObjUpAxis('# Wavefront OBJ Export (Units: mm, Y-up)\nv 0 0 0')).toBe('y');
    expect(declaredObjUpAxis(`\uFEFF\r\n# ${BRAND.name} — Wavefront OBJ Export (Units: mm, Z-up)\r\nv 0 0 0`)).toBe('z');
    expect(declaredObjUpAxis('v 0 0 0\n# Wavefront OBJ Export (Units: mm, Z-up)')).toBeNull();
    expect(declaredObjUpAxis('# Wavefront OBJ Export (Units: mm, X-up)')).toBeNull();
    expect(declaredObjUpAxis('')).toBeNull();
  });
});
