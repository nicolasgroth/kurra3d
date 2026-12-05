/**
 * @file src/components/modules/splitZones/SplitZonesLayer.tsx
 * @description Capa del visor de «Por zonas»: dibuja la figura coloreada por zona encima de la malla del objeto, en una
 * copia propia (no cambia el material ni los colores del objeto) y sin recibir clics. Solo está montada mientras el
 * editor de zonas del panel está abierto (`active`) y el panel tiene un resultado de un objeto de la escena; al cerrar el
 * panel, cambiar de forma o apagar el módulo se desmonta y la figura vuelve a verse como estaba. La base (posiciones y
 * normales) se arma una vez por malla; con cada detección o edición solo se rehace el atributo de color.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useKuraStore } from '../../../store/useKuraStore';
import { useSplitZonesPanel } from '../../../store/modules/splitZones/splitZonesPanel';
import { zoneBaseBuffers, zoneColorValues } from './zoneColorGeometry';

const noRaycast = () => null;

export const SplitZonesLayer: React.FC = () => {
  const active = useSplitZonesPanel((s) => s.active);
  const result = useSplitZonesPanel((s) => s.result);
  const obj = useKuraStore((s) => (result ? s.objects.find((o) => o.id === result.objectId) : undefined));
  const mesh = obj?.mesh;
  // Una vez por malla: mover o recolorear el objeto no la reconstruye.
  const geometry = useMemo(() => {
    if (!active || !mesh) return null;
    const base = zoneBaseBuffers(mesh);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(base.positions, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(base.normals, 3));
    return g;
  }, [active, mesh]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  // Por detección o edición: solo el color.
  const colored = useMemo(() => {
    if (!geometry || !mesh || !result) return false;
    const colors = zoneColorValues(mesh.indices.length / 3, result.labels, result.report.zones.map((z) => z.color));
    if (!colors) return false;
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return true;
  }, [geometry, mesh, result]);
  if (!geometry || !colored || !obj) return null;
  return (
    <group name="split-zones-layer" position={obj.position} rotation={obj.rotation} scale={obj.scale} raycast={noRaycast}>
      <mesh geometry={geometry} renderOrder={20} raycast={noRaycast}>
        <meshLambertMaterial vertexColors polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
};
