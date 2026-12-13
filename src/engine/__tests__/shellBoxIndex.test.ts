/**
 * @file src/engine/__tests__/shellBoxIndex.test.ts
 * @description El filtro de cajas con grilla (`boxContainerCandidates`) da exactamente lo mismo que comparar todas las
 * cajas contra todas con `boxInside`: cajas al azar (semilla fija) de tamaños muy distintos, anidadas, repetidas,
 * planas y una que lo contiene todo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { boxContainerCandidates } from '../repair/shellBoxIndex';
import { boxInside, type ShellBox } from '../shellNesting';
import { seeded } from './shellOrderUtils';

const brute = (boxes: ShellBox[], ids: number[]) =>
  boxes.map((b, s) => (ids.includes(s) ? ids.filter((o) => o !== s && boxInside(b, boxes[o])) : []));

function randomBoxes(n: number, seed: number): ShellBox[] {
  const rnd = seeded(seed);
  const out: ShellBox[] = [{ min: [-1000, -1000, -1000], max: [1000, 1000, 1000] }];
  for (let i = 1; i < n; i++) {
    const r = rnd();
    if (r < 0.2 && out.length > 1) {
      // Dentro de una caja anterior (anidada) o idéntica a ella
      const p = out[1 + Math.floor(rnd() * (out.length - 1))];
      const shrink = rnd() < 0.3 ? 0 : rnd() * 0.4;
      out.push({ min: [0, 1, 2].map((k) => p.min[k] + shrink * (p.max[k] - p.min[k])), max: [0, 1, 2].map((k) => p.max[k] - shrink * (p.max[k] - p.min[k])) });
      continue;
    }
    const size = r < 0.25 ? 400 * rnd() : r < 0.3 ? 0 : 20 * rnd();
    const c = [0, 1, 2].map(() => (rnd() - 0.5) * 1600);
    const flat = rnd() < 0.05 ? 2 : -1;
    out.push({ min: c.map((x, k) => (k === flat ? x : x - size / 2)), max: c.map((x, k) => (k === flat ? x : x + size / 2)) });
  }
  return out;
}

describe('filtro de cajas con grilla', () => {
  it.each([[2, 1], [50, 2], [800, 3], [3000, 4]])('%i cajas: igual que todas contra todas', (n, seed) => {
    const boxes = randomBoxes(n, seed);
    const ids = boxes.map((_, i) => i).filter((i) => i % 7 !== 3);
    expect(boxContainerCandidates(boxes, ids)).toEqual(brute(boxes, ids));
  });

  it('todas las cajas iguales: cada una contiene a las demás', () => {
    const boxes = Array.from({ length: 30 }, () => ({ min: [0, 0, 0], max: [1, 1, 1] }));
    const ids = boxes.map((_, i) => i);
    expect(boxContainerCandidates(boxes, ids)).toEqual(brute(boxes, ids));
  });
});
