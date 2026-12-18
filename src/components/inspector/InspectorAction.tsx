/**
 * @file src/components/inspector/InspectorAction.tsx
 * @description Presenta una acción del inspector con icono y rótulo accesible.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import type { ComponentPropsWithoutRef, ReactElement } from 'react';
import { useFocoLayout } from '../../store/focoLayout';

type InspectorActionProps = Omit<ComponentPropsWithoutRef<'button'>, 'children'> & {
  label: string;
  icon: ReactElement;
  /** Permite conservar el icono original o el botón de texto de Clásico. */
  classicIcon?: ReactElement | null;
  classicLabel?: string;
};

/** El nombre accesible y el tooltip sobreviven a la preferencia de ocultar etiquetas. */
export function InspectorAction({
  label, icon, classicIcon = icon, classicLabel = label, title, className = 'kura-btn kura-btn-sm', ...props
}: InspectorActionProps) {
  const foco = useFocoLayout(s => s.enabled);
  const needsName = foco || classicLabel !== label;
  return (
    <button type="button" {...props} className={className + ' foco-action'}
      aria-label={needsName ? label : undefined} title={title || (needsName ? label : undefined)}>
      {foco ? icon : classicIcon}
      <span className="foco-action-label">{foco ? label : classicLabel}</span>
    </button>
  );
}
