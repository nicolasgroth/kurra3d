/**
 * @file src/engine/screwFitLimits.ts
 * @description Límites de la comprobación de enroscado que también usa el generador de roscas. Van aparte para que
 * `threadGrip.ts` y `screwFit.ts` no se importen entre sí.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

/** Holgura mínima (mm) que se pide para dar por buena la pareja impresa: menos que esto se suelda al imprimir. */
export const SCREW_FIT_MIN_CLEARANCE_MM = 0.1;
