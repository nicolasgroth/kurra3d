/**
 * @file mcp-server/src/meshArea.ts
 * @description Si un triángulo leído de un archivo exportado tiene área o quedó aplastado en una línea o un punto.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

/** Un triángulo así de aplastado (área doble frente al cuadrado de su lado, al cuadrado) es una línea o un punto. */
const FLAT_RATIO_SQ = 1e-12;

/** Lo que se dice de un archivo cuyos triángulos no tienen área. */
export const NO_AREA = 'none of its triangles has any area';

/** Si tiene área el triángulo cuyos vértices empiezan en las posiciones `a`, `b` y `c` de `points`. */
export function hasArea(points: ArrayLike<number>, a: number, b: number, c: number): boolean {
  const [ux, uy, uz] = [points[b] - points[a], points[b + 1] - points[a + 1], points[b + 2] - points[a + 2]];
  const [vx, vy, vz] = [points[c] - points[a], points[c + 1] - points[a + 1], points[c + 2] - points[a + 2]];
  const crossSq = (uy * vz - uz * vy) ** 2 + (uz * vx - ux * vz) ** 2 + (ux * vy - uy * vx) ** 2;
  const sideSq = Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz);
  return crossSq > FLAT_RATIO_SQ * sideSq * sideSq;
}
