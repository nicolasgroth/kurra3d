/** @license AGPL-3.0-or-later */
import { useEffect } from 'react';
import { Box, History, SquareDashed, Trash2, X } from 'lucide-react';
import { t } from '../../i18n';
import { useKuraStore } from '../../store/useKuraStore';
import { clearRecentModels, hydrateRecentModels, removeRecentModel, useRecentModels } from '../../store/recentModelImports';
import './focoRecentModels.css';

export function RecentModelImports({ onClose }: { onClose: () => void }) {
  const language = useKuraStore(s => s.language);
  const blocked = useKuraStore(s => Boolean(s.busyOperation || s.projectBusy || s.aiBusy));
  const items = useRecentModels(s => s.items);
  const status = useRecentModels(s => s.status);
  useEffect(() => { void hydrateRecentModels(); }, []);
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
        <button type="button" className="foco-recent-clear" disabled={!items.length} title={clear} aria-label={clear} onClick={clearRecentModels}>
          <Trash2 size={15} aria-hidden="true" />
        </button>
      </header>
      <small role="status">{status !== 'idle' && t(language, `foco.import.${status}`)}</small>
      {items.map(({ id, file, materials, asReference, time, saved }) => {
        const Icon = asReference ? SquareDashed : Box;
        const name = t(language, 'foco.import.reuse', { name: file.name });
        const label = asReference ? name + ' · ' + t(language, 'import.asReference') : name;
        const remove = t(language, 'project.recent.removeOne', { name: file.name });
        const storage = t(language, saved ? 'foco.import.saved' : 'foco.import.session');
        return (
          <div key={id} className="foco-recent-row">
            <button type="button" className="foco-recent-load" data-saved={saved} disabled={blocked}
              title={label} aria-label={label + ' · ' + storage} onClick={() => {
                onClose();
                void useKuraStore.getState().importModelFiles([file, ...materials], { asReference });
              }}>
              <Icon size={16} aria-hidden="true" />
              <span>
                <bdi>{file.name}</bdi>
                <small>{storage} · {clock.format(time)}</small>
              </span>
            </button>
            <button type="button" className="foco-recent-remove" title={remove} aria-label={remove}
              onClick={() => removeRecentModel(id)}>
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        );
      })}
      <small>
        {t(language, 'foco.import.hint')} {t(language, 'foco.import.limits')}{' '}
        {t(language, 'foco.import.disable', { settings })}
      </small>
      <small>{t(language, 'foco.import.keys')}</small>
    </section>
  );
}
