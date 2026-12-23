/**
 * @file src/components/useCutConnectorCheck.ts
 * @description Comprobación de conectores del panel de Corte por plano. Espera un momento tras el último cambio y pide al
 * Worker, en una sola tarea, si los conectores caben y dónde van. Al abrir y al cambiar de pieza, eje, desplazamiento o
 * tipo pide además los valores recomendados y los entrega para prellenar (esos mismos valores no se vuelven a
 * comprobar), salvo que mientras tanto se haya escrito otra medida: entonces se comprueba la escrita. Todo cambio
 * abandona la comprobación anterior y toda comprobación termina en un estado: nunca queda esperando. Los centros van al
 * visor (`cutPreview.connectorCenters`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { CutConnectorCheckInput, CutConnectorFitParams, CutConnectorSuggestion, CutPiece } from '../engine/cutConnectorSuggest';
import { useKuraStore } from '../store/useKuraStore';

/** Espera tras el último cambio (ms): corta al mover el plano, algo mayor mientras se escribe un valor. */
const SUGGEST_DELAY_MS = 150;
const TYPING_DELAY_MS = 250;

export type ConnectorCheckState =
  /** No hay nada que comprobar (panel cerrado, sin pieza o sin conector). */
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'fits' }
  | { status: 'tooBig' }
  /** El plano queda fuera de la pieza. */
  | { status: 'outside' }
  | { status: 'cancelled' }
  | { status: 'failed'; error: unknown };

interface Options extends CutConnectorFitParams {
  /** `null` si no hay nada que comprobar. Debe ser la misma referencia mientras no cambie la forma ni el lugar. */
  piece: CutPiece | null;
  axis: CutConnectorCheckInput['axis'];
  offset: number;
  type: CutConnectorCheckInput['type'] | null;
  /** Recibe los valores recomendados para prellenar el panel. Debe ser estable. */
  onSuggested: (values: Pick<CutConnectorSuggestion, 'size' | 'depth' | 'count'>) => void;
}

/** Dónde se corta: al cambiar algo de esto se vuelven a pedir los valores recomendados. */
type Place = Pick<CutConnectorCheckInput, 'piece' | 'axis' | 'offset' | 'type'>;

const samePlace = (a: Place | null, b: Place) =>
  a !== null && a.piece === b.piece && a.axis === b.axis && a.offset === b.offset && a.type === b.type;
/** Medidas que se prellenan (la holgura no). */
const sameSizes = (a: CutConnectorFitParams, b: CutConnectorFitParams) => a.size === b.size && a.depth === b.depth && a.count === b.count;
const sameValues = (a: CutConnectorFitParams, b: CutConnectorFitParams) => sameSizes(a, b) && a.tolerance === b.tolerance;

export function useCutConnectorCheck({ piece, axis, offset, type, size, depth, tolerance, count, onSuggested }: Options) {
  const checkConnectors = useKuraStore((s) => s.checkConnectors);
  const dropConnectorCheck = useKuraStore((s) => s.dropConnectorCheck);
  const setCutPreview = useKuraStore((s) => s.setCutPreview);
  const [state, setState] = useState<ConnectorCheckState>({ status: 'idle' });
  const [suggestion, setSuggestion] = useState<CutConnectorSuggestion | null>(null);
  const [attempt, setAttempt] = useState(0);
  /** Lugar actual y las medidas que había al llegar a él: si cambian, las escribió el usuario. */
  const arrived = useRef<{ place: Place; values: CutConnectorFitParams } | null>(null);
  /** Lugar que ya tuvo su turno de prellenar (con resultado, fallo o cancelación): escribir un valor no lo pisa. */
  const settled = useRef<Place | null>(null);
  /** Valores cuyo resultado es el que está a la vista. */
  const shown = useRef<{ place: Place; values: CutConnectorFitParams } | null>(null);
  /** La última comprobación buscaba valores recomendados y no terminó: repetirla los vuelve a buscar. */
  const suggestionOwed = useRef(false);

  useEffect(() => {
    if (!piece || !type) {
      arrived.current = null;
      settled.current = null;
      shown.current = null;
      setState({ status: 'idle' });
      setSuggestion(null);
      setCutPreview({ connectorCenters: [] });
      return;
    }
    const place: Place = { piece, axis, offset, type };
    const values: CutConnectorFitParams = { size, depth, tolerance, count };
    if (shown.current && samePlace(shown.current.place, place) && sameValues(shown.current.values, values)) return;
    shown.current = null;
    if (!arrived.current || !samePlace(arrived.current.place, place)) arrived.current = { place, values };
    const typed = !sameSizes(arrived.current.values, values);
    const suggest = !samePlace(settled.current, place);
    setState({ status: 'checking' });

    const run = async () => {
      const outcome = await checkConnectors({ ...place, params: values, suggest });
      if (outcome.status === 'replaced') return;
      settled.current = place;
      suggestionOwed.current = suggest && outcome.status !== 'done';
      const check = outcome.status === 'done' ? outcome.check : null;
      const suggested = check?.suggestion ?? null;
      if (suggest) setSuggestion(suggested);
      if (suggested?.feasible && typed) {
        // Quedan los máximos; el resultado es de las medidas recomendadas, así que falta comprobar las escritas.
        setAttempt((n) => n + 1);
        return;
      }
      setCutPreview({ connectorCenters: check?.centers ?? [] });
      if (outcome.status !== 'done') {
        setState(outcome);
        return;
      }
      shown.current = { place, values: suggested?.feasible ? { ...values, size: suggested.size, depth: suggested.depth, count: suggested.count } : values };
      if (suggested?.feasible) onSuggested(suggested);
      setState({ status: !check ? 'outside' : check.fits ? 'fits' : 'tooBig' });
    };
    const timer = window.setTimeout(() => void run(), suggest ? SUGGEST_DELAY_MS : TYPING_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      dropConnectorCheck();
    };
  }, [piece, axis, offset, type, size, depth, tolerance, count, attempt, checkConnectors, dropConnectorCheck, setCutPreview, onSuggested]);

  /** Repite la comprobación cancelada o fallida, tal como se pidió. */
  const retry = useCallback(() => {
    if (suggestionOwed.current) settled.current = null;
    setAttempt((n) => n + 1);
  }, []);

  return { state, suggestion, retry };
}
