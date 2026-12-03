/**
 * @file src/engine/zones/__tests__/zonesManyBodies.perf.test.ts
 * @description Muchos cuerpos sueltos no multiplican el costo de «Dividir por zonas»: una esfera de 160 mil
 * triángulos con 1000 motas (tetraedros sueltos) se resuelve en menos de 3 s, y cuadruplicar las motas no cuadruplica
 * el tiempo. Cada mota queda como zona propia (decisión abierta del autor; aquí solo se mide). Solo corre con
 * `npm run test:perf`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { MeshData } from '../../../types/kura';
import { resolveZonesForMesh } from '../resolveZones';

/** Esfera por paralelos y meridianos (cerrada), radio `r`, más `motes` tetraedros de 0,5 mm alrededor. */
function sphereWithMotes(motes: number, rings = 200, sectors = 400, r = 40): MeshData {
  const pos: number[] = [0, r, 0];
  for (let i = 1; i < rings; i++) {
    const th = (Math.PI * i) / rings;
    for (let j = 0; j < sectors; j++) {
      const ph = (2 * Math.PI * j) / sectors;
      pos.push(r * Math.sin(th) * Math.cos(ph), r * Math.cos(th), r * Math.sin(th) * Math.sin(ph));
    }
  }
  pos.push(0, -r, 0);
  const south = pos.length / 3 - 1;
  const at = (i: number, j: number) => 1 + (i - 1) * sectors + (j % sectors);
  const idx: number[] = [];
  for (let j = 0; j < sectors; j++) idx.push(0, at(1, j + 1), at(1, j));
  for (let i = 1; i < rings - 1; i++) {
    for (let j = 0; j < sectors; j++) idx.push(at(i, j), at(i, j + 1), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j));
  }
  for (let j = 0; j < sectors; j++) idx.push(south, at(rings - 1, j), at(rings - 1, j + 1));
  for (let k = 0; k < motes; k++) {
    const base = pos.length / 3;
    const x = 60 + 3 * (k % 40), y = 3 * Math.floor(k / 40) - 40, z = 0;
    pos.push(x, y, z, x + 0.5, y, z, x, y + 0.5, z, x, y, z + 0.5);
    idx.push(base, base + 2, base + 1, base, base + 1, base + 3, base, base + 3, base + 2, base + 1, base + 2, base + 3);
  }
  return { positions: Float32Array.from(pos), indices: Uint32Array.from(idx) };
}

async function timed(mesh: MeshData): Promise<{ ms: number; zones: number }> {
  const t0 = performance.now();
  const result = await resolveZonesForMesh(mesh, { method: 'branches', sensitivity: 0.1, edits: [] });
  return { ms: performance.now() - t0, zones: result.zones.length };
}

describe('zonas con muchos cuerpos sueltos', () => {
  it('1000 motas junto a una esfera de 160 mil triángulos: menos de 3 s, y 4 veces las motas no da 4 veces el tiempo', async () => {
    await timed(sphereWithMotes(10));
    const few = await timed(sphereWithMotes(250));
    const many = await timed(sphereWithMotes(1000));
    (globalThis as unknown as { process: { stdout: { write(s: string): void } } }).process.stdout.write(
      `[zonas] esfera con 250 motas: ${Math.round(few.ms)} ms, ${few.zones} zonas; con 1000: ${Math.round(many.ms)} ms, ${many.zones} zonas\n`,
    );
    expect(many.zones).toBe(1001);
    expect(many.ms).toBeLessThan(3000);
    expect(many.ms / few.ms).toBeLessThan(2);
  }, 120_000);
});
