/**
 * @file src/engine/split/splitFinish.ts
 * @description Último paso de "dividir para imprimir": aplica a cada cuerpo sus sólidos (machos y
 * lengüetas sumados; alojamientos, ranuras y marcas restados), lo pasa a malla cerrada
 * (`closeSplitMesh`) y arma la pieza. Si una malla no cierra ni tras la limpieza, sus uniones pasan a
 * corte liso para pegar (sin conector ni solape, `SPLIT_JOINT_MESH_OPEN`) y se rehacen las piezas
 * afectadas; si aun así queda abierta (p. ej. por la marca), se avisa `SPLIT_PART_NOT_CLOSED`. Nunca
 * se entrega una pieza abierta en silencio. El cierre se puede inyectar (`SplitCloser`, por omisión `closeSplitMesh`): lo
 * usan las pruebas y el gancho de desarrollo de «Dividir por zonas» (`engine/zones/devOpenPiece.ts`); Dividir no lo cambia.
 * Con un modelo pintado (`SplitPaint`), cada pieza sale con la pintura de sus caras originales y lo nuevo (tapas,
 * conectores, marcas) del color base; el cierre conserva esos colores (`splitPaint.ts`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ManifoldToplevel } from 'manifold-3d';
import type { MeshData, Vec3 } from '../../types/kura';
import { engineWarning, type EngineWarning } from '../engineErrors';
import { normalizeMeshToBed } from '../primitives';
import { demoteToGlue, type PendingJoint } from './splitAssembly';
import type { SplitBody } from './splitBodies';
import { closeSplitMesh, type ClosedSplitMesh } from './splitMeshClean';
import { paintedMesh, type SplitPaint } from './splitPaint';
import type { SplitPart } from './splitTypes';

/** Cierre de la malla de una pieza (por omisión `closeSplitMesh`; el cuerpo, para los cierres inyectados). */
export type SplitCloser = (wasm: ManifoldToplevel, mesh: MeshData, body: SplitBody) => ClosedSplitMesh;

/** Cierre por omisión, con el registro de colores si el modelo está pintado. */
const defaultCloser = (paint?: SplitPaint): SplitCloser => (wasm, mesh) => closeSplitMesh(wasm, mesh, paint);

interface Built {
  mesh: MeshData;
  closed: boolean;
  repaired?: boolean;
  min: Vec3;
  max: Vec3;
  volume: number;
}

function buildBody(wasm: ManifoldToplevel, b: SplitBody, close: SplitCloser | undefined, paint: SplitPaint | undefined): Built {
  let m = b.m;
  if (b.adds.length > 0) {
    const u = wasm.Manifold.union([m, ...b.adds]);
    m = u;
  }
  if (b.subs.length > 0) {
    const cutter = wasm.Manifold.union(b.subs);
    const r = m.subtract(cutter);
    cutter.delete();
    if (m !== b.m) m.delete();
    m = r;
  }
  try {
    const { mesh, closed, repaired } = (close ?? defaultCloser(paint))(wasm, normalizeMeshToBed(paintedMesh(m, paint)), b);
    const bb = m.boundingBox();
    return { mesh, closed, repaired, min: bb.min as Vec3, max: bb.max as Vec3, volume: m.volume() };
  } finally {
    if (m !== b.m) m.delete();
  }
}

/**
 * Piezas terminadas (en el orden de `order`) e índice cuerpo → pieza. `clearanceDelta` (≤ 0) es la
 * holgura que dejan de quitar las uniones pasadas a pegar por malla abierta.
 */
export function finishParts(
  wasm: ManifoldToplevel,
  order: SplitBody[],
  joints: PendingJoint[],
  warnings: EngineWarning[],
  close?: SplitCloser,
  paint?: SplitPaint,
): { parts: SplitPart[]; index: Map<number, number>; clearanceDelta: number } {
  const bodies = new Map(order.map((b) => [b.id, b]));
  const built = new Map(order.map((b) => [b.id, buildBody(wasm, b, close, paint)]));
  let clearanceDelta = 0;
  const dirty = new Set<number>();
  for (const b of order) {
    if (built.get(b.id)!.closed) continue;
    for (const j of joints) {
      if ((j.low !== b.id && j.high !== b.id) || j.kind === 'glue') continue;
      clearanceDelta -= demoteToGlue(j, bodies.get(j.low)!, bodies.get(j.high)!);
      warnings.push(engineWarning('SPLIT_JOINT_MESH_OPEN', { label: j.label, a: bodies.get(j.low)!.code, b: bodies.get(j.high)!.code }));
      dirty.add(j.low);
      dirty.add(j.high);
    }
  }
  for (const id of dirty) built.set(id, buildBody(wasm, bodies.get(id)!, close, paint));
  const parts: SplitPart[] = [];
  const index = new Map<number, number>();
  for (const b of order) {
    const r = built.get(b.id)!;
    if (!r.closed) warnings.push(engineWarning('SPLIT_PART_NOT_CLOSED', { code: b.code }));
    else if (r.repaired) warnings.push(engineWarning('SPLIT_PART_REPAIRED', { code: b.code }));
    index.set(b.id, parts.length);
    parts.push(toPart(b, r));
  }
  return { parts, index, clearanceDelta };
}

function toPart(b: SplitBody, r: Built): SplitPart {
  return {
    code: b.code,
    cell: b.cell,
    mesh: r.mesh,
    assembly: { position: [(r.min[0] + r.max[0]) / 2, r.min[1], (r.min[2] + r.max[2]) / 2], rotation: [0, 0, 0] },
    bounds: { min: r.min, max: r.max },
    volumeMm3: r.volume,
    jointLabels: b.labels,
  };
}

/** Rehace en su lugar las piezas de los cuerpos `ids` (tras quitarles sólidos de conector), con la pintura `paint`. */
export function rebuildParts(
  wasm: ManifoldToplevel,
  bodies: Map<number, SplitBody>,
  ids: Iterable<number>,
  parts: SplitPart[],
  index: Map<number, number>,
  warnings: EngineWarning[],
  paint?: SplitPaint,
): void {
  for (const id of ids) {
    const b = bodies.get(id)!;
    const r = buildBody(wasm, b, undefined, paint);
    if (!r.closed) warnings.push(engineWarning('SPLIT_PART_NOT_CLOSED', { code: b.code }));
    else if (r.repaired) warnings.push(engineWarning('SPLIT_PART_REPAIRED', { code: b.code }));
    parts[index.get(id)!] = toPart(b, r);
  }
}
