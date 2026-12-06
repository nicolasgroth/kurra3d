/**
 * @file e2e/detallarEsferaStl.ts
 * @description STL binario de una esfera gruesa (24 segmentos × 12 anillos, radio 20 mm: 528 triángulos, Z arriba) para
 * el recorrido de Detallar; lo arma la prueba en un buffer y nunca usa un modelo de `.eval-tmp/modelos`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

/** STL binario de la esfera facetada, con las caras hacia afuera. */
export function esferaGruesaStl(segments = 24, rings = 12, radius = 20): Buffer {
  const pos: Array<[number, number, number]> = [[0, 0, radius], [0, 0, -radius]];
  for (let j = 1; j < rings; j += 1) {
    const theta = (Math.PI * j) / rings;
    for (let i = 0; i < segments; i += 1) {
      const phi = (2 * Math.PI * i) / segments;
      pos.push([radius * Math.sin(theta) * Math.cos(phi), radius * Math.sin(theta) * Math.sin(phi), radius * Math.cos(theta)]);
    }
  }
  const v = (j: number, i: number) => 2 + (j - 1) * segments + (i % segments);
  const tris: Array<[number, number, number]> = [];
  for (let i = 0; i < segments; i += 1) {
    tris.push([0, v(1, i), v(1, i + 1)]);
    tris.push([1, v(rings - 1, i + 1), v(rings - 1, i)]);
  }
  for (let j = 1; j < rings - 1; j += 1) {
    for (let i = 0; i < segments; i += 1) {
      const [a, b, c, d] = [v(j, i), v(j, i + 1), v(j + 1, i + 1), v(j + 1, i)];
      tris.push([a, c, b], [a, d, c]);
    }
  }
  const out = Buffer.alloc(84 + tris.length * 50);
  out.writeUInt32LE(tris.length, 80);
  tris.forEach((t, k) => {
    const [a, b, c] = t.map((i) => pos[i]);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const len = Math.hypot(n[0], n[1], n[2]) || 1;
    let o = 84 + k * 50;
    for (const f of [n[0] / len, n[1] / len, n[2] / len, ...a, ...b, ...c]) {
      out.writeFloatLE(f, o);
      o += 4;
    }
  });
  return out;
}
