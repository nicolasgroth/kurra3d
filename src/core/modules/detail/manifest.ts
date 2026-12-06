/**
 * @file src/core/modules/detail/manifest.ts
 * @description Manifiesto del módulo Detallar (`kura.detail`, `docs/diseno/DETALLAR.md`): el comando de escritura
 * `detail_mesh` (redondea el facetado de una malla cerrada subdividiendo donde curva, con las aristas vivas y las caras
 * planas intactas; con `dryRun` solo el informe) y su herramienta MCP `kura_detail_mesh`. Experimental y apagado por
 * defecto. Sin acción ni panel por ahora (llegan con el lote 2). Datos puros: el comportamiento vive en
 * `store/modules/detail/`, el cálculo en `engine/detail/`, el esquema compartido en `core/bus/detailSchema.ts` y la
 * herramienta en `mcp-server/src/modules/detailTools.ts`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ModuleManifest } from '../moduleTypes';

export const DETAIL_MANIFEST = {
  id: 'kura.detail',
  name: 'modules.detail.name',
  description: 'modules.detail.description',
  version: '0.1.0',
  status: 'experimental',
  defaultEnabled: false,
  contributes: {
    // Escritura: reemplaza la malla del objeto (toma el bloqueo de escena; con `dryRun` no la cambia).
    commands: [{ name: 'detail_mesh', access: 'write', sceneWrite: true }],
    mcpTools: [{ name: 'kura_detail_mesh', command: 'detail_mesh' }],
  },
} as const satisfies ModuleManifest;
