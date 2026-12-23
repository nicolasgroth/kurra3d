/**
 * @file src/components/inspector/InspectorMulti.tsx
 * @description Contenido del panel contextual con selección múltiple: transformación del grupo, booleanas CSG,
 * envolvente convexa y alineación (el panel pone el contenedor y el encabezado).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { isNegative } from '../../core/scene/objectRole';
import React from 'react';
import { AlignCenter, Box, Combine, Grid } from 'lucide-react';
import { t } from '../../i18n';
import { usePlateToolReason } from '../viewmode/usePlateToolReason';
import { useKuraStore } from '../../store/useKuraStore';
import { type AlignMode } from '../../types/kura';
import { FilamentLegendCard } from './FilamentLegendCard';
import { GroupTransformCard } from './GroupTransformCard';
import { SplitJointsSection } from '../split/SplitJointsSection';
import { BooleanRoles } from '../booleanPreview/BooleanRoles';
import { HoleScopeHint, useHoleScopeLines } from '../booleanPreview/HoleScopeHint';
import { FocoSelectionSection } from '../foco/FocoSelectionSection';
import type { FocoMultiPanel } from '../../store/focoLayout';
import { useBooleanPreview } from '../booleanPreview/useBooleanPreview';

const booleanActions = [
  ['union', 'kura-btn kura-btn-primary'],
  ['subtract', 'kura-btn kura-btn-amber'],
  ['intersect', 'kura-btn'],
] as const;

function BooleanIcon({ op }: { op: typeof booleanActions[number][0] }) {
  // Dos círculos de radio 6 separados por 8. El relleno indica el resultado.
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1.5">
        <circle cx="8" cy="12" r="6" />
        <circle cx="16" cy="12" r="6" />
      </g>
      {op === 'union' && <><circle cx="8" cy="12" r="6" /><circle cx="16" cy="12" r="6" /></>}
      {op === 'subtract' && <path d="M12 7.528a6 6 0 1 0 0 8.944a6 6 0 0 1 0-8.944" />}
      {op === 'intersect' && <path d="M12 7.528a6 6 0 0 0 0 8.944a6 6 0 0 0 0-8.944" />}
    </svg>
  );
}

function AlignmentIcon({ axis, side }: { axis: string; side: number }) {
  return (
    <svg className="foco-align-icon" data-axis={axis} width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <text x="5" y="16" fontSize="11" fontWeight="700" textAnchor="middle">{axis}</text>
      <g transform={axis === 'X' ? undefined : 'rotate(-90 17 12)'}>
        <path d={`M${11 + side * 6} 5v14`} stroke="currentColor" strokeWidth="1.5" />
        <rect x={11 + side * 1.5} y="7" width="9" height="4" rx="1" />
        <rect x={11 + side * 3} y="13" width="6" height="4" rx="1" />
      </g>
    </svg>
  );
}

/** Panel del inspector con 2 o más objetos seleccionados. */
export const InspectorMulti: React.FC<{ foco?: boolean }> = ({ foco = false }) => {
  const language = useKuraStore((s) => s.language);
  const plateReason = usePlateToolReason();
  const objects = useKuraStore((s) => s.objects);
  const selectedIds = useKuraStore((s) => s.selectedIds);
  const busyOperation = useKuraStore((s) => s.busyOperation);
  const boolApi = useBooleanPreview();
  const scopeLines = useHoleScopeLines();
  const applyHolesOnSolids = useKuraStore((s) => s.applyHolesOnSolids);
  const runConvexHull = useKuraStore((s) => s.runConvexHull);
  const alignSelectedObjects = useKuraStore((s) => s.alignSelectedObjects);
  const selection = new Set(selectedIds);
  const selectedObjects = objects.filter((o) => selection.has(o.id));
  const primary = selectedObjects[0] ?? null;
  const holeCount = objects.filter((o) => isNegative(o) && o.visible).length;
  const hasAnyHoles = holeCount > 0;
  const isBusy = Boolean(busyOperation);
  // Filas en ejes del usuario: X (izq → der), Y (frente → fondo = Z interno máx → mín), Z (abajo → arriba = Y interno).
  const alignButtons = ['minX', 'centerX', 'maxX', 'maxZ', 'centerZ', 'minZ', 'minY', 'centerY', 'maxY'] as const satisfies readonly AlignMode[];

  const busyReason = isBusy ? t(language, 'store.error.busy') : undefined;
  const actionProps = (className: string, name: string, reason?: string, classicTitle?: string) =>
    foco
      ? { className: className + ' foco-action', 'aria-label': name, title: reason ? `${name} — ${reason}` : name }
      : { className, title: classicTitle };
  const label = (name: string) => <span className={foco ? 'foco-action-label' : undefined}>{name}</span>;

  const actionRow = (children: React.ReactNode) =>
    foco ? <div className="foco-action-row">{children}</div> : children;
  const section = (panel: FocoMultiPanel, children: React.ReactNode) =>
    foco ? <FocoSelectionSection panel={panel}>{children}</FocoSelectionSection> : children;

  return (
    <>
        {foco ? <FilamentLegendCard selectionOnly /> : <div className="kura-card">
          <strong>
            {t(language, 'inspector.multiTitle', { count: selectedObjects.length })}
          </strong>
          <p style={{ margin: 0, fontSize: 12, color: 'var(--text-secondary)' }}>
            {t(language, 'inspector.multiDesc')}
          </p>
        </div>}

        {section('group', <GroupTransformCard key={foco ? JSON.stringify([...selectedIds].sort()) : undefined} compact={foco} />)}

        {primary?.metadata?.split && section('joints',
          <div className="kura-card">
            <SplitJointsSection primary={primary} />
          </div>
        )}

        {!foco && <FilamentLegendCard />}

        {section('boolean', <div className="kura-card">
          {!foco && <h3 className="kura-section-label">{t(language, 'inspector.op.booleanTitle')}</h3>}
          <div
            className={foco ? 'foco-action-grid' : undefined}
            style={foco ? undefined : { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}
          >
            {booleanActions.map(([op, className]) => {
              const name = t(language, `inspector.op.${op}`);
              const hint = t(language, 'boolPreview.hint');
              return (
                <button
                  key={op}
                  type="button"
                  {...actionProps(className, name, busyReason ?? hint, hint)}
                  disabled={isBusy}
                  {...boolApi.buttonProps(op)}
                >
                  {foco ? <><BooleanIcon op={op} />{label(name)}</> : name}
                </button>
              );
            })}
          </div>
          <div className="kura-bool-inspector-roles">
            <BooleanRoles api={boolApi} foco={foco} />
          </div>

          {actionRow(<>
            <button
              type="button"
              {...actionProps('kura-btn kura-btn-sm', t(language, 'inspector.pro.hull'), busyReason)}
              disabled={isBusy}
              onClick={() => void runConvexHull()}
            >
              <Box size={foco ? 20 : 13} />
              {label(t(language, 'inspector.pro.hull'))}
            </button>

            {hasAnyHoles && (
              <button
                type="button"
                {...actionProps('kura-btn kura-btn-sm', t(language, 'inspector.op.applyHoles'), busyReason)}
                disabled={isBusy}
                aria-describedby={scopeLines.length ? 'kura-multi-scope' : undefined}
                onClick={() => void applyHolesOnSolids()}
              >
                <Combine size={foco ? 20 : 14} />
                {label(t(language, 'inspector.op.applyHoles'))}
              </button>
            )}
          </>)}
          {hasAnyHoles && <HoleScopeHint id="kura-multi-scope" lines={scopeLines} />}
        </div>)}

        {section('align', <div className="kura-card">
          {!foco && <h3 className="kura-section-label">{t(language, 'inspector.pro.alignTitle')}</h3>}
          <div className={foco ? 'kura-align-grid foco-action-grid' : 'kura-align-grid'}>
            {alignButtons.map((mode, index) => (
              <button
                key={mode}
                type="button"
                className={foco ? 'kura-btn kura-btn-sm foco-action' : 'kura-btn kura-btn-sm'}
                title={t(language, `align.tip.${mode}`)}
                aria-label={t(language, `align.tip.${mode}`)}
                onClick={() => alignSelectedObjects(mode)}
              >
                {foco
                  ? <AlignmentIcon axis={'XYZ'.charAt(Math.floor(index / 3))} side={index % 3} />
                  : <AlignCenter size={11} aria-hidden="true" />}
                {label(t(language, `align.label.${mode}`))}
              </button>
            ))}
          </div>
          <button
            type="button"
            {...actionProps('kura-btn kura-btn-sm kura-btn-primary', t(language, 'inspector.pro.arrangeGrid'), plateReason, plateReason)}
            disabled={Boolean(plateReason)}
            onClick={() => alignSelectedObjects('arrange_grid')}
          >
            <Grid size={foco ? 20 : 13} />
            {label(t(language, 'inspector.pro.arrangeGrid'))}
          </button>
        </div>)}
    </>
  );
};
