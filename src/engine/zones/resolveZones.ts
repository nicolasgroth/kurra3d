/**
 * @file src/engine/zones/resolveZones.ts
 * @description Punto de entrada de «Dividir por zonas» (solo lectura): con la malla en mundo y la receta, detecta
 * (ramas o costuras), asigna ids deterministas (`z1…zn` por área decreciente), aplica las ediciones en orden y arma
 * el plan (`planZones`). La misma malla y la misma receta dan siempre las mismas etiquetas e ids, así que «Deshacer
 * edición» es resolver la receta sin su último paso. Ejes internos; la app y el MCP convierten en el borde.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { MeshData, SceneObject } from '../../types/kura';
import { EngineError } from '../engineErrors';
import { OPERATION_RANGES } from '../operationLimits';
import { worldMeshOf } from '../measure/objectMeasure';
import { computeMeshFingerprint } from '../meshFingerprint';
import { detectBranchZones, detectSeamZones } from './zoneDetect';
import { applyZoneEdits } from './zoneEdits';
import { labelAreas, type ZoneLabeling } from './zoneLabeling';
import { zonesBaseKey, type ZonesBaseCache } from './zoneBaseCache';
import { planZones } from './zonePlan';
import { buildZoneProxy, ZONE_PROXY_TRIANGLES } from './zoneProxy';
import { buildZoneTopology, toOriginalLabels, type ZoneTopology } from './zoneTopology';
import type { ZoneBed, ZoneRecipe, ZonesObjectResult, ZonesResult, ZoneWarning } from './zoneTypes';

/** Desde cuántos triángulos «costuras» avisa que puede tardar minutos (hallazgo 1 del diseño). */
export const ZONES_SEAMS_SLOW_TRIANGLES = 500_000;

/** Objeto a analizar: su malla y su ubicación (la detección trabaja con la malla en mundo). */
export type ZonesTarget = Pick<SceneObject, 'id' | 'mesh' | 'position' | 'rotation' | 'scale'>;

export interface ResolveZonesOptions {
  bed?: ZoneBed;
  /** Huella de la malla en mundo con la que se armó la receta: si ya no coincide, `ZONES_STALE`. */
  expectFingerprint?: string;
  /** Sobre cuántos triángulos se buscan las ramas (más arriba, en una copia reducida); por omisión `ZONE_PROXY_TRIANGLES`. */
  proxyTriangles?: number;
  /**
   * Caché de la detección base de quien llama (no viaja al Worker: lo pone el Worker o el servidor MCP). Con él, las
   * ediciones sobre la misma malla, método y sensibilidad no vuelven a detectar.
   */
  cache?: ZonesBaseCache;
}

/** Renombra las etiquetas vivas a `z1…zn` por área decreciente (desempate: etiqueta provisional). */
function assignInitialIds(topo: ZoneTopology, labeling: ZoneLabeling): void {
  const areas = labelAreas(topo, labeling);
  const alive = labeling.ids.map((_, i) => i).filter((i) => labeling.ids[i] !== '');
  alive.sort((a, b) => areas[b] - areas[a] || a - b);
  const ids = labeling.ids.map(() => '');
  alive.forEach((label, k) => {
    ids[label] = `z${k + 1}`;
  });
  labeling.ids = ids;
}

function checkSensitivity(value: number, name: string): void {
  const r = OPERATION_RANGES.zones.sensitivity;
  if (!(Number.isFinite(value) && value >= r.min && value <= r.max)) {
    throw new EngineError('INVALID_PARAMETER', { name, value: String(value), min: r.min, max: r.max });
  }
}

/** Detección base (antes de las ediciones) con ids iniciales, y sobre cuántos triángulos de una copia se buscó (0 = la malla). */
async function detectBase(topo: ZoneTopology, mesh: MeshData, recipe: ZoneRecipe, options: ResolveZonesOptions, id: string) {
  let labeling: ZoneLabeling;
  let proxyTriangles = 0;
  if (recipe.method === 'seams') {
    // La detección por costuras solo lee `id` y `mesh` del objeto.
    labeling = await detectSeamZones(topo, { id, mesh } as SceneObject);
  } else {
    const proxy = await buildZoneProxy(topo, options.proxyTriangles ?? ZONE_PROXY_TRIANGLES);
    proxyTriangles = proxy ? proxy.topo.triangleCount : 0;
    labeling = detectBranchZones(topo, recipe.sensitivity, proxy);
  }
  assignInitialIds(topo, labeling);
  return { labeling, proxyTriangles };
}

/** La detección base desde el caché de quien llama, o calculada y guardada en él. */
async function cachedBase(topo: ZoneTopology, mesh: MeshData, recipe: ZoneRecipe, options: ResolveZonesOptions, id: string, meshKey?: string) {
  const cache = meshKey !== undefined ? options.cache : undefined;
  const key = zonesBaseKey(`${meshKey}|${options.proxyTriangles ?? ''}`, recipe.method, recipe.sensitivity);
  const hit = cache?.get(key);
  if (hit && hit.labels.length === topo.triangleCount) {
    return { labeling: { labels: hit.labels, ids: hit.ids, cutPlanes: new Map() } as ZoneLabeling, proxyTriangles: hit.detectedTriangles };
  }
  const base = await detectBase(topo, mesh, recipe, options, id);
  cache?.set(key, { labels: base.labeling.labels, ids: base.labeling.ids, detectedTriangles: base.proxyTriangles });
  return base;
}

/**
 * Zonas y plan de `mesh` (ya en mundo, ejes internos) con `recipe`; `id` nombra el objeto en la detección por costuras.
 * `meshKey` (la huella de la malla) habilita el caché de la detección base de `options.cache`.
 */
export async function resolveZonesForMesh(mesh: MeshData, recipe: ZoneRecipe, options: ResolveZonesOptions = {}, id = 'zones', meshKey?: string): Promise<ZonesResult> {
  if (mesh.indices.length < 3 || mesh.positions.length < 9) throw new EngineError('MESH_EMPTY', { operation: 'detect_zones' });
  checkSensitivity(recipe.sensitivity, 'sensitivity');
  recipe.edits.forEach((e, i) => {
    if (e.type === 'redivide' && e.sensitivity !== undefined) checkSensitivity(e.sensitivity, `edits[${i}].sensitivity`);
  });
  const topo = buildZoneTopology(mesh);
  const warnings: ZoneWarning[] = [];
  if (recipe.method === 'seams' && topo.triangleCount > ZONES_SEAMS_SLOW_TRIANGLES) {
    warnings.push({ code: 'ZONES_SEAMS_SLOW', params: { triangles: topo.triangleCount } });
  }
  const { labeling, proxyTriangles } = await cachedBase(topo, mesh, recipe, options, id, meshKey);
  const edited = applyZoneEdits(topo, labeling, recipe.edits, recipe.sensitivity);
  const names = new Map(edited.names);
  for (const [zone, name] of Object.entries(recipe.names ?? {})) {
    if (!labeling.ids.includes(zone)) throw new EngineError('ZONES_UNKNOWN_ZONE', { zone: zone.slice(0, 32), edit: -1 });
    names.set(zone, name);
  }
  const plan = planZones(topo, labeling, { bed: options.bed, names });
  const indexOfLabel = new Int32Array(labeling.ids.length).fill(-1);
  plan.order.forEach((label, i) => {
    indexOfLabel[label] = i;
  });
  const welded = new Int32Array(topo.triangleCount);
  for (let t = 0; t < topo.triangleCount; t++) welded[t] = indexOfLabel[labeling.labels[t]];
  return {
    zones: plan.zones, boundaries: plan.boundaries, warnings: [...warnings, ...edited.warnings, ...plan.warnings],
    canCut: plan.canCut, cutBlockers: plan.cutBlockers, mesh: proxyTriangles > 0 ? { ...plan.mesh, detectedTriangles: proxyTriangles } : plan.mesh, labels: toOriginalLabels(topo, welded),
  };
}

/**
 * Zonas de un objeto de la escena (su malla llevada a mundo) con la huella de esa malla. Una receta armada sobre otra
 * malla (el objeto cambió o se movió) no se aplica: `ZONES_STALE`.
 */
export async function resolveZones(target: ZonesTarget, recipe: ZoneRecipe, options: ResolveZonesOptions = {}): Promise<ZonesObjectResult> {
  const mesh = worldMeshOf(target);
  const meshFingerprint = computeMeshFingerprint(mesh);
  if (options.expectFingerprint !== undefined && options.expectFingerprint !== meshFingerprint) {
    throw new EngineError('ZONES_STALE', { objectId: target.id.slice(0, 64) });
  }
  return { ...(await resolveZonesForMesh(mesh, recipe, options, target.id, meshFingerprint)), meshFingerprint };
}

