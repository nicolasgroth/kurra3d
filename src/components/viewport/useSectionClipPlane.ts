/**
 * @file src/components/viewport/useSectionClipPlane.ts
 * @description Plano de recorte de la vista de corte para los materiales de las piezas (núcleo: «Ver interior» de
 * Ahuecar lo usa aunque el módulo Vista de corte esté apagado). Con el módulo apagado la sesión queda en horizontal,
 * así que corta como siempre a la altura de `sectionPlane`; con el módulo, en la orientación, posición y lado de la
 * sesión. Se reutiliza el mismo `THREE.Plane` (se muta) para no recrear materiales al mover el deslizador.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { hiddenSide, sectionPlaneOf } from '../../engine/section';
import { effectiveSectionView, useSectionViewSession, type EffectiveSectionView } from '../../store/modules/sectionView/sectionViewSession';
import { useKuraStore } from '../../store/useKuraStore';

/** Vista de corte que se dibuja ahora (plano, lado y relleno). */
export function useEffectiveSectionView(): EffectiveSectionView {
  const sectionPlane = useKuraStore((s) => s.sectionPlane);
  const interior = useKuraStore((s) => s.temporarySectionView);
  const orientation = useSectionViewSession((s) => s.orientation);
  const positionMm = useSectionViewSession((s) => s.positionMm);
  const tiltDeg = useSectionViewSession((s) => s.tiltDeg);
  const turnDeg = useSectionViewSession((s) => s.turnDeg);
  const flipped = useSectionViewSession((s) => s.flipped);
  const fill = useSectionViewSession((s) => s.fill);
  return useMemo(
    () => effectiveSectionView({ sectionPlane, temporarySectionView: interior }, { orientation, positionMm, tiltDeg, turnDeg, flipped, fill }),
    [sectionPlane, interior, orientation, positionMm, tiltDeg, turnDeg, flipped, fill],
  );
}

/** Plano de recorte de three (oculta el lado pedido) o null si la vista está apagada. */
export function useSectionClipPlane(): THREE.Plane | null {
  const view = useEffectiveSectionView();
  const planeRef = useRef(new THREE.Plane(new THREE.Vector3(0, -1, 0), 25));
  if (!view.enabled) return null;
  // three recorta donde `normal · p + constant < 0`: se oculta `side · (n · p − posición) > 0`.
  const { normal, offset } = sectionPlaneOf(view.spec);
  const side = hiddenSide(view.spec.orientation, view.flipped);
  planeRef.current.normal.set(-side * normal[0], -side * normal[1], -side * normal[2]);
  planeRef.current.constant = side * offset;
  return planeRef.current;
}
