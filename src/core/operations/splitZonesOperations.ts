/**
 * @file src/core/operations/splitZonesOperations.ts
 * @description Operación pura de "dividir por zonas" (lote 2): resuelve la receta sobre el objeto (la misma detección,
 * ediciones y plan que `detect_zones`; huella distinta → `ZONES_STALE`), corta cada frontera en su orden con sus
 * uniones (`splitObjectByZones`) y pasa las piezas a la escena como Dividir (`splitPartsToScene`): armadas en su
 * lugar, con `metadata.split` (el código es la zona) y su ubicación de impresión en placas virtuales, nombradas por
 * zona (`ResultNaming.zonePart`). Nada toca la escena: devuelve un `SceneChange` que quien llama aplica en un paso. Si
 * una pieza sigue abierta tras la reparación del motor y `onOpenPieces` es 'ask' (por omisión), no arma objetos ni
 * cambio (`change: null`) y devuelve la pregunta: cada pieza abierta con su zona, sus aristas abiertas y su agujero
 * mayor; quien llama vuelve a pedir el corte con 'cut' o 'cancel'.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type * as engine from '../../engine';
import {
  splitObjectByZones, ZONES_DEFAULT_ON_OPEN_PIECES, type ResolveZonesOptions, type ZoneCutter, type ZoneRecipe, type ZonesBaseCache,
  type ZoneSplitOptions, type ZonesObjectResult,
} from '../../engine/zones';
import type { SceneObject } from '../../types/kura';
import type { OperationContext, SceneChange } from './operationTypes';
import { splitPartsToScene, type ExecuteBedSplitResult } from './splitOperations';

/** Argumentos de la tarea (viajan al Worker: sin funciones ni caché). */
export interface SplitByZonesTaskArgs {
  obj: SceneObject;
  recipe: ZoneRecipe;
  /** Cama de la detección (cabe o no cada pieza) y huella esperada. */
  resolve: Pick<ResolveZonesOptions, 'bed' | 'expectFingerprint'>;
  /** Uniones, marcas, fragmentos, validación de armado (como Dividir) y qué hacer con piezas abiertas. */
  execute: Omit<ZoneSplitOptions, 'onProgress' | 'cutter' | 'closeMesh'>;
  /** Cama de la disposición de impresión (placas virtuales). */
  bed: engine.SplitBed;
  layout?: engine.SplitLayoutOptions;
}

/** Lo que pone quien corre la tarea (no viaja al Worker). */
export interface SplitByZonesDeps {
  /** Caché de la detección base (el del Worker o el del servidor MCP). */
  cache?: ZonesBaseCache;
  /** Cortador de prueba (para inyectar un fallo). */
  cutter?: ZoneCutter;
}

/** Resultado: el de Dividir, más el plan (sin las etiquetas por triángulo) y la zona de cada pieza. */
export interface SplitByZonesResult extends ExecuteBedSplitResult {
  plan: Omit<ZonesObjectResult, 'labels'>;
  /** Zona de cada pieza de `parts` (mismo orden). */
  partZones: Array<{ id: string; name: string | null }>;
}

/** Pieza que sigue abierta tras la reparación (la pregunta de `onOpenPieces: 'ask'`). */
export interface SplitByZonesOpenPiece {
  zone: { id: string; name: string | null };
  /** Aristas con una sola cara. */
  openEdges: number;
  /** Mayor lado de la caja del agujero más grande (mm). */
  holeSizeMm: number;
}

/** Resultado sin aplicar nada: el plan y las piezas abiertas por las que se pregunta. */
export interface SplitByZonesAsked {
  plan: Omit<ZonesObjectResult, 'labels'>;
  question: { pieces: SplitByZonesOpenPiece[] };
}

/** Divide `obj` por sus zonas (ver cabecera). Avance por corte con `ctx.onProgress('cut:i/n')`. */
export async function executeSplitByZones(
  ctx: OperationContext,
  a: SplitByZonesTaskArgs,
  deps: SplitByZonesDeps = {},
): Promise<{ result: SplitByZonesResult; change: SceneChange } | { result: SplitByZonesAsked; change: null }> {
  const { plan, split } = await splitObjectByZones(a.obj, a.recipe, {
    resolve: { ...a.resolve, cache: deps.cache },
    execute: { ...a.execute, cutter: deps.cutter, onProgress: (done, total) => ctx.onProgress?.(`cut:${done}/${total}`) },
  });
  const zoneOf = (i: number) => plan.zones[split.partZones[i]];
  const { labels: _labels, ...planOut } = plan;
  if (split.openPieces.length > 0 && (a.execute.onOpenPieces ?? ZONES_DEFAULT_ON_OPEN_PIECES) === 'ask') {
    const pieces = split.openPieces.map((o) => ({ zone: { id: zoneOf(o.part).id, name: zoneOf(o.part).name }, openEdges: o.openEdges, holeSizeMm: o.holeSizeMm }));
    return { result: { plan: planOut, question: { pieces } }, change: null };
  }
  const { result, change } = splitPartsToScene(ctx, a.obj, split, {
    bed: a.bed,
    layout: a.layout,
    // Los avisos del plan (frontera no plana, corte sucio, pieza que no cabe) viajan en el plan, no como avisos del motor.
    warnings: [],
    name: (_part, i) => ctx.naming.zonePart(a.obj, zoneOf(i)),
  });
  return {
    result: { ...result, plan: planOut, partZones: split.partZones.map((_, i) => ({ id: zoneOf(i).id, name: zoneOf(i).name })) },
    change,
  };
}
