/** @license AGPL-3.0-or-later */
import { Box, History, SquareDashed, Trash2 } from 'lucide-react';
import { t } from '../../i18n';
import { useKuraStore } from '../../store/useKuraStore';
import { clearRecentModels, useRecentModels } from '../../store/recentModelImports';
import './focoRecentModels.css';

export function RecentModelImports({ onClose }: { onClose: () => void }) {
  const language = useKuraStore(s => s.language);
  const blocked = useKuraStore(s => Boolean(s.busyOperation || s.projectBusy || s.aiBusy));
  const items = useRecentModels(s => s.items);
  if (!items.length) return null;
  const title = t(language, 'foco.import.recent');
  const clear = t(language, 'foco.import.clear');
  const clock = new Intl.DateTimeFormat(language, { timeStyle: 'medium' });
  return (
    <section className="foco-recent-models" aria-label={title}>
      <header>
        <History size={15} aria-hidden="true" /><strong>{title}</strong>
        <button type="button" className="foco-recent-clear" title={clear} aria-label={clear} onClick={clearRecentModels}>
          <Trash2 size={15} aria-hidden="true" />
        </button>
      </header>
      {items.map(({ id, file, materials, asReference, time }) => {
        const Icon = asReference ? SquareDashed : Box;
        const name = t(language, 'foco.import.reuse', { name: file.name });
        const label = asReference ? name + ' · ' + t(language, 'import.asReference') : name;
        return (
          <button key={id} type="button" className="foco-recent-load" disabled={blocked}
            title={label} aria-label={label} onClick={() => {
              onClose();
              void useKuraStore.getState().importModelFiles([file, ...materials], { asReference });
            }}>
            <Icon size={16} aria-hidden="true" />
            <span dir="auto">{file.name}</span>
            <small>{clock.format(time)}</small>
          </button>
        );
      })}
      <small>{t(language, 'foco.import.hint')}</small>
    </section>
  );
}
