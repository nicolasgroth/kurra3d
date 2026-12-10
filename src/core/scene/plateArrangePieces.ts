/**
 * @file src/core/scene/plateArrangePieces.ts
 * @description Bloques de pieza en «Repartir en placas» (lote fix/repartir-partes-juntas): las partes con el mismo
 * vínculo (`pieceRef`, `pieceLinks.ts`) se reparten como un bloque rígido cuyo líder es la parte principal y cuyas
 * otras partes viajan como acompañantes (igual que agregados y negativos). Aquí van las reglas de entrada del bloque
 * (alcance, bloqueos), quién acompaña a quién y la comprobación de «apoyar la cara plana» del bloque.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { SceneObject } from '../../types/kura';
import type { ScenePlate } from '../../types/plates';
import { isNegative, occupiesBed } from './objectRole';
import type { PieceBlock } from './pieceLinks';
import type { ArrangeSkippedReason } from './plateArrangeTypes';

/** Decisión sobre un bloque: si su principal entra al reparto y, si queda fuera por un bloqueo, qué se informa. */
export interface BlockEntry {
  lead: boolean;
  skipped?: { id: string; reason: ArrangeSkippedReason };
}

/**
 * Entrada de un bloque al reparto. Entra si alguna de sus partes está en el alcance (la selección pedida o, sin
 * selección, las visibles): una parte oculta viaja con su bloque. Si alguna parte está bloqueada o en una placa
 * bloqueada, el bloque completo queda fuera y se informa con el motivo de siempre, aunque el reparto sea de toda la
 * escena: a diferencia de una pieza suelta bloqueada, las otras partes del bloque están libres y no se mueven.
 */
export function blockEntry(block: PieceBlock, scoped: ReadonlySet<string> | null, platesById: ReadonlyMap<string, ScenePlate>): BlockEntry {
  const members = [block.principal, ...block.others];
  if (!members.some((m) => (scoped ? scoped.has(m.id) : m.visible))) return { lead: false };
  // Siempre se informa (también sin selección): las otras partes, aunque estén libres, quedan quietas por el bloqueo.
  const locked = members.find((m) => m.locked);
  if (locked) return { lead: false, skipped: { id: locked.id, reason: 'locked' } };
  const onLockedPlate = members.find((m) => m.plateRef !== undefined && platesById.get(m.plateRef)?.locked);
  if (onLockedPlate) return { lead: false, skipped: { id: onLockedPlate.id, reason: 'lockedPlate' } };
  return { lead: true };
}

/** Líder que mueve a `id`: él mismo si reparte, o la principal de su bloque si esta reparte. */
export function leadFor(id: string, leadIds: ReadonlySet<string>, blocks: ReadonlyMap<string, PieceBlock>): string | undefined {
  if (leadIds.has(id)) return id;
  const principal = blocks.get(id)?.principal.id;
  return principal !== undefined && leadIds.has(principal) ? principal : undefined;
}

/** Otras partes de los bloques que reparten, con su líder (para acompañar y para recibir los negativos del grupo). */
export function blockPartners(leads: readonly SceneObject[], blocks: ReadonlyMap<string, PieceBlock>): Array<{ part: SceneObject; lead: string }> {
  const out: Array<{ part: SceneObject; lead: string }> = [];
  for (const lead of leads) {
    const block = blocks.get(lead.id);
    if (block?.principal === lead) for (const part of block.others) out.push({ part, lead: lead.id });
  }
  return out;
}

/**
 * Tolerancia (mm) para decidir que una parte queda bajo la cara de apoyo de la principal. Las mallas son float32: a
 * 50–100 mm del origen el redondeo ya ronda 1e-5 mm, así que una parte al ras de la base (un texto incrustado en la
 * cara inferior) no debe contar como «debajo». 1 µm queda muy por debajo de cualquier capa impresa.
 */
const BELOW_EPS_MM = 1e-3;

/**
 * Con «apoyar la cara plana», el bloque gira rígido según la cara de la principal. Si con ese giro alguna otra parte
 * sólida quedaría más abajo que la principal, esa cara no es la base del bloque: se conserva la orientación (y el
 * informe lo dice en `keptOrientation`).
 */
export function blockSinksBelowLead(leadMinY: number, members: ReadonlyArray<{ obj: SceneObject; minY: number }>): boolean {
  return members.some((m) => occupiesBed(m.obj) && !isNegative(m.obj) && m.minY < leadMinY - BELOW_EPS_MM);
}
