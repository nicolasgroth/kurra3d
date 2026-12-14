/**
 * @file src/engine/repair/edgeFanPairs.ts
 * @description Emparejamiento de las caras alrededor de una arista con más de dos caras (partes cerradas que se tocan
 * en ella): se ordenan por el ángulo alrededor de la arista y cada cara se empareja con la siguiente hacia su interior,
 * que debe recorrer la arista en el sentido opuesto. Así cada pareja encierra un mismo cuerpo. En un empate de ángulo
 * (dos caras coincidentes) va primero la que cierra un cuerpo y después la que abre el siguiente. Si los sentidos no
 * alternan (número impar de caras, caras sin orientar), no hay emparejamiento coherente y se devuelve `null`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

/** Diferencia de ángulo (rad) bajo la cual dos caras se consideran coincidentes alrededor de la arista. */
const TIE_RAD = 1e-9;

/**
 * Parejas de semi-aristas (`[h, h']`) de la arista `lo`–`hi`, o `null`. `hes`: las semi-aristas de la arista;
 * `from(h)` su origen y `apex(h)` el vértice opuesto de su triángulo; `p`: posiciones xyz.
 */
export function pairEdgeFan(
  p: ArrayLike<number>,
  lo: number,
  hi: number,
  hes: readonly number[],
  from: (h: number) => number,
  apex: (h: number) => number,
): Array<[number, number]> | null {
  const k = hes.length;
  if (k < 4 || k % 2 !== 0) return null;
  const d = [0, 1, 2].map((i) => p[hi * 3 + i] - p[lo * 3 + i]);
  const dl = Math.hypot(d[0], d[1], d[2]);
  if (!(dl > 0)) return null;
  for (let i = 0; i < 3; i++) d[i] /= dl;
  // Dirección de cada cara: del borde hacia su vértice opuesto, sin la componente a lo largo de la arista.
  const dirs = hes.map((h) => {
    const o = apex(h);
    const w = [0, 1, 2].map((i) => p[o * 3 + i] - p[lo * 3 + i]);
    const along = w[0] * d[0] + w[1] * d[1] + w[2] * d[2];
    return w.map((x, i) => x - along * d[i]);
  });
  const u1 = dirs[0];
  const n1 = Math.hypot(u1[0], u1[1], u1[2]);
  if (!(n1 > 0)) return null;
  const e1 = u1.map((x) => x / n1);
  const e2 = [d[1] * e1[2] - d[2] * e1[1], d[2] * e1[0] - d[0] * e1[2], d[0] * e1[1] - d[1] * e1[0]];
  // Sentido: `fwd` recorre lo → hi. Girando alrededor de d (mano derecha), el exterior de una cara `fwd` queda hacia los
  // ángulos crecientes y su interior hacia los decrecientes; en una cara que recorre hi → lo, al revés.
  const faces = hes.map((h, i) => {
    const w = dirs[i];
    let a = Math.atan2(w[0] * e2[0] + w[1] * e2[1] + w[2] * e2[2], w[0] * e1[0] + w[1] * e1[1] + w[2] * e1[2]);
    if (a < 0) a += 2 * Math.PI;
    if (a > 2 * Math.PI - TIE_RAD) a = 0;
    return { h, a, fwd: from(h) === lo };
  });
  // Empate: primero la que cierra (fwd, interior hacia atrás), después la que abre (interior hacia delante).
  faces.sort((x, y) => (Math.abs(x.a - y.a) < TIE_RAD ? Number(y.fwd) - Number(x.fwd) : x.a - y.a));
  for (let i = 0; i < k; i++) if (faces[i].fwd === faces[(i + 1) % k].fwd) return null;
  // Cada cara que recorre hi → lo tiene su interior hacia delante: su pareja es la siguiente.
  const pairs: Array<[number, number]> = [];
  for (let i = 0; i < k; i++) if (!faces[i].fwd) pairs.push([faces[i].h, faces[(i + 1) % k].h]);
  return pairs;
}
