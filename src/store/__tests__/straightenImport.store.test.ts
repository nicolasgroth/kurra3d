/**
 * @file src/store/__tests__/straightenImport.store.test.ts
 * @description «Enderezar» lo importado de un OBJ que no dice qué eje va hacia arriba: gira −90° en X todas las piezas
 * del archivo como un bloque, lo apoya en la cama sin pisar a otra pieza y se deshace en un paso; con varios archivos,
 * cada uno por su lado. Como módulo, al reemplazar una geometría y fuera de Imprimir, el aviso dice cómo girarlo a mano.
 * También el aviso del archivo de materiales que no venía.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { exactWorldBounds } from '../../core/scene/meshBox';
import { t } from '../../i18n';
import type { SceneObject } from '../../types/kura';
import { indexObjects, toastActionBlock } from '../toastActionState';
import { TOAST_SUMMARY_MAX } from '../toastSummary';
import { worldBox } from '../unitRescale';
import { useKuraStore } from '../useKuraStore';
import { addBox, byId, resetStore, store } from './storeTestUtils';

/** Caja de 10 × 10 (planta del archivo, desde `x0`) entre las alturas `z0` y `z1`, con Z arriba y sin decirlo. */
const box = (name: string, z0: number, z1: number, first = 0, x0 = 0, y1 = 10) => [
  `o ${name}`,
  ...[z0, z1].flatMap((z) => [`v ${x0} 0 ${z}`, `v ${x0 + 10} 0 ${z}`, `v ${x0 + 10} ${y1} ${z}`, `v ${x0} ${y1} ${z}`]),
  ...['1 4 3 2', '5 6 7 8', '1 2 6 5', '2 3 7 6', '3 4 8 7', '4 1 5 8'].map((f) => `f ${f.split(' ').map((n) => Number(n) + first).join(' ')}`),
  '',
].join('\n');
const TOWER = box('base', 0, 10) + box('tapa', 10, 35, 8);
const bytes = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;
const source = (name: string, text: string) => ({ name, size: text.length, read: async () => bytes(text) });
const straighten = () => store().toastHistory.flatMap((n) => n.actions ?? []).find((a) => a.label === t('es', 'import.straighten'));
const texts = () => store().toastHistory.map((n) => n.text);
const size = (objects: readonly SceneObject[]) => {
  const { min, max } = worldBox(objects)!;
  return [0, 1, 2].map((k) => Math.round((max[k] - min[k]) * 1000) / 1000);
};

beforeEach(async () => {
  await resetStore();
  useKuraStore.setState({ plates: [], activePlateId: null, groups: [], layout: 'print', importPlacementMode: 'bed', toastHistory: [] });
});

describe('botón «Enderezar»', () => {
  it.each(['bed', 'original'] as const)('gira todas las piezas juntas y las apoya; un solo deshacer las devuelve (colocación %s)', async (mode) => {
    store().setImportPlacementMode(mode);
    expect(await store().importModelFiles([source('torre.obj', TOWER)])).toBe(true);
    const lying = store().objects;
    expect(size(lying)).toEqual([10, 10, 35]);
    const steps = store().past.length;

    straighten()!.run();
    const [base, lid] = store().objects;
    expect(size([base, lid])).toEqual([10, 35, 10]);
    const [baseBox, lidBox] = [worldBox([base])!, worldBox([lid])!];
    expect(baseBox.min[1]).toBeCloseTo(0, 6);
    // Derecha y armada: la tapa sigue apoyada sobre la base, no debajo.
    expect(lidBox.min[1]).toBeCloseTo(baseBox.max[1], 6);
    expect(store().past.length).toBe(steps + 1);
    expect(texts()).toContain('Enderezado: girado −90° en X y apoyado en la cama.');

    store().undo();
    expect(store().objects.map((o) => [o.position, o.rotation])).toEqual(lying.map((o) => [o.position, o.rotation]));
  });

  it('si de pie pisa a otra pieza, el bloque va a un hueco libre', async () => {
    const neighbour = await addBox(10);
    // Placa de 10 × 60 en planta y 4 de alto: acostada mide 4 de fondo; de pie, 60.
    expect(await store().importModelFiles([source('placa.obj', box('placa', 0, 4, 0, 0, 60))])).toBe(true);
    const imported = store().objects.at(-1)!;
    useKuraStore.setState((s) => ({ objects: s.objects.map((o) => (o.id === imported.id ? { ...o, position: [0, 0, 20] } : o)) }));
    straighten()!.run();
    const [a, b] = [worldBox([byId(neighbour.id)!])!, worldBox([byId(imported.id)!])!];
    expect(size([byId(imported.id)!])).toEqual([10, 4, 60]);
    expect(b.max[0] <= a.min[0] || b.min[0] >= a.max[0] || b.max[2] <= a.min[2] || b.min[2] >= a.max[2]).toBe(true);
  });

  it('con varios archivos, incluso del mismo nombre, endereza cada uno por su lado en un paso', async () => {
    const own = `# Wavefront OBJ Export (Units: mm, Z-up)\n${box('propia', 0, 20)}`;
    expect(await store().importModelFiles([source('pilar.obj', box('uno', 0, 30)), source('pilar.obj', box('dos', 0, 40)), source('propia.obj', own)])).toBe(true);
    const steps = store().past.length;
    const mine = store().objects[2];
    straighten()!.run();
    const [one, two, third] = store().objects;
    expect([size([one])[1], size([two])[1]]).toEqual([30, 40]);
    for (const o of [one, two]) expect(worldBox([o])!.min[1]).toBeCloseTo(0, 6);
    expect(third).toBe(mine);
    expect(store().past.length).toBe(steps + 1);
    expect(texts()).toContain('Enderezados: girados −90° en X y apoyados en la cama.');
  });

  const turnByHand = (id: string) => store().setObjectTransform(id, { rotation: [-Math.PI / 2, 0, 0] }, true);

  it('si uno de los archivos ya se giró a mano, solo gira el que sigue como llegó, y se deshace en un paso', async () => {
    await store().importModelFiles([source('uno.obj', box('uno', 0, 30)), source('dos.obj', TOWER)]);
    const [one, base] = store().objects;
    turnByHand(one.id);
    const corrected = byId(one.id);
    const steps = store().past.length;
    straighten()!.run();
    expect(byId(one.id)).toBe(corrected);
    expect(size(store().objects.slice(1))).toEqual([10, 35, 10]);
    expect(store().past.length).toBe(steps + 1);
    expect(texts()).toContain(`${t('es', 'import.straightened', { count: 1 })} ${t('es', 'import.straightenedRest')}`);
    store().undo();
    expect(byId(base.id)!.rotation).toEqual([0, 0, 0]);
    expect(byId(one.id)!.rotation).toEqual(corrected!.rotation);
  });

  it('con una pieza de un archivo girada a mano, endereza las demás y dice que esa quedó igual', async () => {
    await store().importModelFiles([source('torre.obj', TOWER)]);
    const [turned, other] = store().objects;
    turnByHand(turned.id);
    const corrected = byId(turned.id);
    const steps = store().past.length;
    expect(straighten()!.run()).not.toBe(false);
    expect(byId(turned.id)).toBe(corrected);
    expect(byId(other.id)!.rotation[0]).toBeCloseTo(-Math.PI / 2);
    expect(exactWorldBounds(byId(other.id)!).minY).toBeCloseTo(0, 3);
    expect(store().past.length).toBe(steps + 1);
    expect(texts().at(-1)).toBe('Enderezado: girado −90° en X y apoyado en la cama. Lo que ya giraste a mano quedó igual.');
  });

  it('con todas las piezas ya giradas a mano, no gira nada y lo dice', async () => {
    await store().importModelFiles([source('torre.obj', TOWER)]);
    for (const { id } of store().objects) turnByHand(id);
    const before = store().objects;
    const steps = store().past.length;
    // El aviso ya muestra el botón apagado con su motivo; desde Mensajes o por otra vía, tampoco gira nada.
    expect(toastActionBlock(straighten()!, false, indexObjects(before))).toBe('stale');
    expect(straighten()!.run()).toBe(false);
    expect(store().objects).toBe(before);
    expect(store().past.length).toBe(steps);
    expect(store().toasts.at(-1)!.text).toBe(t('es', 'import.straightenNothing'));
    expect(texts().join()).not.toContain('Enderezado');
  });

  it.each(['es', 'en', 'de', 'fr', 'hi', 'zh'] as const)('el resultado y «nada que enderezar» se leen bien con uno y con varios: %s', (language) => {
    const [one, many] = [1, 3].map((count) => t(language, 'import.straightened', { count }));
    expect(one === many).toBe(['en', 'de', 'zh'].includes(language));
    for (const text of [one, `${many} ${t(language, 'import.straightenedRest')}`, t(language, 'import.straightenNothing')]) {
      expect(text).not.toMatch(/[{}|]/);
      expect(text.length).toBeLessThanOrEqual(TOAST_SUMMARY_MAX);
    }
  });

  it('una pieza no cúbica que ya se había girado queda apoyada justo en la cama', async () => {
    // Una cuña: girada en diagonal, su caja girada baja más que sus vértices.
    await store().importModelFiles([source('cuna.obj', 'o c\nv 0 0 0\nv 40 0 0\nv 0 10 0\nv 0 0 20\nf 1 3 2\nf 1 2 4\nf 2 3 4\nf 3 1 4\n')]);
    useKuraStore.setState((s) => ({ objects: s.objects.map((o) => ({ ...o, rotation: [0.4, 0.3, 0.7] as SceneObject['rotation'] })) }));
    expect(store().straightenImported([[store().objects[0]]])).toBe(true);
    expect(exactWorldBounds(store().objects[0]).minY).toBeCloseTo(0, 5);
  });

  it('con una pieza bloqueada no cambia nada y lo dice; borradas todas, deja de ofrecerse', async () => {
    await store().importModelFiles([source('torre.obj', TOWER)]);
    const [base, lid] = store().objects;
    useKuraStore.setState((s) => ({ objects: s.objects.map((o) => (o.id === lid.id ? { ...o, locked: true } : o)) }));
    expect(store().straightenImported([[base, lid]])).toBe(false);
    expect(byId(base.id)!.rotation).toEqual([0, 0, 0]);
    expect(texts()).toContain(t('es', 'store.error.locked'));
    // Pulsado con la pieza bloqueada no se gasta: sigue disponible en Mensajes.
    const notice = store().toastHistory.find((n) => n.actions?.includes(straighten()!))!;
    store().runToastAction(notice.id, straighten()!);
    expect(store().toastHistory.find((n) => n.id === notice.id)!.applied).toBeFalsy();
    const action = straighten()!;
    // Un vector copiado con los mismos números (deshacer lo hace) no cuenta como giro.
    const copied = store().objects.map((o) => ({ ...o, rotation: [...o.rotation] as SceneObject['rotation'] }));
    expect(toastActionBlock(action, false, indexObjects(copied))).toBeNull();
    expect(toastActionBlock(action, false, indexObjects([]))).toBe('gone');
  });

  it('con varias advertencias, el resumen con «Enderezar» es el último y queda a la vista', async () => {
    // Una cara al revés, otra que falta y un `.mtl` que no venía.
    const broken = box('cad', 0, 20).trimEnd().split('\n').slice(0, -1).map((line, i, all) => (i === all.length - 1 ? `f ${line.slice(2).split(' ').reverse().join(' ')}` : line)).join('\n');
    await store().importModelFiles([source('cad.obj', `mtllib cad.mtl\nusemtl rojo\n${broken}\n`)]);
    expect(store().toastHistory.length).toBeGreaterThan(2);
    expect(store().toasts.at(-1)!.action?.label).toBe(t('es', 'import.straighten'));
  });

  it('un nombre muy largo se acorta por el medio y la explicación queda entera', async () => {
    await store().importModelFiles([source(`${'soporte_'.repeat(12)}final.obj`, box('cad', 0, 20))]);
    const { text } = store().toasts.at(-1)!;
    expect(text.length).toBeLessThanOrEqual(TOAST_SUMMARY_MAX);
    expect(text).toMatch(/soporte_.*….*nal\.obj/);
    expect(text).toContain(t('es', 'import.objAxisAssumed'));
  });

  it.each(['es', 'en', 'de', 'fr', 'hi', 'zh'] as const)('el resumen cabe entero en el aviso: %s', (language) => {
    const tail = t(language, 'import.trisSuffix', { tris: '124.000' });
    const fits = (text: string) => expect(text.length, text).toBeLessThanOrEqual(TOAST_SUMMARY_MAX);
    for (const head of ['import.importedOne', 'import.importedParts'] as const) {
      fits(`${t(language, head, { name: 'soporte.obj', count: 12 })} · ${tail}. ${t(language, 'import.objAxisAssumed')}`);
    }
    fits(`${t(language, 'import.importedFiles', { count: 12, parts: 30 })} · ${tail}. ${t(language, 'import.objAxisAssumedMany', { count: 12 })}`);
    fits(t(language, 'engineWarning.IMPORT_MATERIALS_MISSING', { name: 'soporte_cable.obj', file: 'soporte_cable.mtl', count: 1 }));
    fits(t(language, 'engineWarning.IMPORT_MATERIALS_MISSING.partial', { name: 'soporte_cable.obj', file: 'soporte_base.mtl, soporte_tapa.mtl', count: 2 }));
    fits(t(language, 'import.objAxisAssumedManual', { names: 'soporte_cable.obj', count: 1 }));
  });
});

describe('donde el botón no corresponde, el aviso dice cómo girarlo a mano', () => {
  const manual = (name: string) => t('es', 'import.objAxisAssumedManual', { names: name, count: 1 });
  const OWN = `# Wavefront OBJ Export (Units: mm, Y-up)\n${box('propia', 0, 20)}`;

  it('como módulo', async () => {
    const target = await addBox(20);
    await store().importModelAsModule({ name: 'propia.obj', buffer: bytes(OWN) }, 'positive', target.id);
    expect(texts().join()).not.toContain('Y hacia arriba');
    await store().importModelAsModule({ name: 'cad.obj', buffer: bytes(box('cad', 0, 20)) }, 'positive', target.id);
    expect(texts()).toContain(manual('cad.obj'));
    expect(straighten()).toBeUndefined();
  });

  it('al reemplazar la geometría', async () => {
    const target = await addBox(20);
    await store().replaceObjectMesh(target.id, { name: 'propia.obj', buffer: bytes(OWN) });
    expect(texts().join()).not.toContain('Y hacia arriba');
    await store().replaceObjectMesh(target.id, { name: 'cad.obj', buffer: bytes(box('cad', 0, 20)) });
    expect(texts()).toContain(manual('cad.obj'));
    expect(straighten()).toBeUndefined();
  });

  it('en Armado, donde no hay cama', async () => {
    useKuraStore.setState({ layout: 'assembly' });
    await store().importModelFiles([source('cad.obj', box('cad', 0, 20))]);
    expect(texts()).toContain(manual('cad.obj'));
    expect(straighten()).toBeUndefined();
  });
});

describe('OBJ sin su archivo de materiales', () => {
  const missing = t('es', 'engineWarning.IMPORT_MATERIALS_MISSING', { name: 'cad.obj', file: 'cad.mtl', count: 1 });
  const PAINTED = `mtllib cad.mtl\nusemtl rojo\n${box('cad', 0, 20)}`;

  it('lo dice al importar, como módulo y al reemplazar; con el archivo o sin `mtllib`, no', async () => {
    await store().importModelFiles([source('cad.obj', PAINTED), source('cad.mtl', 'newmtl rojo\nKd 1 0 0\n')]);
    await store().importModelFiles([source('cad.obj', box('cad', 0, 20))]);
    expect(texts()).not.toContain(missing);
    const seen = async (run: () => Promise<unknown>) => {
      useKuraStore.setState({ toasts: [], toastHistory: [] });
      await run();
      return store().toastHistory.find((n) => n.text === missing)?.kind;
    };
    const [target] = store().objects;
    const file = () => ({ name: 'cad.obj', buffer: bytes(PAINTED) });
    expect(await seen(() => store().importModelFiles([source('cad.obj', PAINTED)]))).toBe('warning');
    expect(await seen(() => store().importModelAsModule(file(), 'positive', target.id))).toBe('warning');
    expect(await seen(() => store().replaceObjectMesh(target.id, file()))).toBe('warning');
  });
});
