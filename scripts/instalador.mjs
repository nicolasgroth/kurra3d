/**
 * @file scripts/instalador.mjs
 * @description `npm run instalador`: compila la app de escritorio (`tauri build`, lo mismo que `npm run tauri:build`) y
 * deja en `instaladores/` de la raíz los dos instaladores de Windows (.exe y .msi) de la versión recién compilada con su
 * `SHA256SUMS.txt`. Los instaladores de otras versiones se quitan de ahí al final, cuando los nuevos ya están copiados y
 * comprobados; cualquier otro archivo de la carpeta se conserva. Si falta alguno de los dos, no toca nada y falla.
 *
 * Sin compilar, solo ordenar lo ya compilado: `node scripts/instalador.mjs --solo-copiar [--desde <carpeta bundle>]
 * [--hacia <carpeta>]` (la prueba `mcp-server/src/__tests__/instalador.test.ts` usa carpetas con archivos de mentira).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const root = fileURLToPath(new URL('..', import.meta.url));
const { values: args } = parseArgs({
  options: { 'solo-copiar': { type: 'boolean', default: false }, desde: { type: 'string' }, hacia: { type: 'string' } },
});
const target = process.env.CARGO_TARGET_DIR ?? join(root, 'src-tauri', 'target');
const bundle = resolve(args.desde ?? join(target, 'release', 'bundle'));
const out = resolve(args.hacia ?? join(root, 'instaladores'));

const fail = (message) => {
  console.error(`instalador: ${message}`);
  process.exit(1);
};
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

if (!args['solo-copiar']) {
  const build = spawnSync('npm', ['run', 'tauri:build'], { cwd: root, stdio: 'inherit', shell: true });
  if (build.status !== 0) fail('la compilación falló; `instaladores/` queda como estaba.');
}

// El nombre de los archivos lo pone Tauri con estos dos datos: «Kurra Studio_0.6.1_x64-setup.exe».
const { productName, version } = JSON.parse(readFileSync(join(root, 'src-tauri', 'tauri.conf.json'), 'utf8'));
const KINDS = [{ dir: 'nsis', ext: '.exe' }, { dir: 'msi', ext: '.msi' }];
const isInstaller = (name) => name.startsWith(`${productName}_`) && KINDS.some((k) => name.endsWith(k.ext));

const built = KINDS.map(({ dir, ext }) => {
  const folder = join(bundle, dir);
  const names = existsSync(folder) ? readdirSync(folder).filter((n) => n.startsWith(`${productName}_${version}_`) && n.endsWith(ext)) : [];
  if (names.length !== 1) fail(`se esperaba un ${ext} de la versión ${version} en ${folder} y hay ${names.length}.`);
  return { name: names[0], from: join(folder, names[0]) };
});

mkdirSync(out, { recursive: true });
const sums = built.map(({ name, from }) => {
  const hash = sha256(from);
  copyFileSync(from, join(out, name));
  if (sha256(join(out, name)) !== hash) fail(`la copia de ${name} no es igual al original.`);
  return `${hash} *${name}\n`;
});
writeFileSync(join(out, 'SHA256SUMS.txt'), sums.join(''));
for (const name of readdirSync(out)) {
  if (isInstaller(name) && !built.some((b) => b.name === name)) rmSync(join(out, name));
}
console.log(`Instaladores ${version} en ${out}:\n${sums.join('')}`);
