/**
 * @file src/core/modules/splitNatural/manifest.ts
 * @description Manifiesto del módulo «Por las partes de la figura» (`kura.split-natural`, experimental, apagado por
 * defecto; decisión 3a del diseño de Dividir por zonas): la forma que corta en los estrechamientos de la figura y la
 * compuerta de `strategy: 'natural'` en `split_for_bed` (con el módulo apagado responde `module-disabled`). Requiere
 * `kura.split`. Se borrará cuando «Por zonas» pase a estable. Datos puros: la vista de la forma (ayuda y resumen)
 * vive en `components/modules/splitNatural/` y el cálculo en `engine/split/`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ModuleManifest } from '../moduleTypes';

export const SPLIT_NATURAL_MANIFEST = {
  id: 'kura.split-natural',
  name: 'split.strategy.natural',
  description: 'modules.splitNatural.description',
  version: '1.0.0',
  status: 'experimental',
  defaultEnabled: false,
  requires: ['kura.split'],
  contributes: {
    splitForms: [{ id: 'natural', label: 'split.strategy.natural', order: 20 }],
    commandOptions: [{ command: 'split_for_bed', option: 'strategy', value: 'natural' }],
  },
} as const satisfies ModuleManifest;
