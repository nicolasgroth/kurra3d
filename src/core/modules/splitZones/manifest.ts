/**
 * @file src/core/modules/splitZones/manifest.ts
 * @description Manifiesto del módulo Dividir por zonas (lote 1): el comando de lectura `detect_zones` (propone zonas
 * por ramas o por costuras, aplica la receta de ediciones y devuelve el plan de corte sin cambiar la escena) y su
 * herramienta MCP `kura_detect_zones`. Experimental y apagado por defecto; todavía sin acción, panel ni tecla (llegan
 * en el lote 2 junto con el corte). Datos puros: el comportamiento vive en `store/modules/splitZones/`, el cálculo en
 * `engine/zones/`, el esquema compartido en `core/bus/splitZonesSchema.ts` y la herramienta en
 * `mcp-server/src/modules/splitZonesTools.ts`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ModuleManifest } from '../moduleTypes';

export const SPLIT_ZONES_MANIFEST = {
  id: 'kura.split-zones',
  name: 'modules.splitZones.name',
  description: 'modules.splitZones.description',
  version: '0.1.0',
  status: 'experimental',
  defaultEnabled: false,
  contributes: {
    // Solo lectura: corre en el Worker sin tomar el bloqueo de escena.
    commands: [{ name: 'detect_zones', access: 'read', sceneWrite: false }],
    mcpTools: [{ name: 'kura_detect_zones', command: 'detect_zones' }],
  },
} as const satisfies ModuleManifest;
