/**
 * @file src/engine/zones/zonePieceRepair.ts
 * @description Revisión final de las piezas de «Dividir por zonas», después del corte, las uniones y la limpieza de
 * Dividir. Cada pieza se clasifica en tiempo lineal: sana, con pellizcos (cerrada según la definición única,
 * `isMeshClosed`, pero con aristas no-manifold al soldar posiciones idénticas, `CLOSURE_WELD_MM`: dos hojas que se tocan
 * en una arista, que Manifold acepta por índice) o abierta. Las que tienen pellizcos o están abiertas pasan por la
 * reparación verificada del motor (`repairMeshVerified`, la misma de «Reparar malla»; si falla, también porque quitaría
 * todas las partes, la pieza sigue como estaba); el resultado se acepta solo si
 * queda cerrado, Manifold lo acepta (lo exige `repairMeshVerified`), su volumen cambia menos de 1 % respecto al sólido de
 * la pieza y ya no tiene pellizcos (una abierta que queda cerrada pero pellizcada también se acepta: cerró). Si no, la
 * pieza sigue como estaba. Avisos: uno `ZONES_PIECES_REPAIRED` con las zonas reparadas y su cantidad; uno
 * `ZONES_PIECE_PINCHED` por pieza que cierra pero conserva pellizcos (sin pregunta). Las que siguen abiertas se devuelven
 * (con sus aristas abiertas y el agujero mayor) para que el corte pregunte, corte igual o no corte (`onOpenPieces`); su
 * aviso es el de Dividir (`SPLIT_PART_NOT_CLOSED`), que se quita si la reparación las cerró.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { MeshData } from '../../types/kura';
import { engineWarning, isEngineError, type EngineWarning } from '../engineErrors';
import { signedVolumeMm3 } from '../meshOrientation';
import { diagnoseMesh, repairMeshVerified } from '../repair';
import { closureCounts, CLOSURE_WELD_MM, isMeshClosed } from '../repair/meshTopology';
import type { SplitPart } from '../split/splitTypes';

/** Qué hacer si una pieza sigue abierta tras reparar: preguntar (no aplica nada), cortar igual o no cortar. */
export const ZONES_ON_OPEN_PIECES = ['ask', 'cut', 'cancel'] as const;
export type ZonesOnOpenPieces = (typeof ZONES_ON_OPEN_PIECES)[number];
export const ZONES_DEFAULT_ON_OPEN_PIECES: ZonesOnOpenPieces = 'ask';

/** Cambio de volumen máximo (relativo al sólido de la pieza) para aceptar una reparación. */
export const ZONE_REPAIR_MAX_VOLUME_CHANGE = 0.01;

/** Pieza que sigue abierta tras la reparación. */
export interface ZoneOpenPiece {
  /** Índice en `parts`. */
  part: number;
  /** Aristas con una sola cara. */
  openEdges: number;
  /** Mayor lado de la caja del agujero más grande (mm). */
  holeSizeMm: number;
}

type PieceHealth = { state: 'ok' } | { state: 'pinched'; edges: number } | { state: 'open' };

/** Estado de una malla (ver cabecera). Lineal: una soldadura y, solo si no está limpia, la definición única. */
export function zonePieceHealth(mesh: Pick<MeshData, 'positions' | 'indices'>): PieceHealth {
  const welded = closureCounts(mesh.positions, mesh.indices, CLOSURE_WELD_MM);
  const clean = welded.boundaryEdges === 0 && welded.nonManifoldEdges === 0 && welded.misorientedEdges === 0 && welded.collapsedTriangles === 0;
  if (clean && mesh.indices.length >= 12) return { state: 'ok' };
  if (!isMeshClosed(mesh.positions, mesh.indices)) return { state: 'open' };
  return welded.nonManifoldEdges > 0 ? { state: 'pinched', edges: welded.nonManifoldEdges } : { state: 'ok' };
}

/** Malla reparada aceptable de `part` (ver cabecera), o `null`. */
async function acceptedRepair(part: SplitPart, wasOpen: boolean): Promise<MeshData | null> {
  let mesh: MeshData;
  try {
    mesh = (await repairMeshVerified(part.mesh)).mesh;
  } catch (err) {
    // No cerró, o quitaría todas las partes de la pieza: la pieza sigue como estaba.
    if (isEngineError(err) && (err.code === 'MESH_REPAIR_FAILED' || err.code === 'MESH_REPAIR_EMPTY')) return null;
    throw err;
  }
  const reference = Math.abs(part.volumeMm3);
  if (!(Math.abs(signedVolumeMm3(mesh) - part.volumeMm3) < ZONE_REPAIR_MAX_VOLUME_CHANGE * reference)) return null;
  const after = zonePieceHealth(mesh);
  return after.state === 'ok' || (wasOpen && after.state === 'pinched') ? mesh : null;
}

/**
 * Revisa y repara `parts` en su lugar (malla y volumen de las reparadas), agrega los avisos a `warnings` y devuelve las
 * piezas que siguen abiertas. `zoneIds[i]` es la zona de la pieza `i`.
 */
export async function repairZonePieces(parts: SplitPart[], zoneIds: readonly string[], warnings: EngineWarning[]): Promise<ZoneOpenPiece[]> {
  const repaired: string[] = [];
  const open: ZoneOpenPiece[] = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const before = zonePieceHealth(part.mesh);
    if (before.state === 'ok') continue;
    const fixed = await acceptedRepair(part, before.state === 'open');
    if (fixed) {
      parts[i] = { ...part, mesh: fixed, volumeMm3: signedVolumeMm3(fixed) };
      repaired.push(zoneIds[i]);
      if (before.state === 'open') dropWarning(warnings, 'SPLIT_PART_NOT_CLOSED', part.code);
    }
    const now = fixed ? zonePieceHealth(fixed) : before;
    if (now.state === 'pinched') warnings.push(engineWarning('ZONES_PIECE_PINCHED', { zone: zoneIds[i], edges: now.edges }));
    if (now.state === 'open') {
      const d = diagnoseMesh(part.mesh);
      open.push({ part: i, openEdges: d.boundaryEdges, holeSizeMm: Math.max(0, ...d.holes.map((h) => h.sizeMm)) });
      // Dividir ya lo avisa (y pasó sus uniones a pegar); si la pieza le llegó como cerrada, se avisa igual.
      if (!warnings.some((w) => w.code === 'SPLIT_PART_NOT_CLOSED' && w.params.code === part.code)) {
        warnings.push(engineWarning('SPLIT_PART_NOT_CLOSED', { code: part.code }));
      }
    }
  }
  if (repaired.length > 0) warnings.push(engineWarning('ZONES_PIECES_REPAIRED', { zones: repaired.join(', '), count: repaired.length }));
  return open;
}

function dropWarning(warnings: EngineWarning[], code: EngineWarning['code'], partCode: string): void {
  for (let k = warnings.length - 1; k >= 0; k--) if (warnings[k].code === code && warnings[k].params.code === partCode) warnings.splice(k, 1);
}
