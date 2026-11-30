/**
 * @file src/components/modules/sectionView/SectionViewControl.tsx
 * @description Control del módulo «Rayos X» en la barra de vista: el botón que alterna la vista de sección (con su
 * ayuda y su tecla X) y, con la vista activa, el deslizador de altura con su valor en las unidades del usuario
 * (doble clic vuelve a 25 mm); en cada pintado avisa a la barra para que vuelva a medir su ancho. Mismos textos,
 * orden y comportamiento que tenía la barra antes del registro de módulos; lo que hace el botón lo define
 * `store/modules/sectionView/sectionViewBehavior.ts`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useLayoutEffect, useMemo } from 'react';
import { Layers } from 'lucide-react';
import { t } from '../../../i18n';
import { runViewControl } from '../../../store/modules/moduleBehaviors';
import { useKuraStore } from '../../../store/useKuraStore';
import { formatDimension } from '../../../utils/units';
import { CONTROL_HELP, helpAttrs } from '../../shell/controlHelp';
import type { ViewBarControlProps } from '../moduleComponents';

export const SectionViewControl: React.FC<ViewBarControlProps> = ({ language, onLayoutChange }) => {
  const unitSystem = useKuraStore((s) => s.unitSystem);
  const sectionPlane = useKuraStore((s) => s.sectionPlane);
  const setSectionPlane = useKuraStore((s) => s.setSectionPlane);
  const objects = useKuraStore((s) => s.objects);
  const printerProfile = useKuraStore((s) => s.printerProfile);

  const maxSceneHeight = useMemo(() => {
    let maxH = printerProfile.maxHeightMm;
    for (const obj of objects) {
      const top = obj.position[1] + obj.stats.dimensionsMm[1] * obj.scale[1];
      if (top > maxH) maxH = Math.ceil(top);
    }
    return Math.max(40, maxH);
  }, [objects, printerProfile.maxHeightMm]);
  // El valor y el deslizador cambian el ancho: la barra vuelve a medir en cada pintado, como cuando vivía en ella.
  useLayoutEffect(() => onLayoutChange?.());

  return (
    <>
      <button
        type="button"
        className={`kura-btn kura-btn-sm kura-viewbar-btn ${sectionPlane.enabled ? 'is-active' : ''}`}
        aria-pressed={sectionPlane.enabled}
        aria-label={t(language, CONTROL_HELP['view.xray'].name)}
        onClick={() => runViewControl('view.xray', useKuraStore.getState())}
        {...helpAttrs('view.xray', language)}
      >
        <Layers size={15} aria-hidden="true" />
        <span className="kura-viewbar-label">{t(language, 'rediseno.view.xray')}</span>
      </button>
      {sectionPlane.enabled && (
        <label className="kura-viewbar-range">
          <input
            type="range"
            min={0}
            max={maxSceneHeight}
            step={0.5}
            value={sectionPlane.heightMm}
            title={t(language, 'ui.sliderResetTip')}
            onDoubleClick={() => setSectionPlane({ heightMm: 25 })}
            onChange={(e) => setSectionPlane({ heightMm: Number(e.target.value) })}
            aria-label={t(language, 'viewport.section.height')}
          />
          <span className="kura-viewbar-value">{formatDimension(sectionPlane.heightMm, unitSystem, 1, language)}</span>
        </label>
      )}
    </>
  );
};
