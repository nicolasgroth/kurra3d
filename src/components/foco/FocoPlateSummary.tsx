/**
 * @file src/components/foco/FocoPlateSummary.tsx
 * @description Resume las piezas, la impresora y la ocupación de una placa en Foco.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { useMemo } from 'react';
import { AlertTriangle, Printer } from 'lucide-react';
import { projectBed } from '../../core/scene/activePlateBed';
import { plateBed, resolveActivePlate } from '../../core/scene/plates';
import { t } from '../../i18n';
import { useKuraStore } from '../../store/useKuraStore';
import { sceneBedStatus } from '../viewport/plateBedStatus';
import './FocoPlateSummary.css';

export function FocoPlateSummary() {
  const language = useKuraStore((s) => s.language);
  const plates = useKuraStore((s) => s.plates);
  const activeId = useKuraStore((s) => s.activePlateId);
  const printerProfile = useKuraStore((s) => s.printerProfile);
  const customBedDimensions = useKuraStore((s) => s.customBedDimensions);
  const objects = useKuraStore((s) => s.objects);
  const plate = resolveActivePlate(plates, activeId);
  const number = plate ? plates.indexOf(plate) + 1 : 1;
  const label = t(language, 'plates.defaultName', { n: number });
  const printer = plate?.bed?.name ?? (customBedDimensions ? t(language, 'foco.plate.customBed') : printerProfile.name);

  const { bed, count, out } = useMemo(() => {
    const base = projectBed({ printerProfile, customBedDimensions });
    const profile = customBedDimensions
      ? { ...printerProfile, bedWidthMm: base.widthMm, bedDepthMm: base.depthMm, maxHeightMm: base.heightMm }
      : printerProfile;
    // El visor necesita todos los orígenes para Dividir, pero solo medimos las piezas de esta placa.
    const own = plate ? objects.filter((o) => o.plateRef === plate.id) : objects;
    return {
      bed: plate ? plateBed(plate, base) : base,
      count: own.length,
      out: sceneBedStatus(own, profile, plates) === 'outOfBounds',
    };
  }, [objects, plates, plate, printerProfile, customBedDimensions]);

  return (
    <section className="foco-plate-summary" data-testid="foco-plate-summary" aria-label={label}>
      <div>
        {plate?.name && plate.name !== label && <small>{label}</small>}
        <h3>{plate?.name || label}</h3>
      </div>
      <div className="foco-plate-bed">
        <Printer size={16} aria-hidden="true" />
        <div>
          <strong>{printer}</strong>
          <div>{bed.widthMm} × {bed.depthMm} × {bed.heightMm} mm</div>
        </div>
      </div>
      <dl>
        <dt>{t(language, 'panel.project.objects')}</dt>
        <dd>{count}</dd>
      </dl>
      {out && (
        <div className="foco-plate-warning" role="status">
          <AlertTriangle size={16} aria-hidden="true" />
          {t(language, 'plates.status.out')}
        </div>
      )}
    </section>
  );
}