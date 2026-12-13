/**
 * @file e2e/esferas-stl-helpers.ts
 * @description STL binario generado para los recorridos con cáscaras que se cruzan: esferas UV cerradas (caras hacia
 * fuera) juntas en una sola malla, sin unir, como llega un STL que se cruza consigo mismo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

export type V3 = [number, number, number];

/** Triángulos de una esfera UV cerrada (caras hacia fuera). */
export function sphereTris(r: number, c: V3, seg = 48, rings = 24): V3[][] {
  const p = (i: number, j: number): V3 => {
    const th = (Math.PI * i) / rings;
    const ph = (2 * Math.PI * j) / seg;
    return [c[0] + r * Math.sin(th) * Math.cos(ph), c[1] + r * Math.sin(th) * Math.sin(ph), c[2] + r * Math.cos(th)];
  };
  const tris: V3[][] = [];
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < seg; j++) {
      const a = p(i, j), b = p(i + 1, j), cc = p(i + 1, j + 1), d = p(i, j + 1);
      if (i > 0) tris.push([a, b, d]);
      if (i < rings - 1) tris.push([b, cc, d]);
    }
  }
  return tris;
}

/** STL binario con varias cáscaras cerradas, sin unir. */
export function stl(tris: V3[][]): Buffer {
  const buf = Buffer.alloc(84 + 50 * tris.length);
  buf.writeUInt32LE(tris.length, 80);
  tris.forEach((t, i) => {
    const o = 84 + 50 * i;
    t.forEach((v, k) => v.forEach((x, a) => buf.writeFloatLE(x, o + 12 + 12 * k + 4 * a)));
  });
  return buf;
}
