/**
 * @file src/core/operations/engine.worker.ts
 * @description Web Worker único y reutilizable del motor: ejecuta booleanas, corte, ahuecado,
 * moldes, proyección, segmentación, roscas, texto 3D, SVG, relieves de imagen y exportación fuera
 * del hilo principal. Solo en desarrollo atiende además el límite simulado de memoria del WASM
 * (`devGrowLimit`), que Vite quita del build.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { installGrowRefusal, setGrowRefusal } from '../../engine/devGrowLimit';
import { handleEngineRequest } from './engineWorkerHost';
import type { EngineWorkerMessage } from './engineWire';

// Antes de cargar Manifold (la vigilancia de memoria envuelve `grow` encima y ve el rechazo como uno real).
if (import.meta.env.DEV) installGrowRefusal();

self.onmessage = ({ data }: MessageEvent<EngineWorkerMessage>) => {
  if (data.type !== 'run') {
    // Límite simulado de memoria (`DevGrowLimitMessage`): solo en desarrollo; el build lo ignora.
    if (import.meta.env.DEV) setGrowRefusal(data.refusal);
    return;
  }
  void handleEngineRequest(data, (response, transfer) => self.postMessage(response, { transfer }));
};
