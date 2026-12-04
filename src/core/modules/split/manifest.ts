/**
 * @file src/core/modules/split/manifest.ts
 * @description Manifiesto del módulo Dividir (`kura.split`, estable): la acción «Dividir para imprimir…» del menú
 * «Acciones» (grupo «Preparar», tras «Ahuecar», Shift+C), que abre el panel de Dividir; el comando de escritura
 * `split_for_bed` con su herramienta MCP `kura_split_for_bed`; y la forma base «Rejilla pareja» del selector de
 * forma. Las otras formas («Cortes a mano», «Por las partes de la figura», «Por zonas») son módulos propios que lo
 * requieren. Datos puros: el comportamiento vive en `store/modules/split/`, el panel y el icono en
 * `components/modules/` (con `components/split/`), el cálculo en `engine/split/` y la herramienta en
 * `mcp-server/src/modules/splitTools.ts`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ModuleManifest } from '../moduleTypes';

export const SPLIT_MANIFEST = {
  id: 'kura.split',
  name: 'split.open',
  description: 'modules.split.description',
  version: '1.0.0',
  status: 'stable',
  defaultEnabled: true,
  contributes: {
    // Sin `engine` ni `panel`: abre su propio panel flotante (como antes) y se ofrece aunque corra otra operación.
    actions: [
      {
        id: 'splitForBed',
        group: 'prepare',
        after: 'hollow',
        label: 'rediseno.action.splitForBed',
        // Palabras de la paleta (las que tenía su entrada propia antes del módulo).
        keywords: 'dividir imprimir cama piezas trozos grande split bed tiles print',
        shortcut: { label: 'Shift+C', keys: 'Shift+C', helpLabel: 'split.open' },
      },
    ],
    commands: [{ name: 'split_for_bed', access: 'write', sceneWrite: true }],
    mcpTools: [{ name: 'kura_split_for_bed', command: 'split_for_bed' }],
    splitForms: [{ id: 'grid', label: 'split.strategy.grid', order: 10 }],
  },
} as const satisfies ModuleManifest;
