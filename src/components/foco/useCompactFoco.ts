/** Media query común del encabezado y los consejos de Foco. Las hojas móviles se mantienen hasta 900 px. */
import { useSyncExternalStore } from 'react';
import { useFocoLayout } from '../../store/focoLayout';

const query = typeof window !== 'undefined' && window.matchMedia?.('(min-width: 901px) and (max-width: 1240px)');
function subscribe(notify: () => void) {
  if (!query) return () => {};
  query.addEventListener('change', notify);
  return () => query.removeEventListener('change', notify);
}
const compact = () => Boolean(query && query.matches);

export function useCompactFoco(): boolean {
  const active = useFocoLayout(s => s.enabled);
  const tight = useSyncExternalStore(subscribe, compact, () => false);
  return active && tight;
}
