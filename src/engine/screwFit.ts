/**
 * @file src/engine/screwFit.ts
 * @description Comprobación reutilizable de enroscado entre una pieza macho y una hembra (recipiente y tapa, perno y
 * tuerca, después el acople de tubería). Con la hembra en su posición enroscada final, la mueve hacia atrás por la
 * hélice (girar α y avanzar avance·α/2π) en varias posiciones y en cada una mide con Manifold el volumen de
 * intersección y la holgura mínima (`minGap`). El asiento (la cara donde la tapa llega a tope) se excluye de la
 * holgura con `clipBelowZ`: allí el contacto es a propósito. Eje de la rosca: Z por el origen.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { MeshData } from '../types/kura';
import { requireNumberInRange } from './engineErrors';
import { initManifoldEngine, meshDataToManifold } from './manifoldKernel';
import { OPERATION_RANGES } from './operationLimits';
import { SCREW_FIT_MIN_CLEARANCE_MM } from './screwFitLimits';
import { screwGrip } from './screwGrip';
import { withWasmScope } from './wasmScope';

export { SCREW_FIT_MIN_CLEARANCE_MM };

const R = OPERATION_RANGES.screwFit;

/** Volumen de intersección (mm³) por debajo del cual se considera contacto, no interferencia. */
export const SCREW_FIT_INTERFERENCE_TOL_MM3 = 1e-3;
/** Lo que dos caras apoyadas se pueden encimar (mm) solo por el redondeo de las posiciones. */
const SEAT_ROUNDING_MM = 1e-4;
/** Tope de búsqueda de la holgura (mm): más lejos se informa este valor. */
export const SCREW_FIT_SEARCH_MM = 1;

export interface ScrewFitOptions {
  /** Avance por vuelta (mm). */
  readonly leadMm: number;
  /** Vueltas que se desenrosca la hembra para medir (las posiciones van de 0 a este valor, sin incluirlo). */
  readonly turns: number;
  /** Posiciones donde se mide la interferencia (incluida la final). Por defecto 6. */
  readonly samples?: number;
  /** +1 si la hembra sale hacia +Z (tapa arriba), −1 si sale hacia −Z. */
  readonly direction?: 1 | -1;
  /** Z bajo la cual no se mide holgura (asiento de la tapa). */
  readonly clipBelowZ?: number;
  /** Volumen (mm³) que todavía es contacto y no choque. Por defecto `SCREW_FIT_INTERFERENCE_TOL_MM3`. */
  readonly contactMm3?: number;
}

/**
 * `loose`: caben sin chocar, pero las roscas casi no se alcanzan (`threadGrip.ts`). Entre dos objetos de la escena, además:
 * `swapped` (el macho y la hembra vienen al revés), `mismatch` (dos roscas de medidas distintas, o dos del mismo tipo) y
 * `unchecked` (no están una dentro de la otra y de alguna no se conocen las medidas: el agarre queda sin comprobar).
 */
export type ScrewFitStatus = 'ok' | 'tight' | 'loose' | 'interference' | 'swapped' | 'mismatch' | 'unchecked';

export interface ScrewFitPosition {
  /** Vueltas desenroscadas desde la posición final. */
  readonly turns: number;
  readonly interferenceMm3: number;
  /**
   * Holgura mínima en esta posición, o null si no se midió: se mide en la posición final y a media carrera (la malla es
   * invariante ante el movimiento de tornillo, así que la holgura casi no cambia por la hélice; la interferencia sí se
   * mide en todas, porque es la que delata un perfil que no calza).
   */
  readonly clearanceMm: number | null;
}

export interface ScrewFitReport {
  readonly status: ScrewFitStatus;
  /** `true` solo con `status: 'ok'`. */
  readonly fits: boolean;
  /** Holgura mínima medida en todas las posiciones (mm, tope `SCREW_FIT_SEARCH_MM`). */
  readonly minClearanceMm: number;
  /** Mayor volumen de intersección (mm³). */
  readonly maxInterferenceMm3: number;
  readonly positions: readonly ScrewFitPosition[];
}

const round = (v: number, k: number) => Math.round(v * 10 ** k) / 10 ** k;

/** Estado según la peor posición. */
export function screwFitStatus(minClearanceMm: number, maxInterferenceMm3: number): ScrewFitStatus {
  if (maxInterferenceMm3 > SCREW_FIT_INTERFERENCE_TOL_MM3) return 'interference';
  if (minClearanceMm < SCREW_FIT_MIN_CLEARANCE_MM) return 'tight';
  return 'ok';
}

/** El mismo informe con un motivo para no enroscar aunque sobre holgura. Un choque se informa como choque. */
export const asUnfit = (report: ScrewFitReport, status: Exclude<ScrewFitStatus, 'ok'>): ScrewFitReport =>
  report.status === 'interference' ? report : { ...report, status, fits: false };

/**
 * Mide el enroscado de `female` (en su posición final) sobre `male`. No libera las entradas.
 * @throws EngineError `INVALID_PARAMETER` con avance, vueltas o posiciones fuera de rango.
 */
export function checkScrewFitSolids(wasm: ManifoldToplevel, male: Manifold, female: Manifold, options: ScrewFitOptions): ScrewFitReport {
  const lead = requireNumberInRange('leadMm', options.leadMm, R.leadMm.min, R.leadMm.max);
  const turns = requireNumberInRange('turns', options.turns, R.turns.min, R.turns.max);
  const samples = Math.round(requireNumberInRange('samples', options.samples ?? 6, R.samples.min, R.samples.max));
  const dir = options.direction ?? 1;
  const contact = options.contactMm3 ?? SCREW_FIT_INTERFERENCE_TOL_MM3;
  return withWasmScope((scope) => {
    const big = 1e5;
    const clip = options.clipBelowZ;
    const keepAbove = clip === undefined ? null : scope.track(scope.track(wasm.Manifold.cube([big, big, big], false)).translate([-big / 2, -big / 2, clip]));
    // El asiento se recorta una sola vez, en la posición final: la tapa recortada se mueve con su hélice.
    const maleClipped = keepAbove ? scope.track(male.intersect(keepAbove)) : male;
    const femaleClipped = keepAbove ? scope.track(female.intersect(keepAbove)) : female;
    const positions: ScrewFitPosition[] = [];
    const screwed = (m: Manifold, t: number) => scope.track(scope.track(m.rotate([0, 0, dir * 360 * t])).translate([0, 0, dir * lead * t]));
    const half = Math.floor(samples / 2);
    for (let k = 0; k < samples; k++) {
      const t = (turns * k) / samples;
      const vol = Math.max(0, scope.track(male.intersect(screwed(female, t))).volume());
      const measure = k === 0 || k === half || vol > contact;
      const gap = vol > contact ? 0 : measure ? maleClipped.minGap(screwed(femaleClipped, t), SCREW_FIT_SEARCH_MM) : null;
      positions.push({ turns: round(t, 4), interferenceMm3: round(vol, 4), clearanceMm: gap === null ? null : round(Math.min(gap, SCREW_FIT_SEARCH_MM), 3) });
    }
    const minClearanceMm = Math.min(...positions.flatMap((p) => (p.clearanceMm === null ? [] : [p.clearanceMm])));
    const maxInterferenceMm3 = Math.max(...positions.map((p) => p.interferenceMm3));
    const status = screwFitStatus(minClearanceMm, maxInterferenceMm3 > contact ? maxInterferenceMm3 : 0);
    return { status, fits: status === 'ok', minClearanceMm, maxInterferenceMm3, positions };
  });
}

/**
 * Completa el informe con el agarre (`screwGrip.ts`): que quepan sin chocar no basta para decir que enroscan. `minGrip` es
 * el agarre mínimo que se pide a la malla; por defecto `THREAD_MIN_GRIP`.
 */
export function withGrip(report: ScrewFitReport, male: Manifold, female: Manifold, leadMm: number, minGrip?: number): ScrewFitReport {
  if (report.status === 'interference') return report;
  const grip = screwGrip(male, female, leadMm, minGrip);
  if (grip === 'grips') return report;
  return asUnfit(report, grip === 'apart' ? 'unchecked' : grip);
}

export interface ScrewFitMeshOptions extends Omit<ScrewFitOptions, 'direction' | 'clipBelowZ'> {
  /** Eje de la rosca en coordenadas de la malla (0 = X, 1 = Y, 2 = Z). */
  readonly axis: 0 | 1 | 2;
  /** Punto por donde pasa el eje (coordenadas de la malla). */
  readonly center: readonly [number, number, number];
  /** Otro punto donde probar el eje si por `center` no enrosca (el centro de la hembra, si el macho no es simétrico). */
  readonly otherCenter?: readonly [number, number, number];
  /**
   * Franja (mm) desde la cara de entrada de la hembra que no cuenta para la holgura: el asiento donde la tapa o la
   * tuerca llega a tope toca a propósito. Por defecto 0,3 mm. La interferencia se mide en toda la pieza.
   */
  readonly seatMm?: number;
  /** Agarre mínimo que se pide a la malla (`screwGrip.ts`). Por defecto `THREAD_MIN_GRIP`. */
  readonly minGrip?: number;
}

/** Lleva `axis` a Z y `center` al origen (permutación cíclica: conserva la lateralidad); `flip` gira 180° en X. */
function toAxisFrame(mesh: MeshData, axis: 0 | 1 | 2, center: readonly [number, number, number], flip: boolean): MeshData {
  const p = mesh.positions;
  const out = new Float32Array(p.length);
  const a = (axis + 1) % 3;
  const b = (axis + 2) % 3;
  const s = flip ? -1 : 1;
  for (let i = 0; i < p.length; i += 3) {
    out[i] = p[i + a] - center[a];
    out[i + 1] = s * (p[i + b] - center[b]);
    out[i + 2] = s * (p[i + axis] - center[axis]);
  }
  return { positions: out, indices: mesh.indices };
}

/** Extremos de la malla en `axis`. */
function extent(mesh: MeshData, axis: number): readonly [lo: number, hi: number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = axis; i < mesh.positions.length; i += 3) {
    lo = Math.min(lo, mesh.positions[i]);
    hi = Math.max(hi, mesh.positions[i]);
  }
  return [lo, hi];
}

function axisMid(mesh: MeshData, axis: number): number {
  const [lo, hi] = extent(mesh, axis);
  return (lo + hi) / 2;
}

/**
 * Igual que `checkScrewFitSolids` para dos mallas cerradas ya colocadas en su posición enroscada (mismo marco), y mide además
 * que se agarren. La hembra se desenrosca hacia el extremo del macho que tiene más cerca; si por ahí choca (una tuerca
 * apoyada en la cabeza del perno), hacia el otro: basta con que pueda salir por un lado. Si nada sirve, vale el primer informe.
 */
export async function checkScrewFitMeshes(male: MeshData, female: MeshData, options: ScrewFitMeshOptions): Promise<ScrewFitReport> {
  const wasm = await initManifoldEngine();
  const seat = requireNumberInRange('seatMm', options.seatMm ?? 0.3, 0, 10);
  const [width, depth] = [1, 2].map((k) => extent(female, (options.axis + k) % 3)).map(([lo, hi]) => hi - lo);
  const contactMm3 = Math.max(SCREW_FIT_INTERFERENCE_TOL_MM3, SEAT_ROUNDING_MM * width * depth);
  const measure = (center: readonly [number, number, number], flip: boolean) => withWasmScope((scope) => {
    const ms = scope.track(meshDataToManifold(wasm, toAxisFrame(male, options.axis, center, flip)));
    const fs = scope.track(meshDataToManifold(wasm, toAxisFrame(female, options.axis, center, flip)));
    const report = checkScrewFitSolids(wasm, ms, fs, { ...options, direction: 1, clipBelowZ: fs.boundingBox().min[2] + seat, contactMm3 });
    return withGrip(report, ms, fs, options.leadMm, options.minGrip);
  });
  const isNearBottom = axisMid(female, options.axis) < axisMid(male, options.axis);
  const first = measure(options.center, isNearBottom);
  // Un choque donde están no depende del eje ni del lado por donde salga.
  if (first.positions[0].interferenceMm3 > contactMm3) return first;
  let report = first;
  for (const center of options.otherCenter ? [options.center, options.otherCenter] : [options.center]) {
    if (center !== options.center) report = measure(center, isNearBottom);
    if (report.status === 'interference') report = measure(center, !isNearBottom);
    if (report.status !== 'interference' && report.status !== 'unchecked') return report;
  }
  return first;
}
