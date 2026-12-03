/**
 * @file src/store/modules/split/splitFormsBehavior.ts
 * @description Comportamiento en el store de las formas experimentales de Dividir: «Cortes a mano»
 * (`kura.split-manual`, parámetro `cuts`) y «Por las partes de la figura» (`kura.split-natural`, `strategy: 'natural'`).
 * No traen comandos propios: enlazan el lector de cada parámetro que cierran (`commandOptions`), el mismo que usa
 * `split_for_bed`. Con el módulo apagado, el bus responde `module-disabled` nombrándolo antes de leer nada; el panel ya
 * no ofrece la forma (`components/modules/`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { readEnum, type RawParams } from '../../../core/bus/commandValidation';
import { readManualCuts } from '../../splitManualCutsParam';
import type { ModuleBehavior } from '../moduleBehaviorTypes';

/** Estrategias del planificador que acepta `split_for_bed` (la rejilla es la de Dividir). */
export const SPLIT_STRATEGIES = ['grid', 'natural'] as const;

export const SPLIT_MANUAL_BEHAVIOR: ModuleBehavior = {
  commandOptions: { 'split_for_bed:cuts': readManualCuts },
};

export const SPLIT_NATURAL_BEHAVIOR: ModuleBehavior = {
  commandOptions: { 'split_for_bed:strategy=natural': (p: RawParams) => readEnum(p, SPLIT_STRATEGIES, 'strategy') },
};
