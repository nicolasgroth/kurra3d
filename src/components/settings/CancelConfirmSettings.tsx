/**
 * @file src/components/settings/CancelConfirmSettings.tsx
 * @description Ajuste «Confirmar antes de cancelar una operación» (encendido por defecto): con él, Cancelar y Esc de una
 * operación larga preguntan antes de cortarla; apagado, cortan de inmediato. Preferencia de la app (localStorage), no del `.kura`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useState } from 'react';
import { t } from '../../i18n';
import { loadConfirmCancel, saveConfirmCancel } from '../../store/cancelConfirmPreference';
import { useKuraStore } from '../../store/useKuraStore';

export const CancelConfirmSettings: React.FC<{ idPrefix: string }> = ({ idPrefix }) => {
  const language = useKuraStore((s) => s.language);
  const [enabled, setEnabled] = useState(loadConfirmCancel);
  return (
    <div className="kura-measures-fields" role="group" aria-labelledby={`${idPrefix}-title`}>
      <strong id={`${idPrefix}-title`} style={{ fontSize: 13 }}>{t(language, 'progress.label')}</strong>
      <span id={`${idPrefix}-help`} className="kura-measures-help">{t(language, 'settings.confirmCancel.help')}</span>
      <label className="kura-switch-row" htmlFor={`${idPrefix}-switch`}>
        <span>{t(language, 'settings.confirmCancel.label')}</span>
        <input
          id={`${idPrefix}-switch`}
          type="checkbox"
          checked={enabled}
          aria-describedby={`${idPrefix}-help`}
          title={t(language, 'settings.confirmCancel.label')}
          onChange={(e) => {
            setEnabled(e.target.checked);
            saveConfirmCancel(e.target.checked);
          }}
        />
      </label>
    </div>
  );
};
