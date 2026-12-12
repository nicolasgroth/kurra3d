/**
 * @file src/engine/zones/zoneSplit.ts
 * @description Entrada del corte de «Dividir por zonas» en el motor: resuelve la receta sobre la malla en mundo del
 * objeto (la misma detección, ediciones y plan que `detect_zones`; una huella distinta da `ZONES_STALE`), rechaza lo
 * que el plan no deja cortar (`MESH_INVALID`, `ZONES_CYCLE` con las zonas del ciclo, `ZONES_SINGLE`) y ejecuta el corte
 * con sus uniones (`executeZonesSplitGeometry`). No toca la escena: quien llama aplica el resultado en un solo paso.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { EngineError } from '../engineErrors';
import { resolveZonesInWorld, type ResolveZonesOptions, type ZonesTarget } from './resolveZones';
import { executeZonesSplitGeometry, type ZoneSplitOptions, type ZoneSplitResult } from './zoneSplitGeometry';
import type { ZoneRecipe, ZonesObjectResult } from './zoneTypes';

export interface SplitByZonesOptions {
  /** Cama, huella esperada y caché de la detección (como `detect_zones`). */
  resolve?: Omit<ResolveZonesOptions, 'onProgress'>;
  /** Uniones, marcas, fragmentos, validación de armado y cortador (como Dividir). */
  execute?: ZoneSplitOptions;
}

/** Error tipado si el plan no deja cortar (malla abierta, ciclo o una sola zona). */
export function assertZonesCuttable(plan: ZonesObjectResult): void {
  if (plan.cutBlockers.includes('MESH_INVALID')) throw new EngineError('MESH_INVALID', { cause: `${plan.mesh.openEdges} open edges` });
  if (plan.cutBlockers.includes('ZONES_CYCLE')) {
    const zones = plan.boundaries.filter((b) => b.status === 'cycle').map((b) => b.zones.join('–')).join(', ');
    throw new EngineError('ZONES_CYCLE', { zones });
  }
  if (plan.cutBlockers.includes('ZONES_SINGLE')) throw new EngineError('ZONES_SINGLE');
}

/** Plan y división por zonas de `target` con `recipe` (ver cabecera). */
export async function splitObjectByZones(
  target: ZonesTarget, recipe: ZoneRecipe, options: SplitByZonesOptions = {},
): Promise<{ plan: ZonesObjectResult; split: ZoneSplitResult }> {
  const { result: plan, mesh } = await resolveZonesInWorld(target, recipe, options.resolve);
  assertZonesCuttable(plan);
  const split = await executeZonesSplitGeometry(
    { mesh, labels: plan.labels, zones: plan.zones, boundaries: plan.boundaries, color: target.color }, options.execute,
  );
  return { plan, split };
}
