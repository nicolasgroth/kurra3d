/**
 * @file src/components/foco/RecentModelImports.tsx
 * @description Menú de copias guardadas y temporales, ayuda y borrado de modelos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Box, CircleHelp, History, SquareDashed, Trash2, X } from 'lucide-react';
import { t } from '../../i18n';
import { LOCALE_BY_LANG } from '../../i18n/numberLocale';
import { formatDateTime } from '../../utils/dateTimeFormat';
import { focusWithRing } from '../shell/focusRing';
import { RECENT_MODEL_LIMITS } from '../../store/recentModelStorage';
import { useKuraStore } from '../../store/useKuraStore';
import { clearRecentModels, hydrateRecentModels, removeRecentModel, useRecentModels } from '../../store/recentModelImports';
import './focoRecentModels.css';

export function RecentModelImports({ onClose }: { onClose: () => void }) {
  const language = useKuraStore(s => s.language);
  const blocked = useKuraStore(s => Boolean(s.busyOperation || s.projectBusy || s.aiBusy));
  const items = useRecentModels(s => s.items);
  const status = useRecentModels(s => s.status);
  const preferenceFailed = useRecentModels(s => s.preferenceFailed);
  const section = useRef<HTMLElement>(null);
  const removedIndex = useRef<number | null>(null);
  const updating = status === 'saving' || status === 'deleting';
  const [help, setHelp] = useState(false);
  const { detailedClock, bytes } = useMemo(() => ({
    detailedClock: new Intl.DateTimeFormat(LOCALE_BY_LANG[language], { dateStyle: 'medium', timeStyle: 'medium' }),
    bytes: new Intl.NumberFormat(LOCALE_BY_LANG[language], { style: 'unit', unit: 'byte', unitDisplay: 'narrow' }),
  }), [language]);
  useEffect(() => {
    void hydrateRecentModels();
  }, []);
  // Esperar a que el borrado vuelva a habilitar los botones, sin robar el foco si el usuario salió.
  useLayoutEffect(() => {
    if (updating || removedIndex.current === null) return;
    const index = Math.min(removedIndex.current, items.length - 1);
    removedIndex.current = null;
    if (!section.current || document.activeElement !== section.current) return;
    const row = section.current.querySelectorAll('.foco-recent-row')[index];
    // Si hay una operación en curso, la acción de quitar sigue disponible.
    focusWithRing(row?.querySelector<HTMLButtonElement>('button:enabled') ?? null);
  }, [items, status, updating]);
  if (!items.length && status === 'idle') return null;
  const settings = [
    t(language, 'topbar.settings'),
    t(language, 'dialog.settings.tab.project'),
    t(language, 'settings.recent.remember'),
  ].join(' › ');
  const title = t(language, 'foco.import.recent');
  const clear = t(language, 'foco.import.clear');
  function removeRow(id: string, index: number) {
    // Los botones se deshabilitan al eliminar. Conservar un destino estable durante la escritura.
    if (items.length === 1) {
      section.current?.closest('.kura-import-popover')?.querySelector<HTMLButtonElement>('button:enabled')?.focus();
    } else {
      removedIndex.current = index;
      section.current?.focus({ preventScroll: true });
    }
    void removeRecentModel(id);
  }
  return (
    <section ref={section} tabIndex={-1} className="foco-recent-models" aria-label={title}>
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
      <small role="status">{status !== 'idle' && t(language, status === 'unavailable' && preferenceFailed ? 'foco.import.preferenceFailed' : `foco.import.${status}`)}</small>
      {help && <div className="foco-recent-guide">
        <small>{t(language, 'foco.import.limits', RECENT_MODEL_LIMITS)} {t(language, 'foco.import.disable', { settings })}</small>
        <small>{t(language, 'foco.import.keys')}</small>
      </div>}
      {items.map(({ id, file, materials, asReference, time, saved }, index) => {
        const Icon = asReference ? SquareDashed : Box;
        // 1 es la importación más reciente. A igualdad de fecha se conserva el orden del lote.
        const peers = items.filter(item => item.file.name === file.name).sort((a, b) => b.time - a.time);
        const displayName = peers.length > 1
          ? `${peers.findIndex(item => item.id === id) + 1}/${peers.length} · ${file.name}` : file.name;
        const details = peers.length > 1
          ? [file.size == null ? '' : bytes.format(file.size), detailedClock.format(time)].filter(Boolean).join(' · ')
          : formatDateTime(language, time);
        const description = peers.length > 1 ? displayName + ' · ' + details : displayName;
        const name = t(language, 'foco.import.reuse', { name: description });
        const label = asReference ? name + ' · ' + t(language, 'import.asReference') : name;
        const remove = t(language, 'project.recent.removeOne', { name: description });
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
                <small>{storage} · {details}</small>
              </span>
            </button>
            <button type="button" className="foco-recent-remove" disabled={updating} title={remove} aria-label={remove}
              onClick={() => removeRow(id, index)}>
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        );
      })}
      <small>{t(language, 'foco.import.hint')}</small>
    </section>
  );
}
