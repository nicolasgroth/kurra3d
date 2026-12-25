/**
 * @file src/core/operations/measureOperations.ts
 * @description Respuestas de medición en ejes del usuario (X derecha, Y fondo, Z arriba), compartidas
 * por el Command Bus de la app y el MCP sin interfaz para que ambos devuelvan exactamente lo mismo:
 * distancia entre dos puntos, área/volumen/caja de un objeto (con el volumen real si sus partes se cruzan, que cada
 * camino calcula con la misma función del motor: Worker en la app, en proceso sin interfaz) y capacidad como
 * recipiente. Solo lectura: no producen `SceneChange`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import {
  measureDistance, measureObject, shownRealVolume, type CapacityResult, type RealVolume,
} from '../../engine/measure';
import { t } from '../../i18n';
import type { SceneObject, Vec3 } from '../../types/kura';
import { fromUserVector, toUserBox } from '../scene/displayAxes';
import { createKeyedNaming } from '../scene/resultNames';
import { APP_BUILD_POLICY, makeId } from '../scene/sceneObjects';
import type { OperationContext } from './operationTypes';

const round = (v: number, d = 3) => {
  const f = 10 ** d;
  const r = Math.round(v * f) / f;
  return r === 0 ? 0 : r;
};
const roundVec = (v: Vec3, d = 3): Vec3 => [round(v[0], d), round(v[1], d), round(v[2], d)];
/** 1 cm³ = 1 mL. */
const ml = (mm3: number) => round(mm3 / 1000, 2);

/** Contexto de las tareas de medición del motor (solo lectura: no crean objetos, los nombres no se usan). */
export const measureEngineContext = (): OperationContext => ({
  policy: APP_BUILD_POLICY,
  newId: () => makeId('mesh'),
  naming: createKeyedNaming((key) => key, { color: (hex) => hex, structure: (_r, id) => id }),
});

/** Límites aceptados para niveles y puntos (mm). */
export const MEASURE_LIMITS = { coordMm: 100_000 } as const;

export interface DistanceResponse {
  distanceMm: number;
  /** ΔX, ΔY, ΔZ en ejes del usuario (de A a B). */
  deltaMm: Vec3;
}

/** Distancia entre dos puntos dados en ejes del usuario. */
export function measureDistanceUser(pointA: Vec3, pointB: Vec3): DistanceResponse {
  const d = measureDistance(fromUserVector(pointA), fromUserVector(pointB));
  return { distanceMm: round(d.distanceMm), deltaMm: roundVec(d.deltaUser) };
}

export interface ObjectMeasureResponse {
  id: string;
  name: string;
  surfaceAreaMm2: number;
  /** Volumen real: el de la unión si las partes del objeto se cruzan; si no, la suma de siempre. */
  volumeMm3: number;
  volumeMl: number;
  /** `volumeMm3` es la suma, aproximada: las partes se cruzan y no se unieron, podrían cruzarse, hay huecos que se cruzan o no se pudo comprobar. */
  volumeApproximate: boolean;
  /** Solo si las partes se cruzan o el volumen es aproximado: la suma de sus volúmenes (cada una entera). */
  partsSumMm3?: number;
  /** Partes que se cruzan (o que podrían cruzarse, sobre el tope); sin este campo, no se sabe cuántas. */
  crossingParts?: number;
  /** La línea que lo explica, en inglés (la misma del inspector y de Medir). */
  volumeNote?: string;
  isClosed: boolean;
  /** Caja en mundo, ejes del usuario. */
  box: { min: Vec3; max: Vec3 };
  sizeMm: Vec3;
}

/** Campos del volumen: la suma de siempre (`sumMm3`, en mundo) o la unión, con la línea en inglés (`shownRealVolume`). */
function volumeFields(sumMm3: number, real: RealVolume | undefined, scale: Vec3) {
  const v = shownRealVolume(sumMm3, real, scale);
  if (!v.noteKey) return { volumeMm3: round(v.volumeMm3, 2), volumeMl: ml(v.volumeMm3), volumeApproximate: false };
  return {
    volumeMm3: round(v.volumeMm3, 2),
    volumeMl: ml(v.volumeMm3),
    volumeApproximate: v.approximate,
    partsSumMm3: round(v.sumMm3, 2),
    ...(v.count !== undefined ? { crossingParts: v.count } : {}),
    volumeNote: t('en', v.noteKey, { sum: `${round(v.sumMm3, 2)} mm³` }),
  };
}

/** Medición del objeto; `real` es el volumen real de su malla local (`computeRealVolume`), si se calculó. */
export function measureObjectUser(obj: SceneObject, real?: RealVolume): ObjectMeasureResponse {
  const m = measureObject(obj);
  const box = toUserBox(m.box);
  return {
    id: obj.id,
    name: obj.name,
    surfaceAreaMm2: round(m.surfaceAreaMm2, 2),
    ...volumeFields(m.volumeMm3, real, obj.scale),
    isClosed: m.isClosed,
    box: { min: roundVec(box.min), max: roundVec(box.max) },
    sizeMm: roundVec([box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]]),
  };
}

export interface CapacityResponse {
  id: string;
  name: string;
  /** Cavidad medida y su capacidad máxima (hasta el rebalse). */
  cavityIndex: number;
  capacityMm3: number;
  capacityMl: number;
  /** Altura del rebalse sobre la base del objeto (Z del usuario). */
  overflowHeightMm: number;
  /** Nivel medido sobre la base y lo que cabe hasta ahí. */
  levelHeightMm: number;
  filledMm3: number;
  filledMl: number;
  cavities: Array<{ index: number; capacityMm3: number; capacityMl: number; overflowHeightMm: number }>;
  /** Cavidades cerradas por dentro: no cuentan como capacidad. */
  sealedCavitiesMm3: number[];
  /** Altura de la base del objeto en Z del usuario (mundo). */
  baseZMm: number;
  note: string;
}

export const CAPACITY_NOTE =
  'Capacity depends on the current orientation of the object: rotate it to measure another tilt. Levels are heights above the object base.';

export function capacityToUser(obj: Pick<SceneObject, 'id' | 'name'>, r: CapacityResult): CapacityResponse {
  const basin = r.basins[r.basinIndex];
  return {
    id: obj.id,
    name: obj.name,
    cavityIndex: basin ? r.basinIndex : -1,
    capacityMm3: round(basin?.maxCapacityMm3 ?? 0, 1),
    capacityMl: ml(basin?.maxCapacityMm3 ?? 0),
    overflowHeightMm: round(basin?.overflowHeightMm ?? 0, 2),
    levelHeightMm: round(r.levelHeightMm, 2),
    filledMm3: round(r.filledMm3, 1),
    filledMl: ml(r.filledMm3),
    cavities: r.basins.map((b, index) => ({
      index,
      capacityMm3: round(b.maxCapacityMm3, 1),
      capacityMl: ml(b.maxCapacityMm3),
      overflowHeightMm: round(b.overflowHeightMm, 2),
    })),
    sealedCavitiesMm3: r.sealedCavitiesMm3.map((v) => round(v, 1)),
    baseZMm: round(r.baseY, 3),
    note: CAPACITY_NOTE,
  };
}
