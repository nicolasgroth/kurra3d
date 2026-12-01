/**
 * @file src/store/modules/sectionView/sectionViewBehavior.ts
 * @description Comportamiento del módulo Vista de corte (`kura.section-view`): los comandos del bus
 * `set_section_view` (lo mismo que el panel y la barra de vista: encender o apagar, orientación, posición,
 * inclinación, giro, lado y relleno) y `measure_section` (lectura: sección de cada pieza con un plano), el control de
 * vista `view.xray` que alternan el botón, la paleta y la tecla X, y lo que pasa al apagar el módulo (la vista se
 * apaga y vuelve a la horizontal). El estado `sectionPlane` y el recorte de los materiales siguen en el núcleo:
 * «Ver interior» de Ahuecar los usa aunque el módulo esté apagado.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { parseMeasureSection, parseSetSectionView } from '../../../core/bus/sectionViewSchema';
import type { RawParams } from '../../../core/bus/commandValidation';
import type { ModuleBehavior, ModuleHandlerDeps } from '../moduleBehaviorTypes';
import { applySectionViewPatch, measureSectionInStore, sectionViewState } from './sectionViewCommands';
import { resetSectionViewSession } from './sectionViewSession';

export const SECTION_VIEW_HANDLERS = {
  set_section_view: (p: RawParams, { get }: ModuleHandlerDeps) => {
    applySectionViewPatch(get(), parseSetSectionView(p));
    return sectionViewState(get());
  },
  measure_section: (p: RawParams, { get }: ModuleHandlerDeps) => measureSectionInStore(get(), parseMeasureSection(p)),
};

export const SECTION_VIEW_BEHAVIOR: ModuleBehavior = {
  handlers: SECTION_VIEW_HANDLERS,
  viewControls: {
    'view.xray': {
      isActive: (s) => s.sectionPlane.enabled,
      // Encender deja el plano dentro de lo visible si la posición guardada queda fuera (como el comando).
      toggle: (s) => (s.sectionPlane.enabled ? s.setSectionPlane({ enabled: false }) : applySectionViewPatch(s, { enabled: true })),
    },
  },
  // Apagar el módulo apaga la vista (también la de «Ver interior»: su aviso se cierra solo sin sección) y la deja
  // horizontal, que es lo que el núcleo recorta sin el módulo.
  onDisable: (s) => {
    if (s.sectionPlane.enabled) s.setSectionPlane({ enabled: false });
    resetSectionViewSession();
  },
};
