/**
 * @file src/engine/zones/zoneSplitGeometry.ts
 * @description Ejecución geométrica de «Dividir por zonas» (diseño, sección 5, paso 4): corta el objeto por las
 * fronteras del plan (`cutZones`) y arma una unión por cada corte con `buildTiltedJoint`, en el marco girado de su
 * plano (eje base = la mayor componente de la normal, que se orienta positiva: así ambas inclinaciones quedan dentro de
 * ±45°), con un registro de conectores por familia de planos paralelos. Machos en la pieza del lado negativo del plano y
 * alojamientos en la del positivo, como en Dividir. Después, la misma parte final que la división por rejilla con planos
 * inclinados (`completeSplit`: armado, piezas cerradas, avisos y tarugos sueltos; una pieza que no cierra pasa sus
 * uniones a pegar). Luego cada pieza con pellizcos o abierta pasa por la reparación verificada (`repairZonePieces`, con
 * sus avisos). Si alguna sigue abierta, `onOpenPieces` decide: 'cancel' es `ZONES_CUT_FAILED` (motivo `open`, con todas las
 * zonas abiertas) y no se devuelve nada; 'ask' (por omisión) y 'cut' devuelven todo con la lista `openPieces`, y quien aplica
 * decide (con 'ask' no se aplica nada). El resultado tiene la forma de `BedSplitResult`, con la zona de cada pieza. Las
 * piezas van en el orden de los ids de zona y se nombran por su id (`z2`; uno de más de 16 caracteres, `Z<n>`). El
 * cierre de cada malla se puede inyectar (`closeMesh`: pruebas) o fijar en el Worker de desarrollo
 * (`setZoneCloseOverride`, el gancho de `devOpenPiece.ts`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Vec3 } from '../../types/kura';
import { EngineError, type EngineWarning } from '../engineErrors';
import { initManifoldEngine } from '../manifoldKernel';
import { OPERATION_DEFAULTS } from '../operationLimits';
import type { SplitBody } from '../split/splitBodies';
import { completeSplit, markJoint, recordJoint, type CompletedJointInput } from '../split/splitComplete';
import type { SplitCloser } from '../split/splitFinish';
import { SPLIT_DEFAULTS } from '../split/splitPlan';
import { StageClock } from '../split/splitStageClock';
import { buildTiltedJoint, TiltRooms } from '../split/splitTiltedJoint';
import type { BedSplitExecuteOptions, BedSplitResult, SplitAxis, SplitConnectorOptions } from '../split/splitTypes';
import { forgetVoxelCache } from '../split/validateAssembly';
import { cutZones, type ZoneCutInput, type ZoneCutRecord, type ZoneCutter } from './zoneCutExecute';
import type { Plane } from './zoneLinalg';
import { repairZonePieces, ZONES_DEFAULT_ON_OPEN_PIECES, type ZoneOpenPiece, type ZonesOnOpenPieces } from './zonePieceRepair';

const AXES: SplitAxis[] = ['x', 'y', 'z'];
/** Largo máximo del código de una pieza (el de `metadata.split.code` en el `.kura`). */
const MAX_CODE_LENGTH = 16;

export interface ZoneSplitOptions extends BedSplitExecuteOptions {
  /** Cortador inyectado (pruebas); por omisión `splitByPlane`. */
  cutter?: ZoneCutter;
  /** Si una pieza sigue abierta tras reparar: 'ask' (por omisión), 'cut' o 'cancel' (ver cabecera). */
  onOpenPieces?: ZonesOnOpenPieces;
  /** Cierre de la malla de cada pieza (pruebas); por omisión el de Dividir o el gancho de desarrollo. */
  closeMesh?: SplitCloser;
}

/** Resultado de la división por zonas: el de Dividir más la zona (índice en `zones`) de cada pieza. */
export interface ZoneSplitResult extends BedSplitResult {
  partZones: number[];
  /** Piezas que siguieron abiertas tras reparar (vacía si ninguna). */
  openPieces: ZoneOpenPiece[];
}

/** Cierre fijado por el Worker de desarrollo (`devOpenPiece.ts`); `null` en producción. */
let closeOverride: SplitCloser | null = null;

/** Solo desarrollo: fija (o quita, con `null`) el cierre de las piezas de zonas en este proceso. */
export function setZoneCloseOverride(close: SplitCloser | null): void {
  closeOverride = close;
}

/** Código de la pieza de la zona `k`: su id, o `Z<k+1>` si no cabe en el código del proyecto. */
export function zonePartCode(id: string, k: number): string {
  return id.length <= MAX_CODE_LENGTH ? id : `Z${k + 1}`;
}

/** Plano con la normal orientada hacia su mayor componente positiva y su eje base. */
function orientPlane(plane: Plane): { plane: Plane; axis: SplitAxis; flipped: boolean } {
  const n = plane.normal;
  let a = 0;
  for (let k = 1; k < 3; k++) if (Math.abs(n[k]) > Math.abs(n[a])) a = k;
  const flipped = n[a] < 0;
  return {
    plane: flipped ? { normal: [-n[0], -n[1], -n[2]] as Vec3, offset: -plane.offset } : plane,
    axis: AXES[a],
    flipped,
  };
}

/** Coordenada del plano en su eje base, medida en el centro de la caja `bb` (la de la pieza). */
function planePosition(plane: Plane, axis: SplitAxis, bb: { min: ArrayLike<number>; max: ArrayLike<number> }): number {
  const a = AXES.indexOf(axis);
  let rest = plane.offset;
  for (let k = 0; k < 3; k++) if (k !== a) rest -= plane.normal[k] * (bb.min[k] + bb.max[k]) / 2;
  return rest / plane.normal[a];
}

type ZoneJoint = CompletedJointInput;

/** Divide el objeto (malla en mundo `input.mesh`) por sus zonas (ver cabecera). */
export async function executeZonesSplitGeometry(input: ZoneCutInput, options: ZoneSplitOptions = {}): Promise<ZoneSplitResult> {
  const t0 = performance.now();
  const wasm = await initManifoldEngine();
  const connector = options.connector ?? null;
  const warnings: EngineWarning[] = [];
  const clock = new StageClock();
  const outcome = cutZones(wasm, input, {
    minFragmentMm3: options.minFragmentMm3 ?? SPLIT_DEFAULTS.minFragmentMm3, cutter: options.cutter, onProgress: options.onProgress,
    shellUnionLimits: options.shellUnionLimits, shellUnionOp: options.shellUnionOp,
  }, warnings);
  clock.lap('cut');
  const order: SplitBody[] = [...outcome.pieces.keys()].sort((p, q) => p - q).map((z) => ({
    id: z, cell: [0, 0, 0], code: zonePartCode(input.zones[z].id, z), m: outcome.pieces.get(z)!, adds: [], subs: [], labels: [],
  }));
  const bodies = new Map(order.map((b) => [b.id, b]));
  try {
    const built = await buildZoneJoints(wasm, outcome.cuts, outcome.owner, bodies, connector, options, warnings);
    clock.lap('joints');
    const { joints, clearance, engraved } = built;
    // Lo mismo que Dividir con planos inclinados: armado, piezas cerradas, avisos y tarugos sueltos.
    const result = completeSplit({
      wasm, order, bodies, joints, connector, options, tilted: true, volumes: { source: outcome.sourceVolume, solid: outcome.solidVolume, clearance, engraved }, warnings, clock, t0,
      closeMesh: options.closeMesh ?? closeOverride ?? undefined, paint: outcome.paint,
    });
    // Pellizcos y piezas abiertas: reparación verificada; lo que siga abierto lo decide `onOpenPieces`.
    const zoneIds = order.map((b) => input.zones[b.id].id);
    const openPieces = await repairZonePieces(result.parts, zoneIds, result.warnings);
    clock.lap('repair');
    if (openPieces.length > 0 && (options.onOpenPieces ?? ZONES_DEFAULT_ON_OPEN_PIECES) === 'cancel') {
      throw new EngineError('ZONES_CUT_FAILED', { zones: openPieces.map((o) => zoneIds[o.part]).join(', '), reason: 'open' });
    }
    return { ...result, partZones: order.map((b) => b.id), openPieces, elapsedMs: performance.now() - t0 };
  } finally {
    forgetVoxelCache();
    for (const b of bodies.values()) {
      b.m.delete();
      for (const h of [...b.adds, ...b.subs]) h.delete();
    }
  }
}

/** Una unión por corte entre las piezas de sus dos zonas (las que se llevaron cada zona), en el orden de los cortes. */
async function buildZoneJoints(
  wasm: Awaited<ReturnType<typeof initManifoldEngine>>, cuts: readonly ZoneCutRecord[], owner: Int32Array, bodies: Map<number, SplitBody>,
  connector: SplitConnectorOptions | null, options: ZoneSplitOptions, warnings: EngineWarning[],
): Promise<{ joints: ZoneJoint[]; clearance: number; engraved: number }> {
  const joints: ZoneJoint[] = [];
  const rooms = new TiltRooms();
  let clearance = 0;
  let engraved = 0;
  for (const cut of cuts) {
    const { plane, axis, flipped } = orientPlane(cut.plane);
    const pieceBelow = (flipped ? -cut.side : cut.side) < 0;
    const low = bodies.get(owner[pieceBelow ? cut.piece : cut.other]);
    const high = bodies.get(owner[pieceBelow ? cut.other : cut.piece]);
    if (!low || !high || low === high) continue;
    const label = String(joints.length + 1);
    const before = markJoint(low, high);
    const made = await buildTiltedJoint(wasm, {
      low, high, axis, label, connector, lapHeightMm: connector?.lapHeightMm ?? SPLIT_DEFAULTS.lapHeightMm,
      labels: options.labels ?? 'none', labelPlacement: options.labelPlacement ?? 'auto',
      labelDepthMm: options.labelDepthMm ?? SPLIT_DEFAULTS.labelDepthMm, labelMinHeightMm: options.labelMinHeightMm ?? SPLIT_DEFAULTS.labelMinHeightMm,
      reinforce: options.reinforceWeakJoints ?? OPERATION_DEFAULTS.split.reinforceWeakJoints, dovetailThrough: options.assemblyAllowSurfaceChange === true,
    }, plane, rooms, warnings);
    if (!made) continue;
    const { out, area } = made;
    clearance += out.clearance;
    engraved += out.engraved;
    const position = planePosition(plane, axis, (bodies.get(owner[cut.piece]) ?? low).m.boundingBox());
    joints.push(recordJoint(low, high, before, out, { label, axis, position, contactAreaMm2: area, normal: plane.normal }));
  }
  return { joints, clearance, engraved };
}
