/**
 * @file src/store/modules/split/splitFormsBehavior.ts
 * @description Comportamiento en el store de las formas experimentales de Dividir: «Cortes a mano»
 * (`kura.split-manual`, parámetro `cuts`) y «Por las partes de la figura» (`kura.split-natural`, `strategy: 'natural'`).
 * No traen comandos, acciones ni vistas propias: solo cierran un parámetro de `split_for_bed` (`commandOptions` del
 * manifiesto). Con el módulo apagado, el bus responde `module-disabled` nombrándolo antes de leer nada; encendido, el
 * comando lee el parámetro como siempre (`splitCommandSchemas.ts`). Que el comando de la app de verdad lea cada
 * parámetro cerrado lo comprueba `__tests__/commandOptionReads.test.ts`; en el servidor MCP, `splitModuleTools.test.ts`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ModuleBehavior } from '../moduleBehaviorTypes';

export const SPLIT_MANUAL_BEHAVIOR: ModuleBehavior = {};

export const SPLIT_NATURAL_BEHAVIOR: ModuleBehavior = {};
