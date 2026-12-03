/**
 * @file src/engine/zones/__tests__/zoneCutTestUtils.ts
 * @description Ayudas de las pruebas del corte por zonas: corte del muñeco a nivel de Manifold (piezas con su grupo por
 * zona, para medir la superficie de cada zona y las tapas de corte), huella de una malla (determinismo), cierre de una
 * malla (estado de Manifold y aristas sin pareja), el objeto «Muñeco» con o sin una base suelta y el muñeco hueco (una
 * esfera restada en el torso) con los volúmenes de sus cuerpos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold } from 'manifold-3d';
import type { MeshData, SceneObject } from '../../../types/kura';
import { makeObject } from '../../__tests__/geometryTestUtils';
import type { EngineWarning } from '../../engineErrors';
import { initManifoldEngine, manifoldToMeshData, meshDataToManifold } from '../../manifoldKernel';
import { countUnpairedEdges } from '../../meshClosure';
import { resolveZonesInWorld } from '../resolveZones';
import type { ZonesBaseCache } from '../zoneBaseCache';
import { cutZones, type ZoneCutOutcome, type ZoneCutter } from '../zoneCutExecute';
import { buildZoneSolid, zoneAreas } from '../zoneSolid';
import type { ZoneRecipe, ZonesObjectResult } from '../zoneTypes';

export const BRANCHES: ZoneRecipe = { method: 'branches', sensitivity: 0.1, edits: [] };

/** El muñeco como objeto de escena llamado «Muñeco». */
export const mannequinObject = (mesh: MeshData, id = 'muneco'): SceneObject => ({ ...makeObject(id, mesh), name: 'Muñeco' });

/** Huella FNV-1a de los bits de posiciones e índices de una malla. */
export function meshHash(mesh: MeshData): string {
  let h = 0x811c9dc5;
  for (const arr of [new Uint32Array(mesh.positions.buffer, mesh.positions.byteOffset, mesh.positions.length), mesh.indices]) {
    for (let i = 0; i < arr.length; i++) {
      h ^= arr[i];
      h = Math.imul(h, 0x01000193) >>> 0;
    }
  }
  return `${mesh.indices.length}:${h.toString(16)}`;
}

/** Malla cerrada: Manifold la acepta sin error y no tiene aristas sin pareja. */
export async function isClosedSolid(mesh: MeshData): Promise<{ status: string; unpaired: number; volume: number }> {
  const wasm = await initManifoldEngine();
  const m = meshDataToManifold(wasm, mesh);
  try {
    return { status: m.status(), unpaired: countUnpairedEdges(mesh), volume: m.volume() };
  } finally {
    m.delete();
  }
}

export interface ManifoldCut {
  plan: ZonesObjectResult;
  outcome: ZoneCutOutcome;
  warnings: EngineWarning[];
  /** Superficie de cada zona en el sólido original. */
  zoneTotals: Float64Array;
  /** Superficie de cada zona en la pieza de `zone`. */
  areasOf: (zone: number) => Float64Array;
  /** Vértices de las tapas de corte (triángulos sin grupo de zona) de la pieza de `zone`, en mundo. */
  capVertices: (zone: number) => number[][];
  release: () => void;
}

/**
 * Corta `obj` con la receta a nivel de Manifold (sin uniones), para medir superficies y tapas. Con `cache`, la detección
 * base se comparte con otras corridas sobre la misma malla (como en el Worker).
 */
export async function cutAtManifoldLevel(
  obj: SceneObject, recipe = BRANCHES, minFragmentMm3 = 2000, cutter?: ZoneCutter, cache?: ZonesBaseCache,
): Promise<ManifoldCut> {
  const wasm = await initManifoldEngine();
  const { result: plan, mesh } = await resolveZonesInWorld(obj, recipe, { cache });
  const warnings: EngineWarning[] = [];
  const outcome = cutZones(wasm, { mesh, labels: plan.labels, zones: plan.zones, boundaries: plan.boundaries }, { minFragmentMm3, cutter }, warnings);
  // El sólido original con los mismos grupos (sus ids son otros: se compara por índice de zona).
  const original = buildZoneSolid(wasm, mesh, plan.labels, plan.zones.length);
  const zoneTotals = zoneAreas(original.solid, original).byZone;
  original.solid.delete();
  const { baseId, zoneCount } = outcome.groups;
  return {
    plan, outcome, warnings, zoneTotals,
    areasOf: (zone) => zoneAreas(outcome.pieces.get(zone)!, outcome.groups).byZone,
    capVertices: (zone) => {
      const g = outcome.pieces.get(zone)!.getMesh();
      const out: number[][] = [];
      for (let r = 0; r < (g.runOriginalID?.length ?? 0); r++) {
        const k = g.runOriginalID![r] - baseId;
        if (k >= 0 && k < zoneCount) continue;
        for (let i = g.runIndex![r]; i < g.runIndex![r + 1]; i++) {
          const v = g.triVerts[i] * g.numProp;
          out.push([g.vertProperties[v], g.vertProperties[v + 1], g.vertProperties[v + 2]]);
        }
      }
      return out;
    },
    release: () => {
      for (const m of outcome.pieces.values()) m.delete();
    },
  };
}

/** Centro de la cavidad del muñeco hueco (ejes internos: el torso, a 70 mm de altura) y su radio. */
export const HOLE_CENTER: [number, number, number] = [0, 70, 0];
export const HOLE_RADIUS = 8;

/** El muñeco `mesh` con una esfera de `HOLE_RADIUS` restada en el torso: la malla y los volúmenes (mm³). */
export async function hollowMannequin(mesh: MeshData): Promise<{ mesh: MeshData; volume: number; holeVolume: number }> {
  const wasm = await initManifoldEngine();
  const solid = meshDataToManifold(wasm, mesh);
  const hole = wasm.Manifold.sphere(HOLE_RADIUS, 48).translate(HOLE_CENTER);
  const hollow = solid.subtract(hole);
  try {
    return { mesh: manifoldToMeshData(hollow), volume: hollow.volume(), holeVolume: hole.volume() };
  } finally {
    for (const m of [solid, hole, hollow]) m.delete();
  }
}

/** Volúmenes de los cuerpos de `m` (`decompose`): una cavidad es un cuerpo de volumen negativo. */
export function bodyVolumes(m: Manifold): number[] {
  const comps = m.decompose();
  const out = comps.map((c) => c.volume());
  for (const c of comps) c.delete();
  return out;
}
