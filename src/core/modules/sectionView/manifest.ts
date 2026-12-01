/**
 * @file src/core/modules/sectionView/manifest.ts
 * @description Manifiesto del módulo Vista de corte (reemplaza a «Rayos X» en el mismo botón y la tecla X): el botón
 * de la barra de vista con su panel (orientación, posición, inclinación, giro, lado y relleno) y su entrada en la
 * paleta, los comandos `set_section_view` (cambia la vista) y `measure_section` (lectura: área, perímetro y
 * contornos de cada pieza), y sus herramientas MCP. El recorte de los materiales queda en el núcleo («Ver interior»
 * de Ahuecar lo usa con el módulo apagado). Datos puros: el comportamiento vive en `store/modules/sectionView/`, los
 * controles y la tapa en `components/modules/sectionView/`, el cálculo en `engine/section/` y las herramientas en
 * `mcp-server/src/modules/`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ModuleManifest } from '../moduleTypes';

export const SECTION_VIEW_MANIFEST = {
  id: 'kura.section-view',
  name: 'rediseno.view.xray',
  description: 'modules.sectionView.description',
  version: '2.0.0',
  status: 'stable',
  defaultEnabled: true,
  contributes: {
    // Cambia la vista y la altura se guarda en el proyecto como antes (`sectionPlane`), así que es escritura; no toca
    // la geometría, por eso no se bloquea durante una operación (igual que el botón).
    commands: [
      { name: 'set_section_view', access: 'write', sceneWrite: false },
      { name: 'measure_section', access: 'read', sceneWrite: false },
    ],
    mcpTools: [
      { name: 'kura_set_section_view', command: 'set_section_view' },
      { name: 'kura_measure_section', command: 'measure_section' },
    ],
    viewControls: [
      {
        id: 'view.xray',
        label: 'cmd.view.xray',
        shortcut: 'x',
        helpLabel: 'dialog.shortcuts.toggleXray',
        keywords: 'vista de corte seccion corte plano rayos x clipping xray section cut view',
      },
    ],
  },
} as const satisfies ModuleManifest;
