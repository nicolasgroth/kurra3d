/**
 * @file src/engine/zones/zoneSort.ts
 * @description Orden de cientos de miles de claves (distancias geodésicas) sin comparador: en mallas de millones de
 * triángulos, `sort` con una función cuesta segundos. La clave cuantizada (31 bits) y la posición (22 bits) caben
 * juntas y exactas en un double (53 bits), así que basta el orden numérico nativo; una pasada de inserción corrige lo
 * que la cuantización dejó empatado, y el resultado es el mismo que con el comparador exacto (empate: la posición).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

const KEY_STEPS = 2 ** 31;
const POSITION_SLOTS = 2 ** 22;

/** Posiciones de `keys` (finitas) en orden creciente, o decreciente con `descending`; empate, la posición menor. */
export function orderByKey(keys: Float64Array, descending = false): Uint32Array {
  const n = keys.length;
  const order = new Uint32Array(n);
  const before = descending
    ? (a: number, b: number) => keys[a] > keys[b] || (keys[a] === keys[b] && a < b)
    : (a: number, b: number) => keys[a] < keys[b] || (keys[a] === keys[b] && a < b);
  if (n === 0) return order;
  if (n >= POSITION_SLOTS) {
    for (let i = 0; i < n; i++) order[i] = i;
    return order.sort((a, b) => (before(a, b) ? -1 : before(b, a) ? 1 : 0));
  }
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < n; i++) {
    if (keys[i] < min) min = keys[i];
    if (keys[i] > max) max = keys[i];
  }
  const scale = max > min ? (KEY_STEPS - 1) / (max - min) : 0;
  const packed = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const q = Math.min(KEY_STEPS - 1, Math.floor((descending ? max - keys[i] : keys[i] - min) * scale));
    packed[i] = q * POSITION_SLOTS + i;
  }
  packed.sort();
  for (let k = 0; k < n; k++) order[k] = packed[k] % POSITION_SLOTS;
  // Inserción: solo mueve lo que quedó dentro de un mismo paso de la cuantización (casi nada).
  for (let k = 1; k < n; k++) {
    const x = order[k];
    let j = k - 1;
    while (j >= 0 && before(x, order[j])) {
      order[j + 1] = order[j];
      j--;
    }
    order[j + 1] = x;
  }
  return order;
}
