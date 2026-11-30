/**
 * @file src/engine/section/__tests__/sectionView.perf.test.ts
 * @description Criterio 9 de la Vista de corte: con el busto real de 2,4 millones de triángulos
 * (`busto_pablo_victor.stl`, solo lectura en `.eval-tmp/modelos/`; si falta, se omite) la tapa (corte, números,
 * relleno y borde de `sectionOfObject`) se calcula en menos de 2 s, en horizontal, vertical e inclinado. También
 * mide `obj_1_tinker.obj.stl` (183 mil). Imprime el tiempo de cada corte. Solo corre con `npm run test:perf`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { readSTL } from '../../io/stl';
import type { MeshData } from '../../../types/kura';
import { sectionOfObject, sectionPlaneOf, type SectionViewSpec } from '..';

interface NodeFs {
  existsSync(path: string): boolean;
  readFileSync(path: string): Uint8Array;
}
interface NodeProcess { getBuiltinModule(id: string): NodeFs; stdout: { write(s: string): void } }
const proc = (globalThis as unknown as { process: NodeProcess }).process;
const fs = proc.getBuiltinModule('node:fs');
const DIR = 'G:/proyectos/kura3d/.eval-tmp/modelos/';

/** Umbral del criterio 9: la tapa aparece en menos de 2 s tras soltar el deslizador. */
const CAP_BUDGET_MS = 2000;

function load(file: string): MeshData | null {
  if (!fs.existsSync(DIR + file)) return null;
  const bytes = fs.readFileSync(DIR + file);
  return readSTL(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, file).parts[0].mesh;
}

/** Centro de la caja local del modelo (ejes internos) para cortar por el medio. */
function center(mesh: MeshData): [number, number, number] {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  const p = mesh.positions;
  for (let i = 0; i < p.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      if (p[i + k] < lo[k]) lo[k] = p[i + k];
      if (p[i + k] > hi[k]) hi[k] = p[i + k];
    }
  }
  return [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
}

describe.each(['busto_pablo_victor.stl', 'obj_1_tinker.obj.stl'])('Vista de corte en %s', (file) => {
  const mesh = load(file);
  it.skipIf(!mesh)(`la tapa se calcula en menos de ${CAP_BUDGET_MS} ms`, () => {
    const m = mesh!;
    const [cx, cy, cz] = center(m);
    // Posiciones en ejes del usuario: Z = y interno, Y = −z interno, X = x.
    const specs: SectionViewSpec[] = [
      { orientation: 'horizontal', positionMm: cy, tiltDeg: 0, turnDeg: 0 },
      { orientation: 'front', positionMm: -cz, tiltDeg: 0, turnDeg: 0 },
      { orientation: 'side', positionMm: cx, tiltDeg: 0, turnDeg: 0 },
      { orientation: 'tilted', positionMm: cy * Math.cos(Math.PI / 6) + cx * Math.sin(Math.PI / 6), tiltDeg: 30, turnDeg: 0 },
    ];
    const triangles = m.indices.length / 3;
    for (const spec of specs) {
      const t0 = performance.now();
      const s = sectionOfObject({ mesh: m, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] }, sectionPlaneOf(spec));
      const ms = performance.now() - t0;
      proc.stdout.write(
        `[vista de corte] ${file} (${triangles} triángulos) ${spec.orientation}: ${ms.toFixed(0)} ms, ` +
          `${s.contours} contornos (${s.openContours} abiertos), ${s.areaMm2.toFixed(1)} mm², relleno ${s.fill ? s.fill.length / 9 : 0} triángulos\n`,
      );
      expect(s.contours).toBeGreaterThan(0);
      expect(ms).toBeLessThan(CAP_BUDGET_MS);
    }
  });
});
