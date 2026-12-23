/**
 * @file src/store/modules/sectionView/sectionViewCommands.ts
 * @description Lo que hacen el panel, la barra de vista y los comandos de la Vista de corte sobre el estado: aplicar
 * un cambio (orientación, posición, inclinación, giro, lado, relleno, encender), centrar el plano en la selección,
 * el estado que responde `set_section_view` y la medición de `measure_section` con las piezas de la escena. Al
 * cambiar el eje sin pedir posición, el plano sigue pasando por el mismo punto (el centro de lo visible llevado al
 * plano anterior), así girarlo no lo saca de la pieza. Al encender sin pedir posición, si la guardada queda fuera de
 * lo visible el plano pasa al centro de lo visible. Nada de esto toca la geometría ni el historial.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { CommandError } from '../../../core/bus/commandErrors';
import type { MeasureSectionRequest, SectionViewPatch } from '../../../core/bus/sectionViewSchema';
import {
  measureSection, sectionPlaneOf, type SectionMeasureReport, type SectionOrientation, type SectionViewSpec,
} from '../../../engine/section';
import type { KuraStoreState } from '../../storeTypes';
import { effectiveSectionView, useSectionViewSession, type SectionViewSession } from './sectionViewSession';
import { sectionPositionRange, visibleCenter } from './sectionViewRange';

/** Respuesta de `set_section_view`: la vista tras el cambio (`heightMm` solo en horizontal, como antes). */
export interface SectionViewState {
  enabled: boolean;
  orientation: SectionOrientation;
  positionMm: number;
  tiltDeg: number;
  turnDeg: number;
  flipped: boolean;
  fill: boolean;
  heightMm?: number;
}

const round1 = (v: number) => Math.round(v * 10) / 10 + 0;

export function sectionViewState(state: KuraStoreState): SectionViewState {
  const session = useSectionViewSession.getState();
  const view = effectiveSectionView(state, session);
  return {
    enabled: view.enabled,
    orientation: session.orientation,
    positionMm: view.spec.positionMm,
    tiltDeg: session.tiltDeg,
    turnDeg: session.turnDeg,
    flipped: session.flipped,
    fill: session.fill,
    ...(session.orientation === 'horizontal' ? { heightMm: state.sectionPlane.heightMm } : {}),
  };
}

/** Escribe la posición donde corresponde: la altura del proyecto (horizontal) o la sesión. */
function setPosition(state: KuraStoreState, orientation: SectionOrientation, positionMm: number, next: Partial<SectionViewSession>) {
  if (orientation === 'horizontal') state.setSectionPlane({ heightMm: positionMm });
  else next.positionMm = positionMm;
}

/** Posición al encender: el centro de lo visible si la de ahora queda fuera; null si se deja como está. */
function positionOnTurnOn(state: KuraStoreState, spec: SectionViewSpec): number | null {
  if (!state.objects.some((o) => o.visible)) return null;
  const range = sectionPositionRange(state.objects, spec, state.printerProfile);
  if (spec.positionMm >= range.min && spec.positionMm <= range.max) return null;
  const c = visibleCenter(state.objects);
  const n = sectionPlaneOf(spec).normal;
  return round1(n[0] * c[0] + n[1] * c[1] + n[2] * c[2]);
}

/** Aplica un cambio a la vista de corte (panel, barra, tecla o comando). */
export function applySectionViewPatch(state: KuraStoreState, patch: SectionViewPatch): void {
  // Apagar va primero: devuelve la vista que había antes de «Ver interior», y el resto del cambio se aplica sobre ella.
  if (patch.enabled === false && state.sectionPlane.enabled) state.setSectionPlane({ enabled: false });
  const session = useSectionViewSession.getState();
  const before = effectiveSectionView(state, session).spec;
  const next: Partial<SectionViewSession> = {};
  if (patch.orientation !== undefined) next.orientation = patch.orientation;
  if (patch.tiltDeg !== undefined) next.tiltDeg = patch.tiltDeg;
  if (patch.turnDeg !== undefined) next.turnDeg = patch.turnDeg;
  if (patch.flipped !== undefined) next.flipped = patch.flipped;
  if (patch.fill !== undefined) next.fill = patch.fill;
  const orientation = next.orientation ?? session.orientation;
  const after = { orientation, tiltDeg: next.tiltDeg ?? session.tiltDeg, turnDeg: next.turnDeg ?? session.turnDeg, positionMm: 0 };
  const axisChanged = sectionPlaneOf(after).normal.some((v, i) => Math.abs(v - sectionPlaneOf(before).normal[i]) > 1e-12);

  let positionMm = before.positionMm;
  if (patch.positionMm !== undefined) {
    positionMm = patch.positionMm;
    setPosition(state, orientation, positionMm, next);
  } else if (axisChanged || orientation !== before.orientation) {
    // El plano nuevo pasa por el centro de lo visible llevado al plano anterior.
    const old = sectionPlaneOf(before);
    const c = visibleCenter(state.objects);
    const d = old.normal[0] * c[0] + old.normal[1] * c[1] + old.normal[2] * c[2] - old.offset;
    const anchor = [c[0] - d * old.normal[0], c[1] - d * old.normal[1], c[2] - d * old.normal[2]];
    const n = sectionPlaneOf(after).normal;
    positionMm = round1(n[0] * anchor[0] + n[1] * anchor[1] + n[2] * anchor[2]);
    setPosition(state, orientation, positionMm, next);
  }
  if (patch.enabled === true && !state.sectionPlane.enabled && patch.positionMm === undefined) {
    const inside = positionOnTurnOn(state, { ...after, positionMm });
    if (inside !== null) setPosition(state, orientation, inside, next);
  }
  useSectionViewSession.setState(next);
  if (patch.enabled === true && !state.sectionPlane.enabled) state.setSectionPlane({ enabled: true });
}

/** Lleva el plano al centro de la selección (sin selección, al de lo visible), sin girarlo. */
export function centerSectionOnSelection(state: KuraStoreState): void {
  const selected = state.objects.filter((o) => state.selectedIds.includes(o.id) && o.visible);
  const c = visibleCenter(selected.length > 0 ? selected : state.objects);
  const spec = effectiveSectionView(state, useSectionViewSession.getState()).spec;
  const n = sectionPlaneOf(spec).normal;
  applySectionViewPatch(state, { positionMm: round1(n[0] * c[0] + n[1] * c[1] + n[2] * c[2]) });
}

/** `measure_section` con las piezas de la escena: las pedidas o todas las visibles. */
export function measureSectionInStore(state: KuraStoreState, request: MeasureSectionRequest): SectionMeasureReport {
  const targets = request.objectIds
    ? request.objectIds.map((id) => {
        const obj = state.objects.find((o) => o.id === id);
        if (!obj) throw new CommandError('not-found', 'bus.error.notFound', { id });
        return obj;
      })
    : state.objects.filter((o) => o.visible);
  return measureSection(targets, request);
}
