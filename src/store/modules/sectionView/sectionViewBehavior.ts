/**
 * @file src/store/modules/sectionView/sectionViewBehavior.ts
 * @description Comportamiento del módulo «Rayos X» (`kura.section-view`): el comando `set_section_view` del bus (lo
 * mismo que el botón y el deslizador de la barra de vista: encender o apagar y altura en mm), el control de vista
 * `view.xray` que alternan el botón, la paleta y la tecla X, y lo que pasa al apagar el módulo (la vista se apaga).
 * El estado `sectionPlane` y el recorte de los materiales siguen en el núcleo: «Ver interior» de Ahuecar los usa
 * aunque el módulo esté apagado.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { parseSetSectionView } from '../../../core/bus/sectionViewSchema';
import type { RawParams } from '../../../core/bus/commandValidation';
import type { KuraStoreState } from '../../storeTypes';
import type { ModuleBehavior, ModuleHandlerDeps } from '../moduleBehaviorTypes';

/** Respuesta del comando: el estado de la vista tras el cambio. */
const view = (s: KuraStoreState) => ({ enabled: s.sectionPlane.enabled, heightMm: s.sectionPlane.heightMm });

export const SECTION_VIEW_HANDLERS = {
  set_section_view: (p: RawParams, { get }: ModuleHandlerDeps) => {
    get().setSectionPlane(parseSetSectionView(p));
    return view(get());
  },
};

export const SECTION_VIEW_BEHAVIOR: ModuleBehavior = {
  handlers: SECTION_VIEW_HANDLERS,
  viewControls: {
    'view.xray': {
      isActive: (s) => s.sectionPlane.enabled,
      toggle: (s) => s.setSectionPlane({ enabled: !s.sectionPlane.enabled }),
    },
  },
  // Apagar el módulo apaga la vista (también la de «Ver interior»: su aviso se cierra solo sin sección).
  onDisable: (s) => {
    if (s.sectionPlane.enabled) s.setSectionPlane({ enabled: false });
  },
};
