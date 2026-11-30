/**
 * @file src/components/settings/ModulesSettings.tsx
 * @description Pestaña «Módulos» de Ajustes: cada módulo del registro con su nombre, descripción, etiqueta
 * «Experimental» si corresponde, de qué depende, su estado y un interruptor (`role="switch"`, con el nombre del
 * módulo como nombre accesible). Es una preferencia del equipo, no del proyecto. Si apagar un módulo apaga otros
 * que dependen de él, lo avisa en una línea de estado.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useId, useState } from 'react';
import { moduleById } from '../../core/modules/moduleQueries';
import { MODULES } from '../../core/modules/registry';
import type { ModuleManifest } from '../../core/modules/moduleTypes';
import { t } from '../../i18n';
import { setModuleEnabled } from '../../store/modules/moduleActions';
import { useDisabledModules } from '../../store/modules/moduleStore';
import { useKuraStore } from '../../store/useKuraStore';
import type { LanguageCode } from '../../types/kura';

const nameOf = (language: LanguageCode, id: string) => {
  const m = moduleById(id);
  return m ? t(language, m.name) : id;
};

const ModuleRow: React.FC<{ mod: ModuleManifest; language: LanguageCode; enabled: boolean; onToggle: (on: boolean) => void }> = ({
  mod,
  language,
  enabled,
  onToggle,
}) => {
  const inputId = useId();
  const descId = useId();
  const requires = mod.requires ?? [];
  return (
    <li className="kura-module-row" data-module={mod.id} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '10px 0' }}>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <label htmlFor={inputId} style={{ fontWeight: 600 }}>{t(language, mod.name)}</label>
          {mod.status === 'experimental' && <span className="kura-badge">{t(language, 'modules.settings.experimental')}</span>}
          <span className="kura-field-hint">{t(language, enabled ? 'modules.settings.on' : 'modules.settings.off')}</span>
        </div>
        <small id={descId} className="kura-field-hint">
          {t(language, mod.description)}
          {requires.length > 0 && <> {t(language, 'modules.settings.requires', { list: requires.map((id) => nameOf(language, id)).join(', ') })}</>}
        </small>
      </div>
      <input
        id={inputId}
        type="checkbox"
        role="switch"
        checked={enabled}
        aria-checked={enabled}
        aria-describedby={descId}
        onChange={(e) => onToggle(e.target.checked)}
      />
    </li>
  );
};

export const ModulesSettings: React.FC = () => {
  const language = useKuraStore((s) => s.language);
  const disabled = useDisabledModules();
  const [notice, setNotice] = useState('');
  const toggle = (id: string, on: boolean) => {
    const { alsoDisabled } = setModuleEnabled(id, on);
    setNotice(alsoDisabled.length > 0 ? t(language, 'modules.settings.alsoOff', { list: alsoDisabled.map((m) => nameOf(language, m)).join(', ') }) : '');
  };
  return (
    <div role="tabpanel" id="settings-panel-modules" aria-labelledby="settings-tab-modules" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <p className="kura-field-hint" style={{ margin: 0 }}>{t(language, 'modules.settings.intro')}</p>
      <ul aria-label={t(language, 'modules.settings.listLabel')} style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {MODULES.map((m) => (
          <ModuleRow key={m.id} mod={m} language={language} enabled={!disabled.has(m.id)} onToggle={(on) => toggle(m.id, on)} />
        ))}
      </ul>
      <p role="status" className="kura-field-hint" style={{ margin: 0, minHeight: '1em' }}>{notice}</p>
    </div>
  );
};
