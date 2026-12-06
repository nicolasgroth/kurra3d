/**
 * @file src/components/modules/moduleComponents.tsx
 * @description Enlace en la interfaz de cada módulo del registro, por id: el control de cada `viewControl` en la
 * barra de vista con su icono para la paleta, el panel contextual de cada acción con `panel`, el icono de cada
 * acción, la vista de cada forma de dividir y, si dibuja algo en la escena 3D, su capa del visor (p. ej. la tapa de la Vista de corte o el par resaltado
 * de Comprobar encaje). La barra de vista, la paleta, el menú «Acciones» y el panel contextual lo leen por id; la
 * prueba de paridad exige que cada cosa declarada en un manifiesto tenga aquí su componente.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React from 'react';
import { Grid3x3, Layers, Ruler, Spline } from 'lucide-react';
import type { KuraModuleId, ModuleSplitFormId } from '../../core/modules/registry';
import type { LanguageCode } from '../../types/kura';
import type { InspectorSectionProps } from '../inspector/inspectorTypes';
import { FitCheckHighlight } from '../fitCheck/FitCheckHighlight';
import { FitCheckPanel } from '../fitCheck/FitCheckPanel';
import { DetailPanel } from './detail/DetailPanel';
import { SectionCapLayer } from './sectionView/SectionCapLayer';
import { SectionViewControl } from './sectionView/SectionViewControl';
import { SplitNaturalSummary } from './splitNatural/SplitNaturalSummary';
import { SplitZonesEditor } from './splitZones/SplitZonesEditor';
import { SplitZonesFooter } from './splitZones/SplitZonesFooter';
import { SplitZonesLayer } from './splitZones/SplitZonesLayer';
import type { SplitFormView } from './splitForms';

export interface ViewBarControlProps {
  language: LanguageCode;
  /** Avisa a la barra que su ancho pudo cambiar (vuelve a medir si cabe en una fila), como antes del registro. */
  onLayoutChange?: () => void;
}

export interface ModuleViewControlView {
  /** Icono de la entrada en la paleta. */
  icon: React.ReactNode;
  /** Control en la barra de vista (botón y, si corresponde, su ajuste). */
  ViewBar: React.FC<ViewBarControlProps>;
}

export interface ModulePanelView {
  /** Opciones sobre el objeto seleccionado (acciones con `panel.scope: 'object'`). */
  render?: (props: InspectorSectionProps) => React.ReactNode;
  /** Contenido de una acción de escena (`panel.scope: 'scene'`). */
  renderScene?: () => React.ReactNode;
}

export interface ModuleComponents {
  viewControls?: Readonly<Record<string, ModuleViewControlView>>;
  panels?: Readonly<Record<string, ModulePanelView>>;
  actionIcons?: Readonly<Record<string, React.ReactNode>>;
  /** Capa dentro del Canvas 3D mientras el módulo está activo (se quita al apagarlo). */
  viewportLayer?: React.FC;
  /** Vista de cada forma de dividir que declara (`splitForms`), por id de forma: cómo se calcula, su ayuda y su resumen. */
  splitForms?: Readonly<Partial<Record<ModuleSplitFormId, SplitFormView>>>;
}

export const MODULE_COMPONENTS: Readonly<Record<KuraModuleId, ModuleComponents>> = {
  'kura.section-view': {
    viewControls: { 'view.xray': { icon: <Layers size={15} />, ViewBar: SectionViewControl } },
    viewportLayer: SectionCapLayer,
  },
  'kura.fit-check': {
    panels: { fitCheck: { renderScene: () => <FitCheckPanel /> } },
    actionIcons: { fitCheck: <Ruler size={14} aria-hidden="true" /> },
    // Par elegido en el panel (cajas, zona de choque o cota de holgura): se quita al apagar el módulo.
    viewportLayer: FitCheckHighlight,
  },
  // El panel de Dividir sigue en `components/split/` (lo abre `activeDialog`); el módulo aporta el icono y la rejilla.
  'kura.split': {
    actionIcons: { splitForBed: <Grid3x3 size={14} aria-hidden="true" /> },
    splitForms: { grid: { compute: { strategy: 'grid' }, help: 'split.strategy.gridHelp' } },
  },
  // Se calcula con el editor de cortes a mano del panel (`components/split/SplitManualCutsEditor.tsx`), en su grupo.
  'kura.split-manual': { splitForms: { manual: { compute: { manualCuts: true } } } },
  'kura.split-natural': {
    splitForms: { natural: { compute: { strategy: 'natural' }, help: 'split.strategy.naturalHelp', Summary: SplitNaturalSummary } },
  },
  // «Por zonas»: su propio editor y su propia ejecución en el panel de Dividir, y la capa que colorea la figura por zona.
  'kura.split-zones': {
    splitForms: {
      zones: { compute: { custom: true }, help: 'split.strategy.zonesHelp', Editor: SplitZonesEditor, Footer: SplitZonesFooter },
    },
    viewportLayer: SplitZonesLayer,
  },
  // Detallar: el panel básico de objeto (`components/modules/detail/`); lo calculado y aplicado va por el comando `detail_mesh`.
  'kura.detail': {
    panels: { detail: { render: (p) => <DetailPanel {...p} /> } },
    actionIcons: { detail: <Spline size={14} aria-hidden="true" /> },
  },
};

const all = () => Object.values(MODULE_COMPONENTS) as ModuleComponents[];

/** Vista de un control de vista de módulo. */
export function viewControlView(id: string): ModuleViewControlView | undefined {
  return all().find((m) => m.viewControls?.[id])?.viewControls?.[id];
}

/** Panel contextual de una acción de módulo. */
export function modulePanelView(actionId: string): ModulePanelView | undefined {
  return all().find((m) => m.panels?.[actionId])?.panels?.[actionId];
}

/** Vista de una forma de dividir de módulo. */
export function splitFormView(formId: string): SplitFormView | undefined {
  const id = formId as ModuleSplitFormId;
  return all().find((m) => m.splitForms?.[id])?.splitForms?.[id];
}

/** Icono de una acción de módulo en los menús. */
export function moduleActionIcon(actionId: string): React.ReactNode {
  return all().find((m) => m.actionIcons?.[actionId])?.actionIcons?.[actionId] ?? null;
}
