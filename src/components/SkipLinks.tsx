/**
 * @file src/components/SkipLinks.tsx
 * @description Enlaces de salto al inicio de la página (`SkipLinks`: herramientas, visor, inspector) y cubo de
 * vistas operable por teclado (`ViewCubeKeys`, va después de la barra superior): seis botones con nombre (Superior,
 * Frente, Derecha…) más la isométrica que aparecen al recibir el foco, ya que el cubo 3D del visor solo responde al
 * puntero. El cubo es una barra de herramientas con un solo tope de Tab: flechas, Inicio y Fin recorren las vistas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useState } from 'react';
import { t } from '../i18n';
import { type CameraPresetType, useKuraStore } from '../store/useKuraStore';
import '../styles/a11yUx.css';

/** Vistas del cubo, en el orden en que se recorren con las flechas. */
export const VIEW_CUBE_VIEWS = ['iso', 'top', 'bottom', 'front', 'back', 'left', 'right'] as const satisfies readonly CameraPresetType[];

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]';

/** Enfoca el lienzo del visor. */
function focusViewport(): void {
  document.querySelector<HTMLElement>('.kura-viewport-wrap canvas')?.focus();
}

/** Enfoca la herramienta activa de la barra vertical (su única parada de tabulación). */
function focusTools(): void {
  document.querySelector<HTMLElement>('#kura-tool-rail [tabindex="0"]')?.focus();
}

/** Enfoca el primer control del inspector (o el panel si no tiene controles). */
function focusInspector(): void {
  const dock = document.querySelector<HTMLElement>('.foco-dock:not([hidden])');
  const panel = dock ?? document.getElementById('kura-inspector-panel');
  // Una operación puede exigir el inspector completo aunque el usuario lo haya plegado.
  // Consultar el estado del botón y buscar el panel después de que React lo expanda.
  const closed = document.querySelector<HTMLButtonElement>('[data-foco] [data-foco-details][aria-pressed="false"]');
  if (!dock && closed) {
    closed.click();
    requestAnimationFrame(() => {
      document.getElementById('kura-inspector-panel')?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    });
    return;
  }
  if (!panel) return;
  const first = panel.querySelector<HTMLElement>(FOCUSABLE);
  if (first) {
    first.focus();
  } else {
    panel.tabIndex = -1;
    panel.focus();
  }
}

export const SkipLinks: React.FC = () => {
  const language = useKuraStore((s) => s.language);

  const jump = (action: () => void) => (e: React.MouseEvent) => {
    e.preventDefault();
    action();
  };

  return (
    <nav className="kura-skip-links" aria-label={t(language, 'skip.nav')}>
      <a href="#kura-tool-rail" className="kura-skip-link" onClick={jump(focusTools)}>
        {t(language, 'rediseno.skip.tools')}
      </a>
      <a href="#kura-viewport" className="kura-skip-link" onClick={jump(focusViewport)}>
        {t(language, 'skip.viewport')}
      </a>
      <a href="#kura-inspector-panel" className="kura-skip-link" onClick={jump(focusInspector)}>
        {t(language, 'skip.inspector')}
      </a>
    </nav>
  );
};

/** Tecla → índice de la vista que toma el foco (las flechas dan la vuelta). */
function nextView(key: string, index: number): number | null {
  const n = VIEW_CUBE_VIEWS.length;
  if (key === 'ArrowRight' || key === 'ArrowDown') return (index + 1) % n;
  if (key === 'ArrowLeft' || key === 'ArrowUp') return (index - 1 + n) % n;
  if (key === 'Home') return 0;
  if (key === 'End') return n - 1;
  return null;
}

export const ViewCubeKeys: React.FC = () => {
  const language = useKuraStore((s) => s.language);
  const requestCameraPreset = useKuraStore((s) => s.requestCameraPreset);
  const [current, setCurrent] = useState(0);

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const next = nextView(e.key, current);
    if (next === null) return;
    // Consumida: las flechas no deben además mover la pieza.
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget.children[next] as HTMLElement | undefined)?.focus();
  };

  return (
    <div className="kura-viewcube-keys" role="toolbar" aria-label={t(language, 'viewcube.nav')} onKeyDown={onKeyDown}>
      {VIEW_CUBE_VIEWS.map((view, index) => (
        <button
          key={view}
          type="button"
          className="kura-btn kura-btn-sm"
          tabIndex={index === current ? 0 : -1}
          title={t(language, `viewcube.view.${view}`)}
          onFocus={() => setCurrent(index)}
          onClick={() => requestCameraPreset(view)}
        >
          {t(language, `viewcube.view.${view}`)}
        </button>
      ))}
    </div>
  );
};
