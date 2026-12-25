/**
 * @file mcp-server/src/objFiles.ts
 * @description Escritura en disco de un OBJ y su MTL, común a la exportación con la app y sin ella: elige para el MTL
 * un nombre que no use otro OBJ de la carpeta y reemplaza los dos archivos o ninguno.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { randomUUID } from 'node:crypto';
import { open, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import { objMaterialLibraries } from '../../src/engine/index';
import { objMaterialBase } from '../../src/utils/exportNaming';

/** Cuánto se lee de cada OBJ para saber qué MTL nombra: `mtllib` va al comienzo del archivo. */
const HEAD_BYTES = 64 * 1024;

/**
 * MTL que nombra un OBJ, en minúsculas (Windows y macOS no distinguen). Vacío si no nombra o no se puede leer. Una línea
 * `mtllib` puede traer un nombre con espacios o varios archivos, con comillas o con carpeta: se cuentan todas las lecturas,
 * porque de más solo cuesta un sufijo y de menos borra los colores de otro archivo.
 */
async function namedMaterials(objPath: string): Promise<string[]> {
  try {
    const file = await open(objPath, 'r');
    try {
      const { buffer, bytesRead } = await file.read(Buffer.alloc(HEAD_BYTES), 0, HEAD_BYTES, 0);
      return objMaterialLibraries(buffer.toString('utf8', 0, bytesRead))
        .flatMap((line) => [line, ...line.split(/\s+/)])
        .map((name) => name.replace(/["']/g, '').split(/[\\/]/).pop()!.toLowerCase());
    } finally {
      await file.close();
    }
  } catch {
    return [];
  }
}

/**
 * Nombre del `.mtl` para el OBJ que se escribirá en `objPath`: el suyo saneado, o con `-2`, `-3`… si otro OBJ de la
 * carpeta ya usa ese («mi losa.obj» y «mi_losa.obj» darían los dos `mi_losa.mtl` y el segundo borraría los colores
 * del primero). `isTaken` descarta además los que otra exportación en curso ya eligió.
 */
export async function freeMaterialFileName(objPath: string, isTaken: (fileName: string) => boolean = () => false): Promise<string> {
  const own = basename(objPath);
  const siblings = (await readdir(dirname(objPath)).catch(() => [] as string[]))
    .filter((name) => name !== own && extname(name).toLowerCase() === '.obj');
  const used = new Set<string>();
  for (const name of siblings) for (const mtl of await namedMaterials(join(dirname(objPath), name))) used.add(mtl);
  const base = objMaterialBase(own);
  let candidate = base;
  // El largo se recorta para que el sufijo sobreviva al tope de nombre (120) que aplica la app.
  for (let n = 2; used.has(`${candidate}.mtl`.toLowerCase()) || isTaken(`${candidate}.mtl`); n++) candidate = `${base.slice(0, 110)}-${n}`;
  return `${candidate}.mtl`;
}

/** MTL elegidos por exportaciones que aún no terminan de escribir (ruta en minúsculas) y el OBJ de cada una. */
const reserved = new Map<symbol, { mtl: string; obj: string }>();
/** Las elecciones van de a una: la siguiente ya ve lo que reservó la anterior. */
let choosing: Promise<unknown> = Promise.resolve();

/**
 * Como `freeMaterialFileName`, y aparta el nombre hasta llamar a `release`: dos exportaciones a la vez cuyos nombres se
 * sanean igual no eligen el mismo `.mtl` (ninguno de sus OBJ está aún en la carpeta para delatarlo). `release` se llama
 * siempre, haya escrito o no.
 */
export function reserveMaterialFileName(objPath: string): Promise<{ fileName: string; release: () => void }> {
  const choice = choosing.then(async () => {
    const obj = objPath.toLowerCase();
    const dir = dirname(objPath);
    // Antes de leer la carpeta: una que termine mientras se lee podría no verse ni aquí ni allá.
    const taken = new Set([...reserved.values()].filter((r) => r.obj !== obj).map((r) => r.mtl));
    const fileName = await freeMaterialFileName(objPath, (name) => taken.has(join(dir, name).toLowerCase()));
    const key = Symbol(fileName);
    reserved.set(key, { mtl: join(dir, fileName).toLowerCase(), obj });
    return { fileName, release: () => void reserved.delete(key) };
  });
  choosing = choice.catch(() => undefined);
  return choice;
}

/**
 * Reemplaza el OBJ y su MTL juntos: los dos se escriben primero en archivos temporales de la misma carpeta, y si el
 * OBJ no se puede reemplazar, el MTL vuelve a ser el que estaba.
 */
export async function writeObjPair(paths: { obj: string; mtl: string }, obj: Uint8Array, mtl: Uint8Array): Promise<void> {
  // Nombre corto y propio: sumado al del destino, uno largo pasaría el máximo del sistema de archivos.
  const id = randomUUID();
  const staged = { obj: join(dirname(paths.obj), `.${id}.obj.tmp`), mtl: join(dirname(paths.mtl), `.${id}.mtl.tmp`) };
  try {
    await writeFile(staged.mtl, mtl);
    await writeFile(staged.obj, obj);
    const previousMtl = await readFile(paths.mtl).catch((err: NodeJS.ErrnoException) => {
      if (err.code === 'ENOENT') return null;
      throw err;
    });
    await rename(staged.mtl, paths.mtl);
    try {
      await rename(staged.obj, paths.obj);
    } catch (err) {
      if (previousMtl) await writeFile(paths.mtl, previousMtl);
      else await rm(paths.mtl, { force: true });
      throw err;
    }
  } finally {
    await rm(staged.mtl, { force: true });
    await rm(staged.obj, { force: true });
  }
}
