/**
 * @file src/components/booleanPreview/HoleScopeHint.tsx
 * @description Segunda línea de un botón de restas: a qué afecta antes de aplicarla. El botón la referencia con
 * `aria-describedby`; cada frase ocupa las líneas que necesite (con un tope) y el texto completo queda en `title`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React from 'react';
import { holeScopeLines } from '../../store/holeScopeLabel';
import { useOffscreenPieces } from '../../store/offscreenPieces';
import { useKuraStore } from '../../store/useKuraStore';
import '../../styles/holeScope.css';

/** Frases de «Aplicar restas» sobre la escena y la selección actuales. */
export function useHoleScopeLines(): string[] {
  const language = useKuraStore((s) => s.language);
  const objects = useKuraStore((s) => s.objects);
  const selectedIds = useKuraStore((s) => s.selectedIds);
  const offscreen = useOffscreenPieces((s) => s.ids);
  return holeScopeLines(language, objects, selectedIds, offscreen);
}

export const HoleScopeHint: React.FC<{ id: string; lines: readonly string[]; testId?: string }> = ({ id, lines, testId = 'hole-scope' }) => {
  if (lines.length === 0) return null;
  return (
    <span id={id} className="kura-hole-scope" title={lines.join(' ')} data-testid={testId}>
      {lines.map((line) => (
        <span key={line} className="kura-hole-scope-line">{line} </span>
      ))}
    </span>
  );
};
