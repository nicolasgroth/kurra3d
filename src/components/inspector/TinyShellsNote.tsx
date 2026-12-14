/**
 * @file src/components/inspector/TinyShellsNote.tsx
 * @description Línea «N cuerpos sueltos diminutos» del inspector con su botón «Quitar diminutos»: repara la malla con
 * `removeTinyShells` (un paso de deshacer; el aviso dice cuántos quitó). Reparar por defecto los conserva.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React from 'react';
import { Eraser } from 'lucide-react';
import { t } from '../../i18n';
import { useKuraStore } from '../../store/useKuraStore';
import type { SceneObject } from '../../types/kura';
import { formatNumber } from '../../utils/plural';

export const TinyShellsNote: React.FC<{ primary: SceneObject; count: number }> = ({ primary, count }) => {
  const language = useKuraStore((s) => s.language);
  const busy = useKuraStore((s) => Boolean(s.busyOperation));
  const repair = useKuraStore((s) => s.repairObjectMesh);
  return (
    <li className="kura-tiny-shells" data-testid="tiny-shells-note">
      <span>{t(language, 'repair.diag.tiny', { count: formatNumber(language, count) })}</span>{' '}
      <button
        type="button"
        className="kura-btn kura-btn-sm"
        disabled={busy || primary.locked}
        title={t(language, 'repair.tiny.actionTip')}
        onClick={() => void repair(primary.id, { removeTinyShells: true })}
      >
        <Eraser size={13} aria-hidden="true" />
        <span>{t(language, 'repair.tiny.action')}</span>
      </button>
    </li>
  );
};
