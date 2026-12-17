/**
 * @file src/engine/simplify/simplifyBuiltSolid.ts
 * @description Sólido de un candidato de Simplificar con su malla y su BVH armados una sola vez (perezosos): la
 * desviación muestreada, el chequeo denso con corte, la densa exacta y la búsqueda de vértices lejanos del reintento
 * usan la misma malla y el mismo BVH (en 1,2 M triángulos cada BVH cuesta varios segundos). `BuiltSolidHold` retiene
 * los sólidos armados durante un tramo acotado (la sonda del piso de «Por tolerancia») y los libera al salir; fuera de
 * ese tramo no queda memoria WASM viva entre intentos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold } from 'manifold-3d';
import type { MeshBVH } from 'three-mesh-bvh';
import type { MeshData } from '../../types/kura';
import { bvhOf, manifoldMesh } from './simplifyDeviation';

/** Sólido con su malla y BVH perezosos (se arman la primera vez que se piden). Quien lo crea lo libera con `delete`. */
export class BuiltSolid {
  private meshCache?: MeshData;
  private bvhCache?: MeshBVH;

  constructor(readonly solid: Manifold) {}

  get mesh(): MeshData {
    return (this.meshCache ??= manifoldMesh(this.solid));
  }

  get bvh(): MeshBVH {
    return (this.bvhCache ??= bvhOf(this.mesh));
  }

  delete(): void {
    this.solid.delete();
  }
}

/** Sólidos retenidos por clave mientras dura `hold` (anidable); al salir del tramo más externo se liberan todos. */
export class BuiltSolidHold<K> {
  private depth = 0;
  private readonly kept = new Map<K, BuiltSolid>();

  get(key: K): BuiltSolid | undefined {
    return this.kept.get(key);
  }

  /** Retiene `built` para `key` si hay un tramo activo (true); si no, devuelve false y lo libera quien llama. */
  keep(key: K, built: BuiltSolid): boolean {
    if (this.depth === 0) return false;
    if (this.kept.get(key) !== built) this.kept.get(key)?.delete();
    this.kept.set(key, built);
    return true;
  }

  hold<T>(run: () => T): T {
    this.depth++;
    try {
      return run();
    } finally {
      if (--this.depth === 0) {
        for (const b of this.kept.values()) b.delete();
        this.kept.clear();
      }
    }
  }
}
