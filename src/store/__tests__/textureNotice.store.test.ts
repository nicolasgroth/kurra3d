/**
 * @file src/store/__tests__/textureNotice.store.test.ts
 * @description El aviso al aplicar una textura la llama igual que la lista del inspector, en los 6 idiomas y con los cinco
 * patrones; al quitarla por comando lo dice sin nombrar un patrón. El asistente local usa el mismo nombre.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { describeIntent } from '../../ai/local/localAssistant';
import { t } from '../../i18n';
import type { LanguageCode } from '../../types/kura';
import { addBox, resetStore, store } from './storeTestUtils';

const LANGS: LanguageCode[] = ['es', 'en', 'de', 'fr', 'hi', 'zh'];
const PATTERNS = ['fuzzy', 'knurling', 'waves', 'honeycomb', 'grid'] as const;

beforeEach(async () => {
  await resetStore();
  store().resetMessages();
});

describe('aviso de textura', () => {
  it.each(LANGS)('%s: usa el rótulo del inspector', async (language) => {
    const { id } = await addBox(20);
    store().setLanguage(language);
    for (const pattern of PATTERNS) {
      const label = t(language, `inspector.texture.${pattern}`);
      expect(store().applyTextureToObject(id, { pattern, depth: 0.2, scale: 4 })).toBe(true);
      expect(store().toastHistory.map((x) => x.text)).toContain(t(language, 'toast.textureDone', { pattern: label }));
      expect(describeIntent(language, { kind: 'texture', pattern })).toContain(label);
      store().undo();
    }
    expect(store().toastHistory.map((x) => x.text).join(' ')).not.toMatch(/fuzzy|knurling|\{pattern\}/);
  });

  it('quitarla no nombra ningún patrón', async () => {
    const { id } = await addBox(20);
    store().applyTextureToObject(id, { pattern: 'none', depth: 0.2, scale: 4 });
    expect(store().toastHistory.map((x) => x.text)).toContain('Se quitó la textura de la pieza');
  });
});
