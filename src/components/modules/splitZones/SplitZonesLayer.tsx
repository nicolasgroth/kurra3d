/**
 * @file src/components/modules/splitZones/SplitZonesLayer.tsx
 * @description Capa del visor de «Por zonas»: dibuja la figura coloreada por zona encima de la malla del objeto, en una
 * copia propia (no cambia el material ni los colores del objeto) y sin recibir clics. Solo está montada mientras el
 * editor de zonas del panel está abierto (`active`) y hay un resultado de un objeto de la escena; al cerrar el panel,
 * cambiar de forma o apagar el módulo se desmonta y la figura vuelve a verse como estaba.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useKuraStore } from '../../../store/useKuraStore';
import { useSplitZonesPanel } from '../../../store/modules/splitZones/splitZonesPanel';
import { useSplitZonesSession } from '../../../store/modules/splitZones/splitZonesSession';
import { zoneColorBuffers } from './zoneColorGeometry';

const noRaycast = () => null;

export const SplitZonesLayer: React.FC = () => {
  const active = useSplitZonesPanel((s) => s.active);
  const result = useSplitZonesSession((s) => s.result);
  const obj = useKuraStore((s) => (result ? s.objects.find((o) => o.id === result.objectId) : undefined));
  const geometry = useMemo(() => {
    if (!active || !result || !obj) return null;
    const buffers = zoneColorBuffers(obj.mesh, result.labels, result.report.zones.map((z) => z.color));
    if (!buffers) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(buffers.positions, 3));
    g.setAttribute('color', new THREE.BufferAttribute(buffers.colors, 3));
    g.computeVertexNormals();
    return g;
  }, [active, result, obj]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  if (!geometry || !obj) return null;
  return (
    <group name="split-zones-layer" position={obj.position} rotation={obj.rotation} scale={obj.scale} raycast={noRaycast}>
      <mesh geometry={geometry} renderOrder={20} raycast={noRaycast}>
        <meshLambertMaterial vertexColors polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
};
