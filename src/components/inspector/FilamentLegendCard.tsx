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
import { groupFilamentColors } from '../../utils/colorNames';
import { tCount } from '../../utils/plural';
import { FilamentSwatches } from './FilamentSwatches';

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

  // Los colores que se llaman igual forman una sola ficha (no «Rojo» y «Rojo · #FF0000»), con una muestra por código.
  const groups = useMemo(() => groupFilamentColors(language, sceneColors), [language, sceneColors]);

  return groups.length > 0 && (
    <section className={selectionOnly ? 'kura-card foco-filaments' : 'kura-card'}>
      <div className="kura-field-row">
        <span className="kura-section-label" style={{ margin: 0 }}>
          {t(language, selectionOnly ? 'foco.filaments' : 'scene.filamentLegend')}
        </span>
        {(!selectionOnly || groups.length > 1) && (
          <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            {tCount(language, { one: 'scene.colorsCount.one', other: 'scene.colorsCount' }, groups.length)}
          </span>
        )}
      </div>
      <div className="kura-filament-legend">
        {groups.map(({ name, hexes, count }) => (
          <span key={name} className="kura-filament-chip">
            <FilamentSwatches hexes={hexes} />
            <span title={`${name} (${hexes.map((h) => h.toUpperCase()).join(', ')})`}>{name}</span>
            {ids?.length !== 1 && <span style={{ color: 'var(--text-muted)' }}>{t(language, 'ux7.filament.pieces', { count })}</span>}
          </span>
        ))}
      </div>
    </section>
  );
};
