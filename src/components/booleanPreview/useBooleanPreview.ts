/**
 * @file src/components/booleanPreview/useBooleanPreview.ts
 * @description Hook común de las booleanas con vista previa fantasma (barra del visor e inspector):
 * base y herramienta de la selección, props de cada botón (cursor, foco, clic) e inversión de roles.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { useCallback, useId } from 'react';
import { useKuraStore } from '../../store/useKuraStore';
import type { BooleanOpType, SceneObject } from '../../types/kura';

export interface BooleanPreviewApi {
  base: SceneObject | undefined;
  tool: SceneObject | undefined;
  /** Herramientas adicionales seleccionadas además de `tool` (en orden de selección). */
  extraTools: SceneObject[];
  busy: boolean;
  previewStatus: string;
  /** Id de la frase que dice qué hará Restar (la pinta `BooleanRoles`; el botón la referencia). */
  scopeId: string;
  /** Hay una vista previa booleana en curso o mostrada. */
  previewing: boolean;
  swapRoles: () => void;
  /** Props de un botón de operación: previsualiza al pasar el cursor o enfocar y ejecuta al activar. */
  buttonProps: (op: BooleanOpType) => {
    'aria-describedby': string | undefined;
    'aria-pressed': boolean;
    onPointerEnter: () => void;
    onPointerLeave: () => void;
    onFocus: () => void;
    onBlur: () => void;
    onClick: () => void;
  };
}

export function useBooleanPreview(): BooleanPreviewApi {
  const selectedIds = useKuraStore((s) => s.selectedIds);
  const objects = useKuraStore((s) => s.objects);
  const busy = useKuraStore((s) => Boolean(s.busyOperation));
  const previewKey = useKuraStore((s) => s.operationPreview.key);
  const previewStatus = useKuraStore((s) => s.operationPreview.status);
  const previewBoolean = useKuraStore((s) => s.previewBooleanOnSelection);
  const clearPreview = useKuraStore((s) => s.clearOperationPreview);
  const swapRoles = useKuraStore((s) => s.swapBooleanRoles);
  const runBoolean = useKuraStore((s) => s.runBooleanOnSelection);
  const scopeId = useId();
  const base = objects.find((o) => o.id === selectedIds[0]);
  const tool = objects.find((o) => o.id === selectedIds[1]);
  // Sin base y herramienta `BooleanRoles` no dibuja la frase: el botón no apunta a algo que no existe.
  const hasScope = Boolean(base && tool);

  const buttonProps = useCallback(
    (op: BooleanOpType) => ({
      'aria-describedby': op === 'subtract' && hasScope ? scopeId : undefined,
      'aria-pressed': previewKey === `boolean:${op}`,
      onPointerEnter: () => previewBoolean(op),
      onPointerLeave: () => clearPreview(`boolean:${op}`),
      onFocus: () => previewBoolean(op),
      onBlur: () => clearPreview(`boolean:${op}`),
      onClick: () => {
        clearPreview();
        void runBoolean(op);
      },
    }),
    [previewKey, previewBoolean, clearPreview, runBoolean, scopeId, hasScope],
  );

  return {
    base,
    tool,
    extraTools: selectedIds.slice(2).map((id) => objects.find((o) => o.id === id)).filter((o): o is SceneObject => Boolean(o)),
    busy,
    previewStatus,
    scopeId,
    previewing: previewKey?.startsWith('boolean:') ?? false,
    swapRoles,
    buttonProps,
  };
}
