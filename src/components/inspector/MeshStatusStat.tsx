/**
 * @file src/components/inspector/MeshStatusStat.tsx
 * @description Estado de la malla en la tarjeta de geometría del inspector: rótulo neutro "Malla"
 * con valor "Cerrada", "Abierta: N bordes libres" o "Con defectos" (icono + texto, no solo color) y,
 * cuando hay algo que reparar, los botones persistentes "Reparar malla" y "Ver bordes" (resalta los
 * bordes libres en el visor). El diagnóstico se pide al motor en el Worker sin resaltar nada, también para una malla
 * cerrada (en segundo plano, una vez por versión de la malla): si trae partes al revés o partes con la orientación sin
 * verificar, lo dice junto a «Cerrada», sin el visto verde, y ofrece «Reparar malla»; si trae cuerpos sueltos diminutos,
 * los cuenta (sin quitar el visto, no son un defecto) con el botón «Quitar diminutos» (`TinyShellsNote`). Si no, se ve
 * como siempre. Si una acción
 * cambia la malla de un objeto que estaba abierto o cambia su estado (p. ej. «Reparar malla» desde un aviso),
 * el rótulo «Malla» se desplaza a la vista con el mínimo movimiento (sin animar con movimiento reducido).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { InspectorAction } from './InspectorAction';
import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { AlertTriangle, CheckCircle2, Eye, EyeOff, Wrench } from 'lucide-react';
import { t } from '../../i18n';
import { useKuraStore } from '../../store/useKuraStore';
import type { SceneObject } from '../../types/kura';
import { formatNumber, pickPlural } from '../../utils/plural';
import '../../styles/realesUi.css';
import { useRepairLeftOpen } from '../useRepairLeftOpen';
import { TinyShellsNote } from './TinyShellsNote';

export const MeshStatusStat: React.FC<{ primary: SceneObject }> = ({ primary }) => {
  const language = useKuraStore((s) => s.language);
  const busy = useKuraStore((s) => Boolean(s.busyOperation));
  const state = useKuraStore((s) => s.meshDiagnosis);
  const diagnose = useKuraStore((s) => s.diagnoseObjectMesh);
  const repair = useKuraStore((s) => s.repairObjectMesh);
  const setEdgesVisible = useKuraStore((s) => s.setOpenEdgesVisible);
  const repairFailed = useRepairLeftOpen(primary.mesh);
  const closed = primary.stats.isManifold;
  const current = state && state.objectId === primary.id && state.mesh === primary.mesh ? state : null;
  const diagnosis = current?.diagnosis ?? null;

  useEffect(() => {
    if (!current) void diagnose(primary.id, closed ? { highlight: false, background: true } : { highlight: false });
    // Solo al cambiar de objeto o de malla.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [primary.id, primary.mesh, closed]);

  // Tras reparar (u otra acción que cambie la malla de este mismo objeto estando abierta o pasando de
  // cerrada a abierta), el estado actualizado queda a la vista aunque el inspector estuviera desplazado.
  const rootRef = useRef<HTMLDivElement | null>(null);
  const prev = useRef({ id: primary.id, mesh: primary.mesh, closed });
  useLayoutEffect(() => {
    const before = prev.current;
    prev.current = { id: primary.id, mesh: primary.mesh, closed };
    if (before.id !== primary.id || before.mesh === primary.mesh) return;
    if (before.closed && closed) return; // p. ej. pintar una pieza cerrada: no mueve el inspector
    const reduce = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    rootRef.current?.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
  }, [primary.id, primary.mesh, closed]);

  const edges = diagnosis?.boundaryEdges ?? 0;
  const value = closed
    ? t(language, 'realesUi.mesh.closed')
    : !diagnosis
      ? t(language, 'realesUi.mesh.checking')
      : edges > 0
        ? t(language, pickPlural(language, edges, { one: 'realesUi.mesh.openOne', other: 'realesUi.mesh.openOther' }), { count: formatNumber(language, edges) })
        : t(language, 'realesUi.mesh.defects');
  const highlighted = Boolean(current && current.highlight !== false && edges > 0);
  // Una malla cerrada con partes al revés o sin verificar no está «en orden»: se dice y se ofrece reparar.
  const inverted = closed ? diagnosis?.invertedShells ?? 0 : 0;
  const unverified = closed ? diagnosis?.unverifiedShells ?? 0 : 0;
  const ok = closed && inverted === 0 && unverified === 0;
  // Los cuerpos sueltos diminutos no son un defecto (Reparar los conserva): se cuentan con su botón para quitarlos.
  const tiny = closed ? diagnosis?.tinyShells ?? 0 : 0;
  const notes: string[] = [];
  if (inverted > 0) notes.push(t(language, 'realesUi.mesh.invertedParts', { count: formatNumber(language, inverted) }));
  if (unverified > 0) notes.push(t(language, 'repair.diag.unverified', { count: formatNumber(language, unverified) }));
  if (repairFailed) notes.push(t(language, 'repair.leftOpen'));
  const Icon = ok ? CheckCircle2 : AlertTriangle;

  return (
    <div ref={rootRef} className="kura-stat-box" style={{ gridColumn: ok && tiny === 0 ? undefined : '1 / -1' }} data-testid="mesh-status">
      <div className="kura-stat-title">{t(language, 'realesUi.mesh.label')}</div>
      <div className={`kura-stat-val ${ok ? 'kura-badge-ok' : 'kura-badge-warn'}`} role="status">
        <Icon size={12} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 4 }} />
        {value}
      </div>
      {notes.length > 0 && (
        <ul className="kura-warning-list" data-testid="mesh-status-notes">
          {notes.map((note) => <li key={note}>{note}</li>)}
        </ul>
      )}
      {tiny > 0 && (
        <ul className="kura-warning-list">
          <TinyShellsNote primary={primary} count={tiny} />
        </ul>
      )}
      {!ok && (
        <div className="kura-mesh-status-actions">
          {!repairFailed && <InspectorAction
            disabled={busy || primary.locked}
            title={t(language, 'repair.actionTip')}
            onClick={() => void repair(primary.id)}
            icon={<Wrench size={13} aria-hidden="true" />}
            label={t(language, 'repair.action')}
          />}
          {edges > 0 && (
            <InspectorAction
              aria-pressed={highlighted}
              title={t(language, 'realesUi.mesh.showEdgesTip')}
              onClick={() => void setEdgesVisible(primary.id, !highlighted)}
              icon={highlighted ? <EyeOff size={13} aria-hidden="true" /> : <Eye size={13} aria-hidden="true" />}
              label={t(language, highlighted ? 'realesUi.mesh.hideEdges' : 'realesUi.mesh.showEdges')}
            />
          )}
        </div>
      )}
    </div>
  );
};
