/**
 * @file src/components/__tests__/simplifyEstimate.test.ts
 * @description Regla del tiempo estimado de Simplificar con reloj simulado: total al partir, corrección con el primer
 * intento (al doble de lento, lo que falta al doble), «tarda más de lo estimado» y nada bajo 5 s.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { correctedSimplifyMs, estimateSimplifyMs, markFirstAttempt, roundedEstimate, SIMPLIFY_ESTIMATE_RULE, simplifyEta } from '../viewport/simplifyEstimate';

describe('estimación de Simplificar', () => {
  it('crece con los triángulos y depende del modo', () => {
    expect(estimateSimplifyMs('lossless', 1_000_000)).toBeCloseTo(14_000, 0);
    expect(estimateSimplifyMs('tolerance', 1_000_000)).toBeCloseTo(80_000, 0);
    expect(estimateSimplifyMs('target', 2_000_000)).toBeGreaterThan(estimateSimplifyMs('target', 1_000_000));
    // Las medidas del navegador caen entre un tercio y el triple de la cifra de partida.
    const ratio = (mode: 'lossless' | 'tolerance' | 'target', tris: number, realS: number) => realS * 1000 / estimateSimplifyMs(mode, tris);
    for (const r of [ratio('lossless', 1_000_000, 14.8), ratio('target', 1_770_822, 36.9), ratio('tolerance', 199_808, 19.2),
      ratio('tolerance', 1_000_000, 85.9), ratio('tolerance', 1_770_822, 65.2), ratio('tolerance', 1_770_822, 220.6)]) {
      expect(r).toBeGreaterThan(1 / 3);
      expect(r).toBeLessThan(3);
    }
    expect(estimateSimplifyMs('tolerance', 0)).toBe(0);
    expect(estimateSimplifyMs('target', 1_000_000)).toBeGreaterThan(estimateSimplifyMs('lossless', 1_000_000));
  });

  it('sin medida del primer intento usa la cifra de partida', () => {
    expect(correctedSimplifyMs('tolerance', 1_000_000, null)).toBe(estimateSimplifyMs('tolerance', 1_000_000));
  });

  it('si el primer intento tarda lo previsto, el total no cambia', () => {
    const planned = estimateSimplifyMs('tolerance', 1_000_000);
    const atFirst = planned * SIMPLIFY_ESTIMATE_RULE.tolerance.firstShare;
    expect(correctedSimplifyMs('tolerance', 1_000_000, atFirst)).toBeCloseTo(planned, 3);
  });

  it('si el primer intento tarda el doble de lo previsto, lo que falta se estima al doble', () => {
    const planned = estimateSimplifyMs('target', 1_000_000);
    const { firstShare } = SIMPLIFY_ESTIMATE_RULE.target;
    const doubled = planned * firstShare * 2;
    const total = correctedSimplifyMs('target', 1_000_000, doubled);
    expect(total - doubled).toBeCloseTo(2 * planned * (1 - firstShare), 3);
  });

  it('una medida absurda se acota (no hunde ni dispara la cifra)', () => {
    const planned = estimateSimplifyMs('target', 1_000_000);
    expect(correctedSimplifyMs('target', 1_000_000, 1)).toBeLessThan(planned);
    expect(correctedSimplifyMs('target', 1_000_000, 1)).toBeGreaterThan(0);
    expect(correctedSimplifyMs('target', 1_000_000, 1e9)).toBeCloseTo(1e9 + planned * (1 - SIMPLIFY_ESTIMATE_RULE.target.firstShare) * 8, 0);
  });

  it('«Sin pérdida» no tiene intentos: no se corrige', () => {
    expect(correctedSimplifyMs('lossless', 1_000_000, 50_000)).toBe(estimateSimplifyMs('lossless', 1_000_000));
  });

  it('marca el primer intento al ver el intento 2 (el motor informa el inicio de cada uno)', () => {
    expect(markFirstAttempt(null, 'simplify:1/14', 3000)).toBeNull();
    expect(markFirstAttempt(null, 'simplify:2/14', 8700)).toBe(8700);
    expect(markFirstAttempt(8700, 'simplify:3/14', 20_000)).toBe(8700);
    expect(markFirstAttempt(null, 'simplify:1/1', 100)).toBeNull();
    expect(markFirstAttempt(null, 'simplify:safe:2/8', 100)).toBeNull();
    expect(markFirstAttempt(null, 'simplify:verify', 100)).toBeNull();
    expect(markFirstAttempt(null, null, 100)).toBeNull();
  });

  it('no muestra nada si la estimación es de 5 s o menos', () => {
    expect(simplifyEta('lossless', 100_000, 1000, null)).toEqual({ kind: 'none' });
    expect(simplifyEta('target', 100_000, 1000, null)).toEqual({ kind: 'none' });
    // Sin una cifra mostrada (≤ 5 s) tampoco se dice «tarda más de lo estimado», aunque tarde mucho.
    expect(simplifyEta('target', 100_000, 60_000, null)).toEqual({ kind: 'none' });
  });

  it('muestra «cerca de» sobre 5 s y «tarda más» cuando el tiempo ya pasó el total', () => {
    const total = estimateSimplifyMs('target', 1_000_000);
    expect(simplifyEta('target', 1_000_000, 1000, null)).toEqual({ kind: 'about', totalMs: total });
    expect(simplifyEta('target', 1_000_000, total - 1, null).kind).toBe('about');
    expect(simplifyEta('target', 1_000_000, total + 1, null)).toEqual({ kind: 'over' });
    expect(simplifyEta('target', 1_000_000, total * 10, null)).toEqual({ kind: 'over' });
  });

  it('con reloj simulado: la corrección alarga la cifra y «tarda más» llega recién al pasarla', () => {
    const planned = estimateSimplifyMs('tolerance', 1_000_000);
    const firstDone = planned * SIMPLIFY_ESTIMATE_RULE.tolerance.firstShare * 2;
    const corrected = correctedSimplifyMs('tolerance', 1_000_000, firstDone);
    expect(corrected).toBeGreaterThan(planned * 1.5);
    expect(simplifyEta('tolerance', 1_000_000, planned + 1000, firstDone).kind).toBe('about');
    expect(simplifyEta('tolerance', 1_000_000, corrected + 1000, firstDone).kind).toBe('over');
  });

  it('redondea para decirlo: de 5 en 5 s, minutos enteros', () => {
    expect(roundedEstimate(6000)).toEqual({ unit: 'seconds', value: 5 });
    expect(roundedEstimate(38_000)).toEqual({ unit: 'seconds', value: 40 });
    expect(roundedEstimate(58_000)).toEqual({ unit: 'minutes', value: 1 });
    expect(roundedEstimate(110_000)).toEqual({ unit: 'minutes', value: 2 });
    expect(roundedEstimate(25 * 60_000)).toEqual({ unit: 'minutes', value: 25 });
  });
});
