/**
 * @file src/engine/__tests__/threeMfTrayCentering.test.ts
 * @description Bandejas centradas al exportar a 3MF (`docs/diseno/CENTRAR_BANDEJAS_3MF.md`): cuando las placas del
 * laminador salen de los grupos raíz, cada bandeja va centrada en su cama según la caja de lo que imprime; todo lo del
 * grupo (también ocultos, negativos y subgrupos) se mueve junto y el corrimiento viaja como `plateOffset` en
 * `Metadata/kura_scene.json`, así que al reabrir cada objeto vuelve a su lugar de mundo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { BRAND } from '../../brand';
import { parseKuraSceneMeta, type KuraSceneObjectMeta } from '../io/kuraSceneMeta';
import { exportSceneTo3MF } from '../io/threeMfExport';
import { trayBoxes, withoutKuraScene } from './trayMeasure';
import { TRAY_BED, TRAY_GROUPS, twoTrays } from './trayScenes';

const write = (piecesAsObjects?: false, unit: 'mm' | 'cm' = 'mm') =>
  exportSceneTo3MF(twoTrays(), unit, undefined, BRAND, { groups: TRAY_GROUPS }, undefined, undefined, { bed: TRAY_BED, ...(piecesAsObjects === false ? { piecesAsObjects } : {}) });
const sceneMeta = (bytes: Uint8Array) => parseKuraSceneMeta(strFromU8(unzipSync(bytes)['Metadata/kura_scene.json']), 100)!;
/** Posición de mundo guardada: la escrita más el corrimiento restado (como `kuraWorldPosition` de la app). */
const worldOf = (k: KuraSceneObjectMeta) => [k.position[0] + (k.plateOffset?.[0] ?? 0), k.position[1], k.position[2] + (k.plateOffset?.[1] ?? 0)];
const near = (a: readonly number[], b: readonly number[], tol = 1e-4) => a.forEach((v, k) => expect(Math.abs(v - b[k])).toBeLessThan(tol));

describe('bandejas de grupos raíz centradas en su cama', () => {
  it.each([[undefined], [false as const]])('piecesAsObjects %s: cada bandeja centrada, con su tamaño, dentro de la cama', (flag) => {
    const boxes = trayBoxes(withoutKuraScene(write(flag)), TRAY_BED);
    expect(boxes).toHaveLength(2);
    // Bandeja 1: lo impreso mide 120 × 60 (la oculta no cuenta); bandeja 2: 100 × 40 (el negativo no cuenta).
    near(boxes[0], [68, 188, 98, 158]);
    near(boxes[1], [78, 178, 108, 148]);
  });

  it('el corrimiento viaja como plateOffset y cada objeto vuelve a su lugar de mundo (ocultos y negativos incluidos)', () => {
    const meta = sceneMeta(write());
    const original = twoTrays();
    expect(meta.objects).toHaveLength(original.length);
    const byName = new Map(meta.objects.map((o) => [o.name, o]));
    for (const o of original) {
      const saved = byName.get(o.name)!;
      near(worldOf(saved), o.position, 1e-9);
      expect(saved.visible).toBe(o.visible);
      expect(saved.isHole).toBe(o.role === 'negative');
    }
    // Centro de lo impreso de cada bandeja en el mundo [X, Z]: bandeja 1 (−70, 0), bandeja 2 (50, 16).
    const offsetOf = (name: string) => byName.get(name)!.plateOffset;
    for (const name of ['B1 base', 'B1 logo', 'B1 suelta', 'B1 oculta']) expect(offsetOf(name)).toEqual([-70, 0]);
    for (const name of ['B2 base', 'B2 logo', 'B2 suelta', 'B2 hueco']) expect(offsetOf(name)).toEqual([50, 16]);
  });

  it('en otra unidad cada bandeja queda en el mismo lugar de su cama', () => {
    const boxes = trayBoxes(withoutKuraScene(write(undefined, 'cm')), TRAY_BED);
    near(boxes[0], [68, 188, 98, 158]);
    near(boxes[1], [78, 178, 108, 148]);
  });
});
