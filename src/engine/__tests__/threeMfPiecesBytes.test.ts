/**
 * @file src/engine/__tests__/threeMfPiecesBytes.test.ts
 * @description Criterio 7 del lote feat/exportar-piezas-3mf: con `piecesAsObjects: false`, y también cuando no hay
 * piezas de dos o más partes, el 3MF sale byte a byte como el de `main`. Los SHA-256 se fijaron con el escritor de
 * `main` (58805624) antes de tocarlo, sobre las escenas de `piecesExportScenes.ts`. Y el criterio 2 de «bandejas centradas
 * al exportar a 3MF»: con placas reales, con una sola bandeja o sin cama del laminador, el archivo es el de antes del
 * centrado (huellas fijadas con el escritor de 0fb4177e sobre `trayScenes.ts`); con dos bandejas y cama, cambia.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { BRAND } from '../../brand';
import type { SceneObject } from '../../types/kura';
import { exportSceneTo3MF } from '../io/threeMfExport';
import { sha256, unlinked, writerCases, type WriterCase } from './piecesExportScenes';
import { oneTray, TRAY_BED, TRAY_GROUPS, trayRealPlates, twoTrays } from './trayScenes';

/** Huellas del escritor de `main` («linked»: con vínculos; «unlinked»: los mismos objetos sin vínculo). */
const MAIN: Record<string, { linked: string; unlinked: string }> = {
  'vinculadas-cama': {
    linked: 'b663db36328f57289bee3f00676d3da81d078ec6e873168b187cd8787c1c6b38',
    unlinked: 'b663db36328f57289bee3f00676d3da81d078ec6e873168b187cd8787c1c6b38',
  },
  'vinculadas-minimo': {
    linked: '7f347b5319f89a07768f47c91e03a70384216b500b6b5218b86193f0f4e01752',
    unlinked: '7f347b5319f89a07768f47c91e03a70384216b500b6b5218b86193f0f4e01752',
  },
  placas: {
    linked: 'db540d03f88ecb2cc4875af718d532546bd61eecd4ff73ab4f8acf0776bb4d84',
    unlinked: 'db540d03f88ecb2cc4875af718d532546bd61eecd4ff73ab4f8acf0776bb4d84',
  },
  'escena-completa': {
    linked: '918e05199bcebbcb75c3e5619bd692b6a5f14ceb166b1d6e523d2f705a522a3b',
    unlinked: '4fc4a471db4ecc1fbd0f764871c0337a3bfee01ff32dfb10c8ea7e9abd9e3ce3',
  },
};

const write = (c: WriterCase, objects: SceneObject[], piecesAsObjects?: boolean) =>
  exportSceneTo3MF(
    objects, c.unit, undefined, c.brand ? BRAND : undefined, c.scene, c.layout, c.meta,
    piecesAsObjects === undefined ? c.slicer : { ...c.slicer, piecesAsObjects },
  );

describe('3MF byte a byte como en main', () => {
  it.each(writerCases().map((c) => [c.name, c] as const))('%s: con piecesAsObjects en falso', async (name, c) => {
    expect(await sha256(write(c, c.objects, false))).toBe(MAIN[name].linked);
  });

  it.each(writerCases().map((c) => [c.name, c] as const))('%s: sin piezas de dos o más partes (por defecto)', async (name, c) => {
    expect(await sha256(write(c, unlinked(c.objects)))).toBe(MAIN[name].unlinked);
    expect(await sha256(write(c, unlinked(c.objects), true))).toBe(MAIN[name].unlinked);
  });

  it.each(writerCases().map((c) => [c.name, c] as const))('%s: con piezas, por defecto el archivo cambia', async (name, c) => {
    expect(await sha256(write(c, c.objects))).not.toBe(MAIN[name].linked);
  });
});

/** Huellas del escritor previo al centrado de bandejas (0fb4177e), por defecto y con `piecesAsObjects` en falso. */
const BEFORE_CENTERING: Record<string, { pieces: string; separate: string }> = {
  'placas-reales': {
    pieces: 'b58f20e6177acf8ccf7db576e4eadb4827e8c4ca18a426e14f94c9294d69df45',
    separate: '5108f1e006ed421b47f03245e63bc5c34bf070f90289476c3e69675dbd483371',
  },
  'una-bandeja': {
    pieces: '07daa155309271dba41a127a9a5e44129a699170b3de34b3012bac6c45d2dc70',
    separate: '695e77b310e6c33b40aeccc0901346484b30403aac8ccdfc1e6dbcbce9bdae9b',
  },
  'sin-cama': {
    pieces: 'bce1dec546de77d68423c4a93c5a60c8b766a83288560686dd0c5437c0e80c74',
    separate: 'abcf8b660448165fe24139e72ae3c91005b1e691f93827bcb3f36f54336b0f99',
  },
  'dos-bandejas': {
    pieces: '41ab22e4d129b517651b7cf5600c910f4f0e15312a71dd23b155b042f00bb4fc',
    separate: '99f62bc6de27d75305f0721b2b30df6dcc31a6f31316271f4b89e105bdc2145e',
  },
};

function trayCase(name: string, piecesAsObjects?: false): Uint8Array {
  const flag = piecesAsObjects === false ? { piecesAsObjects } : {};
  const trays = twoTrays();
  const one = oneTray();
  if (name === 'placas-reales') return exportSceneTo3MF(trays, 'mm', undefined, BRAND, { groups: TRAY_GROUPS }, trayRealPlates(trays), undefined, { bed: TRAY_BED, ...flag });
  if (name === 'una-bandeja') return exportSceneTo3MF(one.objects, 'mm', undefined, BRAND, { groups: one.groups }, undefined, undefined, { bed: TRAY_BED, ...flag });
  if (name === 'sin-cama') return exportSceneTo3MF(trays, 'mm', undefined, BRAND, { groups: TRAY_GROUPS }, undefined, undefined, flag);
  return exportSceneTo3MF(trays, 'mm', undefined, BRAND, { groups: TRAY_GROUPS }, undefined, undefined, { bed: TRAY_BED, ...flag });
}

describe('bandejas centradas: el archivo solo cambia con dos o más bandejas de grupos y cama', () => {
  it.each(['placas-reales', 'una-bandeja', 'sin-cama'])('%s: byte a byte como antes del centrado', async (name) => {
    expect(await sha256(trayCase(name))).toBe(BEFORE_CENTERING[name].pieces);
    expect(await sha256(trayCase(name, false))).toBe(BEFORE_CENTERING[name].separate);
  });

  it('dos bandejas de grupos raíz con cama: cambia (cada una centrada en su cama)', async () => {
    expect(await sha256(trayCase('dos-bandejas'))).not.toBe(BEFORE_CENTERING['dos-bandejas'].pieces);
    expect(await sha256(trayCase('dos-bandejas', false))).not.toBe(BEFORE_CENTERING['dos-bandejas'].separate);
  });
});
