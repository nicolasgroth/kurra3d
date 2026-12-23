/**
 * @file src/components/viewport/OffscreenPiecesTracker.tsx
 * @description Seguidor dentro del Canvas que publica qué piezas están fuera de la vista, para avisarlo antes de una
 * resta. Solo trabaja con un negativo visible o dos piezas elegidas, y solo recalcula si cambió la cámara, los objetos,
 * el tamaño del visor o lo que tapan las barras (se mide de nuevo cada cierto rato). No renderiza nada de React.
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

/** Cada cuánto se vuelve a medir lo que tapan las barras con la cámara quieta (abrir un panel no avisa por otro lado). */
const INSETS_RECHECK_MS = 250;

export const OffscreenPiecesTracker = () => {
  const scratch = useMemo(() => ({ vp: new THREE.Matrix4() }), []);
  const last = useRef({ objects: null as unknown, two: false, w: 0, h: 0, insets: '', at: 0, vp: new THREE.Matrix4() });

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
    const now = performance.now();
    const still = l.objects === objects && l.two === two && l.w === size.width && l.h === size.height && l.vp.equals(vp);
    if (still && now - l.at < INSETS_RECHECK_MS) return;
    l.at = now;
    const insets = measureViewportInsets(gl.domElement);
    const insetsKey = `${insets.top}|${insets.bottom}|${insets.left}|${insets.right}`;
    if (still && l.insets === insetsKey) return;
    l.insets = insetsKey;
    l.objects = objects;
    l.two = two;
    l.w = size.width;
    l.h = size.height;
    l.vp.copy(vp);
    const out: string[] = [];
    for (const obj of objects) {
      const box = obj.visible ? worldBox(obj) : null;
      if (box && isBoxOutOfView({ min: box.min.toArray(), max: box.max.toArray() }, vp, insets)) out.push(obj.id);
    }
    publishOffscreenPieces(out);
  });

  return null;
};
