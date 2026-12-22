/**
 * @file src/utils/dateTimeFormat.test.ts
 * @description Un solo formato de fecha y hora (fecha media + hora corta del idioma) para los recientes del panel
 * Proyecto, Datos del proyecto y borradores de recuperación; un formateador por idioma.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it, vi } from 'vitest';
import { recoveryDraftTime } from '../project/projectRecoveryLabels';
import type { RecoveryDraftInfo } from '../project/projectRecoveryStorage';
import type { LanguageCode } from '../types/kura';
import { formatDateTime } from './dateTimeFormat';
import { formatAbsolute } from './projectInfoFormat';

const WHEN = Date.UTC(2026, 10, 23, 14, 5, 9);
const LANGS: LanguageCode[] = ['es', 'en', 'de', 'fr', 'hi', 'zh'];

describe('formatDateTime', () => {
  it('es la misma salida en Datos del proyecto, borradores y el ayudante', () => {
    for (const lang of LANGS) {
      const expected = formatDateTime(lang, WHEN);
      expect(expected).not.toBe('');
      expect(formatAbsolute(new Date(WHEN).toISOString(), lang)).toBe(expected);
      expect(recoveryDraftTime({ updatedAt: WHEN } as RecoveryDraftInfo, lang)).toBe(expected);
    }
  });

  it('no muestra segundos y usa el formato medio del idioma', () => {
    const expected = new Intl.DateTimeFormat('es-CL', { dateStyle: 'medium', timeStyle: 'short' }).format(WHEN);
    expect(formatDateTime('es', WHEN)).toBe(expected);
    expect(formatDateTime('es', WHEN)).not.toMatch(/:\d\d:\d\d/);
  });

  it('crea un solo formateador por idioma aunque se pida muchas veces', () => {
    const spy = vi.spyOn(Intl, 'DateTimeFormat');
    try {
      for (let i = 0; i < 20; i += 1) formatDateTime('fr', WHEN + i * 60_000);
      formatDateTime('zh', WHEN);
      formatDateTime('zh', WHEN + 1);
      expect(spy.mock.calls.length).toBeLessThanOrEqual(2);
    } finally {
      spy.mockRestore();
    }
  });

  it('devuelve el texto de reserva con una fecha inválida', () => {
    expect(formatDateTime('es', 'no es fecha', '—')).toBe('—');
  });
});
