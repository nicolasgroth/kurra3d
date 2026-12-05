/**
 * @file e2e/zonasMunecoStl.ts
 * @description STL binario del muñeco de «Dividir por zonas» (torso, cuello, cabeza, piernas, hombros y brazos con
 * codo, el mismo de `src/engine/zones/__tests__/zoneFixtures.ts`) armado por la prueba en un buffer, con Z hacia arriba
 * como un STL de verdad. Nunca se usa un modelo de `.eval-tmp/modelos`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { mannequinMesh } from '../src/engine/zones/__tests__/zoneFixtures';

/** STL binario del muñeco (ejes del usuario: X derecha, Y fondo, Z arriba). */
export async function munecoStl(): Promise<Buffer> {
  const { positions, indices } = await mannequinMesh();
  const triangles = indices.length / 3;
  const out = Buffer.alloc(84 + triangles * 50);
  out.writeUInt32LE(triangles, 80);
  // Ejes internos (Y arriba) a ejes del usuario (Z arriba): (x, y, z) -> (x, -z, y).
  const user = (i: number): [number, number, number] => [positions[i * 3], -positions[i * 3 + 2], positions[i * 3 + 1]];
  for (let t = 0; t < triangles; t += 1) {
    const [a, b, c] = [user(indices[t * 3]), user(indices[t * 3 + 1]), user(indices[t * 3 + 2])];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const len = Math.hypot(n[0], n[1], n[2]) || 1;
    let o = 84 + t * 50;
    for (const f of [n[0] / len, n[1] / len, n[2] / len, ...a, ...b, ...c]) {
      out.writeFloatLE(f, o);
      o += 4;
    }
  }
  return out;
}
