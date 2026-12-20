/**
 * @file src/components/inspector/FilamentLegendCard.tsx
 * @description Leyenda global de colores / filamentos distintos en la escena.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { isSolid } from '../../core/scene/objectRole';
import React, { useMemo } from 'react';
import { t } from '../../i18n';
import { useKuraStore } from '../../store/useKuraStore';
import { colorNameWithHex, distinctColorNames } from '../../utils/colorNames';
import { tCount } from '../../utils/plural';

/** Tarjeta con los colores de filamento presentes en la escena. */
export const FilamentLegendCard: React.FC<{ selectionOnly?: boolean }> = ({ selectionOnly = false }) => {
  const ids = useKuraStore(s => selectionOnly ? s.selectedIds : null);
  const language = useKuraStore((s) => s.language);
  const objects = useKuraStore((s) => s.objects);
  // En Foco la leyenda cuenta solo piezas sólidas de la selección actual.
  const sceneColors = useMemo(() => {
    const map = new Map<string, number>();
    const selected = ids && new Set(ids);
    for (const obj of objects) {
      if ((selected && !selected.has(obj.id)) || !isSolid(obj)) continue;
      if (obj.mesh.faceColors && obj.mesh.faceColors.length > 0) {
        const distinct = new Set<string>();
        for (const color of obj.mesh.faceColors) distinct.add(color.toLowerCase());
        for (const c of distinct) {
          map.set(c, (map.get(c) ?? 0) + 1);
        }
      } else {
        const c = obj.color.toLowerCase();
        map.set(c, (map.get(c) ?? 0) + 1);
      }
    }
    return Array.from(map.entries());
  }, [objects, ids]);

  const legendNames = useMemo(() => distinctColorNames(language, sceneColors.map(([hex]) => hex)), [language, sceneColors]);

  return sceneColors.length > 0 && (
    <section className={selectionOnly ? 'kura-card foco-filaments' : 'kura-card'}>
      <div className="kura-field-row">
        <span className="kura-section-label" style={{ margin: 0 }}>
          {t(language, selectionOnly ? 'foco.filaments' : 'scene.filamentLegend')}
        </span>
        {(!selectionOnly || sceneColors.length > 1) && (
          <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            {tCount(language, { one: 'scene.colorsCount.one', other: 'scene.colorsCount' }, sceneColors.length)}
          </span>
        )}
      </div>
      <div className="kura-filament-legend">
        {sceneColors.map(([hex, count]) => (
          <span key={hex} className="kura-filament-chip">
            <span className="kura-color-dot" style={{ backgroundColor: hex }} aria-hidden="true" />
            <span title={colorNameWithHex(language, hex)}>{legendNames.get(hex.toLowerCase())}</span>
            {ids?.length !== 1 && <span style={{ color: 'var(--text-muted)' }}>{t(language, 'ux7.filament.pieces', { count })}</span>}
          </span>
        ))}
      </div>
    </section>
  );
};
