/**
 * @file e2e/simplificarMallaGenerada.ts
 * @description STL binario de una esfera UV ruidosa (ruido radial determinista, como un escaneo) con la cantidad de
 * triángulos pedida, para los recorridos de Simplificar con mallas pesadas sin modelos de terceros. Triángulos =
 * 2 · segmentos · (anillos − 1); `esferaRuidosaPorTriangulos` elige segmentos y anillos para acercarse al objetivo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

/** Segmentos y anillos de una esfera UV con ~`triangles` triángulos (el doble de segmentos que de anillos). */
export function dimensionesEsfera(triangles: number): { segments: number; rings: number } {
  const rings = Math.max(4, Math.round(Math.sqrt(triangles / 4)) + 1);
  return { segments: Math.max(8, Math.round(triangles / (2 * (rings - 1)))), rings };
}

/** STL binario (Z arriba, caras hacia afuera) de una esfera de radio `radius` mm con ruido radial de amplitud `noise` mm. */
export function esferaRuidosaStl(segments: number, rings: number, radius = 25, noise = 0.05): Buffer {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const count = 2 + (rings - 1) * segments;
  const pos = new Float32Array(count * 3);
  const set = (k: number, x: number, y: number, z: number) => {
    const r = 1 + ((rnd() * 2 - 1) * noise) / radius;
    pos[k * 3] = x * r; pos[k * 3 + 1] = y * r; pos[k * 3 + 2] = z * r;
  };
  set(0, 0, 0, radius);
  set(1, 0, 0, -radius);
  for (let j = 1; j < rings; j += 1) {
    const theta = (Math.PI * j) / rings;
    for (let i = 0; i < segments; i += 1) {
      const phi = (2 * Math.PI * i) / segments;
      set(2 + (j - 1) * segments + i, radius * Math.sin(theta) * Math.cos(phi), radius * Math.sin(theta) * Math.sin(phi), radius * Math.cos(theta));
    }
  }
  const v = (j: number, i: number) => 2 + (j - 1) * segments + (i % segments);
  const tris: number[] = [];
  for (let i = 0; i < segments; i += 1) {
    tris.push(0, v(1, i), v(1, i + 1));
    tris.push(1, v(rings - 1, i + 1), v(rings - 1, i));
  }
  for (let j = 1; j < rings - 1; j += 1) {
    for (let i = 0; i < segments; i += 1) {
      const a = v(j, i), b = v(j, i + 1), c = v(j + 1, i + 1), d = v(j + 1, i);
      tris.push(a, c, b, a, d, c);
    }
  }
  const n = tris.length / 3;
  const out = Buffer.alloc(84 + n * 50);
  out.writeUInt32LE(n, 80);
  for (let k = 0; k < n; k += 1) {
    const ia = tris[k * 3] * 3, ib = tris[k * 3 + 1] * 3, ic = tris[k * 3 + 2] * 3;
    const ux = pos[ib] - pos[ia], uy = pos[ib + 1] - pos[ia + 1], uz = pos[ib + 2] - pos[ia + 2];
    const wx = pos[ic] - pos[ia], wy = pos[ic + 1] - pos[ia + 1], wz = pos[ic + 2] - pos[ia + 2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    const len = Math.hypot(nx, ny, nz) || 1;
    let o = 84 + k * 50;
    for (const f of [nx / len, ny / len, nz / len, pos[ia], pos[ia + 1], pos[ia + 2], pos[ib], pos[ib + 1], pos[ib + 2], pos[ic], pos[ic + 1], pos[ic + 2]]) {
      out.writeFloatLE(f, o);
      o += 4;
    }
  }
  return out;
}

/** STL de ~`triangles` triángulos (por defecto la malla de los recorridos pesados). */
export function esferaRuidosaPorTriangulos(triangles: number, noise = 0.05): Buffer {
  const { segments, rings } = dimensionesEsfera(triangles);
  return esferaRuidosaStl(segments, rings, 25, noise);
}
