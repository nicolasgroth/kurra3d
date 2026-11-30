/**
 * @file src/components/modules/sectionView/SectionCapLayer.tsx
 * @description Capa del visor del módulo Vista de corte: la tapa del corte de cada pieza visible (camino B, contorno
 * calculado en `engine/section`). Se recalcula al soltar (150 ms sin cambios del plano o de las piezas) y solo se ve
 * si corresponde al plano y a las piezas de ahora; mientras tanto el recorte sigue al deslizador. La sección va
 * rellena con un color distinto del de la pieza y con borde; los huecos quedan vacíos; una pieza cuya sección no
 * cierra (malla abierta) muestra solo su contorno, en ámbar. Las tapas quedan en la sesión para el resumen del panel.
 * No intercepta clics (no se puede elegir) ni cambia la geometría.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { hiddenSide, sectionOfObject, sectionPlaneOf, type ObjectSection } from '../../../engine/section';
import { capsAreCurrent, sectionSpecKey, useSectionViewSession } from '../../../store/modules/sectionView/sectionViewSession';
import { useKuraStore } from '../../../store/useKuraStore';
import { useEffectiveSectionView } from '../../viewport/useSectionClipPlane';

/** Espera tras el último cambio antes de calcular la tapa (el deslizador mueve solo el recorte). */
export const CAP_DELAY_MS = 150;
/** La tapa se aparta 0,01 mm hacia el lado visible para no pelear en profundidad con las caras cortadas. */
const CAP_LIFT_MM = 0.01;
const CAP_COLOR = '#f43f5e';
const EDGE_COLOR = '#4c0519';
const OPEN_EDGE_COLOR = '#f59e0b';
const noRaycast = () => null;

const CapMesh: React.FC<{ section: ObjectSection; fill: boolean }> = ({ section, fill }) => {
  const fillGeometry = useMemo(() => {
    if (!section.fill) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(section.fill, 3));
    return g;
  }, [section]);
  const edgeGeometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(section.outline, 3));
    return g;
  }, [section]);
  useEffect(() => () => fillGeometry?.dispose(), [fillGeometry]);
  useEffect(() => () => edgeGeometry.dispose(), [edgeGeometry]);
  return (
    <>
      {fill && fillGeometry && (
        <mesh geometry={fillGeometry} raycast={noRaycast} renderOrder={14}>
          <meshBasicMaterial color={CAP_COLOR} side={THREE.DoubleSide} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-1} />
        </mesh>
      )}
      <lineSegments geometry={edgeGeometry} raycast={noRaycast} renderOrder={16}>
        <lineBasicMaterial color={section.closed ? EDGE_COLOR : OPEN_EDGE_COLOR} />
      </lineSegments>
    </>
  );
};

export const SectionCapLayer: React.FC = () => {
  const view = useEffectiveSectionView();
  const objects = useKuraStore((s) => s.objects);
  const caps = useSectionViewSession((s) => s.caps);
  const key = sectionSpecKey(view.spec);

  useEffect(() => {
    if (!view.enabled) {
      if (useSectionViewSession.getState().caps) useSectionViewSession.setState({ caps: null });
      return;
    }
    const timer = setTimeout(() => {
      const plane = sectionPlaneOf(view.spec);
      const items = objects
        .filter((o) => o.visible)
        .map((o) => ({ id: o.id, name: o.name, section: sectionOfObject(o, plane) }))
        .filter((item) => item.section.contours > 0);
      useSectionViewSession.setState({ caps: { key, objects, items } });
    }, CAP_DELAY_MS);
    return () => clearTimeout(timer);
    // `view.spec` cambia junto con `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.enabled, key, objects]);

  if (!view.enabled || !capsAreCurrent(caps, key, objects)) return null;
  const { normal } = sectionPlaneOf(view.spec);
  const lift = -hiddenSide(view.spec.orientation, view.flipped) * CAP_LIFT_MM;
  return (
    <group position={[normal[0] * lift, normal[1] * lift, normal[2] * lift]}>
      {caps.items.map((item) => (
        <CapMesh key={item.id} section={item.section} fill={view.fill} />
      ))}
    </group>
  );
};
