/**
 * @file src/components/modules/sectionView/SectionCapLayer.tsx
 * @description Capa del visor del módulo Vista de corte: la tapa del corte de cada pieza visible (camino B, contorno
 * calculado en `engine/section`). Se recalcula al soltar (150 ms sin cambios del plano o de las piezas) y solo se ve
 * si corresponde al plano y a las piezas de ahora; mientras tanto el recorte sigue al deslizador. La sección va
 * rellena y con borde, en colores elegidos por contraste con el de cada pieza (`sectionCapColors`); los huecos
 * quedan vacíos; una pieza cuya sección no cierra (malla abierta) muestra solo su contorno. Los materiales son
 * compartidos y no se desechan al ocultar la tapa (mientras se arrastra), así volver a mostrarla no recompila shaders.
 * Las tapas quedan en la sesión para el resumen del panel. No intercepta clics ni cambia la geometría.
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
import { sectionCapColors } from './sectionCapColors';

/** Espera tras el último cambio antes de calcular la tapa (el deslizador mueve solo el recorte). */
export const CAP_DELAY_MS = 150;
/** La tapa se aparta 0,01 mm hacia el lado visible para no pelear en profundidad con las caras cortadas. */
const CAP_LIFT_MM = 0.01;
const noRaycast = () => null;

/** Materiales compartidos por color (pocos colores posibles); viven lo que la app. */
const fillMaterials = new Map<string, THREE.MeshBasicMaterial>();
const lineMaterials = new Map<string, THREE.LineBasicMaterial>();
function fillMaterial(color: string): THREE.MeshBasicMaterial {
  let m = fillMaterials.get(color);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    fillMaterials.set(color, m);
  }
  return m;
}
function lineMaterial(color: string): THREE.LineBasicMaterial {
  let m = lineMaterials.get(color);
  if (!m) {
    m = new THREE.LineBasicMaterial({ color });
    lineMaterials.set(color, m);
  }
  return m;
}

const CapMesh: React.FC<{ section: ObjectSection; fill: boolean; pieceColor: string }> = ({ section, fill, pieceColor }) => {
  const colors = sectionCapColors(pieceColor);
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
        <mesh geometry={fillGeometry} material={fillMaterial(colors.fill)} raycast={noRaycast} renderOrder={14} />
      )}
      <lineSegments
        geometry={edgeGeometry}
        material={lineMaterial(section.closed ? colors.edge : colors.openEdge)}
        raycast={noRaycast}
        renderOrder={16}
      />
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
        .map((o) => ({ id: o.id, name: o.name, color: o.color, section: sectionOfObject(o, plane) }))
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
        <CapMesh key={item.id} section={item.section} fill={view.fill} pieceColor={item.color} />
      ))}
    </group>
  );
};
