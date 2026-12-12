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
 * Regla de partida (calibrada en el navegador, motor del 12-dic-2026): total = `baseSeconds` + `secondsAtMtri` · M^`exponent`,
 * con M = millones de triángulos, y `firstShare`, la parte del total que se espera haber gastado al terminar el primer intento.
 *
 * Mediciones (Chromium, app web, este equipo; real en s):
 * - «Sin pérdida»: 200 mil tri 5,8; 1 M 14,8 (≈ 3 s fijos + 11 s/Mtri).
 * - «Por cantidad» 10 %: 200 mil 4,2; 1 M 14,8; pelusa 1,77 M 36,9 (≈ 1,5 s + 17 s/Mtri).
 * - «Por tolerancia»: 0,3 mm 200 mil 19,2, 1 M 74,3, pelusa 65,2; 0,2 mm 1 M 85,9, pelusa 220,6; 0,05 mm 200 mil 46,5. No
 *   es lineal (depende de cuántos intentos pide la malla y de cuántos llevan vértices fijos), así que va con raíz cuadrada:
 *   80 s · √M deja todas las medidas entre 0,4 y 2,1 veces la cifra de partida. El primer intento termina a ~22 % del total
 *   (24, 21, 23, 26 y 9 % en las medidas). El peor caso (pelusa a 0,2 mm, 9 intentos) sigue quedando corto aun corregido.
 * En Node el mismo motor es 2 a 4 veces más rápido: no sirve calibrar con Node.
 */
export const SIMPLIFY_ESTIMATE_RULE: Record<SimplifyEstimateMode, { baseSeconds: number; secondsAtMtri: number; exponent: number; firstShare: number }> = {
  lossless: { baseSeconds: 3, secondsAtMtri: 11, exponent: 1, firstShare: 1 },
  target: { baseSeconds: 1.5, secondsAtMtri: 17, exponent: 1, firstShare: 0.3 },
  tolerance: { baseSeconds: 0, secondsAtMtri: 80, exponent: 0.5, firstShare: 0.22 },
};

/** Tope de la corrección por velocidad medida: una medida rara no dispara la cifra ni la hunde. */
const SPEED_RATIO_MIN = 0.25;
const SPEED_RATIO_MAX = 8;

/** Total estimado (ms) al partir, según los triángulos y el modo. */
export function estimateSimplifyMs(mode: SimplifyEstimateMode, triangles: number): number {
  if (triangles <= 0) return 0;
  const { baseSeconds, secondsAtMtri, exponent } = SIMPLIFY_ESTIMATE_RULE[mode];
  return (baseSeconds + secondsAtMtri * (triangles / 1_000_000) ** exponent) * 1000;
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
  // Sin una estimación que se pueda mostrar (≤ 5 s) tampoco se dice que tarda más de lo estimado.
  if (!(totalMs > SIMPLIFY_ESTIMATE_MIN_MS)) return { kind: 'none' };
  return elapsedMs > totalMs ? { kind: 'over' } : { kind: 'about', totalMs };
}

/** Total redondeado para decirlo en voz alta: de 5 en 5 s bajo 1 min, en minutos enteros desde ahí (de 5 en 5 min sobre 20). */
export function roundedEstimate(totalMs: number): { unit: 'seconds' | 'minutes'; value: number } {
  const s = totalMs / 1000;
  if (s < 57.5) return { unit: 'seconds', value: Math.max(5, Math.round(s / 5) * 5) };
  const min = s / 60;
  return { unit: 'minutes', value: min >= 20 ? Math.round(min / 5) * 5 : Math.max(1, Math.round(min)) };
}
