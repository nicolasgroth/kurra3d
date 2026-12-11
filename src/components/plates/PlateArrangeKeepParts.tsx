/**
 * @file src/components/plates/PlateArrangeKeepParts.tsx
 * @description Casilla «Mantener juntas las partes de cada pieza» del panel «Repartir en placas…» y la frase que dice
 * cuántas piezas se separarían al desmarcarla. La casilla solo aparece cuando entre las piezas a repartir hay al menos
 * una de dos o más partes vinculadas; marcada es lo de siempre, desmarcada suelta el vínculo al aplicar. Su estado y
 * sus cuentas viven en `store/plateArrangePanel.ts`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useId } from 'react';
import { t } from '../../i18n';
import type { LanguageCode } from '../../types/kura';
import { setPlateArrangeOptions } from '../../store/plateArrangePanel';

/** Frase de la vista previa: cuántas piezas se separarían (vacía si ninguna o si aún no se sabe). */
export function arrangeSeparateText(language: LanguageCode, count: number | null): string {
  return count ? t(language, 'plates.arrangeDlg.preview.separate', { count }) : '';
}

export const PlateArrangeKeepParts: React.FC<{ language: LanguageCode; checked: boolean }> = ({ language, checked }) => {
  const helpId = useId();
  const help = t(language, 'plates.arrangeDlg.keepParts.help');
  return (
    <div className="kura-arrange-group" data-testid="arrange-keep-parts">
      <label className="kura-arrange-option" title={help}>
        <input
          type="checkbox"
          checked={checked}
          aria-describedby={helpId}
          data-testid="arrange-keep-parts-input"
          onChange={(e) => setPlateArrangeOptions({ keepPartsTogether: e.target.checked })}
        />
        <span className="kura-arrange-option-name">{t(language, 'plates.arrangeDlg.keepParts')}</span>
        <span id={helpId} className="kura-arrange-help">{help}</span>
      </label>
    </div>
  );
};
