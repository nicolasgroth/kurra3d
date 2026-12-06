/**
 * @file src/engine/detail/detailMesh.ts
 * @description «Detallar»: redondea el facetado de una malla cerrada sin mover sus vértices. Tangentes con
 * `smoothOut(ángulo, 0)` (aristas sobre el ángulo quedan vivas, caras planas quedan planas), subdivisión con la
 * escalera de `refineToTolerance` (`detailRefine.ts`) y guarda por región (`detailGuard.ts`): las caras originales que
 * se separan de su plano más de lo que su facetado explica se protegen, con un anillo de caras vecinas
 * (`detailProtect.ts`), y se repite, hasta
 * `DETAIL_PROTECT_ROUNDS` veces; si sigue inflada, no se aplica nada. Verifica sólido, cuerpos y agujeros, y entrega
 * siempre un informe. La malla llega en mm reales (con la escala del objeto ya aplicada); no supone escala uniforme.
 * No atrapa errores del WASM y libera todo objeto de Manifold que crea, también si un paso lanza o se cancela.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel, Mesh } from 'manifold-3d';
import type { MeshData } from '../../types/kura';
import { createColorRegistry, initManifoldEngine, manifoldToMeshData, meshDataToManifold } from '../manifoldKernel';
import { OPERATION_DEFAULTS } from '../operationLimits';
import { genusAndBodies } from '../simplify/simplifyGenus';
import { buildEdgeInfo, countRegions, sagAllowance, sharpByAngle, sharpenTriangles, type RawMesh } from './detailEdges';
import { buildFaceGroups, measureAgainstOriginal, originalBvh, withNeighborFaces, type FaceGroups } from './detailGuard';
import {
  detailWarning,
  resolveDetailOptions,
  throwIfDetailAborted,
  type DetailOptions,
  type DetailReport,
  type DetailResult,
  type DetailWarning,
  type ResolvedDetailOptions,
} from './detailOptions';
import { dropProperties, protectedTangents } from './detailProtect';
import { refineLadder } from './detailRefine';

/** Repeticiones de la guarda (protecciones) antes de rendirse con `DETAIL_OVERSHOOT`. */
export const DETAIL_PROTECT_ROUNDS = 2;

/**
 * Tolerancia (mm) con que Manifold decide qué triángulos vecinos son coplanares. `smoothOut` interpola como un solo
 * cuadrilátero los dos triángulos de una cara coplanar; si no los ve coplanares, los curva por separado y la esfera
 * 24×12 queda a 0,088 mm del radio en vez de 0,037. Con la tolerancia que Manifold deduce de la caja envolvente
 * (2,4e-6 mm en la esfera) eso depende del ruido de redondeo float32 de las posiciones, que crece con la distancia al
 * origen: medido el 6-dic-2026, la misma esfera fallaba en x = 60, o tras haber estado en x = 200, o como segundo cuerpo
 * de una malla. Con 3e-5 ya no falla en ningún caso medido; 1e-4 deja margen y es el mismo límite con que se exige que
 * los vértices originales no se muevan (Manifold puede colapsar aristas más cortas que esto).
 */
export const DETAIL_COPLANAR_TOLERANCE_MM = 1e-4;

type Vec3 = [number, number, number];
type Own = <T extends Manifold>(m: T) => T;
type TrackedMesh = Mesh & { faceID: Uint32Array };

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

/**
 * Sólido con el `faceID` explícito: el que Manifold calcula (caras coplanares) se recalcula en cada operación, pero uno
 * dado se conserva al suavizar y subdividir, así cada triángulo nuevo sabe de qué cara original salió. Con los mismos
 * valores las tangentes no cambian (numerar por triángulo sí las cambia). `raw` fija la numeración de triángulos de la
 * guarda.
 */
function trackedSolid(wasm: ManifoldToplevel, solid: Manifold, own: Own): { base: Manifold; raw: TrackedMesh } {
  const fields = (m: Manifold) => {
    const src = m.getMesh();
    return {
      numProp: src.numProp,
      vertProperties: src.vertProperties,
      triVerts: src.triVerts,
      runIndex: src.runIndex,
      runOriginalID: src.runOriginalID,
      tolerance: DETAIL_COPLANAR_TOLERANCE_MM,
    };
  };
  // Primero sin `faceID`, para que Manifold agrupe las caras coplanares con la tolerancia fija; luego con ese `faceID`.
  const grouped = own(new wasm.Manifold(new wasm.Mesh(fields(solid))));
  const raw = new wasm.Mesh({ ...fields(grouped), faceID: grouped.getMesh().faceID });
  return { base: own(new wasm.Manifold(raw)), raw };
}

/** Lo que cada ronda necesita: la base, la guarda y las caras protegidas hasta ahora. */
interface RoundContext {
  wasm: ManifoldToplevel;
  base: Manifold;
  opts: ResolvedDetailOptions;
  options: DetailOptions;
  groups: FaceGroups;
  bvh: ReturnType<typeof originalBvh>;
  protectedGroups: Uint8Array;
  own: Own;
}

/** Resultado de una ronda: el sólido refinado (o `null`) y lo que midió la guarda. */
interface Round {
  refined: Manifold | null;
  toleranceMm: number | null;
  budgetReached: boolean;
  maxDeviationMm: number;
  offending: Uint8Array | null;
  offendingCount: number;
}

/** Una ronda: tangentes, escalera y medición. Todo lo que crea queda registrado en `own`. */
function runRound(round: number, ctx: RoundContext): Round {
  const { base, opts, options, own } = ctx;
  // La primera ronda usa `smoothOut`; al proteger, normales por vértice con las de cara en las regiones protegidas.
  const smoothed = round === 0
    ? own(base.smoothOut(opts.sharpAngleDeg, 0))
    : protectedTangents(ctx.wasm, base, opts.sharpAngleDeg, ctx.groups, ctx.protectedGroups, own);
  const ladder = refineLadder(smoothed, base.numTri(), { ...opts, signal: options.signal, onProgress: options.onProgress });
  if (!ladder.refined) return { refined: null, toleranceMm: null, budgetReached: ladder.budgetReached, maxDeviationMm: 0, offending: null, offendingCount: 0 };
  const refined = round === 0 ? own(ladder.refined) : dropProperties(own(ladder.refined), own);
  options.onProgress?.('detail:guard');
  throwIfDetailAborted(options.signal);
  const out = refined.getMesh();
  const measure = measureAgainstOriginal(out as unknown as RawMesh, out.faceID, ctx.groups, ctx.bvh, opts.maxDeviationMm);
  return {
    refined,
    toleranceMm: ladder.toleranceMm,
    budgetReached: ladder.budgetReached,
    maxDeviationMm: measure.maxDeviationMm,
    offending: measure.offendingCount > 0 ? measure.offending : null,
    offendingCount: measure.offendingCount,
  };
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
    const trianglesBefore = mesh.indices.length / 3;
    const info = buildEdgeInfo(raw);
    const angle = sharpByAngle(info, opts.sharpAngleDeg);
    // Flecha admitida: la que explica el facetado entre aristas vivas, más la tolerancia pedida.
    const groups = buildFaceGroups(raw, raw.faceID, info, sagAllowance(info, angle.halfedges).map((s) => s + opts.toleranceMm));
    const protectedGroups = new Uint8Array(groups.count);
    const protectedTriangles = () => {
      const triangles = new Uint8Array(info.triCount);
      for (let t = 0; t < info.triCount; t++) triangles[t] = protectedGroups[groups.ofTriangle[t]];
      return triangles;
    };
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
    // Cuenta lo protegido; `announce` en falso cuando no se aplica nada por inflado (ninguna región quedó protegida).
    const fillProtection = (announce: boolean) => {
      const triangles = protectedTriangles();
      report.protectedTriangles = triangles.reduce((s, v) => s + v, 0);
      report.protectedRegions = countRegions(info, triangles);
      report.regionProtectedEdges = sharpenTriangles(info, angle.halfedges.slice(), triangles);
      if (announce && report.protectedRegions > 0) {
        warnings.push(detailWarning('DETAIL_REGION_PROTECTED', { regions: report.protectedRegions, triangles: report.protectedTriangles }));
      }
    };
    const unchanged = (announce = true): DetailResult => {
      fillProtection(announce);
      return { mesh: copyMesh(mesh), report };
    };

    if (trianglesBefore > opts.maxTriangles) {
      warnings.push(detailWarning('DETAIL_BUDGET_REACHED', { achievedToleranceMm: 0, maxTriangles: opts.maxTriangles, triangles: trianglesBefore }));
      return unchanged();
    }

    const ctx: RoundContext = { wasm, base, opts, options, groups, bvh: originalBvh(raw), protectedGroups, own };
    const track = (rd: Round) => {
      if (rd.refined) report.guardRounds.push({ offendingFaces: rd.offendingCount, maxDeviationMm: rd.maxDeviationMm });
      return rd;
    };
    let round = track(runRound(0, ctx));
    for (let r = 1; round.refined && round.offending; r++) {
      if (r > DETAIL_PROTECT_ROUNDS) {
        warnings.push(detailWarning('DETAIL_OVERSHOOT', { deviationMm: round.maxDeviationMm, rounds: DETAIL_PROTECT_ROUNDS }));
        return unchanged(false);
      }
      progress?.(`detail:protect:${r}`);
      // Se protege la cara inflada y un anillo de caras vecinas: el inflado de una región empuja a sus vecinas (en la
      // caja con chaflán, el chaflán a las esquinas). Medido en un modelo real simplificado a 5 mil triángulos: con el
      // anillo las caras que siguen infladas bajan 663 → 671 → 78; sin él, 663 → 1146 → 390.
      const grown = withNeighborFaces(info, groups, round.offending);
      for (let g = 0; g < groups.count; g++) if (grown[g]) protectedGroups[g] = 1;
      round = track(runRound(r, ctx));
    }

    if (round.budgetReached) {
      warnings.push(detailWarning('DETAIL_BUDGET_REACHED', { achievedToleranceMm: round.toleranceMm ?? 0, maxTriangles: opts.maxTriangles }));
    }
    const refined = round.refined;
    if (!refined || refined.numTri() === base.numTri()) {
      warnings.push(detailWarning('DETAIL_NO_CHANGE', { triangles: trianglesBefore }));
      return unchanged();
    }

    progress?.('detail:verify');
    throwIfDetailAborted(options.signal);
    const topoBefore = genusAndBodies(base), topoAfter = genusAndBodies(refined);
    if (refined.status() !== 'NoError' || topoBefore.genus !== topoAfter.genus || topoBefore.bodies !== topoAfter.bodies) {
      warnings.push(detailWarning('DETAIL_TOPOLOGY_CHANGED', {
        bodiesBefore: topoBefore.bodies,
        bodiesAfter: topoAfter.bodies,
        holesBefore: topoBefore.genus,
        holesAfter: topoAfter.genus,
      }));
      return unchanged(false);
    }

    const out = manifoldToMeshData(refined, registry?.idToColor, Boolean(registry));
    const volumeAfter = refined.volume();
    const sizeAfter = sizeOf(refined);
    const pct = volumeBefore !== 0 ? (100 * (volumeAfter - volumeBefore)) / Math.abs(volumeBefore) : 0;
    if (Math.abs(pct) > OPERATION_DEFAULTS.detail.volumeWarnPct) warnings.push(detailWarning('DETAIL_VOLUME_CHANGED', { pct }));
    Object.assign(report, {
      applied: true,
      trianglesAfter: out.indices.length / 3,
      toleranceAchievedMm: round.toleranceMm,
      maxDeviationMm: round.maxDeviationMm,
      volumeAfterMm3: volumeAfter,
      volumeChangePct: pct,
      sizeAfterMm: sizeAfter,
      sizeChangeMm: [0, 1, 2].map((k) => sizeAfter[k] - sizeBefore[k]) as Vec3,
    });
    fillProtection(true);
    return { mesh: out, report };
  } finally {
    for (const h of handles) h.delete();
  }
}
