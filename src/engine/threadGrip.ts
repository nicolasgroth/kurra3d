/**
 * @file src/engine/threadGrip.ts
 * @description Cuánto agarra una rosca con la holgura pedida: desde qué fracción se considera que ya no sirve, la mayor
 * holgura que todavía agarra y el aviso que lo dice. No cambia la geometría: usa los radios de `threads.ts`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { engineWarning, type EngineWarning } from './engineErrors';
import { OPERATION_RANGES } from './operationLimits';
import { SCREW_FIT_MIN_CLEARANCE_MM } from './screwFitLimits';
import { hexAcrossFlats, resolveThreadOptions, threadEngagement, threadRadii, type ResolvedThread, type ThreadRequest } from './threads';

/**
 * Fracción del engrane básico ISO (5/8·H) bajo la cual la rosca «casi no agarra». Las holguras por defecto del paso
 * grueso dejan 80 % o más; bajo un tercio, en las roscas chicas quedan menos de 0,1 mm de contacto por lado, que es
 * lo que varía una impresión FDM (`docs/DECISIONES.md`).
 */
export const THREAD_MIN_GRIP = 1 / 3;

/** Engrane de `spec` respecto del básico: 1 o cerca con holgura chica, 0 o negativo si las roscas no se alcanzan. */
export function threadGrip(spec: ResolvedThread): number {
  const { radialMm, basicMm } = threadEngagement(spec);
  return radialMm / basicMm;
}

/** El perno de `boltDiameterMm` casi no agarra en la hembra `female` (tuerca o agujero). */
export function isLooseThread(female: ResolvedThread, boltDiameterMm = female.diameterMm): boolean {
  const { radialMm, basicMm } = threadEngagement(female);
  return radialMm + (boltDiameterMm - female.diameterMm) / 2 < THREAD_MIN_GRIP * basicMm;
}

/** Mayor holgura (mm, a la centésima inferior) con que `spec` todavía agarra lo mínimo. */
export function maxGrippingClearanceMm(spec: ResolvedThread): number {
  const grips = (hundredths: number) => !isLooseThread({ ...spec, radialClearanceMm: hundredths / 100 });
  let hundredths = Math.round(spec.radialClearanceMm * 100);
  while (hundredths > 0 && !grips(hundredths)) hundredths--;
  return hundredths / 100;
}

/**
 * Alguna holgura que agarra deja además el juego mínimo entre flancos para que las piezas no se peguen al imprimir. En los
 * pasos muy finos no hay ninguna: con poca holgura se sueldan y con más ya no agarran.
 */
export function hasPrintableClearance(spec: ResolvedThread): boolean {
  const widest = maxGrippingClearanceMm({ ...spec, radialClearanceMm: OPERATION_RANGES.thread.clearanceMm.max });
  // Holgura normal de cada flanco: la mitad de la radial (flancos de 60°).
  return widest / 2 >= SCREW_FIT_MIN_CLEARANCE_MM;
}

/** La rosca de la tuerca llega hasta las caras planas del hexágono: la pieza sale perforada o en tiras. */
const piercesNut = (spec: ResolvedThread): boolean =>
  spec.kind === 'nut' && threadRadii(spec).tapMajor >= hexAcrossFlats(spec.diameterMm) / 2;

/** Avisos de una rosca con esas opciones (ninguno en un perno: la holgura va en la hembra). */
export function threadWarnings(options: ThreadRequest): EngineWarning[] {
  const spec = resolveThreadOptions(options);
  if (spec.kind === 'bolt' || !isLooseThread(spec)) return [];
  return [engineWarning('THREAD_LOW_GRIP', {
    clearanceMm: spec.radialClearanceMm,
    percent: Math.max(0, Math.floor(threadGrip(spec) * 100)),
    maxClearanceMm: maxGrippingClearanceMm(spec),
    ...(piercesNut(spec) ? { reason: 'pierced' } : {}),
  })];
}
