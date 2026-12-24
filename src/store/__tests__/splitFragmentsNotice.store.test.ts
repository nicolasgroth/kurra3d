/**
 * @file src/store/__tests__/splitFragmentsNotice.store.test.ts
 * @description Dividir un modelo con partes sueltas que no se pueden fusionar avisa una sola vez, con la cuenta; con una sola
 * queda el aviso que nombra la pieza. La respuesta del comando conserva el detalle por parte, y el texto trae singular y
 * plural en los 6 idiomas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { makeObject } from '../../engine/__tests__/geometryTestUtils';
import { initManifoldEngine, manifoldToMeshData } from '../../engine/manifoldKernel';
import { t } from '../../i18n';
import type { LanguageCode, SceneObject } from '../../types/kura';
import type { CommandBusResponse } from '../commandBus';
import { useKuraStore } from '../useKuraStore';
import { resetStore, store } from './storeTestUtils';

/** Barra de 330 mm (no cabe entera en la cama) con `loose` cubitos sueltos al lado, cada uno de otro volumen. */
async function barWithLoose(loose: number): Promise<SceneObject> {
  const { Manifold } = await initManifoldEngine();
  const parts = [Manifold.cube([330, 20, 20])];
  for (let i = 0; i < loose; i++) parts.push(Manifold.cube([3, 3, 3 + i * 0.2]).translate([(i % 20) * 7, 30 + Math.floor(i / 20) * 7, 0]));
  const all = Manifold.compose(parts);
  const mesh = manifoldToMeshData(all);
  for (const m of [...parts, all]) m.delete();
  return makeObject('m', mesh);
}
const split = async (loose: number) => {
  useKuraStore.setState({ objects: [await barWithLoose(loose)], selectedIds: ['m'] } as never);
  return (await store().executeCommand({ id: 's', command: 'split_for_bed', params: { id: 'm' } })) as CommandBusResponse;
};
const looseNotices = () => store().toastHistory.map((x) => x.text).filter((x) => /suelt/.test(x));

beforeEach(async () => {
  await resetStore();
  store().resetMessages();
});

describe('Dividir: partes sueltas', () => {
  it('con 80 partes sale un solo aviso con la cuenta; el comando conserva las 80', async () => {
    const res = await split(80);
    expect(res.ok, res.error).toBe(true);
    expect(looseNotices()).toEqual(['80 partes sueltas no se pudieron fusionar con una pieza vecina: quedan como piezas propias.']);
    expect(res.warnings?.filter((w) => w.code === 'SPLIT_FRAGMENT_KEPT')).toHaveLength(80);
  });

  it('con una sola, el aviso la nombra como quedó en la escena', async () => {
    await split(1);
    expect(looseNotices()).toEqual(['El fragmento suelto A1·2 (27 mm³) no se pudo fusionar con una pieza vecina: queda como pieza propia.']);
    expect(store().objects.some((o) => o.name.endsWith(' · A1·2'))).toBe(true);
  });

  it.each<[LanguageCode, RegExp, RegExp]>([
    ['es', /^1 parte suelta no se pudo .* queda como pieza propia\.$/, /^2 partes sueltas no se pudieron .* quedan como piezas propias\.$/],
    ['en', /^1 loose part could .* it stays as its own piece\.$/, /^2 loose parts could .* they stay as their own pieces\.$/],
    ['de', /^1 loses Teil ließ .* bleibt ein eigenes Teil\.$/, /^2 lose Teile ließen .* bleiben eigene Teile\.$/],
    ['fr', /^1 partie détachée n’a pas .* elle reste une pièce à part\.$/, /^2 parties détachées n’ont pas .* elles restent des pièces à part\.$/],
    ['hi', /^1 अलग हिस्सा .* रहेगा।$/, /^2 अलग हिस्से .* रहेंगे।$/],
    ['zh', /^1 个游离部分.*，将保留为单独零件。$/, /^2 个游离部分.*，将保留为单独零件。$/],
  ])('%s: singular y plural', (lang, one, many) => {
    expect(t(lang, 'realesUi.split.fragmentsKept', { count: 1 })).toMatch(one);
    expect(t(lang, 'realesUi.split.fragmentsKept', { count: 2 })).toMatch(many);
  });
});
