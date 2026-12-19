/**
 * @file src/components/foco/RecentModelImports.tsx
 * @description Menú de copias guardadas y temporales, ayuda y borrado de modelos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { useEffect, useState } from 'react';
import { Box, CircleHelp, History, SquareDashed, Trash2, X } from 'lucide-react';
import { t } from '../../i18n';
import { RECENT_MODEL_LIMITS } from '../../store/recentModelStorage';
import { useKuraStore } from '../../store/useKuraStore';
import { clearRecentModels, hydrateRecentModels, removeRecentModel, useRecentModels } from '../../store/recentModelImports';
import './focoRecentModels.css';

export function RecentModelImports({ onClose }: { onClose: () => void }) {
  const language = useKuraStore(s => s.language);
  const blocked = useKuraStore(s => Boolean(s.busyOperation || s.projectBusy || s.aiBusy));
  const items = useRecentModels(s => s.items);
  const status = useRecentModels(s => s.status);
  const updating = status === 'saving' || status === 'deleting';
  const [help, setHelp] = useState(false);
  useEffect(() => {
    void hydrateRecentModels();
  }, []);
  if (!items.length && status === 'idle') return null;
  const settings = [
    t(language, 'topbar.settings'),
    t(language, 'dialog.settings.tab.project'),
    t(language, 'settings.recent.remember'),
  ].join(' › ');
  const title = t(language, 'foco.import.recent');
  const clear = t(language, 'foco.import.clear');
  const clock = new Intl.DateTimeFormat(language, { dateStyle: 'short', timeStyle: 'short' });
  return (
    <section className="foco-recent-models" aria-label={title}>
      <header>
        <History size={15} aria-hidden="true" /><strong>{title}</strong>
        <button type="button" className="foco-recent-help" aria-expanded={help}
          title={t(language, 'foco.import.help')} aria-label={t(language, 'foco.import.help')} onClick={() => setHelp(!help)}>
          <CircleHelp size={16} aria-hidden="true" />
        </button>
        <button type="button" className="foco-recent-clear" disabled={updating || (!items.length && status !== 'error')}
          title={clear} aria-label={clear} onClick={() => void clearRecentModels()}>
          <Trash2 size={15} aria-hidden="true" />
        </button>
      </header>
      <small role="status">{status !== 'idle' && t(language, `foco.import.${status}`)}</small>
      {help && <div className="foco-recent-guide">
        <small>{t(language, 'foco.import.limits', RECENT_MODEL_LIMITS)} {t(language, 'foco.import.disable', { settings })}</small>
        <small>{t(language, 'foco.import.keys')}</small>
      </div>}
      {items.map(({ id, file, materials, asReference, time, saved }) => {
        const Icon = asReference ? SquareDashed : Box;
        // Solo los homónimos necesitan una marca. Su número no cambia cuando
        // una reimportación lleva otra fila al principio de la lista.
        const peers = items.filter(item => item.file.name === file.name).map(item => item.id).sort();
        const displayName = peers.length > 1
          ? `${peers.indexOf(id) + 1}/${peers.length} · ${file.name}` : file.name;
        const name = t(language, 'foco.import.reuse', { name: displayName });
        const label = asReference ? name + ' · ' + t(language, 'import.asReference') : name;
        const remove = t(language, 'project.recent.removeOne', { name: displayName });
        const storage = t(language, saved ? 'foco.import.saved' : 'foco.import.session');
        return (
          <div key={id} className="foco-recent-row">
            <button type="button" className="foco-recent-load" data-saved={saved} disabled={blocked || updating}
              title={label} aria-label={label + ' · ' + storage} onClick={() => {
                onClose();
                void useKuraStore.getState().importModelFiles([file, ...materials], { asReference });
              }}>
              <Icon size={16} aria-hidden="true" />
              <span>
                <bdi>{displayName}</bdi>
                <small>{storage} · {clock.format(time)}</small>
              </span>
            </button>
            <button type="button" className="foco-recent-remove" disabled={updating} title={remove} aria-label={remove}
              onClick={() => removeRecentModel(id)}>
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        );
      })}
      <small>{t(language, 'foco.import.hint')}</small>
    </section>
  );
}
