/**
 * @file src/components/viewport/SectionPlaneIndicator.tsx
 * @description Indicador translúcido del plano de la vista de corte. El corte en sí es un plano infinito (corta todas
 * las placas). En horizontal el indicador se dibuja sobre la cama de la placa activa, que sigue a la pieza
 * seleccionada (sin placas: la cama del origen, como siempre); en vertical o inclinado, un cuadrado del tamaño de la
 * cama centrado donde el plano pasa más cerca del centro de lo visible.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useMemo } from 'react';
import * as THREE from 'three';
import { activePlateBed } from '../../core/scene/activePlateBed';
import { sectionPlaneOf } from '../../engine/section';
import { visibleCenter } from '../../store/modules/sectionView/sectionViewRange';
import { useKuraStore } from '../../store/useKuraStore';
import { useEffectiveSectionView } from './useSectionClipPlane';

const Z_AXIS = new THREE.Vector3(0, 0, 1);

export const SectionPlaneIndicator: React.FC = () => {
  const printerProfile = useKuraStore((s) => s.printerProfile);
  const plates = useKuraStore((s) => s.plates);
  const activePlateId = useKuraStore((s) => s.activePlateId);
  const objects = useKuraStore((s) => s.objects);
  const { spec } = useEffectiveSectionView();
  // Medidas del perfil (las del indicador de siempre) salvo que la placa activa tenga cama propia.
  const { bed, origin } = activePlateBed({ printerProfile, customBedDimensions: null, plates, activePlateId });
  const tilted = useMemo(() => {
    if (spec.orientation === 'horizontal') return null;
    const { normal, offset } = sectionPlaneOf(spec);
    const c = visibleCenter(objects);
    const d = normal[0] * c[0] + normal[1] * c[1] + normal[2] * c[2] - offset;
    const n = new THREE.Vector3(...normal);
    return {
      position: new THREE.Vector3(c[0] - d * n.x, c[1] - d * n.y, c[2] - d * n.z),
      quaternion: new THREE.Quaternion().setFromUnitVectors(Z_AXIS, n),
    };
  }, [spec, objects]);

  const size = Math.max(bed.widthMm, bed.depthMm);
  const material = <meshBasicMaterial color="#38bdf8" transparent opacity={0.12} side={THREE.DoubleSide} depthWrite={false} />;
  if (tilted) {
    return (
      <mesh position={tilted.position} quaternion={tilted.quaternion} renderOrder={15}>
        <planeGeometry args={[size, size]} />
        {material}
      </mesh>
    );
  }
  return (
    <mesh position={[origin[0], spec.positionMm, origin[1]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={15}>
      <planeGeometry args={[bed.widthMm, bed.depthMm]} />
      {material}
    </mesh>
  );
};
