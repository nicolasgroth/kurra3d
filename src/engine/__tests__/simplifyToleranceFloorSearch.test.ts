/**
 * @file src/engine/__tests__/simplifyToleranceFloorSearch.test.ts
 * @description Orden de la búsqueda «Por tolerancia» (`searchByTolerance`) con una fuente de candidatos simulada que
 * imita a `CandidatePool.byLevel` (intento base por nivel en caché y reintento con vértices fijos si se pasó por menos
 * de `closeMissRel`): si ni el nivel más fino cumple, termina con a lo más 3 intentos y 1 reintento fijo (solo en el
 * nivel 0) e informa el piso redondeado hacia arriba a 0,01 mm; los tres caminos del nivel de partida (fallo cercano,
 * fallo lejano con el siguiente que cumple, fallo lejano hasta el nivel 0) y el rincón que sigue la búsqueda de siempre;
 * si el nivel 0 no quita triángulos no hay piso; y donde hoy hay resultado entrega el mismo candidato con a lo más un
 * intento más que la búsqueda previa (`legacySearch`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { errorLevelMm, nearestErrorLevel, SIMPLIFY_ERROR_GRID } from '../simplify';
import { SIMPLIFY_LOCK_RETRY, type Candidate, type CandidatePool } from '../simplify/simplifyCandidates';
import { SIMPLIFY_DENSE } from '../simplify/simplifyDenseDeviation';
import { searchByTolerance } from '../simplify/simplifySearch';

type Retry = 'search' | 'none' | 'probe';

/**
 * Fuente simulada: el nivel k deja `trisOf(k)` triángulos y desvía `devOf(k)` (la rala y la densa iguales); el reintento
 * con vértices fijos desvía `lockedDevOf(k)`. Cuenta los intentos de meshoptimizer (`evaluations`) y anota cada uno.
 */
function simulatedPool(devOf: (k: number) => number, trisOf: (k: number) => number, lockedDevOf: (k: number) => number = devOf) {
  const log: { k: number; locked: boolean }[] = [];
  const base = new Map<number, Candidate>();
  const locked = new Map<string, Candidate>();
  let lockRetries = 0;
  const cand = (k: number, dev: number): Candidate => ({
    indices: new Uint32Array(), resultErrorMm: 0, triangles: trisOf(k), volume: 1, genus: 0, bodies: 1, deviationMm: dev, denseMm: dev,
  });
  const pool = {
    phase: 'attempt',
    evaluations: 0,
    exhausted: false,
    byLevel(k: number, tol: number, retry: Retry = 'search'): Candidate {
      let b = base.get(k);
      if (!b) {
        pool.evaluations++;
        log.push({ k, locked: false });
        b = cand(k, devOf(k));
        base.set(k, b);
      }
      if (b.denseMm! <= tol || retry === 'none') return b;
      if (!(b.deviationMm! <= SIMPLIFY_LOCK_RETRY.closeMissRel * tol)) return b;
      if (retry === 'search' && lockRetries >= SIMPLIFY_LOCK_RETRY.maxPerSearch) return b;
      const key = `${k}|${tol}`;
      if (locked.has(key)) return locked.get(key)!;
      if (retry === 'search') lockRetries++;
      pool.evaluations++;
      log.push({ k, locked: true });
      const c = cand(k, lockedDevOf(k));
      locked.set(key, c);
      return c;
    },
    exceeds: (c: Candidate, t: number) => c.denseMm! > t,
    dense: (c: Candidate) => c.denseMm!,
    cached: (): Candidate[] => [...base.values(), ...locked.values()],
    withoutBudget: <T,>(run: () => T) => run(),
    holdSolids: <T,>(run: () => T) => run(),
    overTime: () => false,
  };
  return { pool: pool as unknown as CandidatePool, log, raw: pool };
}

/** La búsqueda «Por tolerancia» previa a este lote (referencia de lo que hoy se entrega). */
function legacySearch(pool: CandidatePool, asked: number): { best: Candidate | null; level: number } {
  const K = SIMPLIFY_ERROR_GRID.levels - 1;
  let best: Candidate | null = null;
  let bestLevel = -1;
  const feasible = (k: number): boolean => {
    const c = pool.byLevel(k, asked);
    if (!c || pool.exceeds(c, asked)) return false;
    if (!best || c.triangles < best.triangles || (c.triangles === best.triangles && k < bestLevel)) { best = c; bestLevel = k; }
    return true;
  };
  const k0 = nearestErrorLevel(asked * SIMPLIFY_DENSE.startRel);
  let lo: number, hi: number;
  if (feasible(k0)) {
    lo = k0; hi = K + 1;
    for (let step = 1; lo < K; step *= 2) {
      const next = Math.min(K, lo + step);
      if (feasible(next)) lo = next;
      else { hi = next; break; }
    }
  } else {
    hi = k0; lo = -1;
    for (let step = 1; hi > 0; step *= 2) {
      const next = Math.max(0, hi - step);
      if (feasible(next)) { lo = next; break; }
      hi = next;
    }
  }
  while (hi - lo > 1 && lo >= 0) {
    const mid = (lo + hi) >> 1;
    if (feasible(mid)) lo = mid;
    else hi = mid;
  }
  return { best, level: bestLevel };
}

const BEFORE = 2000;

describe('«Por tolerancia»: piso temprano cuando ni el nivel más fino cumple', () => {
  it('a lo más 3 intentos y 1 reintento fijo (solo en el nivel 0), sin resultado y con el piso informado', () => {
    // Todos los niveles se pasan de 0,08 mm por menos del doble (reintento permitido) y fijar vértices no ayuda.
    const { pool, log } = simulatedPool((k) => 0.12 + 0.002 * k, (k) => 1000 - k);
    const found = searchByTolerance(pool, 0.08, { trianglesBefore: BEFORE });
    expect(found.best).toBeNull();
    expect(found.level).toBe(-1);
    expect(log.length).toBeLessThanOrEqual(3);
    const fixed = log.filter((e) => e.locked);
    expect(fixed.length).toBeLessThanOrEqual(1);
    expect(fixed.every((e) => e.k === 0)).toBe(true);
    // El piso es la desviación densa del intento BASE del nivel 0, hacia arriba a 0,01 mm (0,12 exacto no sube).
    expect(found.floorMm).toBe(0.12);
  });

  it('el piso se redondea hacia arriba a 0,01 mm', () => {
    const { pool } = simulatedPool((k) => 0.1234 + 0.01 * k, (k) => 1000 - k);
    expect(searchByTolerance(pool, 0.05, { trianglesBefore: BEFORE }).floorMm).toBe(0.13);
  });

  it('fallo lejano (2× o más), el nivel siguiente también y el nivel 0 lejos: piso en 3 intentos sin vértices fijos', () => {
    const { pool, log } = simulatedPool((k) => 0.3 + 0.01 * k, (k) => 1000 - k);
    const found = searchByTolerance(pool, 0.05, { trianglesBefore: BEFORE });
    expect(found.best).toBeNull();
    const k0 = nearestErrorLevel(0.05 * SIMPLIFY_DENSE.startRel);
    expect(log).toEqual([{ k: k0, locked: false }, { k: k0 - 1, locked: false }, { k: 0, locked: false }]);
    expect(found.floorMm).toBe(0.3);
  });

  it('fallo lejano y el nivel siguiente cumple: los mismos intentos y el mismo candidato que la búsqueda previa (0,3 mm)', () => {
    // pelusa a 0,3 mm: el base de k0 se pasa por 5× y k0 − 1 ya cumple; antes 2 intentos, después 2.
    const k0 = nearestErrorLevel(0.3 * SIMPLIFY_DENSE.startRel);
    const dev = (k: number) => (k >= k0 ? 1.7 : 0.25);
    const now = simulatedPool(dev, (k) => 1000 - 5 * k);
    const old = simulatedPool(dev, (k) => 1000 - 5 * k);
    const found = searchByTolerance(now.pool, 0.3, { trianglesBefore: BEFORE });
    const legacy = legacySearch(old.pool, 0.3);
    expect(found.best?.triangles).toBe(legacy.best?.triangles);
    expect(now.log).toEqual(old.log);
    expect(now.log).toHaveLength(2);
  });

  it('rincón: fallo lejano, el siguiente falla y el nivel 0 por poco: sigue la búsqueda de siempre y el piso sale al final', () => {
    // Único caso en que el piso puede costar más de 3 intentos: el nivel 0 es elegible para el reintento de siempre.
    const dev = (k: number) => (k === 0 ? 0.08 : 0.3 + 0.01 * k);
    const now = simulatedPool(dev, (k) => 1000 - k);
    const old = simulatedPool(dev, (k) => 1000 - k);
    const found = searchByTolerance(now.pool, 0.05, { trianglesBefore: BEFORE });
    legacySearch(old.pool, 0.05);
    expect(found.best).toBeNull();
    expect(found.floorMm).toBe(0.08);
    expect(now.log.length).toBeGreaterThan(3);
    expect(now.raw.evaluations).toBeLessThanOrEqual(old.raw.evaluations + 1);
  });

  it('sin la opción del piso (la versión segura) busca exactamente como antes', () => {
    const dev = (k: number) => 0.12 + 0.002 * k;
    const now = simulatedPool(dev, (k) => 1000 - k);
    const old = simulatedPool(dev, (k) => 1000 - k);
    expect(searchByTolerance(now.pool, 0.07).floorMm).toBeUndefined();
    legacySearch(old.pool, 0.07);
    expect(now.log).toEqual(old.log);
  });

  it('si el nivel 0 no quita triángulos no hay piso (queda como hoy)', () => {
    const { pool } = simulatedPool((k) => 0.12 + 0.002 * k, (k) => (k === 0 ? BEFORE : 1000 - k));
    const found = searchByTolerance(pool, 0.07, { trianglesBefore: BEFORE });
    expect(found.best).toBeNull();
    expect(found.floorMm).toBeUndefined();
  });

  it('si el reintento fijo del nivel 0 cumple, no hay piso y se sigue la búsqueda de hoy', () => {
    // Nivel 0 base 0,08 > 0,07, fijo 0,05 ≤ 0,07: la búsqueda sigue y entrega lo mismo que la previa.
    const dev = (k: number) => 0.08 + 0.002 * k;
    const fixedDev = (k: number) => dev(k) - 0.03;
    const now = simulatedPool(dev, (k) => 1000 - k, fixedDev);
    const before = simulatedPool(dev, (k) => 1000 - k, fixedDev);
    const found = searchByTolerance(now.pool, 0.07, { trianglesBefore: BEFORE });
    const legacy = legacySearch(before.pool, 0.07);
    expect(found.floorMm).toBeUndefined();
    expect(legacy.best).not.toBeNull();
    expect(found.best?.triangles).toBe(legacy.best?.triangles);
    expect(found.level).toBe(legacy.level);
  });
});

describe('«Por tolerancia»: lo que hoy se entrega no cambia', () => {
  /** Modelos de desviación por nivel: lineal en el error (como meshoptimizer medido) y con reintentos que ayudan. */
  const models: { name: string; dev: (k: number) => number; fixed?: (k: number) => number; tris: (k: number) => number }[] = [
    { name: '3× el error', dev: (k) => errorLevelMm(k) * 3, tris: (k) => 1000 - 10 * k },
    { name: '12× el error (el inicial se pasa)', dev: (k) => errorLevelMm(k) * 12, tris: (k) => 1000 - 10 * k },
    { name: '12× con reintento que ayuda', dev: (k) => errorLevelMm(k) * 12, fixed: (k) => errorLevelMm(k) * 10, tris: (k) => 1000 - 10 * k },
    { name: 'piso local de 0,03 mm', dev: (k) => 0.03 + errorLevelMm(k) * 6, fixed: (k) => 0.02 + errorLevelMm(k) * 6, tris: (k) => 1000 - 7 * k },
  ];
  for (const m of models) {
    it(`mismo candidato y a lo más un intento más: ${m.name}`, () => {
      for (const asked of [0.01, 0.02, 0.05, 0.1, 0.2, 0.3, 0.5, 1, 2]) {
        const now = simulatedPool(m.dev, m.tris, m.fixed);
        const old = simulatedPool(m.dev, m.tris, m.fixed);
        const found = searchByTolerance(now.pool, asked, { trianglesBefore: BEFORE });
        const legacy = legacySearch(old.pool, asked);
        expect(found.best?.triangles, `${m.name} a ${asked} mm`).toBe(legacy.best?.triangles);
        expect(found.best?.denseMm).toBe(legacy.best?.denseMm);
        expect(now.raw.evaluations).toBeLessThanOrEqual(old.raw.evaluations + 1);
        if (legacy.best) expect(found.floorMm).toBeUndefined();
      }
    });
  }
});
