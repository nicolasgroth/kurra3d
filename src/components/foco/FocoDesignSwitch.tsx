/**
 * @file src/components/foco/FocoDesignSwitch.tsx
 * @description Explica cada disposición y anuncia la que quedó activa sin mover el foco.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { Columns2, Scan } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { t } from '../../i18n';
import { useFocoLayout } from '../../store/focoLayout';
import { readStorage, writeStorage } from '../../store/preferencesStorage';
import { useKuraStore } from '../../store/useKuraStore';
import { LAYOUT_SHORTCUT } from '../../store/keyboardShortcuts';
import { isProjectPinned } from '../../store/panelContext';
import { useStatusHelp } from '../shell/HelpTooltipLayer';
import { requiresInspector } from './useFocoWorkspace';

const INTRO_SEEN = 'kurra-foco-intro-seen';

type Layout = ReturnType<typeof useFocoLayout.getState>;

// Estos avisos pertenecen al cambio de vista. No reemplazan errores ni avisos de otras operaciones.
function layoutNotices() {
  let noticeId: string | null = null;
  let introduced = false;
  return (previous: Layout) => {
    const state = useKuraStore.getState();
    const lang = state.language;
    if (noticeId) state.expireToast(noticeId);
    noticeId = null;
    const invalid = document.querySelectorAll<HTMLElement>(
      '.foco-dock [aria-invalid="true"], #kura-inspector-panel input[role="spinbutton"][aria-invalid="true"]',
    );
    if (Array.from(invalid).some(el => el.getClientRects().length)) {
      state.addToast(t(lang, 'foco.invalidOnSwitch'), 'warning');
      return;
    }
    if (useKuraStore.getState().toasts.length || state.busyOperation || state.projectBusy) return;
    if (!previous.enabled) {
      if (introduced || readStorage(INTRO_SEEN) === '1') return;
      noticeId = state.addToast(t(lang, 'foco.intro'), 'info');
      if (noticeId) {
        introduced = true;
        writeStorage(INTRO_SEEN, '1');
      }
      return;
    }
    // Los paneles contextuales siguen a la herramienta. Solo se reinician los abiertos a mano.
    const list = previous.scene && state.leftSidebarMode === 'full';
    const details = previous.inspector && !state.rightCollapsed && !requiresInspector(state) && !isProjectPinned(state);
    if (!list && !details) return;
    const key = list && details ? 'foco.resetPanels' : list ? 'foco.resetList' : 'foco.resetDetails';
    noticeId = state.addToast(t(lang, key), 'info');
  };
}

export function DesignSwitch() {
  const enabled = useFocoLayout(s => s.enabled);
  const toggle = useFocoLayout(s => s.switchLayout);
  const language = useKuraStore(s => s.language);
  const button = useRef<HTMLButtonElement>(null);
  const descriptionId = useId();
  const [announcement, setAnnouncement] = useState('');
  const label = t(language, enabled ? 'foco.classic' : 'foco.name');
  const Icon = enabled ? Columns2 : Scan;
  const action = t(language, 'foco.switch', { name: label });
  // La ayuda sigue visible con Intro y Espacio. Describe ambas vistas, el botón nombra el destino.
  const description = t(language, 'foco.layoutHelp');

  useEffect(() => {
    const notify = layoutNotices();
    // Escuchar el cambio efectivo también cubre comandos externos al botón. Montar no es activar.
    return useFocoLayout.subscribe((next, prev) => {
      if (next.enabled === prev.enabled) return;
      const lang = useKuraStore.getState().language;
      const name = t(lang, next.enabled ? 'foco.name' : 'foco.classic');
      const active = t(lang, 'foco.active', { name });
      setAnnouncement(active);
      const control = button.current;
      if (control && (control.matches(':hover') || document.activeElement === control)) {
        useStatusHelp.setState({ line: active });
      }
      notify(prev);
    });
  }, []);

  return <>
    <button ref={button} type="button" className="kura-btn kura-btn-sm foco-switch" data-testid="layout-switch"
      onClick={toggle} aria-label={action} aria-describedby={descriptionId} aria-keyshortcuts={LAYOUT_SHORTCUT}
      data-help-heading={`${t(language, 'foco.layoutTitle')} · ${LAYOUT_SHORTCUT}`} data-help-note={description}>
      <Icon size={16} aria-hidden /><span>{label}</span>
    </button>
    <span id={descriptionId} hidden>{description}</span>
    <span className="sr-only" role="status" aria-atomic="true" data-testid="layout-announcement">{announcement}</span>
  </>;
}
