/**
 * @file src/engine/repair/holeLedger.ts
 * @description Registro de los agujeros que cierra Reparar, para que el informe cuente solo lo que queda en la malla
 * final. Cada tapa y cada costura de grieta recibe un id; los triángulos que agrega llevan ese id en `RepairWork.hole`
 * (paralelo a `src`, que `compactWork` mantiene). Al final cuenta como cerrado un agujero cuya tapa conserva algún
 * triángulo, o una grieta cosida cuyos vértices siguen en la malla; un agujero que se vuelve a abrir junto a lo que queda
 * de una tapa (porque se quitaron triángulos de ella) se suma a esa tapa, así tapar, quitar y volver a tapar cuenta uno.
 * Una tapa que se fue entera con su parte, o por degenerada, no cuenta.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { RepairWork } from './repairShells';

/** Lo que el informe dice de los agujeros cerrados, medido sobre la malla final. */
export interface HoleTally {
  /** Agujeros cerrados que siguen cerrados: tapas con algún triángulo y grietas cosidas cuyos vértices quedan. */
  filled: number;
  /** Triángulos de tapa y de costura que quedan en la malla. */
  added: number;
  /** Mayor lado (mm) de cada agujero tapado que queda, en el orden en que se taparon; sin las grietas cosidas. */
  cappedSizesMm: number[];
}

/** Sin agujero: el triángulo no lo agregó ninguna tapa ni costura. */
export const NO_HOLE = -1;

export class HoleLedger {
  private readonly parent: number[] = [];
  /** Tamaño de la tapa (mm), o `-1` en una costura. */
  private readonly sizeMm: number[] = [];
  /** Vértices de cada costura (con los fundidos ya reemplazados); vacío en una tapa. */
  private readonly crack: number[][] = [];

  private root(id: number): number {
    while (this.parent[id] !== id) {
      this.parent[id] = this.parent[this.parent[id]];
      id = this.parent[id];
    }
    return id;
  }

  /** Una tapa nueva. `nextTo`: ids de los triángulos de borde del bucle; si alguno es de otra tapa, es la misma. */
  openCap(sizeMm: number, nextTo: Iterable<number>): number {
    const id = this.parent.length;
    this.parent.push(id);
    this.sizeMm.push(sizeMm);
    this.crack.push([]);
    for (const other of nextTo) {
      if (other === NO_HOLE || this.sizeMm[other] < 0) continue;
      const [a, b] = [this.root(other), this.root(id)];
      if (a === b) continue;
      // Gana el id menor (el de la primera tapa): así el orden del informe es el del primer tapado.
      const [lo, hi] = a < b ? [a, b] : [b, a];
      this.parent[hi] = lo;
      this.sizeMm[lo] = Math.max(this.sizeMm[lo], this.sizeMm[hi]);
    }
    return id;
  }

  /** Una grieta cosida, con sus vértices tras fundir (`stitchCrack`). */
  openStitch(vertices: readonly number[]): number {
    const id = this.parent.length;
    this.parent.push(id);
    this.sizeMm.push(-1);
    this.crack.push([...vertices]);
    return id;
  }

  /** Lo que queda en `w` (llamar al final, con la malla ya sin los restos). */
  tally(w: Pick<RepairWork, 'p' | 'tris' | 'hole'>): HoleTally {
    const hole = w.hole ?? [];
    const alive = new Uint8Array(this.parent.length);
    let added = 0;
    for (const id of hole) {
      if (id === NO_HOLE) continue;
      added++;
      alive[this.root(id)] = 1;
    }
    if (this.crack.some((c) => c.length > 0)) {
      const used = new Uint8Array(w.p.length / 3);
      for (const v of w.tris) used[v] = 1;
      this.crack.forEach((c, id) => {
        if (c.some((v) => used[v])) alive[id] = 1;
      });
    }
    let filled = 0;
    const cappedSizesMm: number[] = [];
    for (let id = 0; id < this.parent.length; id++) {
      if (!alive[id] || this.root(id) !== id) continue;
      filled++;
      if (this.sizeMm[id] >= 0) cappedSizesMm.push(this.sizeMm[id]);
    }
    return { filled, added, cappedSizesMm };
  }
}
