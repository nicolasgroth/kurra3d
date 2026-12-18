/**
 * @file src/components/foco/FocoCoordinateMode.tsx
 * @description Selector de coordenadas absolutas o desplazamientos relativos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { t } from '../../i18n';
import { useKuraStore } from '../../store/useKuraStore';

interface CoordinateModeProps {
  relative: boolean;
  onChange: (relative: boolean) => void;
  label?: string;
  disabled?: boolean;
}

/** Las dos opciones siempre quedan visibles, incluso al ocultar las etiquetas de acciones. */
export function FocoCoordinateMode({ relative, onChange, label, disabled }: CoordinateModeProps) {
  const language = useKuraStore(s => s.language);
  return (
    <div className="foco-coordinate-mode" role="group" aria-label={label ?? t(language, 'precision.coordinateMode')}>
      {[false, true].map(rel => (
        <button type="button" key={String(rel)} aria-pressed={relative === rel}
          disabled={disabled} onClick={() => onChange(rel)}>
          {t(language, rel ? 'precision.relative' : 'precision.absolute')}
        </button>
      ))}
    </div>
  );
}
