/**
 * @file src/core/scene/plateSpread.ts
 * @description «Una placa por objeto» (función pura): deja cada pieza sólida en su propia placa y centrada sobre su
 * cama. Reutiliza las placas que ya no tienen a nadie más (la placa propia de la pieza primero) y crea las que
 * faltan. Las piezas bloqueadas, los negativos y las referencias no se tocan; los agregados ligados y los negativos
 * de grupo acompañan a su pieza (mismo traslado que «Mover a placa»). Una placa con una pieza que no participa
 * (p. ej. una bloqueada) no se reutiliza. Las partes de una pieza (mismo `pieceRef`) cuentan como un objeto: la parte
 * principal toma la placa y las otras la acompañan con el mismo traslado (una parte bloqueada deja fuera al bloque).
 * Con `keepPartsTogether: false` cada parte cuenta como un objeto y las que se mueven quedan sin vínculo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { SceneObject } from '../../types/kura';
import type { SceneLayout } from '../../types/plates';
import { footprintOf } from './freeSpot';
import { layoutPoseOf, type LayoutContext } from './layoutPoses';
import { partGetsPlate, pieceBlocks, releasedParts, unlinkParts, type PieceBlock } from './pieceLinks';
import { followersOf, movePiecesToPlate } from './plateMove';
import { assignable, createPlate, findPlate, nextPlateName, type PlateScene, type ProjectBed } from './plates';

export interface SpreadOptions {
  projectBed: ProjectBed;
  layout: SceneLayout;
  ctx: LayoutContext;
  /** Genera ids nuevos de placa. */
  makeId: () => string;
  /** Nombre por defecto «Placa N». */
  nameFor: (n: number) => string;
  /** false: cada parte de una pieza cuenta como un objeto y las que se mueven pierden el vínculo. Ausente = true. */
  keepPartsTogether?: boolean;
}

export interface SpreadResult {
  scene: PlateScene;
  /** Ids de las piezas que quedaron una por placa. */
  pieces: string[];
  /** Cuántas placas se crearon (la implícita que se vuelve explícita cuenta). */
  created: number;
  /** Piezas de dos o más partes que se separaron (solo con `keepPartsTogether: false`; si no, 0). */
  separated: number;
}

/** Bloques de pieza que cuentan (ninguno si no se mantienen juntas las partes). */
const blocksFor = (objects: readonly SceneObject[], keep: boolean | undefined) =>
  keep === false ? new Map<string, PieceBlock>() : pieceBlocks(objects);

/**
 * Piezas que participan: sólidas, no bloqueadas y que no son agregados de otra pieza. De una pieza de varias partes
 * participa solo su parte principal (si alguna de sus partes está pedida y ninguna está bloqueada).
 */
export function spreadCandidates(
  objects: readonly SceneObject[], ids: readonly string[], opts: Pick<SpreadOptions, 'keepPartsTogether'> = {},
): SceneObject[] {
  return candidatesIn(objects, ids, blocksFor(objects, opts.keepPartsTogether));
}

function candidatesIn(objects: readonly SceneObject[], ids: readonly string[], blocks: ReadonlyMap<string, PieceBlock>): SceneObject[] {
  const wanted = ids.length ? new Set(ids) : null;
  const seen = new Set<PieceBlock>();
  const out: SceneObject[] = [];
  for (const o of objects) {
    const block = blocks.get(o.id);
    if (!block) {
      if (assignable(o) && !o.metadata?.addon && (wanted === null || wanted.has(o.id))) out.push(o);
      continue;
    }
    if (seen.has(block)) continue;
    const members = [block.principal, ...block.others];
    if (wanted !== null && !members.some((m) => wanted.has(m.id))) continue;
    seen.add(block);
    if (assignable(block.principal) && !members.some((m) => m.locked)) out.push(block.principal);
  }
  // En el orden de la escena (la principal puede venir después de la parte que abrió su bloque).
  const index = new Map(objects.map((o, i) => [o.id, i]));
  return out.sort((a, b) => index.get(a.id)! - index.get(b.id)!);
}

/**
 * Piezas de dos o más partes que «una placa por objeto» separaría con `keepPartsTogether: false` (lo que el panel
 * anuncia antes de aplicar; no toca nada). 0 si no habría reparto (menos de dos participantes).
 */
export function spreadSeparatedPieces(objects: readonly SceneObject[], ids: readonly string[]): number {
  const pieces = candidatesIn(objects, ids, new Map());
  if (pieces.length < 2) return 0;
  return releasedParts(objects, [...pieces.map((o) => o.id), ...followersOf(objects, pieces).keys()]).pieces;
}

/** Traslada la pieza y sus acompañantes `(dx, dz)` en la pose de impresión (viva en imprimir, `restPose` en armado). */
function shift(objects: SceneObject[], ids: ReadonlySet<string>, dx: number, dz: number, layout: SceneLayout): SceneObject[] {
  const clean = (n: number) => (Math.abs(n) < 1e-9 ? 0 : n);
  return objects.map((o) => {
    if (!ids.has(o.id)) return o;
    if (layout === 'print') return { ...o, position: [clean(o.position[0] + dx), o.position[1], clean(o.position[2] + dz)] as SceneObject['position'] };
    if (!o.restPose) return o;
    const p = o.restPose.position;
    return { ...o, restPose: { ...o.restPose, position: [clean(p[0] + dx), p[1], clean(p[2] + dz)] as typeof p } };
  });
}

/** Centro [X, Z] de la huella de la pieza en su pose de impresión; null si no tiene malla medible. */
function printCenter(o: SceneObject, layout: SceneLayout): [number, number] | null {
  const pose = layout === 'print' ? { position: o.position, rotation: o.rotation } : o.restPose;
  if (!pose) return null;
  const fp = footprintOf(o.mesh, pose.position, pose.rotation, o.scale);
  return fp ? [(fp.minX + fp.maxX) / 2, (fp.minZ + fp.maxZ) / 2] : null;
}

/** Posición de impresión (la viva en imprimir; la guardada o derivada en armado). */
function printPosition(objects: readonly SceneObject[], o: SceneObject, opts: SpreadOptions): SceneObject['position'] {
  if (opts.layout === 'print') return o.position;
  return (o.restPose ?? layoutPoseOf(objects, o, 'assembly', 'print', opts.ctx)).position;
}

/**
 * Lleva las otras partes de una pieza (`parts`) con el mismo traslado que recibió su principal desde `start`, y les
 * da su placa (a las sólidas o con placa). En armado, la pose de impresión que falte se deriva antes de trasladar.
 */
function carryParts(
  objects: SceneObject[], parts: ReadonlySet<string>, principalId: string, start: SceneObject['position'], plateId: string, opts: SpreadOptions,
): SceneObject[] {
  if (parts.size === 0) return objects;
  const end = printPosition(objects, byIdIn(objects).get(principalId)!, opts);
  const dx = end[0] - start[0], dz = end[2] - start[2];
  const prepared = objects.map((o) => {
    if (!parts.has(o.id)) return o;
    const next: SceneObject = partGetsPlate(o) ? { ...o, plateRef: plateId } : o;
    return opts.layout === 'assembly' && !o.restPose ? { ...next, restPose: layoutPoseOf(objects, o, 'assembly', 'print', opts.ctx) } : next;
  });
  return shift(prepared, parts, dx, dz, opts.layout);
}

const byIdIn = (objects: readonly SceneObject[]) => new Map(objects.map((o) => [o.id, o]));

/** Deja cada pieza en su placa. null si hay menos de 2 piezas participantes o no se pueden crear las placas. */
export function spreadOnePlatePerObject(scene: PlateScene, ids: readonly string[], opts: SpreadOptions): SpreadResult | null {
  const blocks = blocksFor(scene.objects, opts.keepPartsTogether);
  const pieces = candidatesIn(scene.objects, ids, blocks);
  if (pieces.length < 2) return null;
  const pieceIds = new Set(pieces.map((o) => o.id));
  // Otras partes de cada pieza (y sus acompañantes): viajan con su principal. Lo que ya acompaña a la principal (sus
  // agregados, los negativos de su grupo, aunque sean partes) se mueve con ella y no se vuelve a trasladar.
  const partsOf = new Map(pieces.map((o) => {
    const others = blocks.get(o.id)?.others ?? [];
    const withLead = followersOf(scene.objects, [o]);
    const parts = [...others.map((x) => x.id), ...followersOf(scene.objects, others).keys()].filter((id) => !withLead.has(id));
    return [o.id, new Set(parts)] as const;
  }));
  const mine = new Set([...pieceIds, ...followersOf(scene.objects, pieces).keys(), ...[...partsOf.values()].flatMap((s) => [...s])]);

  let current = scene;
  let created = 0;
  const usableCount = (s: PlateScene) => s.plates.filter((p) => s.objects.every((o) => o.plateRef !== p.id || mine.has(o.id))).length;
  while (usableCount(current) < pieces.length) {
    const made = createPlate(current, {
      id: opts.makeId(), name: nextPlateName(current.plates, opts.nameFor), projectBed: opts.projectBed, implicit: { id: opts.makeId(), name: opts.nameFor(1) },
    });
    if (!made) return null;
    created += current.plates.length === 0 ? 2 : 1;
    current = made.scene;
  }

  // Reparto: cada pieza conserva su placa si es utilizable y nadie la tomó; el resto toma la primera libre.
  const usable = current.plates.filter((p) => current.objects.every((o) => o.plateRef !== p.id || mine.has(o.id)));
  const taken = new Set<string>();
  const dest = new Map<string, string>();
  for (const o of pieces) {
    const own = usable.find((p) => p.id === o.plateRef);
    if (own && !taken.has(own.id)) {
      taken.add(own.id);
      dest.set(o.id, own.id);
    }
  }
  for (const o of pieces) {
    if (dest.has(o.id)) continue;
    const free = usable.find((p) => !taken.has(p.id))!;
    taken.add(free.id);
    dest.set(o.id, free.id);
  }

  for (const o of pieces) {
    const plateId = dest.get(o.id)!;
    const start = printPosition(current.objects, byIdIn(current.objects).get(o.id)!, opts);
    const moved = movePiecesToPlate(current, [o.id], plateId, opts.layout, opts.ctx, opts.projectBed);
    if (moved) current = moved.scene;
    const now = byIdIn(current.objects).get(o.id)!;
    const plate = findPlate(current.plates, plateId)!;
    const centre = printCenter(now, opts.layout);
    if (!centre) continue;
    const group = new Set([o.id, ...followersOf(current.objects, [now]).keys()]);
    current = { objects: shift(current.objects, group, plate.origin[0] - centre[0], plate.origin[1] - centre[1], opts.layout), plates: current.plates };
    current = { objects: carryParts(current.objects, partsOf.get(o.id)!, o.id, start, plateId, opts), plates: current.plates };
  }
  if (opts.keepPartsTogether !== false) return { scene: current, pieces: pieces.map((o) => o.id), created, separated: 0 };
  // Partes sueltas: las que se movieron (piezas y acompañantes) pierden el vínculo; las quietas lo conservan.
  const released = releasedParts(scene.objects, mine);
  const objects = unlinkParts(current.objects, new Set(released.parts));
  return { scene: { objects, plates: current.plates }, pieces: pieces.map((o) => o.id), created, separated: released.pieces };
}
