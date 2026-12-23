/**
 * @file src/components/viewport/OffscreenPiecesTracker.tsx
 * @description Seguidor dentro del Canvas que publica qué piezas están fuera de la vista, para avisarlo antes de una
 * resta. Solo trabaja con un negativo visible o dos piezas elegidas, y solo recalcula si cambió la cámara, los objetos o
 * el tamaño del visor. No renderiza nada de React.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { isBoxOutOfView } from '../../core/scene/boxOutOfView';
import { isNegative } from '../../core/scene/objectRole';
import { worldBox } from '../../core/scene/overlap';
import { publishOffscreenPieces } from '../../store/offscreenPieces';
import { useKuraStore } from '../../store/useKuraStore';
import { measureViewportInsets } from './viewportInsets';

export const OffscreenPiecesTracker = () => {
  const scratch = useMemo(() => ({ vp: new THREE.Matrix4() }), []);
  const last = useRef({ objects: null as unknown, two: false, w: 0, h: 0, vp: new THREE.Matrix4() });

  useFrame(({ camera, size, gl }) => {
    const { objects, selectedIds } = useKuraStore.getState();
    const two = selectedIds.length >= 2;
    const l = last.current;
    if (!two && !objects.some((o) => o.visible && isNegative(o))) {
      l.objects = null;
      publishOffscreenPieces([]);
      return;
    }
    camera.updateMatrixWorld();
    const vp = scratch.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (l.objects === objects && l.two === two && l.w === size.width && l.h === size.height && l.vp.equals(vp)) return;
    l.objects = objects;
    l.two = two;
    l.w = size.width;
    l.h = size.height;
    l.vp.copy(vp);
    const insets = measureViewportInsets(gl.domElement);
    const out: string[] = [];
    for (const obj of objects) {
      const box = obj.visible ? worldBox(obj) : null;
      if (box && isBoxOutOfView({ min: box.min.toArray(), max: box.max.toArray() }, vp, insets)) out.push(obj.id);
    }
    publishOffscreenPieces(out);
  });

  return null;
};
