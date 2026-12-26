/**
 * @file src/core/operations/screwContainerOperations.ts
 * @description Operaciones puras (Worker, MCP sin interfaz, recetas) del recipiente con tapa roscada y de las roscas
 * emparejadas: generar una pieza del recipiente como objeto, generar la pareja ISO (perno + tuerca o agujero + perno)
 * lado a lado con su verificación de enroscado, y comprobar el enroscado entre dos objetos de la escena (eje en ejes
 * del usuario, armados donde están).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { worldMeshOf } from '../../engine/measure/objectMeasure';
import { createScrewContainer, type ScrewContainerOptions } from '../../engine/screwContainer';
import type { EngineWarning } from '../../engine/engineErrors';
import { asUnfit, checkScrewFitMeshes, uncheckedFit, type ScrewFitReport } from '../../engine/screwFit';
import { THREAD_MIN_GRIP, isLooseThread, threadWarnings } from '../../engine/threadGrip';
import { isoThreadPairFit } from '../../engine/threadPairFit';
import { threadDefaults } from '../../engine/threadDefaults';
import { resolveThreadOptions } from '../../engine/threads';
import type { MeshData, SceneObject, ThreadOptions, Vec3 } from '../../types/kura';
import type { ScrewContainerPart, ScrewFitInput, THREAD_PAIRS } from '../bus/screwContainerSchema';
import { worldBox } from '../scene/overlap';
import { parametricStateOf } from '../scene/parametric';
import { createThread } from './creationOperations';
import { buildWith, type OperationContext } from './operationTypes';

const BODY_COLOR = '#94a3b8';
/** La tapa lleva el mismo color que el cuerpo: nadie pidió un segundo color (y en la leyenda aparecía un gris suelto). */
const LID_COLOR = BODY_COLOR;

/** Último recipiente generado: la receta pide cuerpo y tapa en dos pasos seguidos con las mismas medidas. */
let lastBuild: { key: string; body: MeshData; lid: MeshData; spec: ScrewContainerOptions } | null = null;
const copyMesh = (m: MeshData): MeshData => ({ positions: m.positions.slice(), indices: m.indices.slice() });

async function buildContainer(options: Partial<ScrewContainerOptions>) {
  const key = JSON.stringify(Object.entries(options).sort(([a], [b]) => a.localeCompare(b)));
  if (lastBuild?.key !== key) lastBuild = { key, ...(await createScrewContainer(options)) };
  return { body: copyMesh(lastBuild.body), lid: copyMesh(lastBuild.lid), spec: lastBuild.spec };
}

/** Una pieza del recipiente (cuerpo o tapa) como objeto nuevo, apoyado en la cama con su eje en `position`. */
export async function createScrewContainerPart(
  ctx: OperationContext,
  options: Partial<ScrewContainerOptions>,
  part: ScrewContainerPart,
  placement: { name: string; position?: Vec3 },
): Promise<{ object: SceneObject; spec: ScrewContainerOptions }> {
  const { body, lid, spec } = await buildContainer(options);
  const object = buildWith(ctx, {
    name: placement.name,
    source: 'thread',
    mesh: part === 'body' ? body : lid,
    position: placement.position,
    color: part === 'body' ? BODY_COLOR : LID_COLOR,
    materialPreset: 'pla_matte',
    role: 'solid',
  });
  return { object, spec };
}

export type ThreadPairKind = (typeof THREAD_PAIRS)[number];

export interface ThreadPairArgs {
  pair: ThreadPairKind;
  diameterMm: number;
  pitchMm: number;
  /** Largo roscado del perno y del agujero. La tuerca usa su alto por defecto (≈ ISO 4032). */
  lengthMm: number;
  clearanceMm?: number;
  /** Separación en X entre las dos piezas (mm). */
  gapMm?: number;
}

/** Las dos piezas de la pareja, una al lado de la otra en X, la verificación de que enroscan y los avisos de la hembra. */
export async function createThreadPair(ctx: OperationContext, a: ThreadPairArgs): Promise<{ objects: SceneObject[]; fit: ScrewFitReport; warnings: EngineWarning[] }> {
  const common = { diameterMm: a.diameterMm, pitchMm: a.pitchMm, clearanceMm: a.clearanceMm };
  const bolt: ThreadOptions = { ...common, kind: 'bolt', lengthMm: a.lengthMm, includeHead: true };
  const female: ThreadOptions = a.pair === 'bolt-nut'
    ? { ...common, kind: 'nut', lengthMm: threadDefaults(a.diameterMm, 'nut').lengthMm }
    : { ...common, kind: 'hole', lengthMm: a.lengthMm };
  const one = await createThread(ctx, a.pair === 'bolt-nut' ? bolt : female, { position: [0, 0, 0] });
  const other = await createThread(ctx, a.pair === 'bolt-nut' ? female : bolt, { position: [0, 0, 0] });
  const [first, second] = [one.object, other.object];
  const w = (o: SceneObject) => o.stats.dimensionsMm[0];
  const dx = (w(first) + w(second)) / 2 + (a.gapMm ?? 6);
  const placedSecond = { ...second, position: [dx, second.position[1], 0] as Vec3 };
  const engaged = Math.min(a.lengthMm, female.lengthMm);
  const fit = await isoThreadPairFit({ ...common, lengthMm: engaged });
  return { objects: [first, placedSecond], fit, warnings: [...one.warnings, ...other.warnings] };
}

const USER_AXIS_TO_INTERNAL: Record<ScrewFitInput['axis'], 0 | 1 | 2> = { x: 0, y: 2, z: 1 };

type FitPiece = Pick<SceneObject, 'mesh' | 'position' | 'rotation' | 'scale' | 'parametric' | 'primitiveType' | 'primitiveParams'>;

/**
 * Qué se comprobó: `pieces`, las piezas donde están; `threads`, solo las medidas con que se crearon las roscas (no están una
 * en la otra, o la hembra es un agujero que falta restar); `none`, nada, y el estado es `unchecked`.
 */
export type ScrewFitChecked = 'pieces' | 'threads' | 'none';

export type ObjectsScrewFit = ScrewFitReport & { readonly checked: ScrewFitChecked };

/** Medidas de una rosca creada en la app y sin cambios de malla; de otra pieza no se conocen. */
function threadOf(piece: FitPiece): ThreadOptions | null {
  const state = parametricStateOf(piece);
  return state.status === 'thread' ? state.options : null;
}

const isUnscaled = (piece: FitPiece): boolean => piece.scale.every((s) => s === 1);

/** Respuesta sin medir las mallas: por las medidas de las dos roscas. */
const unfit = (status: 'swapped' | 'mismatch'): ObjectsScrewFit =>
  ({ status, fits: false, minClearanceMm: 0, maxInterferenceMm3: 0, positions: [], checked: 'threads' });

/**
 * Lo que se le perdona a la malla cuando las medidas de la rosca ya dicen que agarra: mide hasta 0,01 mm de menos, que en el
 * paso más fino (0,2 mm) es cerca de una vigésima parte del engrane.
 */
const KNOWN_GRIP_SLACK = 0.05;

/** Enroscado de un perno en su hembra según las medidas con que se crearon, sin mirar dónde están. */
async function threadsFit(bolt: ThreadOptions, female: ThreadOptions): Promise<ObjectsScrewFit> {
  if (bolt.diameterMm !== female.diameterMm || bolt.pitchMm !== female.pitchMm) return unfit('mismatch');
  const { diameterMm, pitchMm, clearanceMm } = female;
  const fit = await isoThreadPairFit({ diameterMm, pitchMm, clearanceMm, lengthMm: Math.min(bolt.lengthMm, female.lengthMm) });
  return { ...fit, checked: 'threads' };
}

/**
 * Enroscado entre dos objetos tal como están (la hembra en su posición final), con los avisos de la hembra si no agarra.
 * Solo lectura. Solo dice que enrosca lo que comprobó: en las piezas armadas, o por las medidas de las dos roscas si se
 * conocen.
 */
export async function checkScrewFitObjects(
  male: FitPiece,
  female: FitPiece,
  input: ScrewFitInput,
): Promise<{ fit: ObjectsScrewFit; warnings: EngineWarning[] }> {
  const fit = await objectsFit(male, female, input);
  const thread = isUnscaled(female) ? threadOf(female) : null;
  return { fit, warnings: fit.status === 'loose' && thread ? threadWarnings(thread) : [] };
}

function boxCenter(piece: FitPiece): [number, number, number] {
  const box = worldBox(piece);
  return box ? [(box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2, (box.min.z + box.max.z) / 2] : [0, 0, 0];
}

async function objectsFit(male: FitPiece, female: FitPiece, input: ScrewFitInput): Promise<ObjectsScrewFit> {
  const [outer, inner] = [threadOf(male), threadOf(female)];
  if (outer && inner && (outer.kind === 'bolt') === (inner.kind === 'bolt')) return unfit('mismatch');
  if (outer && inner && inner.kind === 'bolt') return unfit('swapped');
  const known = outer && inner && isUnscaled(male) && isUnscaled(female) ? { bolt: outer, female: inner } : null;
  // Un agujero sin restar es el relleno de la rosca: medirlo contra el perno daría un choque.
  if (known && known.female.kind === 'hole') return threadsFit(known.bolt, known.female);
  if (outer?.kind === 'hole' || inner?.kind === 'hole') return { ...uncheckedFit('hole'), checked: 'none' };
  const isLoose = known !== null && isLooseThread(resolveThreadOptions(known.female), known.bolt.diameterMm);
  const measured = await checkScrewFitMeshes(worldMeshOf(male), worldMeshOf(female), {
    axis: USER_AXIS_TO_INTERNAL[input.axis],
    center: boxCenter(male),
    otherCenter: boxCenter(female),
    leadMm: input.leadMm,
    turns: input.turns ?? 1,
    ...(input.samples !== undefined ? { samples: input.samples } : {}),
    ...(known ? { minGrip: THREAD_MIN_GRIP - KNOWN_GRIP_SLACK } : {}),
  });
  const report = isLoose && measured.fits ? asUnfit(measured, 'loose') : measured;
  // Si no están armadas y se conocen sus medidas, se comparan esas. Armadas y sin poder comprobarlo, no se afirma nada.
  if (report.reason === 'apart' && known) return threadsFit(known.bolt, known.female);
  if (report.status === 'unchecked') return { ...report, checked: 'none' };
  return { ...report, checked: 'pieces' };
}
