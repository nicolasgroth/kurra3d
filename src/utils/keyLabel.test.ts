/**
 * @file src/utils/keyLabel.test.ts
 * @description Nombres de teclas modificadoras por idioma en los atajos que se muestran.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { localizeShortcut } from './keyLabel';

describe('localizeShortcut', () => {
  it('traduce Shift y, en alemán, Ctrl', () => {
    expect(localizeShortcut('es', 'Shift+N')).toBe('Mayús+N');
    expect(localizeShortcut('en', 'Shift+N')).toBe('Shift+N');
    expect(localizeShortcut('de', 'Ctrl+Shift+S')).toBe('Strg+Umschalt+S');
    expect(localizeShortcut('fr', 'Ctrl/⌘+Shift+Enter')).toBe('Ctrl/⌘+Maj+Enter');
    expect(localizeShortcut('es', 'F8')).toBe('F8');
  });
});
