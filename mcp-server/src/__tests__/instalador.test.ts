/**
 * @file mcp-server/src/__tests__/instalador.test.ts
 * @description `scripts/instalador.mjs --solo-copiar` con archivos de mentira, sin compilar: deja los dos instaladores de
 * la versión actual con sus sumas, quita los de otras versiones y conserva lo demás; si falta uno, no toca la carpeta.
 * Vive en la suite del servidor MCP porque necesita Node (procesos y archivos), como `checkDevHooks.test.ts`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const { version } = JSON.parse(readFileSync(join(root, 'src-tauri/tauri.conf.json'), 'utf8')) as { version: string };
const EXE = `Kurra Studio_${version}_x64-setup.exe`;
const MSI = `Kurra Studio_${version}_x64_en-US.msi`;
let dir = '';

const put = (path: string, text: string) => {
  mkdirSync(join(dir, path, '..'), { recursive: true });
  writeFileSync(join(dir, path), text);
};
const run = () =>
  spawnSync(process.execPath, [join(root, 'scripts/instalador.mjs'), '--solo-copiar', '--desde', join(dir, 'bundle'), '--hacia', join(dir, 'salida')], { encoding: 'utf8' });
const output = () => readdirSync(join(dir, 'salida')).sort();

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kura-instalador-'));
  // Lo que queda de una versión anterior, en la compilación y en la carpeta de salida.
  put('bundle/nsis/Kurra Studio_0.0.1_x64-setup.exe', 'viejo');
  put('bundle/msi/Kurra Studio_0.0.1_x64_en-US.msi', 'viejo');
  put('salida/Kurra Studio_0.0.1_x64-setup.exe', 'viejo');
  put('salida/Kurra Studio_0.0.1_x64_en-US.msi', 'viejo');
  put('salida/SHA256SUMS.txt', 'viejo');
  put('salida/notas.txt', 'mías');
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('scripts/instalador.mjs', () => {
  it('copia los dos de la versión actual con sus sumas y quita los de otra versión', () => {
    put(`bundle/nsis/${EXE}`, 'exe nuevo');
    put(`bundle/msi/${MSI}`, 'msi nuevo');
    const res = run();
    expect(res.status, res.stderr).toBe(0);
    expect(output()).toEqual([EXE, MSI, 'SHA256SUMS.txt', 'notas.txt'].sort());
    const sum = (text: string) => createHash('sha256').update(text).digest('hex');
    expect(readFileSync(join(dir, 'salida/SHA256SUMS.txt'), 'utf8')).toBe(`${sum('exe nuevo')} *${EXE}\n${sum('msi nuevo')} *${MSI}\n`);
    expect(readFileSync(join(dir, 'salida', EXE), 'utf8')).toBe('exe nuevo');
  });

  it('si falta uno de los dos falla y deja la carpeta como estaba', () => {
    put(`bundle/nsis/${EXE}`, 'exe nuevo');
    const before = output();
    const res = run();
    expect(res.status).toBe(1);
    expect(res.stderr).toContain('.msi');
    expect(output()).toEqual(before);
    expect(readFileSync(join(dir, 'salida/SHA256SUMS.txt'), 'utf8')).toBe('viejo');
  });
});
