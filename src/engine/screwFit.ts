/**
 * @file src/engine/screwFit.ts
 * @description Comprobación reutilizable de enroscado entre una pieza macho y una hembra (recipiente y tapa, perno y
 * tuerca, después el acople de tubería). Con la hembra en su posición enroscada final, la mueve hacia atrás por la
 * hélice (girar α y avanzar avance·α/2π) en varias posiciones y en cada una mide con Manifold el volumen de
 * intersección y la holgura mínima (`minGap`). El asiento (la cara donde la tapa llega a tope) se excluye de la
 * holgura con `clipBelowZ`: allí el contacto es a propósito. Eje de la rosca: Z por el origen. Entre dos mallas cualesquiera
 * (`checkScrewFitMeshes`) solo responde que enrosca lo que pudo comprobar; lo demás es `unchecked`, con su motivo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { MeshData, Vec3 } from '../types/kura';
import { requireNumberInRange } from './engineErrors';
import { initManifoldEngine, meshDataToManifold } from './manifoldKernel';
import { OPERATION_RANGES } from './operationLimits';
import { SCREW_FIT_MIN_CLEARANCE_MM } from './screwFitLimits';
import { screwGrip } from './screwGrip';
import { isPathClear, isThreadAxis, reachEachOther } from './screwPath';
import { withWasmScope, type WasmScope } from './wasmScope';

export { SCREW_FIT_MIN_CLEARANCE_MM };

const R = OPERATION_RANGES.screwFit;

/** Volumen de intersección (mm³) por debajo del cual se considera contacto, no interferencia. */
export const SCREW_FIT_INTERFERENCE_TOL_MM3 = 1e-3;
/** Lo que la hembra se puede encimar (mm) en la pieza donde se apoya, solo por el redondeo de las posiciones. */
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
  /** Vueltas donde se mide, desde 0. Por defecto, `samples` posiciones parejas. */
  readonly at?: readonly number[];
}

/**
 * `loose`: caben sin chocar, pero las roscas casi no se alcanzan (`threadGrip.ts`). Entre dos objetos de la escena, además:
 * `swapped` (el macho y la hembra vienen al revés), `mismatch` (dos roscas de medidas distintas, o dos del mismo tipo) y
 * `unchecked` (no se pudo comprobar: el motivo va en `reason`).
 */
export type ScrewFitStatus = 'ok' | 'tight' | 'loose' | 'interference' | 'swapped' | 'mismatch' | 'unchecked';

/**
 * Por qué quedó sin comprobar. `apart`: las piezas no están una dentro de la otra. `hole`: el agujero roscado todavía no se
 * resta. `axis`: alrededor de los ejes probados no hay una rosca que la hembra rodee. `path`: hay algo del macho muy cerca de
 * donde gira la hembra. `uneven`: agarra solo a un lado y no se sabe si es porque la hembra está corrida.
 */
export type ScrewFitUnchecked = 'apart' | 'hole' | 'axis' | 'path' | 'uneven';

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
  /** Solo con `status: 'unchecked'`. */
  readonly reason?: ScrewFitUnchecked;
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
export const asUnfit = (report: ScrewFitReport, status: Exclude<ScrewFitStatus, 'ok' | 'unchecked'>): ScrewFitReport =>
  report.status === 'interference' ? report : { ...report, status, fits: false };

/** Sin comprobar, con lo que se haya alcanzado a medir. */
const asUnchecked = (reason: ScrewFitUnchecked, report: Omit<ScrewFitReport, 'status' | 'fits'>): ScrewFitReport =>
  ({ ...report, status: 'unchecked', reason, fits: false });

/** Sin comprobar y sin nada medido. */
export const uncheckedFit = (reason: ScrewFitUnchecked): ScrewFitReport => asUnchecked(reason, { minClearanceMm: 0, maxInterferenceMm3: 0, positions: [] });

/** Posiciones por vuelta, como mínimo, entre dos piezas cualesquiera. */
const MIN_PER_TURN = 7;

/**
 * Vueltas donde se mide entre dos piezas cualesquiera: a lo menos `samples` posiciones, repartidas en un número por vuelta que
 * no comparte divisores con 4 ni con 6. Una tuerca cuadrada o hexagonal se ve igual cada cuarto o sexto de vuelta, y con esos
 * pasos sus esquinas no se prueban nunca.
 */
export function unscrewSteps(turns: number, samples: number): number[] {
  let perTurn = Math.max(MIN_PER_TURN, Math.ceil(samples / turns));
  while (perTurn % 2 === 0 || perTurn % 3 === 0) perTurn++;
  return Array.from({ length: Math.ceil(turns * perTurn - 1e-9) }, (_, k) => k / perTurn);
}

/** Volumen (mm³) en que se cruzan las piezas, sin contar lo que el redondeo hunde las puntas de la hembra en su asiento. */
function overlapMm3(scope: WasmScope, male: Manifold, female: Manifold): number {
  const common = scope.track(male.intersect(female));
  const volume = Math.max(0, common.volume());
  if (volume <= SCREW_FIT_INTERFERENCE_TOL_MM3) return volume;
  const { min, max } = female.boundingBox();
  const above = scope.track(common.trimByPlane([0, 0, 1], min[2] + SEAT_ROUNDING_MM));
  return Math.max(0, scope.track(above.trimByPlane([0, 0, -1], SEAT_ROUNDING_MM - max[2])).volume());
}

/**
 * Mide el enroscado de `female` (en su posición final) sobre `male`. No libera las entradas.
 * @throws EngineError `INVALID_PARAMETER` con avance, vueltas o posiciones fuera de rango.
 */
export function checkScrewFitSolids(wasm: ManifoldToplevel, male: Manifold, female: Manifold, options: ScrewFitOptions): ScrewFitReport {
  const lead = requireNumberInRange('leadMm', options.leadMm, R.leadMm.min, R.leadMm.max);
  const turns = requireNumberInRange('turns', options.turns, R.turns.min, R.turns.max);
  const samples = Math.round(requireNumberInRange('samples', options.samples ?? 6, R.samples.min, R.samples.max));
  const dir = options.direction ?? 1;
  const at = options.at ?? Array.from({ length: samples }, (_, k) => (turns * k) / samples);
  return withWasmScope((scope) => {
    const big = 1e5;
    const clip = options.clipBelowZ;
    const keepAbove = clip === undefined ? null : scope.track(scope.track(wasm.Manifold.cube([big, big, big], false)).translate([-big / 2, -big / 2, clip]));
    // El asiento se recorta una sola vez, en la posición final: la tapa recortada se mueve con su hélice.
    const maleClipped = keepAbove ? scope.track(male.intersect(keepAbove)) : male;
    const femaleClipped = keepAbove ? scope.track(female.intersect(keepAbove)) : female;
    const positions: ScrewFitPosition[] = [];
    const screwed = (m: Manifold, t: number) => scope.track(scope.track(m.rotate([0, 0, dir * 360 * t])).translate([0, 0, dir * lead * t]));
    const half = Math.floor(at.length / 2);
    for (const [k, t] of at.entries()) {
      const vol = overlapMm3(scope, male, screwed(female, t));
      const crossed = vol > SCREW_FIT_INTERFERENCE_TOL_MM3;
      const gap = crossed ? 0 : k === 0 || k === half ? maleClipped.minGap(screwed(femaleClipped, t), SCREW_FIT_SEARCH_MM) : null;
      positions.push({ turns: round(t, 4), interferenceMm3: round(vol, 4), clearanceMm: gap === null ? null : round(Math.min(gap, SCREW_FIT_SEARCH_MM), 3) });
    }
    const minClearanceMm = Math.min(...positions.flatMap((p) => (p.clearanceMm === null ? [] : [p.clearanceMm])));
    const maxInterferenceMm3 = Math.max(...positions.map((p) => p.interferenceMm3));
    const status = screwFitStatus(minClearanceMm, maxInterferenceMm3);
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
  return grip === 'apart' || grip === 'uneven' ? asUnchecked(grip, report) : asUnfit(report, grip);
}

export interface ScrewFitMeshOptions extends Omit<ScrewFitOptions, 'direction' | 'clipBelowZ' | 'at'> {
  /** Eje de la rosca en coordenadas de la malla (0 = X, 1 = Y, 2 = Z). */
  readonly axis: 0 | 1 | 2;
  /** Punto por donde pasa el eje (coordenadas de la malla). */
  readonly center: Vec3;
  /** Otro punto donde buscar el eje si por `center` no pasa (el centro de la hembra, si el macho no es simétrico). */
  readonly otherCenter?: Vec3;
  /**
   * Franja (mm) desde la cara de entrada de la hembra que no cuenta para la holgura: el asiento donde la tapa o la
   * tuerca llega a tope toca a propósito. Por defecto 0,3 mm. La interferencia se mide en toda la pieza.
   */
  readonly seatMm?: number;
  /** Agarre mínimo que se pide a la malla (`screwGrip.ts`). Por defecto `THREAD_MIN_GRIP`. */
  readonly minGrip?: number;
}

/** Lleva `axis` a Z y `center` al origen (permutación cíclica: conserva la lateralidad); `flip` gira 180° en X. */
function toAxisFrame(mesh: MeshData, axis: 0 | 1 | 2, center: Vec3, flip: boolean): MeshData {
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

/** Distancia al eje Z del punto más lejano de la malla. */
function reachOf({ positions }: MeshData): number {
  let reach = 0;
  for (let i = 0; i < positions.length; i += 3) reach = Math.max(reach, Math.hypot(positions[i], positions[i + 1]));
  return reach;
}

/**
 * Igual que `checkScrewFitSolids` para dos mallas cerradas ya colocadas en su posición enroscada (mismo marco), y mide además
 * que se agarren. La hembra se desenrosca hacia el extremo del macho que tiene más cerca; si por ahí choca (una tuerca
 * apoyada en la cabeza del perno), hacia el otro: basta con que pueda salir por un lado.
 *
 * Responde `ok` solo si el eje es el de la rosca, ninguna posición choca, las roscas agarran y no hay nada del macho donde gira
 * la hembra. Lo que no se pudo saber es `unchecked`, con su motivo.
 */
export async function checkScrewFitMeshes(male: MeshData, female: MeshData, options: ScrewFitMeshOptions): Promise<ScrewFitReport> {
  const wasm = await initManifoldEngine();
  const seat = requireNumberInRange('seatMm', options.seatMm ?? 0.3, 0, 10);
  const { leadMm: lead, turns, samples = 6 } = options;
  // Rechaza lo que está fuera de rango antes de calcular posiciones con eso.
  const range = { leadMm: requireNumberInRange('leadMm', lead, R.leadMm.min, R.leadMm.max), turns: requireNumberInRange('turns', turns, R.turns.min, R.turns.max) };
  const at = unscrewSteps(range.turns, requireNumberInRange('samples', samples, R.samples.min, R.samples.max));
  const inFrame = <T>(center: Vec3, flip: boolean, use: (m: Manifold, f: Manifold, reachMm: number) => T): T => withWasmScope((scope) => {
    const [m, f] = [male, female].map((mesh) => toAxisFrame(mesh, options.axis, center, flip));
    return use(scope.track(meshDataToManifold(wasm, m)), scope.track(meshDataToManifold(wasm, f)), reachOf(f));
  });
  const unscrew = (center: Vec3, flip: boolean) => inFrame(center, flip, (m, f, reachMm) => {
    const report = checkScrewFitSolids(wasm, m, f, { ...range, at, direction: 1, clipBelowZ: f.boundingBox().min[2] + seat });
    const gripped = withGrip(report, m, f, lead, options.minGrip);
    if (!gripped.fits || isPathClear(wasm, m, f, reachMm + SCREW_FIT_MIN_CLEARANCE_MM, lead * turns, SCREW_FIT_INTERFERENCE_TOL_MM3)) return gripped;
    return asUnchecked('path', gripped);
  });

  // Donde están, un choque no depende del eje ni del lado por donde salga; y si no se alcanzan, tampoco hay qué medir.
  const placed = inFrame(options.center, false, (m, f) =>
    reachEachOther(m, f, lead) ? checkScrewFitSolids(wasm, m, f, { ...range, at: [0], clipBelowZ: f.boundingBox().min[2] + seat }) : uncheckedFit('apart'));
  if (placed.status === 'interference' || placed.status === 'unchecked') return placed;
  const isAxis = (center: Vec3) => inFrame(center, false, (m, f) => isThreadAxis(m, f, lead) || isThreadAxis(f, m, lead));
  const center = [options.center, ...(options.otherCenter ? [options.otherCenter] : [])].find(isAxis);
  if (!center) return uncheckedFit('axis');

  const isNearBottom = axisMid(female, options.axis) < axisMid(male, options.axis);
  const first = unscrew(center, isNearBottom);
  if (first.status !== 'interference' && first.reason !== 'path') return first;
  const other = unscrew(center, !isNearBottom);
  if (other.status !== 'interference') return other;
  return first;
}
