/**
 * @file src/engine/repair/nestingDefaults.ts
 * @description Presupuesto por omisión del anidamiento de cáscaras de Reparar y del diagnóstico (`shellContainers.ts`),
 * y la forma de las opciones internas con que las pruebas lo achican. No se expone en `repair/index.ts` ni en MCP.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

/** Opciones internas del anidamiento (solo pruebas): lo que no se da sale de `NESTING_DEFAULTS`. */
export interface NestingOptions {
  workBudget?: number;
  workPerTriangle?: number;
}

/**
 * Presupuesto de trabajo de los rayos por llamada: el mayor entre `workBudget` y `workPerTriangle × triángulos de la
 * malla`, contado como trabajo real (pruebas rayo-triángulo hechas más lo que cuesta armar cada índice de rayos).
 * - `workBudget`: 40 millones. Medido el 13-dic-2026 en el equipo de desarrollo, unas 33 pruebas por microsegundo sin
 *   índice: alrededor de 1,2 s. Reparar llama tres veces (diagnóstico antes, la orientación y el diagnóstico después,
 *   este último solo si la malla cambió).
 * - `workPerTriangle`: 24 = 8 puntos × 3 rayos. Así siempre alcanza para decidir al menos un par completo probado sin
 *   índice (24 × triángulos del contenedor), sea cual sea el tamaño del cuerpo: un hueco dentro de un cuerpo de 2
 *   millones de triángulos se decide, y el tiempo sigue acotado en proporción al tamaño de la malla.
 * Con el índice de rayos (`shellRayIndex.ts`) cada punto prueba unas decenas de triángulos en vez de todos, así que
 * cientos de huecos dentro de un cuerpo grande caben de sobra.
 */
export const NESTING_DEFAULTS: Required<NestingOptions> = { workBudget: 40_000_000, workPerTriangle: 24 };
