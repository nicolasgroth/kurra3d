/**
 * @file mcp-server/src/__tests__/checkDevHooks.test.ts
 * @description `scripts/check-dev-hooks.mjs` sin depender de un build: con una carpeta armada a mano falla (código 1)
 * si un .js o .html trae una marca del límite simulado de memoria (`devGrowLimit`) o de la pieza de zonas forzada
 * abierta (`devOpenPiece`), no mira los .map (traen el fuente
 * original) y pasa con una carpeta limpia; sin carpeta también falla. Vive en la suite del servidor MCP porque necesita
 * Node (procesos y archivos) y la del frontend no tiene sus tipos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { DEV_GROW_LIMIT_MESSAGE, DEV_GROW_REFUSAL_MARK } from '../../../src/engine/devGrowLimit';
import { DEV_ZONES_OPEN_PIECE_MESSAGE } from '../../../src/engine/zones/devOpenPiece';

const script = fileURLToPath(new URL('../../../scripts/check-dev-hooks.mjs', import.meta.url));
const dirs: string[] = [];

/** Carpeta temporal con los archivos dados (ruta relativa → contenido). */
function fakeDist(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'kura-check-dev-hooks-'));
  dirs.push(dir);
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(dir, name, '..'), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  return dir;
}

function check(dir: string) {
  const run = spawnSync(process.execPath, [script, dir], { encoding: 'utf8' });
  return { code: run.status, out: `${run.stdout}${run.stderr}` };
}

describe('comprobación de ganchos de desarrollo en el build', () => {
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  it('falla si un .js o un .html del build trae una marca del gancho', () => {
    for (const [name, mark] of [
      ['assets/engine.worker-abc.js', DEV_GROW_REFUSAL_MARK], ['index.html', DEV_GROW_LIMIT_MESSAGE],
      ['assets/engine.worker-def.js', DEV_ZONES_OPEN_PIECE_MESSAGE],
    ]) {
      const result = check(fakeDist({ 'assets/app.js': 'console.log(1)', [name]: `x("${mark}")` }));
      expect(result.code, result.out).toBe(1);
      expect(result.out).toContain(mark);
    }
  });

  it('pasa con un build limpio aunque un .map traiga el fuente con las marcas', () => {
    const result = check(fakeDist({ 'assets/app.js': 'console.log(1)', 'assets/app.js.map': `{"sourcesContent":["${DEV_GROW_REFUSAL_MARK}"]}` }));
    expect(result.code, result.out).toBe(0);
    expect(result.out).toMatch(/ok \(1 archivos/);
  });

  it('falla si la carpeta no existe', () => {
    const result = check(join(tmpdir(), 'kura-check-dev-hooks-no-existe'));
    expect(result.code).toBe(1);
  });
});
