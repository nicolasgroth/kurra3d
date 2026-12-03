/**
 * @file src/core/modules/fitCheck/manifest.ts
 * @description Manifiesto del módulo Comprobar encaje: la acción «Comprobar encaje…» del menú «Acciones» (grupo
 * «Analizar», tras «Detectar estructuras») con su panel de escena, el comando de lectura `check_fit` (choques y
 * holguras entre piezas y referencias, sin cambiar la escena) y su herramienta MCP `kura_check_fit`. Datos puros: el
 * comportamiento vive en `store/modules/fitCheck/`, el panel, el icono y el resaltado del visor en
 * `components/modules/moduleComponents.tsx` (con `components/fitCheck/`), el cálculo en `engine/fitCheck/` y la
 * herramienta en `mcp-server/src/fitCheckTools.ts` (registrada por `mcp-server/src/modules/`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ModuleManifest } from '../moduleTypes';

export const FIT_CHECK_MANIFEST = {
  id: 'kura.fit-check',
  name: 'fitCheck.ui.title',
  description: 'modules.fitCheck.description',
  version: '1.0.0',
  status: 'stable',
  defaultEnabled: true,
  contributes: {
    // Sin `engine`: corre en el Worker sin tomar el bloqueo (lectura), así que se ofrece mientras corre otra operación.
    actions: [
      {
        id: 'fitCheck',
        group: 'analyze',
        after: 'detect',
        label: 'rediseno.action.fitCheck',
        tip: 'fitCheck.ui.openTip',
        keywords: 'encaje holgura tolerancia ajuste choque interferencia justo fit clearance tolerance interference tight',
        panel: { title: 'fitCheck.ui.title', scope: 'scene' },
      },
    ],
    commands: [{ name: 'check_fit', access: 'read', sceneWrite: false }],
    mcpTools: [{ name: 'kura_check_fit', command: 'check_fit' }],
  },
} as const satisfies ModuleManifest;
