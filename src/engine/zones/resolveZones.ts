/**
 * @file src/engine/zones/resolveZones.ts
 * @description Punto de entrada de «Dividir por zonas» (solo lectura): con la malla en mundo y la receta, detecta
 * (ramas o costuras), asigna ids deterministas (`z1…zn` por área decreciente), aplica las ediciones en orden y arma
 * el plan (`planZones`). En «Ramas» avisa qué cuerpos sueltos siguen enteros (`ZONES_BODIES_KEPT_WHOLE`). La misma
 * malla y la misma receta dan siempre las mismas etiquetas e ids, así que «Deshacer edición» es resolver la receta sin
 * su último paso. Ejes internos; la app y el MCP convierten en el borde.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { MeshData, SceneObject } from '../../types/kura';
import { EngineError } from '../engineErrors';
import { OPERATION_RANGES } from '../operationLimits';
import { worldMeshOf } from '../measure/objectMeasure';
import { detectBranchZones, detectSeamZones } from './zoneDetect';
import { keptWholeWarning, zoneBodies, type ZoneBodies } from './zoneBodies';
import { applyZoneEdits } from './zoneEdits';
import { labelAreas, type ZoneLabeling } from './zoneLabeling';
import { zonesBaseKey, type ZonesBaseCache } from './zoneBaseCache';
import { zonesMeshFingerprint } from './zoneFingerprint';
import { planZones } from './zonePlan';
import { buildZoneProxy, ZONE_PROXY_TRIANGLES, type ZoneProxy } from './zoneProxy';
import { buildZoneTopology, toOriginalLabels, type ZoneTopology } from './zoneTopology';
import type { ZoneBed, ZoneRecipe, ZonesObjectResult, ZonesResult, ZoneWarning } from './zoneTypes';

/** Desde cuántos triángulos «costuras» avisa que puede tardar minutos (hallazgo 1 del diseño). */
export const ZONES_SEAMS_SLOW_TRIANGLES = 500_000;

/**
 * Objeto a analizar: la detección trabaja con su malla en mundo; la de costuras (`detectStructuralRegions`) pide el
 * objeto entero.
 */
export type ZonesTarget = SceneObject;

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
  /**
   * Avance por fases (`zones:topology`, `zones:proxy`, `zones:detect`, `zones:edits`, `zones:plan`); tampoco viaja al
   * Worker: lo pone la tarea con el suyo.
   */
  onProgress?: (phase: string) => void;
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

/** Lo que «Ramas» comparte entre la detección y las ediciones: los cuerpos sueltos y la copia reducida (perezosa). */
interface BranchContext {
  bodies: ZoneBodies;
  proxy: () => Promise<ZoneProxy | null>;
}

function branchContext(topo: ZoneTopology, options: ResolveZonesOptions): BranchContext {
  let proxy: Promise<ZoneProxy | null> | undefined;
  return { bodies: zoneBodies(topo), proxy: () => (proxy ??= buildZoneProxy(topo, options.proxyTriangles ?? ZONE_PROXY_TRIANGLES)) };
}

/** Detección base (antes de las ediciones) con ids iniciales, y sobre cuántos triángulos de una copia se buscó (0 = la malla). */
async function detectBase(topo: ZoneTopology, mesh: MeshData, recipe: ZoneRecipe, options: ResolveZonesOptions, source?: SceneObject, branch?: BranchContext) {
  let labeling: ZoneLabeling;
  let proxyTriangles = 0;
  // Sin contexto de ramas, la receta es de «costuras».
  if (!branch) {
    if (!source) throw new EngineError('INVALID_PARAMETER', { name: 'object', value: 'none', min: 1, max: 1 });
    options.onProgress?.('zones:detect');
    labeling = await detectSeamZones(topo, { ...source, mesh });
  } else {
    if (topo.triangleCount > (options.proxyTriangles ?? ZONE_PROXY_TRIANGLES)) options.onProgress?.('zones:proxy');
    const proxy = await branch.proxy();
    proxyTriangles = proxy ? proxy.topo.triangleCount : 0;
    options.onProgress?.('zones:detect');
    labeling = detectBranchZones(topo, recipe.sensitivity, proxy, branch.bodies);
  }
  assignInitialIds(topo, labeling);
  return { labeling, proxyTriangles };
}

/** La detección base desde el caché de quien llama, o calculada y guardada en él. */
async function cachedBase(
  topo: ZoneTopology, mesh: MeshData, recipe: ZoneRecipe, options: ResolveZonesOptions, source?: SceneObject, meshKey?: string, branch?: BranchContext,
) {
  const cache = meshKey !== undefined ? options.cache : undefined;
  // La sensibilidad solo cuenta en «ramas»; «costuras» no la usa.
  const key = zonesBaseKey(`${meshKey}|${options.proxyTriangles ?? ''}`, recipe.method, recipe.method === 'branches' ? recipe.sensitivity : 0);
  const hit = cache?.get(key);
  if (hit && hit.labels.length === topo.triangleCount) {
    const labeling: ZoneLabeling = { labels: hit.labels, ids: hit.ids, cutPlanes: new Map() };
    return { labeling, proxyTriangles: hit.detectedTriangles };
  }
  const base = await detectBase(topo, mesh, recipe, options, source, branch);
  cache?.set(key, { labels: base.labeling.labels, ids: base.labeling.ids, detectedTriangles: base.proxyTriangles });
  return base;
}

/**
 * Zonas y plan de `mesh` (ya en mundo, ejes internos) con `recipe`. `source` es el objeto de esa malla (la detección
 * por costuras lo pide; con ella, se usa con `mesh` en su lugar). `meshKey` (la huella de la malla) habilita el caché
 * de la detección base de `options.cache`.
 */
export async function resolveZonesForMesh(
  mesh: MeshData,
  recipe: ZoneRecipe,
  options: ResolveZonesOptions = {},
  source?: SceneObject,
  meshKey?: string,
): Promise<ZonesResult> {
  if (mesh.indices.length < 3 || mesh.positions.length < 9) throw new EngineError('MESH_EMPTY', { operation: 'detect_zones' });
  checkSensitivity(recipe.sensitivity, 'sensitivity');
  recipe.edits.forEach((e, i) => {
    if (e.type === 'redivide' && e.sensitivity !== undefined) checkSensitivity(e.sensitivity, `edits[${i}].sensitivity`);
  });
  options.onProgress?.('zones:topology');
  const topo = buildZoneTopology(mesh);
  const warnings: ZoneWarning[] = [];
  if (recipe.method === 'seams' && topo.triangleCount > ZONES_SEAMS_SLOW_TRIANGLES) {
    warnings.push({ code: 'ZONES_SEAMS_SLOW', params: { triangles: topo.triangleCount } });
  }
  const branch = recipe.method === 'branches' ? branchContext(topo, options) : undefined;
  const { labeling, proxyTriangles } = await cachedBase(topo, mesh, recipe, options, source, meshKey, branch);
  options.onProgress?.('zones:edits');
  const edited = await applyZoneEdits(topo, labeling, recipe.edits, recipe.sensitivity, branch);
  const kept = branch ? keptWholeWarning(topo, branch.bodies, labeling) : null;
  if (kept) warnings.push(kept);
  const names = new Map(edited.names);
  for (const [zone, name] of Object.entries(recipe.names ?? {})) {
    if (!labeling.ids.includes(zone)) throw new EngineError('ZONES_UNKNOWN_NAMED_ZONE', { zone: zone.slice(0, 32) });
    names.set(zone, name);
  }
  options.onProgress?.('zones:plan');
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
  return (await resolveZonesInWorld(target, recipe, options)).result;
}

/** Como `resolveZones`, y además la malla en mundo con la que se resolvió (la que corta la ejecución). */
export async function resolveZonesInWorld(
  target: ZonesTarget, recipe: ZoneRecipe, options: ResolveZonesOptions = {},
): Promise<{ result: ZonesObjectResult; mesh: MeshData }> {
  const mesh = worldMeshOf(target);
  // Huella exacta (todos los vértices e índices): clave del caché y de `ZONES_STALE`.
  const meshFingerprint = zonesMeshFingerprint(mesh);
  if (options.expectFingerprint !== undefined && options.expectFingerprint !== meshFingerprint) {
    throw new EngineError('ZONES_STALE', { objectId: target.id.slice(0, 64) });
  }
  return { result: { ...(await resolveZonesForMesh(mesh, recipe, options, target, meshFingerprint)), meshFingerprint }, mesh };
}
