/**
 * @file src/engine/repair/__tests__/holeLedger.test.ts
 * @description Registro de agujeros cerrados (`holeLedger.ts`) a través de lo que quita triángulos (`compactWork`): una
 * tapa que se va entera no cuenta; tapar, quitar parte de la tapa y volver a tapar junto a lo que quedó cuenta un agujero;
 * tapar, quitar la tapa entera (por degenerada) y volver a tapar también cuenta uno; una costura cuenta mientras sus
 * vértices sigan en la malla, y sus triángulos agregados solo si quedan.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { HoleLedger, NO_HOLE } from '../holeLedger';
import { compactWork, type RepairWork } from '../repairShells';

/** Malla de trabajo con `n` triángulos originales (sin agujero) sobre 12 vértices. */
function work(n: number): RepairWork {
  const tris = Array.from({ length: n * 3 }, (_, i) => i % 12);
  return { p: new Array(36).fill(0), tris, src: Array.from({ length: n }, (_, t) => t), hole: new Array(n).fill(NO_HOLE) };
}

/** Agrega `count` triángulos de tapa o costura con el id `id`. */
function add(w: RepairWork, id: number, count: number, verts = [0, 1, 2]): void {
  for (let k = 0; k < count; k++) {
    w.tris.push(...verts);
    w.src.push(0);
    w.hole!.push(id);
  }
}

const drop = (w: RepairWork, which: (t: number) => boolean) => compactWork(w, Uint8Array.from(w.src.map((_, t) => (which(t) ? 1 : 0))));

describe('Registro de agujeros cerrados', () => {
  it('una tapa que queda cuenta con su tamaño y sus triángulos', () => {
    const w = work(4);
    const ledger = new HoleLedger();
    add(w, ledger.openCap(30, [NO_HOLE, NO_HOLE]), 3);
    expect(ledger.tally(w)).toEqual({ filled: 1, added: 3, cappedSizesMm: [30] });
  });

  it('una tapa que se fue entera (con su parte) no cuenta', () => {
    const w = work(4);
    const ledger = new HoleLedger();
    add(w, ledger.openCap(60, [NO_HOLE]), 2);
    drop(w, (t) => t >= 2);
    expect(w.hole).toHaveLength(w.src.length);
    expect(ledger.tally(w)).toEqual({ filled: 0, added: 0, cappedSizesMm: [] });
  });

  it('tapar, quitar un triángulo de la tapa y volver a tapar junto a lo que quedó: un agujero', () => {
    const w = work(4);
    const ledger = new HoleLedger();
    const first = ledger.openCap(20, [NO_HOLE]);
    add(w, first, 3);
    drop(w, (t) => t === 5);
    // El bucle nuevo bordea triángulos originales y dos de la primera tapa.
    add(w, ledger.openCap(5, [NO_HOLE, first, first]), 1);
    expect(ledger.tally(w)).toEqual({ filled: 1, added: 3, cappedSizesMm: [20] });
  });

  it('tapar, quitar la tapa entera por degenerada y volver a tapar: un agujero', () => {
    const w = work(4);
    const ledger = new HoleLedger();
    add(w, ledger.openCap(20, [NO_HOLE]), 2);
    drop(w, (t) => t >= 4);
    add(w, ledger.openCap(20, [NO_HOLE]), 2);
    expect(ledger.tally(w)).toEqual({ filled: 1, added: 2, cappedSizesMm: [20] });
  });

  it('una costura cuenta mientras sus vértices queden, sin tamaño de tapa; sus triángulos, solo los que quedan', () => {
    const w = work(4);
    const ledger = new HoleLedger();
    add(w, ledger.openStitch([9, 10, 11]), 2, [9, 10, 11]);
    expect(ledger.tally(w)).toEqual({ filled: 1, added: 2, cappedSizesMm: [] });
    drop(w, (t) => t === 5);
    expect(ledger.tally(w)).toEqual({ filled: 1, added: 1, cappedSizesMm: [] });
    // Sin ningún triángulo que use sus vértices (su parte se quitó), no cuenta.
    drop(w, (t) => w.tris.slice(t * 3, t * 3 + 3).some((v) => v >= 9));
    expect(ledger.tally(w)).toEqual({ filled: 0, added: 0, cappedSizesMm: [] });
  });

  it('una tapa junto a lo que queda de una costura es otro agujero', () => {
    const w = work(4);
    const ledger = new HoleLedger();
    const stitch = ledger.openStitch([9, 10, 11]);
    add(w, stitch, 1, [9, 10, 11]);
    add(w, ledger.openCap(8, [stitch]), 2);
    expect(ledger.tally(w)).toEqual({ filled: 2, added: 3, cappedSizesMm: [8] });
  });
});
