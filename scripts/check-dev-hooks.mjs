/**
 * @file scripts/check-dev-hooks.mjs
 * @description Comprueba que los ganchos solo de desarrollo no llegan al build publicado: el límite simulado de memoria
 * del WASM (`src/engine/devGrowLimit.ts`, que el Worker del motor instala y atiende solo bajo `import.meta.env.DEV`) lo
 * quita Vite, y la pieza de «Dividir por zonas» forzada abierta (`src/engine/zones/devOpenPiece.ts`, igual). Busca sus
 * marcas en los .js y .html de `dist/` y falla si aparece alguna (o si falta la carpeta). Antes
 * confirma que las marcas siguen escritas en el código fuente, para que un renombre no deje la comprobación vacía.
 * Corre al final de `npm run build`; suelta: `node scripts/check-dev-hooks.mjs [carpeta]` (por defecto `dist/`; la
 * prueba `mcp-server/src/__tests__/checkDevHooks.test.ts` le pasa una carpeta armada a mano).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = process.argv[2] ? resolve(process.argv[2]) : join(root, 'dist');

/** Marca → archivo fuente donde tiene que existir. */
const MARKS = {
  'kura-dev-grow-refusal': 'src/engine/devGrowLimit.ts',
  'kura-dev-grow-limit': 'src/engine/devGrowLimit.ts',
  'kura-dev-zones-open-piece': 'src/engine/zones/devOpenPiece.ts',
};

for (const [mark, file] of Object.entries(MARKS)) {
  if (!readFileSync(join(root, file), 'utf8').includes(mark)) {
    console.error(`check-dev-hooks: la marca «${mark}» ya no está en ${file}; actualiza este script.`);
    process.exit(1);
  }
}
if (!existsSync(dist)) {
  console.error(`check-dev-hooks: no existe ${dist}; corre antes \`vite build\`.`);
  process.exit(1);
}

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    // Los .map traen el fuente original (no se ejecutan): solo cuenta lo que corre.
    else if (/\.(m?js|html)$/.test(name)) yield path;
  }
}

const found = [];
let scanned = 0;
for (const path of files(dist)) {
  scanned++;
  const text = readFileSync(path, 'utf8');
  for (const mark of Object.keys(MARKS)) if (text.includes(mark)) found.push(`${relative(dist, path)}: ${mark}`);
}
if (found.length) {
  console.error(`check-dev-hooks: ganchos de desarrollo en el build:\n  ${found.join('\n  ')}`);
  process.exit(1);
}
console.log(`check-dev-hooks: ok (${scanned} archivos de ${relative(root, dist) || dist} sin ganchos de desarrollo).`);
