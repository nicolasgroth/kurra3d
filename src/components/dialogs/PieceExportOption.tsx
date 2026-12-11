/**
 * @file src/components/dialogs/PieceExportOption.tsx
 * @description Casilla de Exportar › 3MF «Exportar cada pieza como un objeto con sus partes» (lote
 * feat/exportar-piezas-3mf): marcada por defecto; desmarcada, cada parte sale como un objeto suelto. El diálogo la
 * muestra solo si lo que se exporta tiene piezas de dos o más partes (`store/pieceExportPreview.ts`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useId } from 'react';
import { t } from '../../i18n';
import type { LanguageCode } from '../../types/kura';

export const PieceExportOption: React.FC<{
  language: LanguageCode;
  checked: boolean;
  onChange: (checked: boolean) => void;
}> = ({ language, checked, onChange }) => {
  const id = useId();
  const hintId = useId();
  return (
    <div className="kura-export-scope" data-testid="export-pieces-as-objects">
      <label htmlFor={id}>
        <input id={id} type="checkbox" checked={checked} aria-describedby={hintId} onChange={(e) => onChange(e.target.checked)} />
        {t(language, 'dialog.export.piecesAsObjects')}
      </label>
      <p id={hintId} className="kura-export-info">{t(language, 'dialog.export.piecesAsObjects.hint')}</p>
    </div>
  );
};
