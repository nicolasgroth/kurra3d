/**
 * @file src/store/modules/sectionView/sectionViewSession.ts
 * @description Estado de sesión de la Vista de corte (no se guarda en el proyecto): orientación, posición de los
 * planos verticales e inclinado, inclinación, giro, lado invertido y relleno, más las tapas calculadas. Encender y
 * la altura del plano horizontal siguen en `sectionPlane` del proyecto, como antes, así el `.kura` no cambia.
 * `effectiveSectionView` resuelve el plano que se dibuja. «Ver interior» de Ahuecar parte en horizontal y sin invertir
 * (`startInteriorPlane`); desde ahí el plano se mueve como siempre, y al salir vuelve el que había.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { create } from 'zustand';
import type { ObjectSection, SectionOrientation, SectionViewSpec } from '../../../engine/section';
import type { SceneObject } from '../../../types/kura';
import type { KuraStoreState } from '../../storeTypes';

/** Tapa calculada de una pieza. */
export interface SectionCap {
  id: string;
  name: string;
  /** Color de la pieza al calcular (la tapa se pinta por contraste con él). */
  color: string;
  section: ObjectSection;
}

export interface SectionViewSession {
  orientation: SectionOrientation;
  /** Posición de los planos que no son horizontales (el horizontal usa `sectionPlane.heightMm`). */
  positionMm: number;
  tiltDeg: number;
  turnDeg: number;
  flipped: boolean;
  fill: boolean;
  /** Tapas del último cálculo, con la clave del plano y las piezas con que se calcularon (valen solo si coinciden). */
  caps: { key: string; objects: readonly SceneObject[]; items: SectionCap[] } | null;
}

export const SECTION_VIEW_DEFAULTS: Omit<SectionViewSession, 'caps'> = {
  orientation: 'horizontal',
  positionMm: 0,
  tiltDeg: 30,
  turnDeg: 0,
  flipped: false,
  fill: true,
};

export const useSectionViewSession = create<SectionViewSession>(() => ({ ...SECTION_VIEW_DEFAULTS, caps: null }));

/** Vuelve a la vista horizontal de siempre (al apagar el módulo o al abrir otro proyecto). */
export function resetSectionViewSession(): void {
  useSectionViewSession.setState({ ...SECTION_VIEW_DEFAULTS, caps: null });
}

/** Lo que «Ver interior» cambia de la sesión y devuelve al salir. */
export type SectionPlaneChoice = Pick<SectionViewSession, 'orientation' | 'positionMm' | 'tiltDeg' | 'turnDeg' | 'flipped'>;

/** Deja el plano horizontal y sin invertir para mostrar un interior; devuelve cómo estaba. */
export function startInteriorPlane(): SectionPlaneChoice {
  const { orientation, positionMm, tiltDeg, turnDeg, flipped } = useSectionViewSession.getState();
  useSectionViewSession.setState({ orientation: SECTION_VIEW_DEFAULTS.orientation, flipped: SECTION_VIEW_DEFAULTS.flipped });
  return { orientation, positionMm, tiltDeg, turnDeg, flipped };
}

/** Plano que se dibuja ahora y cómo. */
export interface EffectiveSectionView {
  enabled: boolean;
  spec: SectionViewSpec;
  flipped: boolean;
  fill: boolean;
}

/** Resuelve el plano: horizontal a la altura del proyecto, o el de la sesión. */
export function effectiveSectionView(state: Pick<KuraStoreState, 'sectionPlane'>, session: Omit<SectionViewSession, 'caps'>): EffectiveSectionView {
  const { orientation } = session;
  return {
    enabled: state.sectionPlane.enabled,
    spec: {
      orientation,
      positionMm: orientation === 'horizontal' ? state.sectionPlane.heightMm : session.positionMm,
      tiltDeg: session.tiltDeg,
      turnDeg: session.turnDeg,
    },
    flipped: session.flipped,
    fill: session.fill,
  };
}

/** Las tapas guardadas corresponden al plano y a las piezas de ahora. */
export function capsAreCurrent(caps: SectionViewSession['caps'], key: string, objects: readonly SceneObject[]): caps is NonNullable<SectionViewSession['caps']> {
  return Boolean(caps && caps.key === key && caps.objects === objects);
}

/** Clave estable de un plano (para saber si las tapas calculadas corresponden al plano actual). */
export function sectionSpecKey(spec: SectionViewSpec): string {
  return spec.orientation === 'tilted'
    ? `${spec.orientation}|${spec.positionMm}|${spec.tiltDeg}|${spec.turnDeg}`
    : `${spec.orientation}|${spec.positionMm}`;
}
