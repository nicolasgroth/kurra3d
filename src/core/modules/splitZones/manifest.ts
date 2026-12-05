/**
 * @file src/core/modules/splitZones/manifest.ts
 * @description Manifiesto del módulo Dividir por zonas: el comando de lectura `detect_zones` (propone zonas por ramas o
 * por costuras, aplica la receta de ediciones y devuelve el plan de corte sin cambiar la escena) y el de escritura
 * `split_by_zones` (corta cada frontera con sus uniones y reemplaza el objeto por sus piezas, en un paso de historial),
 * con sus herramientas MCP `kura_detect_zones` y `kura_split_by_zones`. Experimental y apagado por defecto, requiere
 * `kura.split` (Dividir). Aporta la forma «Por zonas» del panel de Dividir (`splitForms`, lote 4); su editor y su capa
 * del visor se enlazan en `components/modules/moduleComponents.tsx`. Datos puros: el comportamiento vive en `store/modules/splitZones/`, el cálculo en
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
  requires: ['kura.split'],
  contributes: {
    // Solo lectura: corre en el Worker sin tomar el bloqueo de escena.
    commands: [
      { name: 'detect_zones', access: 'read', sceneWrite: false },
      // Escritura: reemplaza el objeto por sus piezas (toma el bloqueo de escena).
      { name: 'split_by_zones', access: 'write', sceneWrite: true },
    ],
    splitForms: [{ id: 'zones', label: 'split.strategy.zones', order: 40 }],
    mcpTools: [
      { name: 'kura_detect_zones', command: 'detect_zones' },
      { name: 'kura_split_by_zones', command: 'split_by_zones' },
    ],
  },
} as const satisfies ModuleManifest;
