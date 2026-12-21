/**
 * @file src/components/foco/FocoDock.tsx
 * @description Controles inmediatos de la pieza seleccionada. El inspector completo sigue accesible.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { useState } from 'react';
import { Boxes, ChevronLeft, ChevronRight, Focus, Lock, Move3d, PanelRight, Pencil, Rotate3d, Scaling, Scan } from 'lucide-react';
import { FilamentLegendCard } from '../inspector/FilamentLegendCard';
import { useKuraStore } from '../../store/useKuraStore';
import { useFocoLayout, type FocoPlane } from '../../store/focoLayout';
import { cyclePiece } from '../../store/focoSelection';
import { activateRailTool } from '../../store/toolActivation';
import { t } from '../../i18n';
import { FocoTransform } from './FocoTransform';
import { revealFocoScene, toggleFocoInspector, toggleScenePanel } from './useFocoWorkspace';

const planes: FocoPlane[] = ['auto', 'XY', 'XZ', 'YZ'];

function PlaneSelector() {
  const language = useKuraStore(s => s.language);
  const plane = useFocoLayout(s => s.plane);
  const label = t(language, 'foco.dragPlane');
  return <div className="foco-planes" role="group" aria-label={label}>
    <span>{t(language, 'foco.plane')}</span>
    {planes.map(p => <button type="button" key={p} aria-pressed={plane === p}
      title={p === 'auto' ? t(language, 'foco.autoPlane') : label + ' ' + p}
      onClick={() => useFocoLayout.setState({ plane: p })}>
      {p === 'auto' ? t(language, 'foco.autoPlaneShort') : p}
    </button>)}
  </div>;
}

export function FocoDock({ desktop = true, hidden = false }: { desktop?: boolean; hidden?: boolean }) {
  const [pending, setPending] = useState(false);
  // En Clásico solo se conserva una sesión manual pendiente, incluido el texto inválido.
  if (!desktop && !pending) return null;
  return <DockContent desktop={desktop} hidden={hidden} onPending={setPending} />;
}

function DockContent({ desktop, hidden, onPending }: {
  desktop: boolean; hidden: boolean; onPending: (pending: boolean) => void;
}) {
  const language = useKuraStore(s => s.language);
  const objects = useKuraStore(s => s.objects);
  const selectedId = useKuraStore(s => s.selectedIds[0]);
  const transform = useKuraStore(s => s.transformFocus);
  const camera = useKuraStore(s => s.requestCameraPreset);
  const primary = objects.find(o => o.id === selectedId);
  const scene = useFocoLayout(s => s.scene);
  const left = useKuraStore(s => s.leftSidebarMode === 'full');
  if (!primary && !transform) return null;
  const visible = objects.filter(o => o.visible);
  const index = visible.findIndex(o => o.id === primary?.id);
  const counter = index >= 0 ? t(language, 'foco.piece', { n: index + 1, count: visible.length }) : t(language, 'foco.hidden');
  const previous = t(language, 'foco.previous');
  const next = t(language, 'foco.next');
  const rename = t(language, 'foco.rename');
  const focus = t(language, 'foco.frame');
  const whole = t(language, 'foco.frameAll');
  const tools = [
    { id: 'move', icon: Move3d, key: 'M', name: t(language, 'rediseno.tool.move') },
    { id: 'rotate', icon: Rotate3d, key: 'R', name: t(language, 'rediseno.tool.rotate') },
    { id: 'scale', icon: Scaling, key: 'S', name: t(language, 'rediseno.tool.scale') },
  ] as const;
  return <aside className={desktop ? 'foco-dock' : undefined} hidden={!desktop || hidden || !primary} tabIndex={-1} aria-label={t(language, 'foco.quick')} data-testid="foco-dock">
    {primary && <div className="foco-piece">
      <div className="foco-line">
        <button type="button" className="foco-counter" onClick={toggleScenePanel} title={t(language, 'foco.parts')}
          aria-controls="kura-shapes-panel" aria-pressed={scene && left}><Boxes size={16} />{counter}</button>
        <button type="button" disabled={visible.length <= 1 && index >= 0} title={previous} aria-label={previous}
          onClick={() => cyclePiece(-1)}><ChevronLeft size={15} /></button>
        <button type="button" disabled={visible.length <= 1 && index >= 0} title={next} aria-label={next}
          onClick={() => cyclePiece(1)}><ChevronRight size={15} /></button>
        <button type="button" className="foco-more foco-action" aria-controls="kura-inspector-panel" onClick={toggleFocoInspector}
          aria-label={t(language, 'foco.inspector') + ' · ' + primary.name}
          title={t(language, 'foco.inspector') + ' · ' + primary.name}>
          <PanelRight size={18} /><span className="foco-action-label">{t(language, 'foco.inspector')}</span>
        </button>
      </div>
      <div className="foco-line">
        <button type="button" className="foco-name" title={primary.name + ' · ' + rename} disabled={primary.locked}
          onClick={() => { revealFocoScene(); useKuraStore.getState().requestRename(primary.id); }}>
          <i style={{ backgroundColor: primary.color }} /><span>{primary.name}</span>
          {primary.locked ? <Lock size={13} /> : <Pencil size={13} />}
        </button>
        <button type="button" title={focus} aria-label={focus} onClick={() => camera('focus', [primary.id])}><Focus size={16} /></button>
        <button type="button" title={whole} aria-label={whole} onClick={() => camera('scene')}><Scan size={16} /></button>
      </div>
    </div>}
    {transform ? <FocoTransform onPending={onPending} primary={primary} mode={transform}><PlaneSelector /></FocoTransform>
      : primary && <div className="foco-shortcuts foco-action-row">
        {tools.map(({ id, icon: Icon, key, name }) => <button type="button" key={id}
          className="foco-action" aria-label={name} disabled={primary.locked}
          onClick={() => activateRailTool(id)} title={name + ' · ' + key} aria-keyshortcuts={key}>
          <Icon size={20} /><span className="foco-action-label">{name}</span>
        </button>)}
      </div>}
    {desktop && !hidden && primary && !transform && <FilamentLegendCard selectionOnly />}
  </aside>;
}
