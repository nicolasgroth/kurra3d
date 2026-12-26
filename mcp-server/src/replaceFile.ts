/**
 * @file mcp-server/src/replaceFile.ts
 * @description Escribe un archivo completo o no lo toca: primero en un temporal de la misma carpeta, que después toma el
 * nombre del destino. Un corte a mitad de la escritura no deja el archivo anterior a medias.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { randomUUID } from 'node:crypto';
import { rename, rm, writeFile } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';

/** Temporal junto a `path`. Nombre corto y propio: sumado al del destino, uno largo pasaría el máximo del sistema. */
export const stagedPath = (path: string) => join(dirname(path), `.${randomUUID()}${extname(path)}.tmp`);

/** Reemplaza `path` por `data`. Si falla, queda el que había y no sobra el temporal. */
export async function replaceFile(path: string, data: Uint8Array): Promise<void> {
  const staged = stagedPath(path);
  try {
    await writeFile(staged, data);
    await rename(staged, path);
  } finally {
    await rm(staged, { force: true });
  }
}
