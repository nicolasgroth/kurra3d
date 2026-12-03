/**
 * @file src/engine/zones/__tests__/zonesRealModels.perf.test.ts
 * @description Criterio 11 de «Dividir por zonas» (lote 1): con modelos reales (solo lectura en `.eval-tmp/modelos/`;
 * si faltan, se omiten) la detección por ramas más el plan tardan menos de 15 s en `obj_1_Saitama_75mm_base.stl`
 * (1,2 millones de triángulos) y menos de 25 s en `busto_pablo_victor.stl` (2,4 millones). Los topes del diseño eran
 * 4 s y 10 s; el autor autorizó el 3-dic-2026 subirlos a estos si el barrido sobre la malla reducida no alcanzaba
 * (`docs/DECISIONES.md`). La huella exacta de la malla tarda menos de 1 s. Imprime los tiempos, las zonas y el estado
 * de cada frontera. Solo corre con `npm run test:perf`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { readSTL } from '../../io/stl';
import type { MeshData } from '../../../types/kura';
import { resolveZonesForMesh } from '../resolveZones';
import { zonesMeshFingerprint } from '../zoneFingerprint';

interface NodeFs {
  existsSync(path: URL): boolean;
  readFileSync(path: URL): Uint8Array;
}
interface NodeProcess { getBuiltinModule(id: string): NodeFs; stdout: { write(s: string): void } }
const proc = (globalThis as unknown as { process: NodeProcess }).process;
const fs = proc.getBuiltinModule('node:fs');
/** Modelos de prueba (solo lectura), en `.eval-tmp/modelos/` de la raíz del repositorio. */
const DIR = new URL('../../../../.eval-tmp/modelos/', import.meta.url);

function load(file: string): MeshData | null {
  const path = new URL(file, DIR);
  if (!fs.existsSync(path)) return null;
  const bytes = fs.readFileSync(path);
  return readSTL(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, file).parts[0].mesh;
}

describe.each([
  { file: 'obj_1_Saitama_75mm_base.stl', budgetMs: 15_000 },
  { file: 'busto_pablo_victor.stl', budgetMs: 25_000 },
])('zonas por ramas en $file', ({ file, budgetMs }) => {
  const mesh = load(file);
  it.skipIf(!mesh)(`detección y plan en menos de ${budgetMs} ms`, async () => {
    const m = mesh!;
    const t0 = performance.now();
    const result = await resolveZonesForMesh(m, { method: 'branches', sensitivity: 0.1, edits: [] });
    const ms = performance.now() - t0;
    // La huella exacta (clave del caché y de ZONES_STALE) recorre toda la malla: debe ser una fracción de la detección.
    const h0 = performance.now();
    zonesMeshFingerprint(m);
    const hashMs = performance.now() - h0;
    const statuses = result.boundaries.map((b) => `${b.zones.join('-')}:${b.status}`).join(' ');
    proc.stdout.write(
      `[zonas] ${file}: ${m.indices.length / 3} triángulos, ${Math.round(ms)} ms (huella ${Math.round(hashMs)} ms), ${result.zones.length} zonas ` +
        `(${result.zones.map((z) => `${z.id} ${z.areaPct}%`).join(', ')}); fronteras ${statuses}\n`,
    );
    // Calidad: encuentra ramas en la copia reducida, sin zonas bajo el 1 %, y la mayoría de las fronteras se cortan bien.
    expect(result.mesh.detectedTriangles).toBeLessThan(result.mesh.triangles);
    expect(result.zones.length).toBeGreaterThanOrEqual(2);
    for (const z of result.zones) expect(z.areaPct).toBeGreaterThanOrEqual(1);
    const ok = result.boundaries.filter((b) => b.status === 'ok').length;
    expect(ok / result.boundaries.length).toBeGreaterThanOrEqual(0.6);
    expect(ms).toBeLessThan(budgetMs);
    expect(hashMs).toBeLessThan(1000);
  }, 120_000);
});
