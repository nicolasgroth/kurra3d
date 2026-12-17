/**
 * @file src/engine/split/splitComplete.ts
 * @description Parte final de "dividir para imprimir", común a la división por rejilla (`splitExecute.ts`) y a la
 * división por zonas (`engine/zones/zoneSplitGeometry.ts`), una vez que los cuerpos y sus uniones están armados:
 * arreglo de armado con los cuerpos lisos (las uniones que traban pasan a pegar), conectores, solapes y marcas
 * aplicados y mallas cerradas (`finishParts`), armado final (`settleAssembly`), avisos que solo valen con conector,
 * firmeza de lo pegado, tarugos sueltos y el resultado con sus volúmenes de control. También el registro de cada unión
 * ya construida (`markJoint` / `recordJoint`), igual en las dos divisiones.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ManifoldToplevel } from 'manifold-3d';
import type { Vec3 } from '../../types/kura';
import { engineWarning, type EngineWarning } from '../engineErrors';
import { manifoldToMeshData } from '../manifoldKernel';
import { fixAssemblyBeforeConnectors, type PendingJoint } from './splitAssembly';
import { settleAssembly } from './splitAssemblyRepair';
import type { SplitBody } from './splitBodies';
import type { JointOutcome } from './splitJoints';
import { finishParts, type SplitCloser } from './splitFinish';
import type { SplitPaint } from './splitPaint';
import { buildLooseDowelBatch, looseDowelLength } from './splitLooseDowel';
import type { StageClock } from './splitStageClock';
import { demoteCrossedTilts } from './splitTiltedJoint';
import type { AssemblyFix, AssemblySuggestion } from './assemblyTypes';
import type { BedSplitExecuteOptions, BedSplitResult, SplitAxis, SplitConnectorOptions, SplitJoint, SplitLooseDowel } from './splitTypes';

/** Avisos que solo valen si la unión terminó con conector. */
const CONNECTOR_ONLY_WARNINGS = new Set<string>(['SPLIT_CONNECTOR_REINFORCED', 'SPLIT_CONNECTOR_REDUCED', 'SPLIT_CONNECTOR_DEPTH_REDUCED', 'SPLIT_JOINT_WEAK', 'SPLIT_MAGNET_REDUCED', 'SPLIT_DOVETAIL_BLIND']);

/** Tarugos sueltos de las uniones que los conservan, en un lote por medida. */
function buildLooseDowels(wasm: ManifoldToplevel, joints: SplitJoint[]): SplitLooseDowel[] {
  const groups = new Map<string, { c: NonNullable<SplitJoint['connector']>; count: number }>();
  for (const j of joints) {
    const c = j.connector;
    if (j.kind !== 'connector' || c?.type !== 'loose-dowel' || j.connectorCenters.length === 0) continue;
    const key = [c.size, c.depth, c.tolerance].map((v) => v.toFixed(4)).join('|');
    const g = groups.get(key) ?? { c, count: 0 };
    g.count += j.connectorCenters.length;
    groups.set(key, g);
  }
  return [...groups.values()].map(({ c, count }) => {
    const m = buildLooseDowelBatch(wasm, c, count);
    const out = { diameterMm: 2 * c.size, lengthMm: looseDowelLength(c), count, mesh: manifoldToMeshData(m), volumeMm3: m.volume() };
    m.delete();
    return out;
  });
}

/** Una unión armada: la de la salida sin sus piezas, más los cuerpos que une, su holgura y sus sólidos. */
export type CompletedJointInput = Omit<SplitJoint, 'a' | 'b'> & PendingJoint;

/** Cuántos sólidos tenían los cuerpos antes de construir una unión (para separar luego los de esa unión). */
export interface JointMark {
  adds: number;
  subs: number;
  lowSubs: number;
}

export const markJoint = (low: SplitBody, high: SplitBody): JointMark => ({ adds: low.adds.length, subs: high.subs.length, lowSubs: low.subs.length });

/**
 * Registro de una unión ya construida entre `low` y `high`: sus sólidos de conector o solape (los agregados desde
 * `before`, sin la marca, que va al final de `subs`), su etiqueta en las dos piezas y lo que aplicó. `normal`, solo
 * en planos inclinados.
 */
export function recordJoint(
  low: SplitBody, high: SplitBody, before: JointMark, out: JointOutcome,
  at: { label: string; axis: SplitAxis; position: number; contactAreaMm2: number; normal?: Vec3 },
): CompletedJointInput {
  const mark = out.labelPlacement !== null ? 1 : 0;
  const solids = {
    adds: low.adds.slice(before.adds), subs: high.subs.slice(before.subs, high.subs.length - mark), lowSubs: low.subs.slice(before.lowSubs, low.subs.length - mark),
  };
  low.labels.push(at.label);
  high.labels.push(at.label);
  return {
    label: at.label, axis: at.axis, position: at.position, low: low.id, high: high.id, connector: out.used, connectorCenters: out.centers,
    kind: out.kind, lap: out.lap, islands: out.islands, contactAreaMm2: at.contactAreaMm2, labelEngraved: out.labelPlacement !== null,
    labelPlacement: out.labelPlacement, labelHeightMm: out.labelHeightMm, strength: out.strength, clearance: out.clearance, solids,
    ...(out.magnets ? { magnets: out.magnets } : {}),
    ...(at.normal ? { normal: at.normal } : {}),
  };
}

export interface CompleteSplitInput {
  wasm: ManifoldToplevel;
  /** Cuerpos en el orden de las piezas, y por id. */
  order: SplitBody[];
  bodies: Map<number, SplitBody>;
  joints: CompletedJointInput[];
  connector: SplitConnectorOptions | null;
  options: Pick<BedSplitExecuteOptions, 'validateAssembly' | 'assemblyAutoFix' | 'assemblyAllowTypeChange' | 'assemblyAllowSurfaceChange'>;
  /** Hay planos inclinados: sin validación, regla conservadora; con validación, sin cambiar el tipo de conector. */
  tilted: boolean;
  /**
   * Volumen del modelo original, del sólido real si la malla se cruza consigo misma (contra él se comparan las piezas;
   * ver `buildBodies`) y lo que ya quitaron holguras y marcas (mm³).
   */
  volumes: { source: number; solid?: number; clearance: number; engraved: number };
  warnings: EngineWarning[];
  clock: StageClock;
  /** Inicio de la división (`performance.now()`), para `elapsedMs`. */
  t0: number;
  /** Cierre de la malla de cada pieza (pruebas y gancho de desarrollo de zonas); por omisión `closeSplitMesh`. */
  closeMesh?: SplitCloser;
  /** Registro de colores del sólido cortado, si el modelo está pintado: las piezas conservan su pintura. */
  paint?: SplitPaint;
}

/** Termina la división (ver cabecera). No libera los cuerpos: eso queda al llamador. */
export function completeSplit(input: CompleteSplitInput): BedSplitResult {
  const { wasm, order, bodies, joints, connector, options, tilted, warnings, clock, t0 } = input;
  const { engraved } = input.volumes;
  let clearance = input.volumes.clearance;
  // 2a. Montaje posible en algún orden: si no, las uniones que traban pasan a "para pegar". Con planos inclinados
  // el orden conoce la entrada por la normal (`tiltedShadows`) y pega solo las que el orden obliga; sin validación
  // de armado queda la regla conservadora: toda unión inclinada de una pieza con caras que se cruzan va a pegar.
  const check = options.validateAssembly !== false;
  if (tilted && !check) clearance -= demoteCrossedTilts(joints, bodies, warnings);
  let fix: AssemblyFix | null = null;
  let suggestions: AssemblySuggestion[] = [];
  if (check && joints.some((j) => j.kind !== 'glue')) {
    const r = fixAssemblyBeforeConnectors(
      // Con planos inclinados no se cambia el tipo de conector (el rehecho arma conectores rectos al eje)
      wasm, order, joints, warnings, options.assemblyAutoFix !== false, options.assemblyAllowTypeChange !== false && !tilted,
      options.assemblyAllowSurfaceChange === true,
    );
    fix = r.fix;
    suggestions = r.suggestions;
    clearance += r.clearanceDelta;
  }

  clock.lap('preAssembly');
  // 3. Aplicar conectores, solapes y marcas, y pasar a mallas cerradas (si no cierra: para pegar)
  const finished = finishParts(wasm, order, joints, warnings, input.closeMesh, input.paint);
  const { parts, index } = finished;
  clearance += finished.clearanceDelta;
  clock.lap('finish');
  const sign = (axis: SplitAxis, s: '+' | '-') => `${s}${axis}` as SplitJoint['a']['face'];
  const toJoints = (): SplitJoint[] => joints.map(({ low, high, clearance: _c, solids: _s, ...j }) => ({
    ...j,
    a: { part: index.get(low)!, code: bodies.get(low)!.code, face: sign(j.axis, '+') },
    b: { part: index.get(high)!, code: bodies.get(high)!.code, face: sign(j.axis, '-') },
  }));
  // 4. Armado final: lo que aún traba o choca pasa a pegar (el resultado por defecto siempre es armable)
  let assembly: BedSplitResult['assembly'];
  if (check) {
    const settled = settleAssembly({
      wasm, bodies, joints, parts, index, toJoints, volumes: { source: input.volumes.solid ?? input.volumes.source, clearance, engraved },
      smoothParts: () => order.map((b) => ({ code: b.code, mesh: manifoldToMeshData(b.m), assembly: { position: [0, 0, 0], rotation: [0, 0, 0] } })),
      preFix: fix, preSuggestions: suggestions, autoFix: options.assemblyAutoFix !== false, connector, warnings, paint: input.paint,
    });
    clearance += settled.clearanceDelta;
    assembly = settled.report;
  }
  clock.lap('settle');
  const outJoints = toJoints();
  // Un aviso de conector reforzado o reducido solo vale si la unión terminó con conector
  const noConnector = new Set(outJoints.filter((j) => j.kind !== 'connector').map((j) => j.label));
  for (let i = warnings.length - 1; i >= 0; i--) {
    const w = warnings[i];
    if (CONNECTOR_ONLY_WARNINGS.has(w.code) && noConnector.has(String(w.params.label))) warnings.splice(i, 1);
  }
  // Una unión que el armado pasó a pegar ya no tiene la firmeza de sus conectores
  for (const j of outJoints) if (j.kind === 'glue' && j.strength && j.strength.level !== 'glue') j.strength = { ...j.strength, level: 'glue', reasons: ['no-connector'], count: 0, sizeMm: 0, depthMm: 0, areaRatio: 0 };
  const looseDowels = buildLooseDowels(wasm, outJoints);
  const glueJoints = outJoints.filter((j) => j.kind === 'glue').length;
  if (glueJoints > 0 && connector) warnings.push(engineWarning('SPLIT_GLUE_SUMMARY', { count: glueJoints, total: outJoints.length }));
  if (assembly) warnings.push(...assembly.warnings);
  // Con "cola de milano pasante" activa: si ninguna unión pasó a ese tipo, se dice (no queda en silencio)
  if (check && options.assemblyAllowSurfaceChange === true) {
    // También cuenta una cola de milano pedida que quedó con su ranura pasante
    const used = warnings.some((w) => w.code === 'ASSEMBLY_JOINT_TYPE_CHANGED' && w.params.to === 'dovetail')
      || outJoints.some((j) => j.kind === 'connector' && j.connector?.type === 'dovetail');
    if (!used) warnings.push(engineWarning('SPLIT_SURFACE_CHANGE_UNUSED'));
  }
  clock.lap('dowels');
  return {
    parts,
    looseDowels,
    joints: outJoints,
    assembly,
    glueJoints,
    sourceVolumeMm3: input.volumes.source,
    ...(input.volumes.solid !== undefined ? { solidVolumeMm3: input.volumes.solid } : {}),
    clearanceVolumeMm3: clearance,
    engravedVolumeMm3: engraved,
    warnings,
    elapsedMs: performance.now() - t0,
    stageMs: clock.ms,
  };
}
