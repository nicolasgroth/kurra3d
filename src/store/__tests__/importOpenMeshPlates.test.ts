/**
 * @file src/store/__tests__/importOpenMeshPlates.test.ts
 * @description Aviso de malla abierta al importar (criterios 12 y 13 del lote fix/repartir-partes-juntas): con varias
 * mallas abiertas cuenta las piezas de la escena y no las mallas únicas, y «Reparar todas» sigue reparando una vez cada
 * malla; con placas del laminador, la oferta «Convertir en placas» y la advertencia quedan a la vista en un solo
 * emergente con las dos acciones.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { modelXml, pack3mf, translate } from '../../engine/__tests__/ioFixtures';
import { useKuraStore } from '../useKuraStore';

const get = useKuraStore.getState;
let empty: ReturnType<typeof get>;

/** Tetraedro abierto (le falta una cara) de lado `s`. */
const openTetraXml = (s: number) =>
  `<mesh><vertices><vertex x="0" y="0" z="0"/><vertex x="${s}" y="0" z="0"/><vertex x="0" y="${s}" z="0"/><vertex x="0" y="0" z="${s}"/></vertices>` +
  `<triangles><triangle v1="0" v2="2" v3="1"/><triangle v1="0" v2="1" v3="3"/><triangle v1="0" v2="3" v3="2"/></triangles></mesh>`;

const A = [10, 11, 12, 13, 14];
const B = [20, 21];

/** 7 objetos que comparten 2 mallas abiertas (5 de la malla 1 y 2 de la 2); con `plates`, dos placas del laminador. */
function sharedOpen(plates: boolean): ArrayBuffer {
  const wrap = (id: number, mesh: number) => `<object id="${id}" type="model"><components><component objectid="${mesh}"/></components></object>`;
  const files: Record<string, string> = {
    '3D/3dmodel.model': modelXml(
      `<object id="1" name="Llavero">${openTetraXml(10)}</object><object id="2" name="Logo">${openTetraXml(6)}</object>` +
      A.map((id) => wrap(id, 1)).join('') + B.map((id) => wrap(id, 2)).join(''),
      [...A, ...B].map((id, i) => `<item objectid="${id}" transform="${translate(i * 15, 0, 0)}"/>`).join(''),
    ),
  };
  if (plates) {
    const inst = (id: number) => `<model_instance><metadata key="object_id" value="${id}"/><metadata key="instance_id" value="0"/></model_instance>`;
    files['Metadata/model_settings.config'] = `<?xml version="1.0"?><config>` +
      `<plate><metadata key="plater_id" value="1"/>${A.map(inst).join('')}</plate>` +
      `<plate><metadata key="plater_id" value="2"/>${B.map(inst).join('')}</plate></config>`;
  }
  return pack3mf(files);
}

beforeAll(async () => {
  await get().initEngine();
  empty = get();
});
beforeEach(() => useKuraStore.setState({ ...empty, objects: [], groups: [], plates: [], activePlateId: null, toasts: [], toastHistory: [], selectedIds: [] }, true));

describe('aviso de malla abierta al importar', () => {
  it('cuenta las piezas de la escena (7), no las mallas únicas (2); «Reparar todas» repara una vez cada malla', async () => {
    const repairObjectMeshes = vi.fn(async () => null);
    useKuraStore.setState({ repairObjectMeshes });
    await get().importModelFiles([{ name: 'abiertas.3mf', read: async () => sharedOpen(false) }], { placement: 'original' });
    expect(get().objects).toHaveLength(7);
    const open = get().toastHistory.filter((t) => t.text.includes('malla abierta'));
    expect(open).toHaveLength(1);
    expect(open[0].text.startsWith('7 piezas tienen la malla abierta')).toBe(true);
    expect(get().toasts[0]?.text).toBe(open[0].text);
    expect(open[0].actions?.[0]?.label).toBe('Reparar todas');
    open[0].actions![0].run();
    const groups = (repairObjectMeshes.mock.calls[0] as unknown as [string[][]])[0];
    expect(groups.map((g) => g.length).sort()).toEqual([2, 5]);
  });

  it('con placas del laminador: la oferta y la advertencia quedan a la vista juntas, con sus dos acciones', async () => {
    const repairObjectMeshes = vi.fn(async () => null);
    useKuraStore.setState({ repairObjectMeshes });
    await get().importModelFiles([{ name: 'abiertas.3mf', read: async () => sharedOpen(true) }], { placement: 'original' });
    const [shown] = get().toasts;
    expect(shown).toBeDefined();
    expect(shown.kind).toBe('warning');
    expect(shown.full ?? shown.text).toMatch(/^abiertas\.3mf trae 2 placas del laminador: .* Además: 7 piezas tienen la malla abierta/);
    expect(shown.action?.label).toBe('Convertir en placas');
    expect(shown.secondaryAction?.label).toBe('Reparar todas');
    // Las dos acciones funcionan: reparar (una vez por malla) y convertir en placas.
    shown.secondaryAction!.run();
    expect(repairObjectMeshes).toHaveBeenCalledOnce();
    shown.action!.run();
    expect(get().plates.length).toBeGreaterThanOrEqual(2);
  });
});
