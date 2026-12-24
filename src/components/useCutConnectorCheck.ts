/**
 * @file src/components/useCutConnectorCheck.ts
 * @description Comprobación de conectores del panel de Corte por plano. Espera un momento tras el último cambio y pide al
 * Worker, en una sola tarea, si los conectores caben y dónde van. Al abrir y al cambiar de pieza, eje, desplazamiento o
 * tipo pide además los valores recomendados y los entrega para prellenar (esos mismos valores no se vuelven a
 * comprobar). Las medidas que el usuario escribió ahí (`noteTyped`) no se pisan, aunque coincidan con las que había: la
 * misma tarea las comprueba junto a las recomendadas para el resto. Todo cambio abandona la comprobación anterior y toda
 * comprobación termina en un estado: nunca queda esperando. Sin conector no se comprueba nada, pero una malla que ya se vio abierta lo sigue estando: su motivo queda.
 * Los centros van al visor (`cutPreview.connectorCenters`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ConnectorLimits, CutConnectorCheck, CutConnectorCheckInput, CutConnectorFitParams, CutConnectorSuggestion, CutPiece, CutZones, KnownLimits } from '../engine/cutConnectorSuggest';
import { recommendedExceptTyped, sameExcept, type ConnectorMeasure, type ConnectorMeasures } from '../engine/cutConnectorChecks';
import { useKuraStore } from '../store/useKuraStore';
import type { MeshData } from '../types/kura';
import { failedByOpenMesh } from './planeCutReason';

/** Espera tras el último cambio (ms): corta al mover el plano, algo mayor mientras se escribe un valor. */
const SUGGEST_DELAY_MS = 150;
const TYPING_DELAY_MS = 250;

export type ConnectorCheckState =
  /** No hay nada que comprobar (panel cerrado, sin pieza o sin conector). */
  | { status: 'idle' }
  | { status: 'checking' }
  /** `zones`: zonas del corte y cuántas quedarán sin conector con `count` conectores. */
  | { status: 'fits'; zones: CutZones | null; count: number }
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
  /** Recibe las medidas para prellenar el panel: las recomendadas, y las escritas como estaban. Debe ser estable. */
  onSuggested: (values: ConnectorMeasures) => void;
}

/** Dónde se corta: al cambiar algo de esto se vuelven a pedir los valores recomendados. */
type Place = Pick<CutConnectorCheckInput, 'piece' | 'axis' | 'offset' | 'type'>;

const samePlace = (a: Place | null, b: Place) =>
  a !== null && a.piece === b.piece && a.axis === b.axis && a.offset === b.offset && a.type === b.type;
/**
 * Los máximos que valen para estos valores: el de una medida solo si las otras son las que se midieron. Si los valores
 * caben (`fits`) y uno pasa de su máximo (una cavidad deja sitio más allá), ese máximo ya no vale: se está recalculando.
 */
function currentLimits(known: KnownLimits | null, values: CutConnectorFitParams, fits: boolean): ConnectorLimits {
  const of = (measure: ConnectorMeasure) => {
    const limit = known && sameExcept(measure, known.values, values) ? known.limits[measure] : null;
    return fits && limit !== null && values[measure] > limit ? null : limit;
  };
  return { size: of('size'), depth: of('depth'), count: of('count') };
}
const sameValues = (a: CutConnectorFitParams, b: CutConnectorFitParams) =>
  a.size === b.size && a.depth === b.depth && a.count === b.count && a.tolerance === b.tolerance;

export function useCutConnectorCheck({ piece, axis, offset, type, size, depth, tolerance, count, onSuggested }: Options) {
  const checkConnectors = useKuraStore((s) => s.checkConnectors);
  const dropConnectorCheck = useKuraStore((s) => s.dropConnectorCheck);
  const setCutPreview = useKuraStore((s) => s.setCutPreview);
  const [state, setState] = useState<ConnectorCheckState>({ status: 'idle' });
  const [suggestion, setSuggestion] = useState<CutConnectorSuggestion | null>(null);
  /** Máximos de la última comprobación y dónde se midieron. */
  const [measured, setMeasured] = useState<{ place: Place; known: KnownLimits } | null>(null);
  /** La respuesta ya está y se siguen calculando sus máximos. */
  const [measuring, setMeasuring] = useState(false);
  const [attempt, setAttempt] = useState(0);
  /** Lugar actual y las medidas que el usuario escribió desde que llegó a él; en otro lugar se recomienda todo de nuevo. */
  const arrived = useRef<{ place: Place; typed: readonly ConnectorMeasure[] } | null>(null);
  /** Lugar que ya tiene sus valores recomendados. Si la búsqueda falló o se canceló, la próxima comprobación los vuelve a pedir. */
  const settled = useRef<Place | null>(null);
  /** Valores cuyo resultado es el que está a la vista. */
  const shown = useRef<{ place: Place; values: CutConnectorFitParams } | null>(null);
  const lastMeasured = useRef(measured);
  lastMeasured.current = measured;
  /** Mallas que una comprobación o un corte encontró abiertas, con su estado: cortarlas falla igual con o sin conectores. */
  const openMeshes = useRef(new WeakMap<MeshData, ConnectorCheckState>());

  useEffect(() => {
    if (!piece || !type) {
      dropConnectorCheck();
      setMeasuring(false);
      arrived.current = null;
      settled.current = null;
      shown.current = null;
      setState((piece && openMeshes.current.get(piece.mesh)) ?? { status: 'idle' });
      setSuggestion(null);
      setMeasured(null);
      setCutPreview({ connectorCenters: [] });
      return;
    }
    const place: Place = { piece, axis, offset, type };
    const values: CutConnectorFitParams = { size, depth, tolerance, count };
    if (shown.current && samePlace(shown.current.place, place) && sameValues(shown.current.values, values)) return;
    // Se descarta aquí y no al limpiar el efecto: prellenar lo recomendado también cambia las medidas, y la comprobación
    // que las recomendó sigue calculando sus máximos.
    dropConnectorCheck();
    shown.current = null;
    if (!arrived.current || !samePlace(arrived.current.place, place)) arrived.current = { place, typed: [] };
    const { typed } = arrived.current;
    const suggest = !samePlace(settled.current, place);
    setState({ status: 'checking' });
    setMeasuring(false);

    /** Lo que hace falta para cortar: medidas recomendadas, si caben y dónde. */
    const answer = (check: CutConnectorCheck | null) => {
      settled.current = place;
      const suggested = check?.suggestion ?? null;
      if (suggest) setSuggestion(suggested);
      setCutPreview({ connectorCenters: check?.centers ?? [] });
      // Lo escrito no se pisa: el resultado ya es el de estas mismas medidas.
      const prefill = suggested?.feasible ? recommendedExceptTyped(suggested, values, typed) : null;
      shown.current = { place, values: { ...values, ...prefill } };
      if (prefill) onSuggested(prefill);
      setState(!check ? { status: 'outside' } : check.fits ? { status: 'fits', zones: check.zones, count: shown.current.values.count } : { status: 'tooBig' });
    };
    const run = async () => {
      const before = lastMeasured.current;
      const known = before && samePlace(before.place, place) ? before.known : undefined;
      let answered = false;
      const outcome = await checkConnectors({ ...place, params: values, suggest, typed, known }, (check) => {
        answered = true;
        answer(check);
        setMeasuring(true);
      });
      if (outcome.status === 'replaced') return;
      setMeasuring(false);
      if (outcome.status !== 'done') {
        // Con la respuesta ya dada solo faltan los máximos: sin ellos se puede cortar igual.
        if (answered) return;
        if (suggest) setSuggestion(null);
        setCutPreview({ connectorCenters: [] });
        if (failedByOpenMesh(outcome)) openMeshes.current.set(piece.mesh, outcome);
        setState(outcome);
        return;
      }
      const { check } = outcome;
      if (!answered) answer(check);
      setMeasured(check?.limits && shown.current ? { place, known: { values: shown.current.values, limits: check.limits } } : null);
    };
    const timer = window.setTimeout(() => void run(), suggest ? SUGGEST_DELAY_MS : TYPING_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [piece, axis, offset, type, size, depth, tolerance, count, attempt, checkConnectors, dropConnectorCheck, setCutPreview, onSuggested]);

  useEffect(() => dropConnectorCheck, [dropConnectorCheck]);

  /**
   * El usuario escribió esta medida. Si falta la recomendación de este lugar, la búsqueda se rehace contando con ella
   * (también si el número es el mismo que había, que por sí solo no cambia nada).
   */
  const noteTyped = useCallback((measure: ConnectorMeasure) => {
    const here = arrived.current;
    if (!here || here.typed.includes(measure)) return;
    here.typed = [...here.typed, measure];
    setAttempt((n) => n + 1);
  }, []);

  /** Medida con el foco y si ya estaba escrita al recibirlo. */
  const editing = useRef<{ measure: ConnectorMeasure; typed: boolean } | null>(null);
  const latest = useRef({ values: { size, depth, tolerance, count }, suggestion });
  latest.current = { values: { size, depth, tolerance, count }, suggestion };
  /** Escape deshace lo escrito desde que el campo recibió el foco: la medida vuelve a recibir la recomendada. */
  const noteEdit = useCallback((measure: ConnectorMeasure, phase: 'start' | 'revert') => {
    const here = arrived.current;
    if (phase === 'start') {
      editing.current = { measure, typed: here?.typed.includes(measure) ?? false };
      return;
    }
    if (!here?.typed.includes(measure) || (editing.current?.measure === measure && editing.current.typed)) return;
    here.typed = here.typed.filter((name) => name !== measure);
    const { values, suggestion: found } = latest.current;
    // Con la búsqueda ya hecha basta su resultado; si no, se rehace sin contar esta medida.
    if (samePlace(settled.current, here.place) && found?.feasible) onSuggested(recommendedExceptTyped(found, values, here.typed));
    else setAttempt((n) => n + 1);
  }, [onSuggested]);

  const pendingLimits = useRef(measuring);
  pendingLimits.current = measuring;
  /** El corte no espera por los máximos que se estén calculando: se dejan, y lo que devuelve los retoma si no se cortó. */
  const yieldToCut = useCallback(() => {
    if (!pendingLimits.current) return () => undefined;
    dropConnectorCheck();
    return () => {
      shown.current = null;
      setAttempt((n) => n + 1);
    };
  }, [dropConnectorCheck]);

  /** Repite la comprobación cancelada o fallida, tal como se pidió. */
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  /** Un corte que falló porque la malla está abierta deja el mismo estado que la comprobación que lo descubre. */
  const noteCutFailure = useCallback((mesh: MeshData, error: unknown): boolean => {
    const found: ConnectorCheckState = { status: 'failed', error };
    if (!failedByOpenMesh(found)) return false;
    openMeshes.current.set(mesh, found);
    setState(found);
    return true;
  }, []);

  const limits = useMemo(() => {
    const here = piece && type && measured && samePlace(measured.place, { piece, axis, offset, type }) ? measured.known : null;
    return currentLimits(here, { size, depth, tolerance, count }, state.status === 'fits');
  }, [measured, state.status, piece, axis, offset, type, size, depth, tolerance, count]);

  return { state, suggestion, limits, measuring, yieldToCut, retry, noteTyped, noteEdit, noteCutFailure };
}
