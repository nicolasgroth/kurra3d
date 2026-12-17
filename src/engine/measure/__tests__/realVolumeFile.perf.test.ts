/**
 * @file src/engine/measure/__tests__/realVolumeFile.perf.test.ts
 * @description Herramienta, no prueba de `npm test`: corre el volumen real (`../realVolume.ts`) sobre uno o varios
 * archivos de modelo dados, importados como en la app, y anota por objeto qué salió (`none`, `united`, `limit`,
 * `failed`), la suma de siempre, el volumen de la unión, cuántas partes se cruzan, si el filtro lineal pidió Manifold y
 * cuánto tardó. Sirve para revisar los modelos de `.eval-tmp/modelos` uno a uno. Deja el informe en
 * `.eval-tmp/volumen-real/archivo-<nombre>.json` y en la consola. Sin `KURA_REAL_VOLUME_FILE` se salta sola.
 * Ejecuta (un archivo, o varios separados por `;`):
 * `KURA_REAL_VOLUME_FILE="G:/proyectos/kura3d/.eval-tmp/modelos/x.stl" npm run test:perf -- src/engine/measure/__tests__/realVolumeFile.perf.test.ts --silent=false`
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { resetStore, store } from '../../../store/__tests__/storeTestUtils';
import { computeRealVolume, realVolumeNeedsCheck } from '../realVolume';

/** `node:fs` sin tipos de Node en el proyecto (como `splitCrossedShellsReal.perf.test.ts`). */
interface NodeFs {
  existsSync(path: string): boolean;
  mkdirSync(path: string, options: { recursive: boolean }): void;
  readFileSync(path: string): Uint8Array;
  writeFileSync(path: string, data: string): void;
}
const nodeProcess = (globalThis as unknown as { process: { env: Record<string, string | undefined>; getBuiltinModule: (id: string) => NodeFs } }).process;
const { existsSync, mkdirSync, readFileSync, writeFileSync } = nodeProcess.getBuiltinModule('node:fs');

const OUT = 'G:/proyectos/kura3d/.eval-tmp/volumen-real';
const FILES = (nodeProcess.env.KURA_REAL_VOLUME_FILE ?? '').split(';').map((f) => f.trim()).filter(Boolean);

describe('Volumen real de archivos dados (herramienta)', () => {
  it.skipIf(FILES.length === 0)('importa cada archivo y anota el volumen real de cada objeto', async () => {
    mkdirSync(OUT, { recursive: true });
    for (const path of FILES) {
      expect(existsSync(path), path).toBe(true);
      await resetStore();
      const name = path.split(/[\\/]/).pop() ?? path;
      const b = readFileSync(path);
      await store().importModelFiles([{ name, read: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer } as never]);
      const rows = [];
      for (const obj of store().objects) {
        const t0 = Date.now();
        const needsManifold = realVolumeNeedsCheck(obj.mesh);
        const r = await computeRealVolume(obj.mesh);
        rows.push({
          objeto: obj.name, triangulos: obj.stats.triangles, cerrada: obj.stats.isManifold, pideManifold: needsManifold,
          resultado: r.kind, sumaMm3: r.sumMm3, realMm3: r.realMm3 ?? null, partes: r.count ?? null,
          diferenciaPct: r.realMm3 !== undefined ? (100 * (r.sumMm3 - r.realMm3)) / r.sumMm3 : 0, ms: Date.now() - t0,
        });
      }
      const report = { archivo: path, objetos: rows };
      console.info(JSON.stringify(report, null, 2));
      writeFileSync(`${OUT}/archivo-${name.replace(/[^\w.-]+/g, '_')}.json`, JSON.stringify(report, null, 2));
    }
  }, 1_800_000);
});
