/**
 * @file src/components/shell/HistoryMenu.tsx
 * @description Botón desplegable junto a Deshacer/Rehacer con la historia de lo hecho: «Inicio» y cada acción con
 * nombre legible (`store/historyLabels.ts`), la actual marcada y las deshechas atenuadas y rotuladas. Elegir un
 * paso vuelve a ese punto de una vez (`jumpToHistory`). Lista con `role="listbox"`: flechas, Inicio/Fin, Enter
 * elige y Esc cierra devolviendo el foco. Recorre el historial retenido en páginas de 50 acciones.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, ChevronLeft, ChevronRight, History } from 'lucide-react';
import { t } from '../../i18n';
import { historyTimeline } from '../../store/historyLabels';
import { useKuraStore } from '../../store/useKuraStore';
import { helpAttrs } from './controlHelp';
import { focusWithRing } from './focusRing';
import '../../styles/shellHistory.css';

const VISIBLE_STEPS = 50;

export const HistoryMenu: React.FC<{ split?: boolean }> = ({ split = false }) => {
  const language = useKuraStore((s) => s.language);
  const pastCount = useKuraStore((s) => s.past.length);
  const futureCount = useKuraStore((s) => s.future.length);
  const limits = useKuraStore((s) => s.historyLimits);
  const total = pastCount + futureCount;
  const pageCount = Math.max(1, Math.ceil(total / VISIBLE_STEPS));
  const currentPage = Math.max(0, Math.ceil(pastCount / VISIBLE_STEPS) - 1);
  const [requestedPage, setPage] = useState(0);
  const page = Math.min(requestedPage, pageCount - 1);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ left: 8, top: 56 });
  const [active, setActive] = useState(0);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  const listId = useId();
  const empty = pastCount + futureCount === 0;

  // La lista se calcula solo al abrir (los nombres comparan instantáneas: no se hace en cada render).
  const timeline = useMemo(() => {
    if (!open) return { entries: [], hidden: 0 };
    return historyTimeline(language, useKuraStore.getState(), VISIBLE_STEPS, page);
  }, [open, language, pastCount, futureCount, page]);
  const currentIndex = Math.max(0, timeline.entries.findIndex((e) => e.current));

  const close = (returnFocus = true) => {
    setOpen(false);
    if (returnFocus) focusWithRing(triggerRef.current);
  };

  const toggle = () => {
    if (open) {
      close(false);
      return;
    }
    const r = triggerRef.current?.getBoundingClientRect();
    if (r) setPos({ left: Math.max(8, Math.min(r.left, window.innerWidth - 328)), top: r.bottom + 4 });
    setPage(currentPage);
    setOpen(true);
  };

  useEffect(() => {
    if (open) setActive(currentIndex);
  }, [open, currentIndex, page]);

  // Foco en la lista y el paso actual a la vista.
  useLayoutEffect(() => {
    if (!open) return;
    focusWithRing(listRef.current);
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active, page]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!listRef.current?.parentElement?.contains(target) && !triggerRef.current?.contains(target)) close(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const choose = (index: number) => {
    const entry = timeline.entries[index];
    if (!entry) return;
    useKuraStore.getState().jumpToHistory(entry.position);
    close();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const last = timeline.entries.length - 1;
    const moves: Record<string, number> = {
      ArrowDown: Math.min(last, active + 1),
      ArrowUp: Math.max(0, active - 1),
      Home: 0,
      End: last,
    };
    if (e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault();
      e.stopPropagation();
      setPage(Math.max(0, Math.min(pageCount - 1, page + (e.key === 'PageUp' ? -1 : 1))));
    } else if (e.key in moves) {
      e.preventDefault();
      e.stopPropagation();
      setActive(moves[e.key]);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      choose(active);
    }
  };

  const onPopupKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
    } else if (e.key === 'Tab' && !e.altKey && !e.ctrlKey && !e.metaKey) {
      // Tab recorre primero la paginación. Al salir del portal, el navegador
      // continúa en la barra desde el disparador, en el sentido elegido.
      const stops = e.currentTarget.querySelectorAll('[role="listbox"], button:enabled');
      if (e.target !== stops[e.shiftKey ? 0 : stops.length - 1]) return;
    } else return;
    e.stopPropagation();
    close();
  };

  const label = t(language, 'rediseno.history.button');
  const counts = `${t(language, 'topbar.undo')} ${pastCount} · ${t(language, 'topbar.redo')} ${futureCount}`;
  const Icon = split ? ChevronDown : History;
  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`kura-btn kura-btn-icon kura-btn-sm kura-history-trigger${open ? ' is-active' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={label}
        aria-description={split ? counts : undefined}
        disabled={empty}
        data-count={pastCount || undefined}
        onClick={toggle}
        {...helpAttrs('top.history', language)}
        {...(split ? { title: `${label} · ${counts}` } : {})}
      >
        <Icon size={14} aria-hidden="true" />
      </button>
      {open &&
        createPortal(
          <div className={split ? 'kura-history-pop kura-history-split-pop' : 'kura-history-pop'} style={{ left: pos.left, top: pos.top }}
            onBlur={(e) => {
              if (e.relatedTarget && e.relatedTarget !== triggerRef.current && !e.currentTarget.contains(e.relatedTarget)) close(false);
            }}
            onKeyDown={onPopupKeyDown}
          >
            <div className="kura-history-title">{label} · {total} / {limits.maxSteps} · {limits.budgetMb} MB</div>
            <div className="kura-history-older">
              {counts}
            </div>
            <ul
              ref={listRef}
              id={listId}
              role="listbox"
              aria-label={label}
              tabIndex={0}
              className="kura-history-list"
              aria-activedescendant={`${listId}-${active}`}
              onKeyDown={onKeyDown}
            >
              {timeline.entries.map((entry, i) => (
                <li
                  key={entry.position}
                  id={`${listId}-${i}`}
                  data-index={i}
                  role="option"
                  aria-selected={entry.current}
                  className={`kura-history-item${entry.current ? ' is-current' : ''}${entry.undone ? ' is-undone' : ''}${i === active ? ' is-active' : ''}`}
                  onClick={() => choose(i)}
                  onPointerMove={() => setActive(i)}
                >
                  <span className="kura-history-mark" aria-hidden="true">{entry.current ? <Check size={13} /> : null}</span>
                  <span className="kura-step-no" aria-hidden="true">{entry.position}</span>
                  <span className="kura-history-label">{entry.label}</span>
                  {entry.current && <span className="kura-history-tag">{t(language, 'rediseno.history.current')}</span>}
                  {entry.undone && <span className="kura-history-tag">{t(language, 'rediseno.history.undone')}</span>}
                </li>
              ))}
            </ul>
            {pageCount > 1 && (
              <div className="kura-history-pages">
                <button type="button" className="kura-btn" aria-label={t(language, 'foco.older')}
                  disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft size={15} /></button>
                <button type="button" className="kura-btn" onClick={() => setPage(currentPage)}
                  title={t(language, 'foco.current')}>
                  {page + 1} / {pageCount} · {t(language, 'rediseno.history.current')} {pastCount}
                </button>
                <button type="button" className="kura-btn" aria-label={t(language, 'foco.newer')}
                  disabled={page + 1 >= pageCount} onClick={() => setPage(page + 1)}><ChevronRight size={15} /></button>
              </div>
            )}
          </div>,
          document.body,
        )}
    </>
  );
};
