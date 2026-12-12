/**
 * @file src/components/viewport/simplifyEstimate.ts
 * @description Tiempo estimado de Simplificar para la barra de progreso: una regla simple (triángulos y modo, sin IA) da
 * el total al partir y, al terminar el primer intento, se corrige con la velocidad real medida en ese equipo. Funciones
 * puras: el reloj entra por parámetro. Reemplaza el aviso fijo «puede tardar varios minutos».
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

export type SimplifyEstimateMode = 'lossless' | 'tolerance' | 'target';

/** La estimación solo se muestra si pasa de esto (ms): bajo 5 s no vale la pena avisar. */
export const SIMPLIFY_ESTIMATE_MIN_MS = 5000;

/**
 * Regla de partida: segundos por millón de triángulos de cada modo (el total crece casi lineal con los triángulos) y
 * `firstShare`, la parte del total que se espera haber gastado cuando termina el primer intento.
 *
 * Calibración (modelo pelusa, 1 770 822 triángulos ya reparado, Node, 12-dic-2026, antes del corte temprano del piso):
 * - «Sin pérdida» 10,8 s (6,1 s/Mtri), sin intentos.
 * - «Por cantidad» 10 % 21,2 s (12 s/Mtri).
 * - «Por tolerancia» 0,3 mm 36,7 s con 2 intentos (el primero listo a los 8,7 s: 4,9 s/Mtri por intento) y 0,2 mm 121,9 s
 *   con 8 intentos (4 con vértices fijos). El número de intentos depende de la malla y de la tolerancia, así que la cifra
 *   de partida es una media geométrica de las dos; la corrección tras el primer intento hace el resto.
 * Las constantes se ajustaron después con medidas en el navegador (ver el informe del lote en `docs/EVALUACIONES.md`).
 */
export const SIMPLIFY_ESTIMATE_RULE: Record<SimplifyEstimateMode, { secondsPerMtri: number; firstShare: number }> = {
  lossless: { secondsPerMtri: 6.1, firstShare: 1 },
  target: { secondsPerMtri: 12, firstShare: 0.3 },
  tolerance: { secondsPerMtri: 20, firstShare: 0.25 },
};

/** Tope de la corrección por velocidad medida: una medida rara no dispara la cifra ni la hunde. */
const SPEED_RATIO_MIN = 0.25;
const SPEED_RATIO_MAX = 8;

/** Total estimado (ms) al partir, según los triángulos y el modo. */
export function estimateSimplifyMs(mode: SimplifyEstimateMode, triangles: number): number {
  return Math.max(0, triangles) / 1_000_000 * SIMPLIFY_ESTIMATE_RULE[mode].secondsPerMtri * 1000;
}

/**
 * Total estimado (ms) con lo medido: `firstAttemptDoneMs` es el tiempo (desde el inicio) al terminar el primer intento.
 * La velocidad real frente a la prevista (`firstAttemptDoneMs / lo previsto para ese punto`) escala lo que falta: si cada
 * intento tarda el doble de lo previsto, lo que falta se estima al doble. Sin medida (null) o sin intentos, la de partida.
 */
export function correctedSimplifyMs(mode: SimplifyEstimateMode, triangles: number, firstAttemptDoneMs: number | null): number {
  const planned = estimateSimplifyMs(mode, triangles);
  const { firstShare } = SIMPLIFY_ESTIMATE_RULE[mode];
  if (firstAttemptDoneMs === null || firstShare >= 1 || planned <= 0) return planned;
  const plannedAtFirst = planned * firstShare;
  const ratio = Math.min(SPEED_RATIO_MAX, Math.max(SPEED_RATIO_MIN, firstAttemptDoneMs / plannedAtFirst));
  return firstAttemptDoneMs + (planned - plannedAtFirst) * ratio;
}

/** Tiempo (ms desde el inicio) en que terminó el primer intento, o el ya conocido. El motor informa `simplify:<i>/<n>` al EMPEZAR el intento i. */
export function markFirstAttempt(known: number | null, phase: string | null | undefined, elapsedMs: number): number | null {
  if (known !== null || !phase) return known;
  const m = /^simplify:(\d{1,4})\/(\d{1,4})$/.exec(phase);
  return m && Number(m[2]) > 1 && Number(m[1]) >= 2 ? elapsedMs : known;
}

export type SimplifyEta =
  | { kind: 'none' }
  | { kind: 'about'; totalMs: number }
  | { kind: 'over' };

/** Qué decir ahora: nada (estimación ≤ 5 s), «cerca de X» o «tarda más de lo estimado» si el tiempo ya pasó el total. */
export function simplifyEta(mode: SimplifyEstimateMode, triangles: number, elapsedMs: number, firstAttemptDoneMs: number | null): SimplifyEta {
  const totalMs = correctedSimplifyMs(mode, triangles, firstAttemptDoneMs);
  if (elapsedMs > Math.max(totalMs, SIMPLIFY_ESTIMATE_MIN_MS)) return { kind: 'over' };
  return totalMs > SIMPLIFY_ESTIMATE_MIN_MS ? { kind: 'about', totalMs } : { kind: 'none' };
}

/** Total redondeado para decirlo en voz alta: de 5 en 5 s bajo 1 min, en minutos enteros desde ahí (de 5 en 5 min sobre 20). */
export function roundedEstimate(totalMs: number): { unit: 'seconds' | 'minutes'; value: number } {
  const s = totalMs / 1000;
  if (s < 57.5) return { unit: 'seconds', value: Math.max(5, Math.round(s / 5) * 5) };
  const min = s / 60;
  return { unit: 'minutes', value: min >= 20 ? Math.round(min / 5) * 5 : Math.max(1, Math.round(min)) };
}
