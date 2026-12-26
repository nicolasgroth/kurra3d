/**
 * @file src/store/__tests__/screwFitCommands.test.ts
 * @description Bus de roscas que enroscan: política (crear es escritura, comprobar es lectura), `create_screw_container`
 * agrega cuerpo + tapa en UN paso de deshacer con la procedencia de la receta (editable con el asistente) y el resultado
 * del enroscado; `create_thread_pair` crea la pareja lado a lado sin solaparse; `check_screw_fit` rechaza ids repetidos o
 * desconocidos y avance fuera de rango sin tocar la escena.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { isReadCommand } from '../../core/commands/commandPolicy';
import { addBox, resetStore, store } from './storeTestUtils';

const run = (command: string, params: Record<string, unknown>) =>
  store().executeCommand({ id: 's', command: command as 'run_recipe', params });

describe('bus: roscas que enroscan', () => {
  beforeEach(() => resetStore('es'));

  it('política: crear es escritura; comprobar, lectura', () => {
    expect(isReadCommand('check_screw_fit')).toBe(true);
    expect(isReadCommand('create_screw_container')).toBe(false);
    expect(isReadCommand('create_thread_pair')).toBe(false);
  });

  it('create_screw_container: cuerpo y tapa en UN paso, con procedencia y enroscado', async () => {
    const pastBefore = store().past.length;
    const res = await run('create_screw_container', { innerDiameterMm: 40, innerHeightMm: 30 });
    expect(res.ok, res.error).toBe(true);
    const out = res.result as { objects: { id: string; name: string }[]; screwFit: { status: string; minClearanceMm: number } };
    expect(out.objects.map((o) => o.name)).toEqual(['Recipiente', 'Tapa roscada']);
    expect(out.screwFit.status).toBe('ok');
    expect(store().past.length).toBe(pastBefore + 1);
    expect(store().objects[0].metadata?.recipe?.id).toBe('kura.tapa-roscada');
    expect(store().objects[0].metadata?.recipe?.answers).toMatchObject({ innerDiameterMm: 40, innerHeightMm: 30 });
  }, 30_000);

  it('create_screw_container: valor fuera de rango es error tipado y no deja nada', async () => {
    const res = await run('create_screw_container', { pitchMm: 50 });
    expect(res.ok).toBe(false);
    expect(store().objects).toHaveLength(0);
  });

  it('create_thread_pair: perno + tuerca lado a lado, con enroscado', async () => {
    const res = await run('create_thread_pair', { pair: 'bolt-nut', diameterMm: 8 });
    expect(res.ok, res.error).toBe(true);
    const out = res.result as { objects: { id: string }[]; screwFit: { status: string } };
    expect(out.objects).toHaveLength(2);
    expect(out.screwFit.status).toBe('ok');
    const [a, b] = store().objects;
    expect(Math.abs(a.position[0] - b.position[0])).toBeGreaterThan(8);
  }, 30_000);

  it('create_thread_pair con holgura que casi no agarra: no dice que enrosca y avisa con código', async () => {
    const res = await run('create_thread_pair', { pair: 'bolt-nut', diameterMm: 8, clearanceMm: 1 });
    expect(res.ok, res.error).toBe(true);
    expect((res.result as { screwFit: object }).screwFit).toMatchObject({ status: 'loose', fits: false });
    expect(res.warnings).toEqual([{ code: 'THREAD_LOW_GRIP', params: { clearanceMm: 1, percent: 0, maxClearanceMm: 0.7 }, message: expect.stringContaining('barely grips') }]);
  }, 30_000);

  it.each([[0.35, 'ok'], [1, 'loose']])('check_screw_fit de un perno y una tuerca M8 enroscada, con %f mm: %s', async (clearanceMm, status) => {
    await run('create_thread_pair', { pair: 'bolt-nut', diameterMm: 8, clearanceMm });
    const [bolt, nut] = store().objects;
    // Ocho pasos sobre la base del perno: sobre su cabeza y en fase.
    store().setObjectTransform(nut.id, { position: [bolt.position[0], bolt.position[1] + 10, bolt.position[2]] }, true);
    const res = await run('check_screw_fit', { maleId: bolt.id, femaleId: nut.id, leadMm: 1.25 });
    expect(res.result).toMatchObject({ status, fits: status === 'ok' });
  }, 30_000);

  it('create_thread: la tuerca perforada se crea con su aviso a la vista junto al «Creado»; cambiarle la holgura avisa o deja de avisar', async () => {
    const res = await run('create_thread', { kind: 'nut', diameterMm: 3, clearanceMm: 1.3 });
    expect(res.ok, res.error).toBe(true);
    expect(res.warnings?.map((w) => [w.code, w.params.reason])).toEqual([['THREAD_LOW_GRIP', 'pierced']]);
    expect(store().toasts.map((n) => n.kind)).toEqual(['warning', 'success']);
    expect(store().toasts[0].text).toBe('Con 1,3 mm de holgura la rosca atraviesa la tuerca: sale perforada o en tiras y no sirve. Usa 0,27 mm o menos.');
    const { id } = store().objects[0];
    expect((await run('update_primitive_params', { objectId: id, clearanceMm: 0.2 })).warnings).toBeUndefined();
    const again = await run('update_primitive_params', { objectId: id, clearanceMm: 0.6 });
    expect(again.warnings?.map((w) => [w.code, w.params.reason])).toEqual([['THREAD_LOW_GRIP', undefined]]);
  }, 30_000);

  it('create_thread: con la holgura por defecto no avisa nada', async () => {
    expect((await run('create_thread', { kind: 'nut', diameterMm: 3 })).warnings).toBeUndefined();
  }, 30_000);

  it('check_screw_fit: mismo objeto, id desconocido o avance inválido son errores', async () => {
    const box = await addBox(10);
    const other = await addBox(10);
    expect((await run('check_screw_fit', { maleId: box.id, femaleId: box.id, leadMm: 4 })).ok).toBe(false);
    expect((await run('check_screw_fit', { maleId: box.id, femaleId: 'nada', leadMm: 4 })).ok).toBe(false);
    expect((await run('check_screw_fit', { maleId: box.id, femaleId: other.id, leadMm: 0 })).ok).toBe(false);
    expect((await run('check_screw_fit', { maleId: box.id, femaleId: other.id })).ok).toBe(false);
  });
});
