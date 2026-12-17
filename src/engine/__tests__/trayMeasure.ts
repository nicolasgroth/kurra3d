/**
 * @file src/engine/__tests__/trayMeasure.ts
 * @description Medición de bandejas de un 3MF para las pruebas de «bandejas centradas al exportar a 3MF»: la caja XY de
 * lo impreso de cada placa del laminador, en coordenadas de su cama (mm, Z arriba, origen en la esquina de la cama de
 * la placa, según la rejilla de `slicerPlateGrid.ts`). Lee el archivo con el lector de la app sin los metadatos de
 * escena de Kurra Studio, es decir, como lo lee un laminador: ítems de build con su transformación y placas de
 * `Metadata/model_settings.config`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { unzipSync, zipSync } from 'fflate';
import { read3MF } from '../io/threeMfImport';
import { KURA_SCENE_PATH } from '../io/kuraSceneMeta';
import { slicerPlateCorner, type SlicerBed } from '../io/slicerPlateGrid';

/** Caja de una bandeja: [X mín, X máx, Y mín, Y máx] respecto de la esquina de su cama. */
export type TrayBox = [number, number, number, number];

const toBuffer = (b: Uint8Array) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;

/** El mismo 3MF sin `Metadata/kura_scene.json` (así se lee como lo ve un laminador). */
export function withoutKuraScene(bytes: Uint8Array): Uint8Array {
  const { [KURA_SCENE_PATH]: _drop, ...rest } = unzipSync(bytes);
  return zipSync(rest, { level: 0 });
}

/**
 * Caja de lo impreso (sin negativos) de cada placa del laminador del archivo, en el orden de las placas. Un archivo sin
 * placas da una sola caja con todo, respecto de la cama de la placa 1.
 */
export function trayBoxes(bytes: Uint8Array, bed: SlicerBed): TrayBox[] {
  const model = read3MF(toBuffer(bytes), 'bandejas.3mf');
  const plates = model.plates ?? [{ groups: [...new Set(model.parts.map((p) => p.group))] }];
  return plates.map((plate, index) => {
    const box: TrayBox = [Infinity, -Infinity, Infinity, -Infinity];
    for (const part of model.parts) {
      if (part.isHole || !plate.groups.includes(part.group)) continue;
      const [tx, , tz] = part.translation ?? [0, 0, 0];
      const p = part.mesh.positions;
      for (let i = 0; i < p.length; i += 3) {
        // Escena Y arriba -> archivo Z arriba: X = x, Y = −z.
        const x = p[i] + tx;
        const y = -(p[i + 2] + tz);
        box[0] = Math.min(box[0], x);
        box[1] = Math.max(box[1], x);
        box[2] = Math.min(box[2], y);
        box[3] = Math.max(box[3], y);
      }
    }
    const [cx, cy] = slicerPlateCorner(index, plates.length, bed);
    return [box[0] - cx, box[1] - cx, box[2] - cy, box[3] - cy];
  });
}
