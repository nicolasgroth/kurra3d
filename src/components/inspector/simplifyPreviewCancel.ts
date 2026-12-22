/**
 * @file src/components/inspector/simplifyPreviewCancel.ts
 * @description Cancelar de la vista previa de Simplificar (lote J): pasa por «¿Cancelar …?» como el resto de las
 * operaciones largas (o corta directo con el ajuste apagado) y la nota «Vista previa cancelada» sale solo si la vista
 * previa de verdad se cortó, no al elegir «Seguir» ni si terminó sola mientras se preguntaba.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { useEffect, useRef } from 'react';
import { useKuraStore } from '../../store/useKuraStore';
import type { KuraStoreState } from '../../store/storeTypes';

/** Devuelve la acción del botón Cancelar; `onCancelled` corre cuando la vista previa pedida se cortó. */
export function useSimplifyPreviewCancel(session: KuraStoreState['simplifyPreview'], onCancelled: () => void): () => void {
  const asked = useRef(false);
  useEffect(() => {
    if (!asked.current) return;
    if (session === null) {
      asked.current = false;
      onCancelled();
    } else if (session.status !== 'computing') asked.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);
  return () => {
    asked.current = true;
    useKuraStore.getState().requestCancelBusyOperation();
  };
}
