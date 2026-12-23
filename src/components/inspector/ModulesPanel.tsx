/**
 * @file src/components/inspector/ModulesPanel.tsx
 * @description Panel de módulos dinámicos (+ / −) del inspector.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { InspectorAction } from './InspectorAction';
import { isNegative, isSolid } from '../../core/scene/objectRole';
import React from 'react';
import { Combine, FileMinus2, FilePlus2, FileUp, MinusCircle, PlusCircle } from 'lucide-react';
import { t } from '../../i18n';
import { useKuraStore } from '../../store/useKuraStore';
import { type PrimitiveType } from '../../types/kura';
import { applyHolesLabel } from '../../store/holeScopeLabel';
import { HoleScopeHint, useHoleScopeLines } from '../booleanPreview/HoleScopeHint';
import { MODULAR_PRIMITIVES } from './inspectorConstants';
import { type InspectorSectionProps } from './inspectorTypes';

/** Módulos dinámicos para cualquier forma o modelo importado. */
export const ModulesPanel: React.FC<InspectorSectionProps> = ({ primary, ui }) => {
  const { modularShape, setModularShape } = ui;
  const language = useKuraStore((s) => s.language);
  const objects = useKuraStore((s) => s.objects);
  const busyOperation = useKuraStore((s) => s.busyOperation);
  const addModularPrimitive = useKuraStore((s) => s.addModularPrimitive);
  const importModelAsModuleFromDialog = useKuraStore((s) => s.importModelAsModuleFromDialog);
  const selectedIds = useKuraStore((s) => s.selectedIds);
  const applyHolesOnSolids = useKuraStore((s) => s.applyHolesOnSolids);
  const holeCount = objects.filter((o) => isNegative(o) && o.visible).length;
  const solidCount = objects.filter((o) => isSolid(o) && o.visible).length;
  const hasAnyHoles = holeCount > 0;
  const isBusy = Boolean(busyOperation);
  const scopeLines = useHoleScopeLines();

  return (
    <div className="kura-form-field">
      <label htmlFor="kura-modular-shape">{t(language, 'inspector.op.modularTitle')}</label>
      <div className="kura-modular-picker">
        <select
          id="kura-modular-shape"
          className="kura-select"
          value={modularShape}
          onChange={(e) => setModularShape(e.target.value as PrimitiveType)}
        >
          {MODULAR_PRIMITIVES.map((shape) => (
            <option key={shape} value={shape}>
              {t(language, `sidebar.primitive.${shape}`)}
            </option>
          ))}
        </select>
        <InspectorAction
          className="kura-btn kura-btn-sm kura-btn-primary"
          disabled={isBusy}
          onClick={() => void addModularPrimitive(modularShape, 'positive', primary.id)}
          icon={<PlusCircle size={13} />} classicLabel="+"
          label={t(language, 'inspector.op.modularAdd')}
        />
        <InspectorAction
          className="kura-btn kura-btn-sm kura-btn-amber"
          disabled={isBusy}
          onClick={() => void addModularPrimitive(modularShape, 'negative', primary.id)}
          icon={<MinusCircle size={13} />} classicLabel="−"
          label={t(language, 'inspector.op.modularSub')}
        />
      </div>

      <div className="kura-module-import-actions">
        <InspectorAction
          disabled={isBusy}
          onClick={() => void importModelAsModuleFromDialog('positive', primary.id)}
          icon={<FilePlus2 size={12} />} classicIcon={<FileUp size={12} />}
          label={t(language, 'inspector.op.importModuleAdd')}
        />
        <InspectorAction
          disabled={isBusy}
          onClick={() => void importModelAsModuleFromDialog('negative', primary.id)}
          icon={<FileMinus2 size={12} style={{ color: 'var(--accent-amber)' }} />} classicIcon={<FileUp size={12} style={{ color: 'var(--accent-amber)' }} />}
          label={t(language, 'inspector.op.importModuleSub')}
        />
      </div>

      {hasAnyHoles && solidCount > 0 && (
        <InspectorAction
          className="kura-btn kura-btn-sm kura-btn-amber"
          disabled={isBusy}
          onClick={() => void applyHolesOnSolids()}
          aria-describedby={scopeLines.length ? 'kura-modules-scope' : undefined}
          icon={<Combine size={13} />}
          label={applyHolesLabel(language, objects, selectedIds)}
        />
      )}
      {hasAnyHoles && solidCount > 0 && <HoleScopeHint id="kura-modules-scope" lines={scopeLines} />}
    </div>
  );
};
