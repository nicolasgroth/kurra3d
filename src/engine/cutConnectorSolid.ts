/**
 * @file src/engine/cutConnectorSolid.ts
 * @description Sólido de un conector del corte por plano (dowel, peg, dovetail) orientado al eje de
 * corte. Lo comparten el corte por plano (`operations.ts`) y la división para la cama (`split/`). La
 * hembra de la clavija cuadrada es su macho corrido la tolerancia hacia afuera en cada cara.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { CutConnectorType, Vec3 } from '../types/kura';

/** Anclaje (mm) del conector dentro de la mitad que lo lleva, bajo el plano de corte. */
const CONNECTOR_EMBED_MM = 0.5;
/** Escala de la punta de la clavija cuadrada respecto de su base (macho). */
const PEG_TIP_SCALE = 0.85;

/**
 * Perfil de la clavija cuadrada: lado de la base (en `−embed`), largo total de la extrusión y
 * escala de la punta. El macho (`expand` 0) es el de siempre: lado 1,8·tamaño y punta al 85 %. Con
 * `expand` > 0 cada cara lateral se corre `expand` en su normal (la cara está inclinada, así que en
 * horizontal son `expand·√(1 + k²)`, con `k` la pendiente) y la punta sube `expand`.
 */
export function pegProfile(size: number, depth: number, expand: number): { side: number; length: number; topScale: number } {
  const maleSide = Math.max(0.4, size) * 1.8;
  const maleLength = Math.max(0.8, depth) + CONNECTOR_EMBED_MM;
  if (!(expand > 0)) return { side: maleSide, length: maleLength, topScale: PEG_TIP_SCALE };
  const slope = ((1 - PEG_TIP_SCALE) * maleSide) / 2 / maleLength;
  const baseHalf = maleSide / 2 + expand * Math.hypot(1, slope);
  const length = maleLength + expand;
  // Semilado de la punta = 0,85·semilado del macho + expand·(√(1 + k²) − k): siempre positivo, porque
  // √(1 + k²) > k para toda pendiente.
  const topHalf = baseHalf - slope * length;
  return { side: 2 * baseHalf, length, topScale: topHalf / baseHalf };
}

/**
 * Construye una pieza conectora individual orientada según el eje de corte.
 * El conector sobresale hacia +normal desde `cutCoord` hasta `cutCoord + depth`
 * con un anclaje de -0.5 mm embebido dentro de la mitad negativa para evitar caras coplanares.
 */
export function buildConnectorSolid(
  wasm: ManifoldToplevel,
  type: Exclude<CutConnectorType, 'none'>,
  axis: 'x' | 'y' | 'z',
  worldCenter: Vec3,
  size: number,
  depth: number,
  expandTolerance: number,
  /** Solo cola de milano: largo de deslizamiento (mm) en vez del espesor propio; p. ej. ranura pasante. */
  slideLengthMm?: number
): Manifold {
  const r = Math.max(0.4, size + expandTolerance);
  const h = Math.max(0.8, depth + expandTolerance);
  const embed = CONNECTOR_EMBED_MM;
  const totalLen = h + embed;

  const tempHandles: Array<{ delete: () => void }> = [];
  try {
    let localZ: Manifold;

    if (type === 'dowel') {
      const raw = wasm.Manifold.cylinder(totalLen, r, r, 24, false);
      tempHandles.push(raw);
      localZ = raw.translate([0, 0, -embed]);
      tempHandles.push(localZ);
    } else if (type === 'peg') {
      // Clavija cuadrada ligeramente cónica en la punta para facilitar el encastre manual. La hembra
      // (y el alojamiento con pared) es el macho desplazado `expandTolerance` hacia afuera,
      // perpendicular a cada cara: así la holgura es la tolerancia en toda la altura y en la punta.
      const peg = pegProfile(size, depth, expandTolerance);
      const cs = wasm.CrossSection.square([peg.side, peg.side], true);
      tempHandles.push(cs);
      const extruded = cs.extrude(peg.length, 0, 0, [peg.topScale, peg.topScale], false);
      tempHandles.push(extruded);
      localZ = extruded.translate([0, 0, -embed]);
      tempHandles.push(localZ);
    } else {
      // Dovetail (cola de milano): trapecio en XZ extruido en espesor Y y reorientado al eje de corte
      const neckHalf = Math.max(0.35, size * 0.55) + expandTolerance;
      const headHalf = Math.max(0.55, size * 0.95) + expandTolerance;
      const thick = slideLengthMm ?? Math.max(0.8, size * 1.3 + expandTolerance * 2);

      const profile: [number, number][] = [
        [-neckHalf, -embed],
        [neckHalf, -embed],
        [neckHalf, 0],
        [headHalf, h],
        [-headHalf, h],
        [-neckHalf, 0],
      ];
      const cs = wasm.CrossSection.ofPolygons([profile], 'Positive');
      tempHandles.push(cs);
      const extruded = cs.extrude(thick, 0, 0, [1, 1], true);
      tempHandles.push(extruded);
      // El perfil tiene su profundidad en el eje 2D +Y, así que rotamos +90° en X para que apunte a +Z
      localZ = extruded.rotate([90, 0, 0]);
      tempHandles.push(localZ);
    }

    let oriented: Manifold;
    if (axis === 'z') {
      oriented = localZ;
    } else if (axis === 'y') {
      // Rotar -90° en X lleva +Z a +Y
      oriented = localZ.rotate([-90, 0, 0]);
      tempHandles.push(oriented);
    } else {
      // Rotar +90° en Y lleva +Z a +X
      oriented = localZ.rotate([0, 90, 0]);
      tempHandles.push(oriented);
    }

    return oriented.translate(worldCenter);
  } finally {
    for (const handle of tempHandles) {
      handle.delete();
    }
  }
}
