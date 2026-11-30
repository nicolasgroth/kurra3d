/**
 * @file src/components/settings/ModulesSettings.tsx
 * @description Pestaña «Módulos» de Ajustes: cada módulo del registro con su nombre, descripción, etiqueta
 * «Experimental» si corresponde, de qué depende, su estado y un interruptor (`role="switch"`, con el nombre del
 * módulo como nombre accesible). Es una preferencia del equipo, no del proyecto. Si apagar un módulo apaga otros
 * que dependen de él, lo avisa en una línea de estado; un módulo que necesita otro apagado no se puede encender y lo
 * dice junto a su interruptor.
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
import '../../styles/modulesSettings.css';

type Modules = readonly ModuleManifest[];

const nameOf = (language: LanguageCode, id: string, modules: Modules) => {
  const m = moduleById(id, modules);
  return m ? t(language, m.name) : id;
};

const ModuleRow: React.FC<{
  mod: ModuleManifest;
  modules: Modules;
  language: LanguageCode;
  disabled: ReadonlySet<string>;
  onToggle: (on: boolean) => void;
}> = ({ mod, modules, language, disabled, onToggle }) => {
  const inputId = useId();
  const descId = useId();
  const enabled = !disabled.has(mod.id);
  const requires = mod.requires ?? [];
  // Dependencias apagadas (o inexistentes): el módulo no puede encenderse hasta que lo estén.
  const missing = requires.filter((dep) => disabled.has(dep) || !moduleById(dep, modules));
  const names = (ids: readonly string[]) => ids.map((id) => nameOf(language, id, modules)).join(', ');
  return (
    <li className="kura-module-row" data-module={mod.id}>
      <div className="kura-module-row-text">
        <div className="kura-module-row-head">
          <label htmlFor={inputId} className="kura-module-row-name">{t(language, mod.name)}</label>
          {mod.status === 'experimental' && <span className="kura-badge">{t(language, 'modules.settings.experimental')}</span>}
          <span className="kura-field-hint">{t(language, enabled ? 'modules.settings.on' : 'modules.settings.off')}</span>
        </div>
        <small id={descId} className="kura-field-hint">
          {t(language, mod.description)}
          {requires.length > 0 && <> {t(language, 'modules.settings.requires', { list: names(requires) })}</>}
          {missing.length > 0 && <> {t(language, 'modules.settings.blockedBy', { list: names(missing) })}</>}
        </small>
      </div>
      <input
        id={inputId}
        type="checkbox"
        role="switch"
        checked={enabled}
        aria-checked={enabled}
        aria-describedby={descId}
        disabled={!enabled && missing.length > 0}
        onChange={(e) => onToggle(e.target.checked)}
      />
    </li>
  );
};

export const ModulesSettings: React.FC<{ modules?: Modules }> = ({ modules = MODULES }) => {
  const language = useKuraStore((s) => s.language);
  const disabled = useDisabledModules();
  const [notice, setNotice] = useState('');
  const toggle = (id: string, on: boolean) => {
    const { alsoDisabled } = setModuleEnabled(id, on);
    const list = alsoDisabled.map((m) => nameOf(language, m, modules)).join(', ');
    setNotice(alsoDisabled.length > 0 ? t(language, 'modules.settings.alsoOff', { list }) : '');
  };
  return (
    <div role="tabpanel" id="settings-panel-modules" aria-labelledby="settings-tab-modules" className="kura-modules-panel">
      <p className="kura-field-hint kura-modules-intro">{t(language, 'modules.settings.intro')}</p>
      <ul aria-label={t(language, 'modules.settings.listLabel')} className="kura-module-list">
        {modules.map((m) => (
          <ModuleRow key={m.id} mod={m} modules={modules} language={language} disabled={disabled} onToggle={(on) => toggle(m.id, on)} />
        ))}
      </ul>
      <p role="status" className="kura-field-hint kura-modules-notice">{notice}</p>
    </div>
  );
};
