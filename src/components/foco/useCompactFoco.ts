/**
 * @file src/components/foco/useCompactFoco.ts
 * @description Media query común del encabezado y los consejos de Foco. Las hojas móviles se mantienen hasta 900 px.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { useSyncExternalStore } from 'react';
import { useFocoLayout } from '../../store/focoLayout';

const query = typeof window !== 'undefined' && window.matchMedia?.('(min-width: 901px) and (max-width: 1240px)');
function subscribe(notify: () => void) {
  if (!query) return () => {};
  query.addEventListener('change', notify);
  return () => query.removeEventListener('change', notify);
}
const compact = () => Boolean(query && query.matches);

// Las dos variantes de Foco mantienen el historial junto a Deshacer. Solo
// las utilidades secundarias pasan al menú Más antes de medir el ancho real.
const secondary = ['lang', 'themes', 'theme', 'mcp'] as const;
const secondaryCompact = [...secondary, 'palette', 'labels', 'ai'] as const;

export function focoOverflowItems(compactHeader: boolean) {
  return compactHeader ? secondaryCompact : secondary;
}

export function useCompactFoco(): boolean {
  const active = useFocoLayout(s => s.enabled);
  const tight = useSyncExternalStore(subscribe, compact, () => false);
  return active && tight;
}
