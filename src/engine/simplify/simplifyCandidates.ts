/**
 * @file src/engine/simplify/simplifyCandidates.ts
 * @description Candidatos de Simplificar con meshoptimizer: cada intento (por cantidad de triángulos o por un nivel
 * de la escala fija de error) corre meshoptimizer, limpia y verifica con Manifold (`solidFromMeshopt`) y guarda solo
 * sus índices y medidas (triángulos, volumen, género y cuerpos; la desviación muestreada se mide cuando hace falta).
 * El sólido vive lo que dura la medición (su malla y BVH se arman una vez, `BuiltSolid`): no queda memoria WASM viva
 * entre intentos, salvo dentro de `holdSolids` (la sonda del piso), y el elegido se rehace al final (meshoptimizer es
 * determinista). Un intento que la limpieza rechaza vale null.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { MeshBVH } from 'three-mesh-bvh';
import type { MeshData } from '../../types/kura';
import { runMeshopt, solidFromMeshopt, type MeshoptInput } from './meshoptDecimate';
import { Vector3 } from 'three';
import { maxDistanceTo } from './simplifyDeviation';
import { BuiltSolid, BuiltSolidHold } from './simplifyBuiltSolid';
import { genusAndBodies } from './simplifyGenus';
import { denseDeviation, denseExceeds } from './simplifyDenseDeviation';
import { SIMPLIFY_WARN_LIMITS, type SimplifyRunOptions } from './simplifyTypes';

/** Lanza `AbortError` si la señal ya se abortó. */
export function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException('Simplify cancelled', 'AbortError');
}

/** Intervalo mínimo entre dos avisos de progreso del mismo tipo (ms). */
export const SIMPLIFY_PROGRESS_MIN_MS = 100;

/**
 * Limita el progreso: pasa siempre el primero de cada tipo (`simplify:<i>/<n>`, `simplify:safe:…`, `simplify:verify`)
 * y, dentro de un tipo, a lo más uno cada `SIMPLIFY_PROGRESS_MIN_MS`. meshoptimizer hace un intento en ~3 ms en mallas
 * chicas: sin esto la app recibía ráfagas de ~45 cambios de `busyProgress` seguidos (QA, «Maximum update depth
 * exceeded» en el panel).
 */
export function throttleProgress(onProgress: ((phase: string) => void) | undefined, now: () => number): ((phase: string) => void) | undefined {
  if (!onProgress) return undefined;
  let lastKind = '';
  let lastAt = -Infinity;
  return (phase) => {
    const kind = phase.replace(/[\d/]+$/, '');
    const t = now();
    if (kind === lastKind && t - lastAt < SIMPLIFY_PROGRESS_MIN_MS) return;
    lastKind = kind;
    lastAt = t;
    onProgress(phase);
  };
}

/**
 * Escala fija de error de meshoptimizer en mm de mundo: 0,001 mm · 2^(k/4), k = 0…67 (hasta ~110 mm). Fija y sin
 * depender de la malla, para que «Por tolerancia» y la versión segura elijan en los mismos niveles (la segura se
 * reproduce con «Por tolerancia»). Razón 2^(1/4) ≈ 1,19 entre niveles: la desviación medida queda a menos de un
 * 19 % de la tolerancia pedida cuando el error es lo que limita.
 */
export const SIMPLIFY_ERROR_GRID = { minMm: 0.001, stepsPerOctave: 4, levels: 68 } as const;

/** Error en mm de mundo del nivel `k` de la escala. */
export function errorLevelMm(k: number): number {
  return SIMPLIFY_ERROR_GRID.minMm * 2 ** (k / SIMPLIFY_ERROR_GRID.stepsPerOctave);
}

/** Nivel de la escala más cercano a `mm` (acotado a la escala). */
export function nearestErrorLevel(mm: number): number {
  const k = Math.round(SIMPLIFY_ERROR_GRID.stepsPerOctave * Math.log2(Math.max(mm, 1e-12) / SIMPLIFY_ERROR_GRID.minMm));
  return Math.min(SIMPLIFY_ERROR_GRID.levels - 1, Math.max(0, k));
}

/**
 * Reintento con vértices fijos de «Por tolerancia». Medido el 28-nov-2026: en la ocarina real, meshoptimizer quita
 * desde el error 0 un vértice que mueve la superficie 0,054 mm (piso de desviación: ninguna tolerancia de 0,05 mm
 * reducía nada); fijar los 5 vértices de la original que quedan lejos y repetir baja a 0,046 mm con 8 triángulos
 * más. Solo se reintenta si los lejanos son pocos (`maxFarMin` o `maxFarRel` de los vértices): si son muchos, el
 * nivel es demasiado agresivo y fijar no sirve. Lejos = más de `farRel` de la tolerancia.
 */
export const SIMPLIFY_LOCK_RETRY = { retries: 1, maxFarMin: 32, maxFarRel: 0.0005, farRel: 0.9, closeMissRel: 2, maxPerSearch: 4 } as const;

/** Reintento con vértices fijos en `CandidatePool.byLevel`: el de la búsqueda (con cupo), ninguno o el de la sonda del piso. */
export type LockRetryMode = 'search' | 'none' | 'probe';

/** Un intento válido: índices de meshoptimizer y medidas del sólido limpio (volumen en unidades locales). */
export interface Candidate {
  indices: Uint32Array;
  /** `result_error` de meshoptimizer en mm de mundo (subestima la desviación medida 2–4×). */
  resultErrorMm: number;
  triangles: number;
  volume: number;
  genus: number;
  bodies: number;
  /** Desviación muestreada contra la original en mm de mundo (se mide la primera vez que se pide). */
  deviationMm?: number;
  /**
   * Corte con que se midió (mm de mundo; 0 o ausente = exacta): la desviación es exacta si pasa del corte; si no, solo
   * se sabe que no pasa. `deviation()` la rehace exacta.
   */
  deviationCutMm?: number;
  /** Desviación densa en mm de mundo (`CandidatePool.dense`): la que se informa del elegido. */
  denseMm?: number;
  denseSamples?: number;
  /** Cotas de la densa por chequeos con umbral (mm de mundo): la menor que pasó y la mayor que se pasó. */
  densePassMm?: number;
  denseFailMm?: number;
  deviationSamples?: number;
}

export interface PoolContext {
  wasm: ManifoldToplevel;
  input: MeshoptInput;
  /** Malla soldada de la original (para la desviación) y su BVH (perezoso, se reutiliza). */
  originalMesh: MeshData;
  originalBvh: () => MeshBVH;
  /** Mayor escala absoluta: error local = mm / maxScale; desviación de mundo = local · maxScale. */
  maxScale: number;
  opts: SimplifyRunOptions;
  /** Tope de intentos para el progreso `simplify:<i>/<máx>`. */
  progressMax: number;
  /** Reloj (pruebas); por defecto `performance.now`. */
  now?: () => number;
  /** Presupuesto de la búsqueda (por defecto `SIMPLIFY_SEARCH_BUDGET`). */
  budget?: { mainAttempts: number; safeAttempts: number; safetyMs: number };
}

/**
 * Presupuesto DETERMINISTA de la búsqueda, por cantidad de intentos de meshoptimizer: 40 para la búsqueda principal
 * (galope + bisección sobre los 68 niveles, reintentos con vértices fijos y el respaldo al nivel más fino; «Por
 * cantidad» usa hasta `targetMaxIterations` + `genusExtraIterations`) y 24 para la versión segura (bisección de
 * `safeSearchSteps` + la búsqueda «Por tolerancia» que la reproduce). Antes era por tiempo (55 + 15 s) y el navegador,
 * más lento, entregaba menos que Node o nada (QA 29-nov-2026). El mismo pedido da el mismo resultado en todos lados.
 * `safetyMs` (15 min) es solo un tope de seguridad (el busto de 2,4 M triángulos a 500 mil tarda 5 min en Node con
 * su versión segura; el navegador es más lento): si se pasa, no hay intentos nuevos y el aviso `search_budget`
 * lo dice. La medición densa exacta del elegido va aparte.
 */
export const SIMPLIFY_SEARCH_BUDGET = { mainAttempts: 40, safeAttempts: 24, safetyMs: 900_000 } as const;

/** Intentos cacheados de meshoptimizer sobre una misma original. */
export class CandidatePool {
  private readonly byCountCache = new Map<number, Candidate | null>();
  private readonly levelBase = new Map<number, Candidate | null>();
  private readonly levelLocked = new Map<string, Candidate | null>();
  /** Llamadas a meshoptimizer hechas (las cacheadas no cuentan); `safeEvaluations`, las de la versión segura. */
  evaluations = 0;
  safeEvaluations = 0;
  /** Fase de progreso: `attempt` (`simplify:i/n`) o `safe` (`simplify:safe:i/n`). */
  phase: 'attempt' | 'safe' = 'attempt';
  private safeSteps = 0;
  /** Tope mostrado del progreso de la segura: sus intentos del presupuesto. */
  private get safeMax(): number { return (this.ctx.budget ?? SIMPLIFY_SEARCH_BUDGET).safeAttempts; }

  /** true si se agotó el presupuesto (hubo intentos que no se hicieron). */
  exhausted = false;
  private readonly t0: number;
  private readonly now: () => number;
  /** Mientras es true no rige el presupuesto (verificación final, acotada por sí misma). */
  private unbounded = false;
  /** El último `evaluate` se saltó por presupuesto (no se guarda en la caché). */
  private skipped = false;
  private lockRetries = 0;
  /** Reintentos que hizo la sonda del piso y que todavía no gastaron el cupo de la búsqueda. */
  private readonly probeRetries = new Set<string>();
  /** Sólidos (con malla y BVH) que se mantienen vivos durante `holdSolids`. */
  private readonly held = new BuiltSolidHold<Candidate>();

  constructor(private readonly ctx: PoolContext) {
    this.now = ctx.now ?? (() => performance.now());
    this.t0 = this.now();
  }

  /** true si ya pasó el tiempo del presupuesto (para cortar reintentos que no son imprescindibles). */
  overTime(): boolean {
    const budget = this.ctx.budget ?? SIMPLIFY_SEARCH_BUDGET;
    return this.now() - this.t0 > budget.safetyMs;
  }

  /** true si la fase actual (principal o segura) ya usó sus intentos, o se pasó el tope de seguridad. */
  private outOfAttempts(): boolean {
    const budget = this.ctx.budget ?? SIMPLIFY_SEARCH_BUDGET;
    const used = this.phase === 'safe' ? this.safeEvaluations : this.evaluations - this.safeEvaluations;
    return used >= (this.phase === 'safe' ? budget.safeAttempts : budget.mainAttempts) || this.overTime();
  }

  /**
   * ¿La desviación densa de `c` pasa de `limitMm`? Usa la exacta o las cotas ya conocidas; si no alcanzan, la decide con
   * `denseExceeds` (corte en el límite: barata) y guarda la cota.
   */
  exceeds(c: Candidate, limitMm: number): boolean {
    if (!Number.isFinite(limitMm)) return false;
    if (c.denseMm !== undefined) return c.denseMm > limitMm;
    if (c.densePassMm !== undefined && c.densePassMm <= limitMm) return false;
    if (c.denseFailMm !== undefined && c.denseFailMm >= limitMm) return true;
    this.withBuilt(c, (b) => this.checkDense(c, b, limitMm));
    return c.denseFailMm !== undefined && c.denseFailMm >= limitMm;
  }

  /**
   * Corre `run` manteniendo vivos los sólidos que se arman en ese tramo, con su malla y BVH: un mismo candidato no se
   * reconstruye para el reintento con vértices fijos ni para su densa exacta (sonda del piso). Se liberan al salir.
   */
  holdSolids<T>(run: () => T): T {
    return this.held.hold(run);
  }

  /** Usa el sólido de `c` (retenido o reconstruido) y lo libera al terminar, salvo que haya un tramo `holdSolids`. */
  private withBuilt<T>(c: Candidate, use: (b: BuiltSolid) => T): T {
    const kept = this.held.get(c);
    if (kept) return use(kept);
    const b = new BuiltSolid(this.build(c));
    try {
      return use(b);
    } finally {
      if (!this.held.keep(c, b)) b.delete();
    }
  }

  private checkDense(c: Candidate, b: BuiltSolid, limitMm: number): void {
    if (denseExceeds(this.ctx.originalMesh, this.ctx.originalBvh(), b.mesh, b.bvh, limitMm / this.ctx.maxScale)) {
      c.denseFailMm = Math.max(c.denseFailMm ?? -Infinity, limitMm);
    } else {
      c.densePassMm = Math.min(c.densePassMm ?? Infinity, limitMm);
    }
  }

  /** Corre `run` sin el tope de presupuesto (la verificación del elegido no puede quedar a medias). */
  withoutBudget<T>(run: () => T): T {
    const prev = this.unbounded;
    this.unbounded = true;
    try {
      return run();
    } finally {
      this.unbounded = prev;
    }
  }

  /** Desviación densa (`denseDeviation`) del candidato en mm de mundo: la que se informa y la que decide. */
  dense(c: Candidate): number {
    if (c.denseMm === undefined) {
      const d = this.withBuilt(c, (b) => denseDeviation(this.ctx.originalMesh, this.ctx.originalBvh(), b.mesh, b.bvh));
      c.denseMm = d.maxMm * this.ctx.maxScale;
      c.denseSamples = d.samples;
    }
    return c.denseMm;
  }

  /** Intento por cantidad de triángulos (sin límite de error). */
  byCount(count: number, withDeviation = false): Candidate | null {
    const c = Math.max(4, Math.round(count));
    if (this.byCountCache.has(c)) return this.byCountCache.get(c)!;
    const out = this.evaluate(c, Infinity, withDeviation);
    if (!this.skipped) this.byCountCache.set(c, out);
    return out;
  }

  /**
   * Intento por nivel `k` de la escala de error (sin meta de cantidad), con la desviación medida. El intento base de
   * cada nivel se comparte entre tolerancias (búsqueda principal y versión segura). Si pasa de `toleranceMm` por unos
   * pocos vértices, se fijan y se repite una vez (`SIMPLIFY_LOCK_RETRY`). Determinista en (k, tolerancia).
   * `retry`: `search` (el reintento gasta el cupo `maxPerSearch`), `none` (solo el base, sin reintento) o `probe`
   * (sonda del piso de «Por tolerancia»: el reintento no gasta el cupo, así no cambia lo que la búsqueda entrega).
   */
  byLevel(k: number, toleranceMm: number, retry: LockRetryMode = 'search'): Candidate | null {
    let base = this.levelBase.get(k);
    if (base === undefined) {
      base = this.evaluate(0, errorLevelMm(k) / this.ctx.maxScale, true, null, toleranceMm / this.ctx.maxScale);
      if (this.skipped) return null;
      this.levelBase.set(k, base);
    }
    if (!base || retry === 'none' || !this.exceeds(base, toleranceMm)) return base;
    // Fijar vértices solo sirve si se pasó por poco (piso local); a lo más `maxPerSearch` reintentos por búsqueda.
    if (!(base.deviationMm! <= SIMPLIFY_LOCK_RETRY.closeMissRel * toleranceMm)) return base;
    if (retry === 'search' && this.lockRetries >= SIMPLIFY_LOCK_RETRY.maxPerSearch) return base;
    const key = `${k}|${toleranceMm}`;
    const cached = this.levelLocked.get(key);
    // Un reintento que hizo la sonda del piso (sin cupo) cuenta igual cuando la búsqueda lo usa: el cupo queda como si
    // la búsqueda lo hubiera hecho, y así lo que entrega no cambia.
    const uncounted = retry === 'search' && this.probeRetries.delete(key);
    if (cached !== undefined && !uncounted) return cached;
    if (retry === 'search') this.lockRetries++;
    if (cached !== undefined) return cached;
    const retried = this.lockedRetry(base, k, toleranceMm);
    if (!this.skipped) {
      this.levelLocked.set(key, retried);
      if (retry === 'probe') this.probeRetries.add(key);
    }
    return retried;
  }

  /**
   * ¿La desviación de `c` queda en o bajo `toleranceMm`? Usa la medición con corte cuando alcanza para decidir y solo
   * si no la rehace exacta.
   */
  within(c: Candidate, toleranceMm: number): boolean {
    const cut = c.deviationCutMm ?? 0;
    if (c.deviationMm !== undefined && (cut === 0 || c.deviationMm > cut)) return c.deviationMm <= toleranceMm;
    if (c.deviationMm !== undefined && toleranceMm >= cut) return true;
    return this.deviation(c) <= toleranceMm;
  }

  /** Fija los vértices de la original que quedan lejos de `base` y repite el nivel; `base` si no hay qué fijar. */
  private lockedRetry(base: Candidate, k: number, toleranceMm: number): Candidate {
    const far: number[] = [];
    this.withBuilt(base, (b) => collectFar(this.ctx.originalMesh, b.bvh, (SIMPLIFY_LOCK_RETRY.farRel * toleranceMm) / this.ctx.maxScale, far));
    if (far.length === 0) return base;
    const lock = new Uint8Array(this.ctx.input.canon.length);
    const fixed = new Uint8Array(this.ctx.input.canonPositions.length / 3);
    for (const v of far) fixed[v] = 1;
    const canon = this.ctx.input.canon;
    for (let i = 0; i < canon.length; i++) if (fixed[canon[i]]) lock[i] = 1;
    // Un reintento que la limpieza rechaza no empeora lo que ya había.
    return this.evaluate(0, errorLevelMm(k) / this.ctx.maxScale, true, lock, toleranceMm / this.ctx.maxScale) ?? base;
  }

  /** Todos los candidatos válidos ya medidos (por cantidad y por nivel), sin repetir. */
  cached(): Candidate[] {
    const all = new Set<Candidate>();
    for (const m of [this.byCountCache, this.levelBase, this.levelLocked] as Map<unknown, Candidate | null>[]) {
      for (const c of m.values()) if (c) all.add(c);
    }
    return [...all];
  }

  /** Desviación muestreada del candidato en mm de mundo (la mide una vez). */
  deviation(c: Candidate): number {
    if (c.deviationMm === undefined || (c.deviationCutMm ?? 0) > 0) this.withBuilt(c, (b) => this.measureDeviation(c, b));
    return c.deviationMm!;
  }

  /** Rehace el sólido de un candidato (lo libera quien llama). */
  build(c: Candidate): Manifold {
    const solid = solidFromMeshopt(this.ctx.wasm, this.ctx.input, c.indices);
    if (!solid) throw new Error('simplify: candidate no longer rebuilds');
    return solid;
  }

  /** Desviación muestreada en ambos sentidos (como `sampledDeviation`), con corte local `cutLocal` (0 = exacta). */
  private measureDeviation(c: Candidate, b: BuiltSolid, cutLocal = 0): void {
    const max = SIMPLIFY_WARN_LIMITS.maxDeviationSamples;
    const ab = maxDistanceTo(this.ctx.originalMesh, b.bvh, max, cutLocal);
    const ba = maxDistanceTo(b.mesh, this.ctx.originalBvh(), max, cutLocal);
    c.deviationMm = Math.max(ab.maxMm, ba.maxMm) * this.ctx.maxScale;
    c.deviationSamples = ab.samples + ba.samples;
    c.deviationCutMm = cutLocal * this.ctx.maxScale;
  }

  private evaluate(targetTriangles: number, errorLocal: number, withDeviation: boolean, lock: Uint8Array | null = null, cutLocal = 0): Candidate | null {
    const { opts } = this.ctx;
    throwIfAborted(opts.signal);
    this.skipped = !this.unbounded && this.outOfAttempts();
    if (this.skipped) {
      this.exhausted = true;
      return null;
    }
    this.evaluations++;
    if (this.phase === 'safe') this.safeEvaluations++;
    opts.onProgress?.(this.phase === 'safe'
      ? `simplify:safe:${Math.min(++this.safeSteps, this.safeMax)}/${this.safeMax}`
      : `simplify:${Math.min(this.evaluations, this.ctx.progressMax)}/${this.ctx.progressMax}`);
    const out = runMeshopt(this.ctx.input, targetTriangles, errorLocal, lock);
    const solid = solidFromMeshopt(this.ctx.wasm, this.ctx.input, out.indices);
    if (!solid) return null;
    // La malla y el BVH del resultado se arman una vez y sirven a la muestreada y al chequeo denso.
    const b = new BuiltSolid(solid);
    let c: Candidate | null = null;
    try {
      const { genus, bodies } = genusAndBodies(solid);
      c = {
        indices: out.indices, resultErrorMm: out.resultError * this.ctx.maxScale,
        triangles: solid.numTri(), volume: solid.volume(), genus, bodies,
      };
      if (withDeviation) this.measureDeviation(c, b, cutLocal);
      if (withDeviation && cutLocal > 0 && Number.isFinite(cutLocal)) this.checkDense(c, b, cutLocal * this.ctx.maxScale);
      return c;
    } finally {
      if (!(c && this.held.keep(c, b))) b.delete();
    }
  }
}

/** Vértices de `original` a más de `aboveLocal` del resultado (en `out`); vacío si son más de los que conviene fijar. */
function collectFar(original: MeshData, resultBvh: MeshBVH, aboveLocal: number, out: number[]): void {
  const P = original.positions;
  const n = P.length / 3;
  const cap = Math.max(SIMPLIFY_LOCK_RETRY.maxFarMin, Math.ceil(n * SIMPLIFY_LOCK_RETRY.maxFarRel));
  const p = new Vector3();
  const hit = { point: new Vector3(), distance: 0, faceIndex: 0 };
  // Recorre con paso coprimo con n para cubrir toda la pieza pronto y cortar si hay demasiados lejanos.
  let stride = Math.max(1, Math.floor(n * 0.618034)) | 1;
  while (gcd(stride, n) !== 1) stride += 2;
  for (let i = 0, v = 0; i < n; i++, v = (v + stride) % n) {
    p.set(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
    // `minThreshold`: corta en cuanto halla un punto más cerca que el umbral (no hace falta el más cercano).
    const h = resultBvh.closestPointToPoint(p, hit, aboveLocal);
    if (h && h.distance > aboveLocal) {
      out.push(v);
      if (out.length > cap) { out.length = 0; return; }
    }
  }
}

function gcd(a: number, b: number): number {
  while (b) [a, b] = [b, a % b];
  return a;
}
