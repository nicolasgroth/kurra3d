/**
 * @file src/core/modules/splitManual/manifest.ts
 * @description Manifiesto del módulo Cortes a mano (`kura.split-manual`, experimental, apagado por defecto): la forma
 * «Cortes a mano» de Dividir (planos elegidos por el usuario, con inclinación) y la compuerta del parámetro `cuts` de
 * `split_for_bed`: con el módulo apagado, ese parámetro responde `module-disabled` nombrándolo. Requiere `kura.split`.
 * Datos puros: el editor de cortes vive en `components/split/SplitManualCutsEditor.tsx` (enlazado por
 * `components/modules/moduleComponents.tsx`) y el cálculo en `engine/split/splitManualCuts.ts`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ModuleManifest } from '../moduleTypes';

export const SPLIT_MANUAL_MANIFEST = {
  id: 'kura.split-manual',
  name: 'modules.splitManual.name',
  description: 'modules.splitManual.description',
  version: '1.0.0',
  status: 'experimental',
  defaultEnabled: false,
  requires: ['kura.split'],
  contributes: {
    splitForms: [{ id: 'manual', label: 'split.mode.manual', order: 30 }],
    commandOptions: [{ command: 'split_for_bed', option: 'cuts' }],
  },
} as const satisfies ModuleManifest;
