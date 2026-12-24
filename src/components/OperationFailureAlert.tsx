/**
 * @file src/components/OperationFailureAlert.tsx
 * @description Aviso de fallo de operación para diálogos: el diálogo queda abierto con sus valores
 * y el mensaje del motor visible con `role="alert"`. El hook ejecuta la operación, lee el fallo que
 * registró el store y lo expone; la lógica de la operación sigue en el store.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { EngineError } from '../engine/engineErrors';
import { useKuraStore } from '../store/useKuraStore';
import type { MeshData } from '../types/kura';

/**
 * Estado de fallo de un diálogo de operación. Se limpia al cerrarse el diálogo y vale solo para la malla con la que falló:
 * al repararla se va y, si se deshace la reparación, vuelve. `mesh` va siempre; `undefined` si el diálogo no trabaja sobre una pieza.
 */
export function useOperationFailure(open: boolean, mesh: MeshData | undefined) {
  const [failure, setFailure] = useState<{ message: string; mesh: MeshData | undefined } | null>(null);

  useEffect(() => {
    if (!open) setFailure(null);
  }, [open]);

  /** Ejecuta `op`; devuelve su resultado, `failed` si el store registró un error y `engineError` si ese error es del motor. */
  const run = useCallback(async <T,>(op: () => Promise<T>): Promise<{ result: T; failed: boolean; engineError: EngineError | null }> => {
    useKuraStore.setState({ lastOperationError: null, lastOperationEngineError: null });
    setFailure(null);
    const result = await op();
    const { lastOperationError: message, lastOperationEngineError: engineError } = useKuraStore.getState();
    setFailure(message === null ? null : { message, mesh });
    return { result, failed: message !== null, engineError };
  }, [mesh]);

  return { error: failure && failure.mesh === mesh ? failure.message : null, run };
}

export const OperationFailureAlert: React.FC<{ message: string | null }> = ({ message }) => {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="kura-op-failure"
      style={{
        display: 'flex',
        gap: 8,
        alignItems: 'flex-start',
        padding: '8px 10px',
        marginBottom: 10,
        borderRadius: 6,
        border: '1px solid var(--accent-red)',
        background: 'color-mix(in srgb, var(--accent-red) 12%, transparent)',
        color: 'var(--text-primary, inherit)',
        fontSize: 12,
      }}
    >
      <AlertTriangle size={14} aria-hidden="true" style={{ flex: '0 0 auto', marginTop: 1 }} />
      <span>{message}</span>
    </div>
  );
};
