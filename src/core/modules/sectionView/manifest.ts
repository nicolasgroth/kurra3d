/**
 * @file src/core/modules/sectionView/manifest.ts
 * @description Manifiesto del módulo «Rayos X» (vista de sección horizontal): el botón de la barra de vista con su
 * tecla X y su entrada en la paleta, el comando `set_section_view` y la herramienta `kura_set_section_view`. El
 * recorte de los materiales queda en el núcleo («Ver interior» de Ahuecar lo usa con el módulo apagado). Datos
 * puros: el comportamiento vive en `store/modules/sectionView/`, los controles en `components/modules/sectionView/`
 * y la herramienta en `mcp-server/src/modules/`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ModuleManifest } from '../moduleTypes';

export const SECTION_VIEW_MANIFEST = {
  id: 'kura.section-view',
  name: 'rediseno.view.xray',
  description: 'modules.sectionView.description',
  version: '1.0.0',
  status: 'stable',
  defaultEnabled: true,
  contributes: {
    // Cambia la vista y se guarda en el proyecto como hoy (`sectionPlane`), así que es escritura; no toca la
    // geometría, por eso no se bloquea durante una operación (igual que el botón).
    commands: [{ name: 'set_section_view', access: 'write', sceneWrite: false }],
    mcpTools: [{ name: 'kura_set_section_view', command: 'set_section_view' }],
    viewControls: [
      {
        id: 'view.xray',
        label: 'cmd.view.xray',
        shortcut: 'x',
        helpLabel: 'dialog.shortcuts.toggleXray',
        keywords: 'rayos x seccion corte visual clipping xray section',
      },
    ],
  },
} as const satisfies ModuleManifest;
