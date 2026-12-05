/**
 * @file src/components/modules/splitZones/SplitZonesLayer.tsx
 * @description Capa del visor de «Por zonas»: dibuja la figura coloreada por zona encima de la malla del objeto, en una
 * copia propia (no cambia el material ni los colores del objeto) y sin recibir clics. Solo está montada mientras el
 * editor de zonas del panel está abierto (`active`) y el panel tiene un resultado de un objeto de la escena; al cerrar el
 * panel, cambiar de forma o apagar el módulo se desmonta y la figura vuelve a verse como estaba. La base (posiciones, normales y el buffer de color) se arma una
 * vez por malla; con cada detección o edición solo se reescribe el color, y solo si la huella de la malla en mundo (la que
 * usa el motor al detectar) es la de lo detectado. Esa huella se calcula solo cuando cambian la malla o la transformación
 * del objeto; si el objeto se mueve, gira o escala después de detectar, lo detectado se olvida (como al cambiar método o
 * sensibilidad) y el panel vuelve a pedir «Detectar».
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { worldMeshOf } from '../../../engine/measure/objectMeasure';
import { zonesMeshFingerprint } from '../../../engine/zones/zoneFingerprint';
import { useKuraStore } from '../../../store/useKuraStore';
import { forgetDetectedZones, useSplitZonesPanel } from '../../../store/modules/splitZones/splitZonesPanel';
import { zoneBaseBuffers, zoneColorValues } from './zoneColorGeometry';

const noRaycast = () => null;

export const SplitZonesLayer: React.FC = () => {
  const active = useSplitZonesPanel((s) => s.active);
  const result = useSplitZonesPanel((s) => s.result);
  const obj = useKuraStore((s) => (result ? s.objects.find((o) => o.id === result.objectId) : undefined));
  const mesh = obj?.mesh;
  // Una vez por malla: mover o recolorear el objeto no la reconstruye ni vuelve a calcular su huella.
  const geometry = useMemo(() => {
    if (!active || !mesh) return null;
    const base = zoneBaseBuffers(mesh);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(base.positions, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(base.normals, 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(base.positions.length), 3));
    return g;
  }, [active, mesh]);
  const position = obj?.position;
  const rotation = obj?.rotation;
  const scale = obj?.scale;
  const hasResult = result !== null;
  // Huella de la malla en mundo, como la calcula el motor al detectar: solo cuando cambian la malla o la transformación.
  const fingerprint = useMemo(
    () => (active && hasResult && mesh && position && rotation && scale ? zonesMeshFingerprint(worldMeshOf({ mesh, position, rotation, scale })) : null),
    [active, hasResult, mesh, position, rotation, scale],
  );
  useEffect(() => () => geometry?.dispose(), [geometry]);
  // El objeto cambió (malla o transformación) después de detectar: lo detectado ya no es de esta figura y se olvida.
  useEffect(() => {
    if (fingerprint !== null && result && fingerprint !== result.meshFingerprint) forgetDetectedZones();
  }, [fingerprint, result]);
  // Por detección o edición: solo se reescribe el buffer de color, y solo si las etiquetas son de esta malla en mundo.
  const [paintedGeometry, setPaintedGeometry] = useState<THREE.BufferGeometry | null>(null);
  useEffect(() => {
    if (!geometry || !mesh || !result || fingerprint !== result.meshFingerprint) {
      setPaintedGeometry(null);
      return;
    }
    const attribute = geometry.getAttribute('color') as THREE.BufferAttribute;
    const colors = zoneColorValues(mesh.indices.length / 3, result.labels, result.report.zones.map((z) => z.color), attribute.array as Float32Array);
    if (colors) attribute.needsUpdate = true;
    setPaintedGeometry(colors ? geometry : null);
  }, [geometry, mesh, result, fingerprint]);
  if (!geometry || paintedGeometry !== geometry || !obj) return null;
  return (
    <group name="split-zones-layer" position={obj.position} rotation={obj.rotation} scale={obj.scale} raycast={noRaycast}>
      <mesh geometry={geometry} renderOrder={20} raycast={noRaycast}>
        <meshLambertMaterial vertexColors polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-2} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
};
