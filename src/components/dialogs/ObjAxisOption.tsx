/**
 * @file src/components/dialogs/ObjAxisOption.tsx
 * @description Eje hacia arriba del OBJ en el diálogo de exportar: Z (impresión 3D y laminadores) o Y (programas de
 * modelado y animación), cada uno con una línea que lo explica.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useId } from 'react';
import { OBJ_UP_AXES, type ObjUpAxis } from '../../engine/io/objUpAxis';
import { t } from '../../i18n';
import type { LanguageCode } from '../../types/kura';

export const ObjAxisOption: React.FC<{
  language: LanguageCode;
  value: ObjUpAxis;
  onChange: (axis: ObjUpAxis) => void;
}> = ({ language, value, onChange }) => {
  const id = useId();
  return (
    <fieldset className="kura-export-scope">
      <legend>{t(language, 'dialog.export.objAxis.legend')}</legend>
      {OBJ_UP_AXES.map((axis) => (
        <React.Fragment key={axis}>
          <label>
            <input type="radio" name={id} value={axis} checked={value === axis} onChange={() => onChange(axis)} aria-describedby={`${id}-${axis}`} />
            {t(language, `dialog.export.objAxis.${axis}`)}
          </label>
          <p id={`${id}-${axis}`} className="kura-export-info">{t(language, `dialog.export.objAxis.${axis}.hint`)}</p>
        </React.Fragment>
      ))}
    </fieldset>
  );
};
