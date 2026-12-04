/**
 * @file src/components/modules/ModuleViewControls.tsx
 * @description Lectores de los controles de vista de los módulos activos: los controles en la barra de vista, la
 * clave que cambia cuando aparece, desaparece o se despliega uno (la barra vuelve a medir su ancho) y las entradas
 * de la paleta de comandos (mismo rótulo, atajo, palabras y orden que tenían escritas a mano) y las filas de la ayuda
 * de atajos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React from 'react';
import { t } from '../../i18n';
import { activeActionShortcuts, activeViewControls } from '../../core/modules/moduleQueries';
import { runViewControl, viewControlBehavior } from '../../store/modules/moduleBehaviors';
import { useDisabledModules } from '../../store/modules/moduleStore';
import { useKuraStore } from '../../store/useKuraStore';
import type { LanguageCode } from '../../types/kura';
import { viewControlView } from './moduleComponents';

/** Controles de los módulos activos en la barra de vista, en el orden del registro. */
export const ModuleViewBarControls: React.FC<{ language: LanguageCode; onLayoutChange?: () => void }> = ({ language, onLayoutChange }) => {
  const disabled = useDisabledModules();
  return (
    <>
      {activeViewControls(disabled).map((control) => {
        const View = viewControlView(control.id)?.ViewBar;
        return View ? <View key={control.id} language={language} onLayoutChange={onLayoutChange} /> : null;
      })}
    </>
  );
};

/** Cambia cuando un control de vista aparece, desaparece o cambia de estado (la barra vuelve a medir su ancho). */
export function useViewControlLayoutKey(): string {
  const disabled = useDisabledModules();
  return useKuraStore((s) =>
    activeViewControls(disabled)
      .map((c) => `${c.id}:${viewControlBehavior(c.id)?.isActive(s) ? 1 : 0}`)
      .join('|'),
  );
}

export interface ViewControlPaletteItem {
  id: string;
  label: string;
  category: string;
  keywords: string;
  shortcut?: string;
  kind: 'local';
  icon: React.ReactNode;
  run: () => void;
}

/** Entradas de la paleta para los controles de vista de los módulos activos (`view-xray` para «view.xray»). */
export function viewControlPaletteItems(language: LanguageCode, category: string, disabled: ReadonlySet<string>): ViewControlPaletteItem[] {
  return activeViewControls(disabled).map((control) => ({
    id: control.id.replace(/\./g, '-'),
    ...(control.shortcut ? { shortcut: control.shortcut.toUpperCase() } : {}),
    label: t(language, control.label),
    category,
    keywords: control.keywords,
    kind: 'local' as const,
    icon: viewControlView(control.id)?.icon ?? null,
    run: () => runViewControl(control.id, useKuraStore.getState()),
  }));
}

/** Filas de la ayuda de atajos para las teclas de los controles de vista activos (p. ej. «X: Alternar plano Rayos X»). */
/** Filas de la ayuda de atajos para las teclas de las acciones de los módulos activos (Shift+C: Dividir). */
export function actionShortcutRows(language: LanguageCode, disabled: ReadonlySet<string>): Array<{ keys: string[]; label: string }> {
  return activeActionShortcuts(disabled).flatMap(({ shortcut }) =>
    shortcut?.helpLabel ? [{ keys: [shortcut.label], label: t(language, shortcut.helpLabel) }] : [],
  );
}

export function viewControlShortcutRows(language: LanguageCode, disabled: ReadonlySet<string>): Array<{ keys: string[]; label: string }> {
  return activeViewControls(disabled).flatMap((control) =>
    control.shortcut && control.helpLabel ? [{ keys: [control.shortcut.toUpperCase()], label: t(language, control.helpLabel) }] : [],
  );
}
