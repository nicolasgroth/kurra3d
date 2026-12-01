/**
 * @file src/engine/section/__tests__/sectionGeometry.test.ts
 * @description Pruebas de geometría de la Vista de corte (camino B, contorno calculado): área, perímetro, contornos
 * y cierre de la sección de piezas conocidas (cubo, cubo ahuecado, esfera, cilindro inclinado), equivalencia de las
 * orientaciones (inclinado 0° = horizontal, 90° = vertical), plano que pasa justo por vértices, pieza con posición,
 * giro y escala, malla abierta (no se rellena y avisa) y relleno con el hueco vacío (área del relleno = área neta).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { MeshData, Vec3 } from '../../../types/kura';
import { sectionAxisUser, sectionOfObject, sectionPlaneOf, type SectionViewSpec } from '..';
import { boxMesh, cylinderMesh, hollowBoxMesh, openBoxMesh, sphereMesh } from './sectionFixtures';

const placed = (mesh: MeshData, position: Vec3 = [0, 0, 0], rotation: Vec3 = [0, 0, 0], scale: Vec3 = [1, 1, 1]) => ({
  mesh,
  position,
  rotation,
  scale,
});

const spec = (over: Partial<SectionViewSpec> = {}): SectionViewSpec => ({
  orientation: 'horizontal',
  positionMm: 0,
  tiltDeg: 0,
  turnDeg: 0,
  ...over,
});

/** Suma de las áreas de los triángulos del relleno. */
function fillArea(fill: Float32Array): number {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let total = 0;
  for (let i = 0; i < fill.length; i += 9) {
    a.fromArray(fill, i);
    b.fromArray(fill, i + 3);
    c.fromArray(fill, i + 6);
    total += new THREE.Triangle(a, b, c).getArea();
  }
  return total;
}

describe('sección de piezas conocidas (criterio 5)', () => {
  it('cubo de 20 mm por la mitad: 400 mm², 1 contorno, cerrada', () => {
    const s = sectionOfObject(placed(boxMesh(20)), sectionPlaneOf(spec()));
    expect(s.areaMm2).toBeCloseTo(400, 6);
    expect(s.contours).toBe(1);
    expect(s.openContours).toBe(0);
    expect(s.closed).toBe(true);
    expect(s.perimeterMm).toBeCloseTo(80, 6);
  });

  it('cubo ahuecado con pared de 2 mm: 144 mm² y 2 contornos; el relleno deja el hueco vacío', () => {
    const s = sectionOfObject(placed(hollowBoxMesh(20, 2)), sectionPlaneOf(spec()));
    expect(s.areaMm2).toBeCloseTo(144, 6);
    expect(s.contours).toBe(2);
    expect(s.closed).toBe(true);
    expect(s.fill).not.toBeNull();
    expect(fillArea(s.fill!)).toBeCloseTo(144, 3);
  });

  it('esfera de radio 10 por el centro: 314,16 mm² ± 1 %', () => {
    const s = sectionOfObject(placed(sphereMesh(10)), sectionPlaneOf(spec()));
    expect(Math.abs(s.areaMm2 - 314.16) / 314.16).toBeLessThan(0.01);
    expect(s.contours).toBe(1);
    expect(s.closed).toBe(true);
  });

  it('cilindro de radio 10 y altura 40 con el plano a 45° por su centro: 444,29 mm² ± 1 %', () => {
    for (const turnDeg of [0, 37, 90, 200]) {
      const s = sectionOfObject(placed(cylinderMesh(10, 40)), sectionPlaneOf(spec({ orientation: 'tilted', tiltDeg: 45, turnDeg })));
      expect(Math.abs(s.areaMm2 - 444.29) / 444.29).toBeLessThan(0.01);
      expect(s.closed).toBe(true);
      expect(s.fill).not.toBeNull();
      expect(Math.abs(fillArea(s.fill!) - s.areaMm2)).toBeLessThan(0.01);
    }
  });
});

describe('orientaciones (criterios 1 y 3)', () => {
  // Pieza sin simetrías: caja 30×12×18 desplazada y girada.
  const piece = placed(boxMesh(30, 12, 18), [4, 9, -3], [0.3, 0.5, 0.2]);

  it('ejes en coordenadas del usuario: horizontal Z, de frente Y, de lado X', () => {
    expect(sectionAxisUser('horizontal', 0, 0)).toEqual([0, 0, 1]);
    expect(sectionAxisUser('front', 0, 0)).toEqual([0, 1, 0]);
    expect(sectionAxisUser('side', 0, 0)).toEqual([1, 0, 0]);
    const tilted = sectionAxisUser('tilted', 90, 90);
    expect(tilted[0]).toBeCloseTo(0, 12);
    expect(tilted[1]).toBeCloseTo(1, 12);
    expect(tilted[2]).toBeCloseTo(0, 12);
  });

  it('inclinado con 0° da la misma sección que horizontal', () => {
    const h = sectionOfObject(piece, sectionPlaneOf(spec({ positionMm: 10 })));
    const t = sectionOfObject(piece, sectionPlaneOf(spec({ orientation: 'tilted', tiltDeg: 0, turnDeg: 123, positionMm: 10 })));
    expect(h.areaMm2).toBeGreaterThan(100);
    expect(Math.abs(h.areaMm2 - t.areaMm2)).toBeLessThan(0.01);
  });

  it('inclinado con 90° da la misma sección que vertical de lado (giro 0°) y de frente (giro 90°)', () => {
    const side = sectionOfObject(piece, sectionPlaneOf(spec({ orientation: 'side', positionMm: 5 })));
    const t0 = sectionOfObject(piece, sectionPlaneOf(spec({ orientation: 'tilted', tiltDeg: 90, turnDeg: 0, positionMm: 5 })));
    expect(side.areaMm2).toBeGreaterThan(100);
    expect(Math.abs(side.areaMm2 - t0.areaMm2)).toBeLessThan(0.01);

    const front = sectionOfObject(piece, sectionPlaneOf(spec({ orientation: 'front', positionMm: 2 })));
    const t90 = sectionOfObject(piece, sectionPlaneOf(spec({ orientation: 'tilted', tiltDeg: 90, turnDeg: 90, positionMm: 2 })));
    expect(front.areaMm2).toBeGreaterThan(100);
    expect(Math.abs(front.areaMm2 - t90.areaMm2)).toBeLessThan(0.01);
  });

  it('la posición es la coordenada del usuario a lo largo del eje (Y del usuario = −Z interno)', () => {
    // Caja de 10 en el origen desplazada 20 mm hacia el fondo (Y del usuario = +20 ⇒ Z interno = −20).
    const box = placed(boxMesh(10), [0, 0, -20]);
    expect(sectionOfObject(box, sectionPlaneOf(spec({ orientation: 'front', positionMm: 20 }))).areaMm2).toBeCloseTo(100, 6);
    expect(sectionOfObject(box, sectionPlaneOf(spec({ orientation: 'front', positionMm: -20 }))).contours).toBe(0);
  });
});

describe('casos de borde', () => {
  it('el plano pasa justo por vértices: sigue siendo un contorno cerrado de 400 mm²', () => {
    const mesh = (() => {
      const g = new THREE.BoxGeometry(20, 20, 20, 3, 2, 3);
      return { positions: new Float32Array(g.getAttribute('position').array), indices: new Uint32Array(g.getIndex()!.array) };
    })();
    const s = sectionOfObject(placed(mesh), sectionPlaneOf(spec({ positionMm: 0 })));
    expect(s.areaMm2).toBeCloseTo(400, 4);
    expect(s.contours).toBe(1);
    expect(s.closed).toBe(true);
  });

  it('pieza con posición, giro y escala: corta la malla de mundo', () => {
    // Cubo de 10 escalado ×2 y subido 30 mm: a 30 mm la sección es de 20×20 aunque esté girado sobre Z del usuario.
    const s = sectionOfObject(placed(boxMesh(10), [5, 30, 5], [0, 0.7, 0], [2, 2, 2]), sectionPlaneOf(spec({ positionMm: 30 })));
    expect(s.areaMm2).toBeCloseTo(400, 4);
    expect(s.contours).toBe(1);
  });

  it('el plano no toca la pieza: sin contornos ni relleno', () => {
    const s = sectionOfObject(placed(boxMesh(20)), sectionPlaneOf(spec({ positionMm: 50 })));
    expect(s).toMatchObject({ areaMm2: 0, contours: 0, openContours: 0, closed: false, fill: null });
    expect(s.outline.length).toBe(0);
  });

  it('malla abierta: no se rellena, se dibuja su contorno y la sección no cierra (criterio 6)', () => {
    // Caja de 20 sin tapa, cortada en vertical: el contorno es una U abierta.
    const s = sectionOfObject(placed(openBoxMesh(20)), sectionPlaneOf(spec({ orientation: 'side', positionMm: 0 })));
    expect(s.closed).toBe(false);
    expect(s.openContours).toBeGreaterThan(0);
    expect(s.fill).toBeNull();
    expect(s.outline.length).toBeGreaterThan(0);
    // El perímetro de la U: 20 + 20 + 20.
    expect(s.perimeterMm).toBeCloseTo(60, 4);
  });

  it('el borde dibuja todos los contornos como pares de puntos sobre el plano', () => {
    const plane = sectionPlaneOf(spec({ orientation: 'tilted', tiltDeg: 30, turnDeg: 45, positionMm: 1 }));
    const s = sectionOfObject(placed(hollowBoxMesh(20, 2)), plane);
    expect(s.outline.length % 6).toBe(0);
    for (let i = 0; i < s.outline.length; i += 3) {
      const d = plane.normal[0] * s.outline[i] + plane.normal[1] * s.outline[i + 1] + plane.normal[2] * s.outline[i + 2] - plane.offset;
      expect(Math.abs(d)).toBeLessThan(1e-4);
    }
  });
});
