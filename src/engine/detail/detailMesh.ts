/**
 * @file src/engine/detail/detailMesh.ts
 * @description «Detallar»: redondea el facetado de una malla cerrada sin mover sus vértices. Tangentes con
 * `smoothOut(ángulo, 0)` (aristas sobre el ángulo quedan vivas, caras planas quedan planas), una sola subdivisión con la
 * escalera de `refineToTolerance` (`detailRefine.ts`) y guarda por región (`detailGuard.ts`): las caras originales que
 * se separan de su plano más de lo que su facetado explica (o más que el desvío máximo pedido) se marcan, con un anillo
 * de caras vecinas, y se aplanan (`detailProtect.ts`); se mide de nuevo, hasta `DETAIL_PROTECT_ROUNDS` veces, y si algo
 * sigue pasado no se aplica nada. Un cuerpo conexo protegido entero sale con sus triángulos originales
 * (`detailBodies.ts`); si lo están todos, nada cambió (`applied: false`, `DETAIL_NO_CHANGE` y `DETAIL_REGION_PROTECTED`).
 * Límite conocido: una protección parcial dentro de un cuerpo deja sus caras planas subdivididas (misma forma, más
 * triángulos). Verifica sólido, cuerpos y agujeros, y entrega siempre un informe. La malla llega en
 * mm reales (con la escala del objeto ya aplicada); no supone escala uniforme. No atrapa errores del WASM y libera todo
 * objeto de Manifold que crea, también si un paso lanza o se cancela.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel, Mesh } from 'manifold-3d';
import type { MeshData } from '../../types/kura';
import { createColorRegistry, initManifoldEngine, manifoldToMeshData, meshDataToManifold } from '../manifoldKernel';
import { OPERATION_DEFAULTS } from '../operationLimits';
import { genusAndBodies } from '../simplify/simplifyGenus';
import { buildEdgeInfo, countRegions, sagAllowance, sharpByAngle, sharpenTriangles, type EdgeInfo } from './detailEdges';
import { buildFaceGroups, measureAgainstOriginal, originalBvh, withNeighborFaces, type FaceGroups, type GuardMeasure } from './detailGuard';
import {
  detailWarning,
  resolveDetailOptions,
  throwIfDetailAborted,
  type DetailOptions,
  type DetailReport,
  type DetailResult,
  type DetailWarning,
} from './detailOptions';
import { assembleBodies, bodyLabels, protectedBodies } from './detailBodies';
import { flattenProtected, splitFlatPositions, withFlatPositions, type RefinedMesh } from './detailProtect';
import { refineLadder } from './detailRefine';

/** Repeticiones de la guarda (aplanados) antes de rendirse con `DETAIL_OVERSHOOT`. */
export const DETAIL_PROTECT_ROUNDS = 2;

/**
 * Tolerancia (mm) con que Manifold decide qué triángulos vecinos son coplanares. `smoothOut` interpola como un solo
 * cuadrilátero los dos triángulos de una cara coplanar; si no los ve coplanares, los curva por separado y la esfera
 * 24×12 queda a 0,088 mm del radio en vez de 0,037. Con la tolerancia que Manifold deduce de la caja envolvente
 * (2,4e-6 mm en la esfera) eso depende del ruido de redondeo float32 de las posiciones, que crece con la distancia al
 * origen: medido el 6-dic-2026, la misma esfera fallaba en x = 60, o tras haber estado en x = 200, o como segundo cuerpo
 * de una malla. Con 3e-5 ya no falla en ningún caso medido; 1e-4 deja margen y es el mismo límite con que se exige que
 * los vértices originales no se muevan (Manifold puede colapsar aristas más cortas que esto). Es un piso: Manifold usa
 * la mayor entre esta y la que deduce de la caja envolvente, que crece con la magnitud de las coordenadas igual que el
 * ruido float32. Medido el 6-dic-2026: la esfera con centro en x = 1000 y en x = 5000 queda a 0,037 mm del radio con los
 * vértices originales sin moverse, y la de r 400 da lo mismo en el origen que en x = 1000.
 */
export const DETAIL_COPLANAR_TOLERANCE_MM = 1e-4;

type Vec3 = [number, number, number];
type Own = <T extends Manifold>(m: T) => T;

function sizeOf(m: Manifold): Vec3 {
  const b = m.boundingBox();
  return [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]];
}

function copyMesh(mesh: MeshData): MeshData {
  return {
    positions: mesh.positions.slice(),
    indices: mesh.indices.slice(),
    ...(mesh.normals ? { normals: mesh.normals.slice() } : {}),
    ...(mesh.faceColors ? { faceColors: [...mesh.faceColors] } : {}),
  };
}

/** Campos de una malla de Manifold que se conservan al rehacer un sólido (posiciones, colores, `faceID`). */
function meshFields(src: Mesh) {
  return {
    numProp: src.numProp,
    vertProperties: src.vertProperties,
    triVerts: src.triVerts,
    runIndex: src.runIndex,
    runOriginalID: src.runOriginalID,
    tolerance: DETAIL_COPLANAR_TOLERANCE_MM,
  };
}

/**
 * Sólido con el `faceID` explícito: el que Manifold calcula (caras coplanares) se recalcula en cada operación, pero uno
 * dado se conserva al suavizar y subdividir, así cada triángulo nuevo sabe de qué cara original salió. Con los mismos
 * valores las tangentes no cambian (numerar por triángulo sí las cambia). `raw` fija la numeración de triángulos de la
 * guarda.
 */
function trackedSolid(wasm: ManifoldToplevel, solid: Manifold, own: Own): { base: Manifold; raw: Mesh } {
  // Primero sin `faceID`, para que Manifold agrupe las caras coplanares con la tolerancia fija; luego con ese `faceID`.
  const grouped = own(new wasm.Manifold(new wasm.Mesh(meshFields(solid.getMesh()))));
  const src = grouped.getMesh();
  const raw = new wasm.Mesh({ ...meshFields(src), faceID: src.faceID });
  return { base: own(new wasm.Manifold(raw)), raw };
}

/** Lo que necesita la guarda: las posiciones planas, sus caras y la BVH para medir el desvío. */
interface GuardContext {
  flat: Float32Array;
  merge: { from: Uint32Array; to: Uint32Array };
  info: EdgeInfo;
  groups: FaceGroups;
  bvh: ReturnType<typeof originalBvh>;
  cap: number | null;
}

/** Resultado de la guarda: posiciones finales (aplanadas o no), caras aplanadas y la última medición. */
interface GuardOutcome {
  positions: Float32Array;
  marked: Uint8Array;
  measure: GuardMeasure;
  /** Pasadas de aplanado que hicieron falta (0 si nada se pasó). */
  rounds: number;
  converged: boolean;
}

/**
 * Mide la malla refinada; mientras alguna cara se pase de lo admitido, la marca (con un anillo de vecinas) y aplana
 * todas las marcadas sobre la malla refinada original, hasta `DETAIL_PROTECT_ROUNDS` veces. `onRound` recibe cada
 * medición.
 */
function guardRegions(
  refined: RefinedMesh,
  ctx: GuardContext,
  onRound: (m: GuardMeasure) => void,
  options: DetailOptions,
): GuardOutcome {
  const marked = new Uint8Array(ctx.groups.count);
  let positions = refined.vertProperties;
  const measureNow = () => {
    const m = measureAgainstOriginal({ numProp: 3, vertProperties: positions, triVerts: refined.triVerts }, refined.faceID, ctx.groups, ctx.bvh, ctx.cap);
    onRound(m);
    return m;
  };
  let measure = measureNow();
  let rounds = 0;
  while (measure.offendingCount > 0) {
    if (rounds === DETAIL_PROTECT_ROUNDS) return { positions, marked, measure, rounds, converged: false };
    rounds++;
    options.onProgress?.(`detail:protect:${rounds}`);
    throwIfDetailAborted(options.signal);
    // El anillo de vecinas deja como estaba la superficie alrededor de lo inflado (en la caja con chaflán, las esquinas
    // junto al chaflán): sin él la caja cambiaba de volumen por las esquinas curvadas.
    const grown = withNeighborFaces(ctx.info, ctx.groups, measure.offending);
    for (let g = 0; g < ctx.groups.count; g++) if (grown[g]) marked[g] = 1;
    positions = flattenProtected(refined, ctx.flat, ctx.groups, marked, ctx.merge);
    measure = measureNow();
  }
  return { positions, marked, measure, rounds, converged: true };
}

/**
 * Detalla `mesh` (cerrada, en mm reales). Lanza `INVALID_PARAMETER` (opciones fuera de rango), `MESH_EMPTY` o
 * `MESH_INVALID` (malla vacía, abierta o que Manifold no acepta), y `AbortError` si se cancela.
 */
export async function detailMesh(mesh: MeshData, options: DetailOptions = {}): Promise<DetailResult> {
  const opts = resolveDetailOptions(options);
  const progress = options.onProgress;
  progress?.('detail:prepare');
  throwIfDetailAborted(options.signal);
  const wasm = await initManifoldEngine();
  const fallbackColor = mesh.faceColors?.[0] ?? '#38bdf8';
  const registry = mesh.faceColors?.length ? createColorRegistry(wasm, [{ color: fallbackColor, faceColors: mesh.faceColors }]) : null;
  const handles: Manifold[] = [];
  const own: Own = (m) => {
    handles.push(m);
    return m;
  };

  try {
    const { base, raw } = trackedSolid(wasm, own(meshDataToManifold(wasm, mesh, registry?.colorToId, fallbackColor)), own);
    const sizeBefore = sizeOf(base);
    const volumeBefore = base.volume();
    const warnings: DetailWarning[] = [];
    // Un solo conteo de entrada, el de la malla recibida: el informe, el tope y la escalera usan este. Que la
    // subdivisión no agregó nada se decide comparando la escalera con su propia entrada (`ladder.subdivided`).
    const trianglesBefore = mesh.indices.length / 3;
    const info = buildEdgeInfo(raw);
    const angle = sharpByAngle(info, opts.sharpAngleDeg);
    // Flecha admitida: la que explica el facetado entre aristas vivas, más la tolerancia pedida.
    const groups = buildFaceGroups(raw, raw.faceID, info, sagAllowance(info, angle.halfedges).map((s) => s + opts.toleranceMm));
    const report: DetailReport = {
      applied: false,
      trianglesBefore,
      trianglesAfter: trianglesBefore,
      toleranceRequestedMm: opts.toleranceMm,
      toleranceAchievedMm: null,
      maxDeviationMm: 0,
      volumeBeforeMm3: volumeBefore,
      volumeAfterMm3: volumeBefore,
      volumeChangePct: 0,
      sizeBeforeMm: sizeBefore,
      sizeAfterMm: [...sizeBefore],
      sizeChangeMm: [0, 0, 0],
      protectedEdges: angle.edges,
      regionProtectedEdges: 0,
      protectedRegions: 0,
      protectedTriangles: 0,
      guardRounds: [],
      warnings,
    };
    // Sin aplicar, la malla sale igual y nada quedó protegido: los campos de protección quedan en cero.
    const unchanged = (): DetailResult => ({ mesh: copyMesh(mesh), report });

    if (trianglesBefore > opts.maxTriangles) {
      warnings.push(detailWarning('DETAIL_BUDGET_REACHED', { achievedToleranceMm: 0, maxTriangles: opts.maxTriangles, triangles: trianglesBefore }));
      return unchanged();
    }

    // La posición plana de cada vértice viaja como propiedad: la subdivisión la interpola y sirve para aplanar.
    const smoothed = own(own(withFlatPositions(base)).smoothOut(opts.sharpAngleDeg, 0));
    const ladder = refineLadder(smoothed, trianglesBefore, { ...opts, signal: options.signal, onProgress: progress });
    if (ladder.budgetReached) {
      warnings.push(detailWarning('DETAIL_BUDGET_REACHED', { achievedToleranceMm: ladder.toleranceMm ?? 0, maxTriangles: opts.maxTriangles }));
    }
    if (!ladder.refined || !ladder.subdivided) {
      ladder.refined?.delete();
      warnings.push(detailWarning('DETAIL_NO_CHANGE', { triangles: trianglesBefore }));
      return unchanged();
    }
    // Se copia la malla y se libera ya el sólido refinado: el resultado se rehace desde estas posiciones.
    let refinedMesh: Mesh;
    try {
      refinedMesh = ladder.refined.getMesh();
    } finally {
      ladder.refined.delete();
    }
    progress?.('detail:guard');
    throwIfDetailAborted(options.signal);
    const { curved, flat } = splitFlatPositions(refinedMesh.vertProperties, refinedMesh.numProp);
    const merge = { from: refinedMesh.mergeFromVert, to: refinedMesh.mergeToVert };
    const ctx: GuardContext = { flat, merge, info, groups, bvh: originalBvh(raw), cap: opts.maxDeviationMm };
    const outcome = guardRegions(
      { numProp: 3, vertProperties: curved, triVerts: refinedMesh.triVerts, faceID: refinedMesh.faceID },
      ctx,
      (m) => report.guardRounds.push({ offendingFaces: m.offendingCount, maxDeviationMm: m.maxDeviationMm }),
      options,
    );
    if (!outcome.converged) {
      warnings.push(detailWarning('DETAIL_OVERSHOOT', { deviationMm: outcome.measure.maxDeviationMm, rounds: DETAIL_PROTECT_ROUNDS }));
      return unchanged();
    }
    // Conteos de lo protegido (triángulos originales en caras marcadas).
    const triangles = new Uint8Array(info.triCount);
    for (let t = 0; t < info.triCount; t++) triangles[t] = outcome.marked[groups.ofTriangle[t]];
    const fillProtection = () => {
      report.protectedTriangles = triangles.reduce((sum, v) => sum + v, 0);
      report.protectedRegions = countRegions(info, triangles);
      report.regionProtectedEdges = sharpenTriangles(info, angle.halfedges.slice(), triangles);
      if (report.protectedRegions > 0) {
        warnings.push(detailWarning('DETAIL_REGION_PROTECTED', { regions: report.protectedRegions, triangles: report.protectedTriangles }));
      }
    };
    // Un cuerpo protegido entero sale con sus triángulos originales; si son todos, la malla no cambió.
    const bodies = bodyLabels(info);
    const { groupBody, keepOriginal } = protectedBodies(groups, bodies, outcome.marked);
    if (keepOriginal.every((k) => k === 1)) {
      fillProtection();
      warnings.push(detailWarning('DETAIL_NO_CHANGE', { triangles: trianglesBefore }));
      return unchanged();
    }
    const groupOf = (faceID: number) => groups.byFaceId.get(faceID);
    const assembled = assembleBodies(
      { ...refinedMesh, numProp: 3, vertProperties: outcome.positions },
      (t) => {
        const g = groupOf(refinedMesh.faceID[t]);
        return g === undefined || groupBody[g] < 0 || !keepOriginal[groupBody[g]];
      },
      raw,
      (t) => keepOriginal[bodies.ofTriangle[t]] === 1,
    );
    // Sin las propiedades de la posición plana; las copias de un mismo vértice se unen con `merge`.
    const result = own(new wasm.Manifold(new wasm.Mesh({
      ...assembled,
      tolerance: DETAIL_COPLANAR_TOLERANCE_MM,
      mergeFromVert: merge.from,
      mergeToVert: merge.to,
    })));

    progress?.('detail:verify');
    throwIfDetailAborted(options.signal);
    const topoBefore = genusAndBodies(base), topoAfter = genusAndBodies(result);
    if (result.status() !== 'NoError' || topoBefore.genus !== topoAfter.genus || topoBefore.bodies !== topoAfter.bodies) {
      warnings.push(detailWarning('DETAIL_TOPOLOGY_CHANGED', {
        bodiesBefore: topoBefore.bodies,
        bodiesAfter: topoAfter.bodies,
        holesBefore: topoBefore.genus,
        holesAfter: topoAfter.genus,
      }));
      return unchanged();
    }

    const out = manifoldToMeshData(result, registry?.idToColor, Boolean(registry));
    const volumeAfter = result.volume();
    const sizeAfter = sizeOf(result);
    const pct = volumeBefore !== 0 ? (100 * (volumeAfter - volumeBefore)) / Math.abs(volumeBefore) : 0;
    if (Math.abs(pct) > OPERATION_DEFAULTS.detail.volumeWarnPct) warnings.push(detailWarning('DETAIL_VOLUME_CHANGED', { pct }));
    Object.assign(report, {
      applied: true,
      trianglesAfter: out.indices.length / 3,
      toleranceAchievedMm: ladder.toleranceMm,
      maxDeviationMm: outcome.measure.maxDeviationMm,
      volumeAfterMm3: volumeAfter,
      volumeChangePct: pct,
      sizeAfterMm: sizeAfter,
      sizeChangeMm: [0, 1, 2].map((k) => sizeAfter[k] - sizeBefore[k]) as Vec3,
    });
    fillProtection();
    return { mesh: out, report };
  } finally {
    for (const h of handles) h.delete();
  }
}
