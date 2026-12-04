/**
 * @file src/core/bus/splitStrategies.ts
 * @description Estrategias del planificador de «Dividir para imprimir» (`split_for_bed`, parámetro `strategy`): una sola
 * lista para el lector del bus, el esquema zod del servidor MCP y las vistas de forma del panel. `grid` (rejilla pareja)
 * es la de Dividir y la que se usa sin `strategy`; `natural` es «Por las partes de la figura» (`kura.split-natural`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { SplitStrategy } from '../../engine/split/splitTypes';

export const SPLIT_PLANNER_STRATEGIES = ['grid', 'natural'] as const satisfies readonly SplitStrategy[];

export type SplitPlannerStrategy = (typeof SPLIT_PLANNER_STRATEGIES)[number];

/** La que se usa sin `strategy` (y la que ofrece Dividir con las formas experimentales apagadas). */
export const DEFAULT_SPLIT_STRATEGY: SplitPlannerStrategy = 'grid';
