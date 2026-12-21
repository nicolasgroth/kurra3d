/**
 * @file src/components/foco/FocoControls.tsx
 * @description Entradas permanentes al otro diseño y a las herramientas compartidas del estudio.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { Box, Boxes, Columns2, Grid2x2, Layers3, PanelRight, Scan } from 'lucide-react';
import { useRef } from 'react';
import { viewModeOf, type ViewMode } from '../../core/scene/viewMode';
import { useFocoLayout } from '../../store/focoLayout';
import { useKuraStore } from '../../store/useKuraStore';
import { requestViewMode } from '../../store/viewModeRequest';
import { t } from '../../i18n';
import type { UnitSystem } from '../../types/kura';
import { requiresInspector, toggleFocoInspector, toggleScenePanel } from './useFocoWorkspace';

export function DesignSwitch() {
  const enabled = useFocoLayout(s => s.enabled);
  const toggle = useFocoLayout(s => s.switchLayout);
  const language = useKuraStore(s => s.language);
  const label = t(language, enabled ? 'foco.classic' : 'foco.name');
  const Icon = enabled ? Columns2 : Scan;
  const tip = t(language, 'foco.switch', { name: label });
  return <button type="button" className="kura-btn kura-btn-sm foco-switch" data-testid="layout-switch"
    onClick={toggle} aria-label={tip} title={tip}>
    <Icon size={16} aria-hidden /><span>{label}</span>
  </button>;
}

const modes: ViewMode[] = ['free', 'assembly', 'print'];
const icons = { free: Box, assembly: Layers3, print: Grid2x2 };

export function FocoSpaces() {
  const language = useKuraStore(s => s.language);
  const current = useKuraStore(s => viewModeOf(s.layout, s.freeView));
  const row = useRef<HTMLDivElement>(null);
  const labels = { free: t(language, 'foco.edit'), assembly: t(language, 'viewMode.assembly'), print: t(language, 'foco.plates') };
  return <div ref={row} className="foco-spaces" data-testid="viewmode-selector" role="radiogroup" aria-label={t(language, 'viewMode.group')}
    onKeyDown={e => {
      const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (!step && e.key !== 'Home' && e.key !== 'End') return;
      e.preventDefault();
      const index = e.key === 'Home' ? 0 : e.key === 'End' ? modes.length - 1 :
        (modes.indexOf(current) + step + modes.length) % modes.length;
      requestViewMode(modes[index]);
      row.current?.querySelectorAll('button')[index]?.focus();
    }}>
    {modes.map(m => {
      const Icon = icons[m];
      const title = t(language, m === 'print' ? 'viewMode.print.tip' : m === 'free' ? 'viewMode.free.tip' : 'viewMode.assembly.tip');
      return <button type="button" key={m} role="radio" data-mode={m} aria-checked={current === m}
        tabIndex={current === m ? 0 : -1} title={title} aria-label={labels[m]} onClick={() => requestViewMode(m)}>
        <Icon size={16} aria-hidden /><span>{labels[m]}</span></button>;
    })}
  </div>;
}

export function FocoUtilities() {
  const language = useKuraStore(s => s.language);
  const unit = useKuraStore(s => s.unitSystem);
  const setUnit = useKuraStore(s => s.setUnitSystem);
  const scene = useFocoLayout(s => s.scene);
  const required = useKuraStore(s => Boolean(s.projectPanelPin) || requiresInspector(s));
  const details = useFocoLayout(s => s.inspector);
  const left = useKuraStore(s => s.leftSidebarMode === 'full');
  const right = useKuraStore(s => !s.rightCollapsed);
  const objects = t(language, 'foco.openList');
  const inspector = t(language, 'foco.inspector');
  const units = t(language, 'foco.units');
  return <>
    <button className="kura-btn kura-btn-icon" type="button" title={objects} aria-label={objects} aria-keyshortcuts="O"
      aria-controls="kura-shapes-panel" aria-pressed={scene && left} onClick={toggleScenePanel}><Boxes size={17} /></button>
    <button className="kura-btn kura-btn-icon" type="button" title={inspector} aria-label={inspector}
      data-foco-details aria-controls="kura-inspector-panel" aria-pressed={(details || required) && right} onClick={toggleFocoInspector}><PanelRight size={16} /></button>
    <select className="foco-units" title={units} aria-label={units} value={unit}
      onChange={event => setUnit(event.target.value as UnitSystem)}>
      {['mm', 'cm', 'm', 'in', 'ft'].map(u => <option key={u} value={u}>{u}</option>)}
    </select>
  </>;
}
