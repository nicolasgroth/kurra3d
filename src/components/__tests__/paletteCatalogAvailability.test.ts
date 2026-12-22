/**
 * @file src/components/__tests__/paletteCatalogAvailability.test.ts
 * @description Las entradas de la paleta con nombre de una acción del catálogo heredan su disponibilidad y su motivo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { withCatalogAvailability } from '../actionPaletteItems';
import { actionName } from '../../store/actionLabels';
import { t } from '../../i18n';

const empty = { objects: [], selectedIds: [], groups: [], busyOperation: null } as never;

describe('withCatalogAvailability', () => {
  it('apaga la entrada con el motivo del menú Acciones y respeta un motivo propio', () => {
    const items = [
      { id: 'a', label: actionName('es', 'splitColors') },
      { id: 'b', label: actionName('es', 'splitParts'), unavailable: 'propio' },
      { id: 'c', label: 'Algo sin acción' },
    ];
    const out = withCatalogAvailability('es', empty, items);
    expect(out[0].unavailable).toBe(t('es', 'rediseno.reason.noSelection'));
    expect(out[1].unavailable).toBe('propio');
    expect(out[2].unavailable).toBeUndefined();
  });
});
