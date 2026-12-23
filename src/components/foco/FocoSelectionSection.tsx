/**
 * @file src/components/foco/FocoSelectionSection.tsx
 * @description Las secciones de una pieza recuerdan sus pliegues. En grupo se edita una tarea a la vez.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { useEffect, useId, type KeyboardEvent, type ReactNode } from 'react';
import {
  AlignHorizontalJustifyCenter, Box, Boxes, ChartNoAxesColumn, ChevronRight, Combine,
  Puzzle, Scissors, SlidersHorizontal, Sparkles, WandSparkles, Wrench,
} from 'lucide-react';
import { selectedGroup } from '../../core/scene/groups';
import { t } from '../../i18n';
import { useFocoLayout, type FocoMultiPanel } from '../../store/focoLayout';
import { SPLIT_JOINTS_ID } from '../../store/splitGlueSummary';
import { useKuraStore } from '../../store/useKuraStore';
import { transformTools } from '../shell/transformTools';
import './focoSelection.css';

const sections = {
  group: { name: 'foco.group', icon: transformTools.translate.icon },
  boolean: { name: 'inspector.op.booleanTitle', icon: Combine },
  align: { name: 'foco.align', icon: AlignHorizontalJustifyCenter },
  joints: { name: 'splitJoints.title', icon: Puzzle },
} as const;

const objectIcons: Partial<Record<string, typeof Box>> = {
  identity: Box, parameters: SlidersHorizontal, assistant: Sparkles, transform: transformTools.translate.icon,
  geometry: ChartNoAxesColumn, ops: WandSparkles, cut: Scissors, prep: Wrench,
};

export function FocoSelectionHeading({ count }: { count: number }) {
  const language = useKuraStore(s => s.language);
  const group = useKuraStore(s => selectedGroup(s.objects, s.groups, s.selectedIds));
  return <div className="kura-panel-header foco-selection-heading">
    <Boxes size={21} strokeWidth={1.6} aria-hidden="true" />
    <div>
      <h2 className="kura-ctx-heading" tabIndex={-1}>{t(language, 'inspector.multiTitle', { count })}</h2>
      {group && <span>{t(language, 'foco.groupName', { name: group.name })}</span>}
    </div>
  </div>;
}

// Solo las cabeceras capturan estas teclas. Los campos mantienen sus flechas y valores.
function navigateHeadings(event: KeyboardEvent<HTMLButtonElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
      !['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
  const list = event.currentTarget.closest('section')?.parentElement;
  if (!list) return;
  const buttons = Array.from(list.querySelectorAll<HTMLButtonElement>(':scope > .foco-selection-section > h3 > button'));
  const index = buttons.indexOf(event.currentTarget);
  if (index < 0) return;
  event.preventDefault();
  event.stopPropagation();
  const step = event.key === 'ArrowDown' ? 1 : -1;
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 :
    (index + step + buttons.length) % buttons.length;
  buttons[next].focus();
}

type SectionProps = {
  heading: string;
  label?: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
} & ({ panel: FocoMultiPanel; fold?: never } | { fold: string; panel?: never });

export function FocoInspectorSection({ panel, fold, heading, label, open, onToggle, children }: SectionProps) {
  const id = useId();
  const contentId = fold ? 'kura-fold-' + fold : id + '-body';
  const Icon = panel ? sections[panel].icon : objectIcons[fold] ?? Box;
  // El aviso «Ver detalles» busca el id de Uniones incluso cuando sus controles están plegados.
  // Solo el foco dirigido a esta ancla abre la sección. Tabular por el título no la activa.
  const jointLink = panel === 'joints' && !open;
  return <section className="foco-selection-section" aria-labelledby={id}
    id={jointLink ? SPLIT_JOINTS_ID : undefined} tabIndex={jointLink ? -1 : undefined}
    onFocus={jointLink ? event => {
      if (event.target === event.currentTarget) useFocoLayout.setState({ multiPanel: 'joints' });
    } : undefined}>
    <h3>
      <button type="button" className="foco-section-toggle" id={id} aria-expanded={open}
        aria-controls={contentId} aria-label={label} data-foco-section={panel} data-fold={fold}
        onClick={onToggle} onKeyDown={navigateHeadings}>
        <ChevronRight size={14} strokeWidth={2.3} aria-hidden="true" />
        <Icon size={16} strokeWidth={1.7} aria-hidden="true" />
        <span>{heading}</span>
      </button>
    </h3>
    <div className="foco-section-content" id={contentId} hidden={!open}>
      {/* Conservar el borrador de transformación al consultar otra sección del mismo conjunto. */}
      {(open || panel === 'group') && children}
    </div>
  </section>;
}

export function FocoSelectionSection({ panel, children }: { panel: FocoMultiPanel; children: ReactNode }) {
  const language = useKuraStore(s => s.language);
  const open = useFocoLayout(s => s.multiPanel === panel);
  useEffect(() => {
    if (panel !== 'boolean' || !open) return;
    // Al desmontar un botón sobrevolado puede no llegar el evento de salida del puntero.
    return () => {
      const state = useKuraStore.getState();
      const key = state.operationPreview.key;
      if (key?.startsWith('boolean:')) state.clearOperationPreview(key);
    };
  }, [open, panel]);
  return <FocoInspectorSection panel={panel} heading={t(language, sections[panel].name)} open={open}
    onToggle={() => useFocoLayout.setState({ multiPanel: open ? null : panel })}>
    {children}
  </FocoInspectorSection>;
}
