/** Secciones desplegables de Foco. Comparten las acciones y el historial de Clásico. */
import { useEffect, useId, type ReactNode } from 'react';
import { AlignHorizontalJustifyCenter, Boxes, ChevronDown, Combine, Move3d, Puzzle } from 'lucide-react';
import { selectedGroup } from '../../core/scene/groups';
import { t } from '../../i18n';
import { useFocoLayout, type FocoMultiPanel } from '../../store/focoLayout';
import { SPLIT_JOINTS_ID } from '../../store/splitGlueSummary';
import { useKuraStore } from '../../store/useKuraStore';
import './focoSelection.css';

const sections = {
  group: { name: 'foco.group', icon: Move3d },
  boolean: { name: 'inspector.op.booleanTitle', icon: Combine },
  align: { name: 'foco.align', icon: AlignHorizontalJustifyCenter },
  joints: { name: 'splitJoints.title', icon: Puzzle },
} as const;

export function FocoGroupName() {
  const language = useKuraStore(s => s.language);
  const group = useKuraStore(s => selectedGroup(s.objects, s.groups, s.selectedIds));
  if (!group) return null;
  return <div className="foco-selected-group">
    <Boxes size={16} aria-hidden="true" />
    <span>{t(language, 'foco.groupName', { name: group.name })}</span>
  </div>;
}

export function FocoSelectionSection({ panel, children }: { panel: FocoMultiPanel; children: ReactNode }) {
  const id = useId();
  const language = useKuraStore(s => s.language);
  const open = useFocoLayout(s => s.multiPanel === panel);
  const { icon: Icon, name } = sections[panel];
  useEffect(() => {
    if (panel !== 'boolean' || !open) return;
    // Al desmontar un botón sobrevolado puede no llegar el evento de salida del puntero.
    return () => {
      const state = useKuraStore.getState();
      const key = state.operationPreview.key;
      if (key?.startsWith('boolean:')) state.clearOperationPreview(key);
    };
  }, [open, panel]);
  // El aviso «Ver detalles» busca el id de Uniones incluso cuando sus controles están plegados.
  // Solo el foco dirigido a esta ancla abre la sección. Tabular por el título no la activa.
  const jointLink = panel === 'joints' && !open;
  return <section className="foco-selection-section" aria-labelledby={id}
    id={jointLink ? SPLIT_JOINTS_ID : undefined} tabIndex={jointLink ? -1 : undefined}
    onFocus={jointLink ? event => {
      if (event.target === event.currentTarget) useFocoLayout.setState({ multiPanel: 'joints' });
    } : undefined}>
    <button type="button" className="foco-section-toggle" id={id} aria-expanded={open}
      aria-controls={id + '-body'} data-foco-section={panel}
      onClick={() => useFocoLayout.setState({ multiPanel: open ? null : panel })}>
      <Icon size={16} aria-hidden="true" />
      <span>{t(language, name)}</span>
      <ChevronDown size={15} aria-hidden="true" />
    </button>
    <div className="foco-section-content" id={id + '-body'} hidden={!open}>
      {/* Mantener los campos de transformación al consultar otra sección del mismo conjunto. */}
      {(open || panel === 'group') && children}
    </div>
  </section>;
}
