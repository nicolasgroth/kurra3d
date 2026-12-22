/**
 * @file src/components/modules/sectionView/SectionViewControl.tsx
 * @description Control del módulo Vista de corte en la barra de vista: el botón que alterna la vista (con su ayuda y
 * su tecla X) y, con la vista activa, el deslizador de posición por todo lo visible a lo largo del eje del plano con
 * su valor en las unidades del usuario (doble clic lo lleva al centro de la selección o de lo visible), y el
 * botón que abre el panel de opciones (abierto al encender; Escape lo cierra con el foco en él o en la página y
 * devuelve el foco a ese botón). En cada pintado avisa a la barra para que vuelva a medir su ancho. Lo que hace el
 * botón lo define `store/modules/sectionView/sectionViewBehavior.ts`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, Layers } from 'lucide-react';
import { t } from '../../../i18n';
import { runViewControl } from '../../../store/modules/moduleBehaviors';
import { centerSectionOnSelection } from '../../../store/modules/sectionView/sectionViewCommands';
import { useKuraStore } from '../../../store/useKuraStore';
import { formatDimension } from '../../../utils/units';
import { CONTROL_HELP, helpAttrs } from '../../shell/controlHelp';
import { usePanelEscape } from '../../shell/usePanelEscape';
import type { ViewBarControlProps } from '../moduleComponents';
import { SectionViewPanel, useSectionPosition } from './SectionViewPanel';
import { focusWithRing } from '../../shell/focusRing';

export const SectionViewControl: React.FC<ViewBarControlProps> = ({ language, onLayoutChange }) => {
  const unitSystem = useKuraStore((s) => s.unitSystem);
  const enabled = useKuraStore((s) => s.sectionPlane.enabled);
  const { view, range, setPosition } = useSectionPosition();
  const [panelOpen, setPanelOpen] = useState(true);
  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  usePanelEscape(
    wrapRef,
    () => {
      const focusInside = wrapRef.current?.contains(document.activeElement) ?? false;
      setPanelOpen(false);
      if (focusInside) focusWithRing(toggleRef.current);
    },
    { level: 'panel', outside: 'body', enabled: enabled && panelOpen },
  );
  // Al encender la vista el panel aparece abierto.
  useEffect(() => {
    if (enabled) setPanelOpen(true);
  }, [enabled]);
  // El valor y el deslizador cambian el ancho: la barra vuelve a medir en cada pintado, como cuando vivía en ella.
  useLayoutEffect(() => onLayoutChange?.());

  const resetPosition = () => centerSectionOnSelection(useKuraStore.getState());

  return (
    <span ref={wrapRef} className="kura-viewbar-menu-wrap">
      <button
        type="button"
        className={`kura-btn kura-btn-sm kura-viewbar-btn ${enabled ? 'is-active' : ''}`}
        aria-pressed={enabled}
        aria-label={t(language, CONTROL_HELP['view.xray'].name)}
        onClick={() => runViewControl('view.xray', useKuraStore.getState())}
        {...helpAttrs('view.xray', language)}
      >
        <Layers size={15} aria-hidden="true" />
        <span className="kura-viewbar-label">{t(language, 'rediseno.view.xray')}</span>
      </button>
      {enabled && (
        <>
          <label className="kura-viewbar-range">
            <input
              type="range"
              min={range.min}
              max={range.max}
              step={0.5}
              value={Math.min(range.max, Math.max(range.min, view.spec.positionMm))}
              title={t(language, 'ui.sliderResetTip')}
              onDoubleClick={resetPosition}
              onChange={(e) => setPosition(Number(e.target.value))}
              aria-label={t(language, 'viewport.section.height')}
            />
            <span className="kura-viewbar-value">{formatDimension(view.spec.positionMm, unitSystem, 1, language)}</span>
          </label>
          <button
            ref={toggleRef}
            type="button"
            className={`kura-btn kura-btn-sm kura-viewbar-btn${panelOpen ? ' is-active' : ''}`}
            aria-expanded={panelOpen}
            aria-label={t(language, 'sectionView.panel.toggle')}
            title={t(language, 'sectionView.panel.toggle')}
            data-testid="section-panel-toggle"
            onClick={() => setPanelOpen((open) => !open)}
          >
            <ChevronDown size={14} aria-hidden="true" />
          </button>
          {panelOpen && <SectionViewPanel language={language} />}
        </>
      )}
    </span>
  );
};
