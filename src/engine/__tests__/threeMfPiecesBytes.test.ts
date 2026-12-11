/**
 * @file src/engine/__tests__/threeMfPiecesBytes.test.ts
 * @description Criterio 7 del lote feat/exportar-piezas-3mf: con `piecesAsObjects: false`, y también cuando no hay
 * piezas de dos o más partes, el 3MF sale byte a byte como el de `main`. Los SHA-256 se fijaron con el escritor de
 * `main` (58805624) antes de tocarlo, sobre las escenas de `piecesExportScenes.ts`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { BRAND } from '../../brand';
import type { SceneObject } from '../../types/kura';
import { exportSceneTo3MF } from '../io/threeMfExport';
import { sha256, unlinked, writerCases, type WriterCase } from './piecesExportScenes';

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
