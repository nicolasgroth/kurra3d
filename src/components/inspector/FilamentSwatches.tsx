/**
 * @file src/components/inspector/FilamentSwatches.tsx
 * @description Muestras de una ficha de filamento: una por cada código de color del grupo. Dos colores con el mismo
 * nombre («Rojo» y «Rojo» con otro código) comparten ficha, pero se ve que son dos tonos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React from 'react';

export const FilamentSwatches: React.FC<{ hexes: readonly string[] }> = ({ hexes }) => (
  <span className="kura-filament-swatches" style={{ display: 'inline-flex', gap: 2 }} aria-hidden="true">
    {hexes.map((hex) => (
      <span key={hex} className="kura-color-dot" style={{ backgroundColor: hex }} data-hex={hex} />
    ))}
  </span>
);
