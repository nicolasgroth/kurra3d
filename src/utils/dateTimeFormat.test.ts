/**
 * @file src/utils/dateTimeFormat.test.ts
 * @description Lote M: un solo formato de fecha y hora (fecha media + hora corta del idioma) para Recientes, Datos
 * del proyecto, borradores de recuperación y archivo del proyecto.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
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

  it('devuelve el texto de reserva con una fecha inválida', () => {
    expect(formatDateTime('es', 'no es fecha', '—')).toBe('—');
  });
});
