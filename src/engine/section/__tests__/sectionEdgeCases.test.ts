/**
 * @file src/engine/section/__tests__/sectionEdgeCases.test.ts
 * @description Pruebas de la Vista de corte con mallas que no son una superficie simple y con el plano sobre una
 * cara: dos cubos que comparten una arista (la sección son dos cuadrados que se tocan en un punto: 200 mm², cierra),
 * dos cubos solapados en una misma malla (se avisa aparte, no como malla abierta), y la regla del plano que coincide
 * con una cara (la pieza incluye sus caras: un cubo de 20 mm mide 400 mm² tanto en su base como en su tapa).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { MeshData, Vec3 } from '../../../types/kura';
import { measureSection, sectionOfObject, sectionPlaneOf, type SectionViewSpec } from '..';
import { boxMesh, hollowBoxMesh, sphereMesh } from './sectionFixtures';

const placed = (mesh: MeshData, position: Vec3 = [0, 0, 0]) => ({ mesh, position, rotation: [0, 0, 0] as Vec3, scale: [1, 1, 1] as Vec3 });
const spec = (over: Partial<SectionViewSpec> = {}): SectionViewSpec => ({ orientation: 'horizontal', positionMm: 0, tiltDeg: 0, turnDeg: 0, ...over });

/** Une mallas en una sola, desplazando cada una (ejes internos). */
function mergeAt(...parts: Array<{ mesh: MeshData; offset: Vec3 }>): MeshData {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const { mesh, offset } of parts) {
    const base = positions.length / 3;
    for (let i = 0; i < mesh.positions.length; i += 3) {
      positions.push(mesh.positions[i] + offset[0], mesh.positions[i + 1] + offset[1], mesh.positions[i + 2] + offset[2]);
    }
    for (const v of mesh.indices) indices.push(v + base);
  }
  return { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) };
}

describe('mallas que no son una superficie simple (hallazgo 5)', () => {
  it('dos cubos que comparten una arista: 200 mm², dos contornos, cierra y no se avisa solape', () => {
    const mesh = mergeAt({ mesh: boxMesh(10), offset: [0, 0, 0] }, { mesh: boxMesh(10), offset: [10, 0, 10] });
    const s = sectionOfObject(placed(mesh), sectionPlaneOf(spec()));
    expect(s.areaMm2).toBeCloseTo(200, 4);
    expect(s.contours).toBe(2);
    expect(s.openContours).toBe(0);
    expect(s.closed).toBe(true);
    expect(s.overlapping).toBe(false);
    expect(s.fill).not.toBeNull();
  });

  it('dos cubos solapados en una misma malla: cierra pero se avisa que los cuerpos se solapan', () => {
    const mesh = mergeAt({ mesh: boxMesh(10), offset: [0, 0, 0] }, { mesh: boxMesh(10), offset: [5, 0, 0] });
    const s = sectionOfObject(placed(mesh), sectionPlaneOf(spec()));
    expect(s.closed).toBe(true);
    expect(s.openContours).toBe(0);
    expect(s.overlapping).toBe(true);
  });

  it('un cubo dentro de otro sin cavidad entre ellos (cáscaras superpuestas) también se avisa', () => {
    const mesh = mergeAt({ mesh: boxMesh(20), offset: [0, 0, 0] }, { mesh: boxMesh(8), offset: [0, 0, 0] });
    expect(sectionOfObject(placed(mesh), sectionPlaneOf(spec())).overlapping).toBe(true);
  });

  it('piezas sanas no se avisan: cubo, cubo ahuecado, esfera y dos cubos separados', () => {
    const separated = mergeAt({ mesh: boxMesh(10), offset: [0, 0, 0] }, { mesh: boxMesh(10), offset: [30, 0, 0] });
    for (const mesh of [boxMesh(20), hollowBoxMesh(20, 2), sphereMesh(10), separated]) {
      const s = sectionOfObject(placed(mesh), sectionPlaneOf(spec({ positionMm: 1 })));
      expect(s.closed).toBe(true);
      expect(s.overlapping).toBe(false);
    }
  });

  it('measure_section informa el solape por pieza', () => {
    const mesh = mergeAt({ mesh: boxMesh(10), offset: [0, 0, 0] }, { mesh: boxMesh(10), offset: [5, 0, 0] });
    const report = measureSection([{ id: 'a', name: 'A', ...placed(mesh) }, { id: 'b', name: 'B', ...placed(boxMesh(10)) }], spec());
    expect(report.objects.map((o) => o.overlapping)).toEqual([true, false]);
  });
});

describe('plano sobre una cara (regla: la pieza incluye sus caras)', () => {
  // Cubo de 20 mm apoyado en la cama: de Z=0 a Z=20 (Y interno).
  const cube = placed(boxMesh(20), [0, 10, 0]);

  it('en la base y en la tapa mide la cara entera: 400 mm², un contorno, cierra', () => {
    for (const z of [0, 20]) {
      const s = sectionOfObject(cube, sectionPlaneOf(spec({ positionMm: z })));
      expect(s.areaMm2, `Z=${z}`).toBeCloseTo(400, 4);
      expect(s.contours, `Z=${z}`).toBe(1);
      expect(s.closed, `Z=${z}`).toBe(true);
    }
  });

  it('vale igual en vertical: las caras de frente y de lado también miden 400 mm²', () => {
    for (const [orientation, positionMm] of [['front', -10], ['front', 10], ['side', -10], ['side', 10]] as const) {
      const s = sectionOfObject(cube, sectionPlaneOf(spec({ orientation, positionMm })));
      expect(s.areaMm2, `${orientation} ${positionMm}`).toBeCloseTo(400, 4);
    }
  });

  it('un poco fuera de la pieza no hay sección', () => {
    for (const z of [-0.01, 20.01]) expect(sectionOfObject(cube, sectionPlaneOf(spec({ positionMm: z }))).contours).toBe(0);
  });
});
