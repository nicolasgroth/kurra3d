/**
 * @file e2e/qa39-respuestas-comandos.spec.ts
 * @description Lo que un comando responde es lo que pasó en la escena, en la app real: transformar aplica cada campo en un
 * solo paso de deshacer; desagrupar un grupo bloqueado y pintar donde no hay pieza se rechazan con su motivo y su código;
 * y exportar una pieza que un negativo sin aplicar atraviesa lo avisa, por comando y desde el diálogo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { abrir, crear } from './ux4-helpers';

const mandar = (page: Page, command: string, params: Record<string, unknown>) =>
  page.evaluate(([c, p]) => (window as any).__s.getState().executeCommand({ id: 'qa39', command: c, params: p }, 'mcp'), [command, params] as const);

const pieza = (page: Page, id: string) => page.evaluate((i) => {
  const s = (window as any).__s.getState();
  const o = s.objects.find((x: any) => x.id === i);
  return { name: o.name, visible: o.visible, locked: Boolean(o.locked), position: o.position, scale: o.scale, colores: new Set(o.mesh.faceColors ?? []).size, pasos: s.past.length };
}, id);

test('transformar por comando aplica nombre, visibilidad y pose en un solo paso de deshacer', async ({ page }) => {
  const errs = await abrir(page, 1024, 768);
  const id = await crear(page, 'box', { width: 20, height: 20, depth: 20 });
  const antes = await pieza(page, id);
  const res = await mandar(page, 'transform_object', { objectId: id, name: 'Base nueva', scale: [2, 1, 1], position: [30, 10, 0], visible: false });
  expect(res).toMatchObject({ ok: true, result: { name: 'Base nueva', visible: false, position: [30, 10, 0] } });
  // Escena interna con Y hacia arriba: [x, y, z] del usuario es [x, z, -y].
  const despues = await pieza(page, id);
  expect(despues).toMatchObject({ name: 'Base nueva', visible: false, scale: [2, 1, 1], pasos: antes.pasos + 1 });
  expect(despues.position[0]).toBeCloseTo(30);
  expect(Math.abs(despues.position[2])).toBeCloseTo(10);
  await page.evaluate(() => (window as any).__s.getState().undo());
  expect(await pieza(page, id)).toMatchObject({ name: antes.name, visible: true, scale: [1, 1, 1], position: antes.position });
  // Bloqueada: solo se puede desbloquear.
  await mandar(page, 'transform_object', { objectId: id, locked: true });
  expect(await mandar(page, 'transform_object', { objectId: id, name: 'Otro' })).toMatchObject({ ok: false, errorCode: 'locked' });
  expect(await pieza(page, id)).toMatchObject({ name: antes.name, locked: true });
  expect(await mandar(page, 'transform_object', { objectId: id, locked: false })).toMatchObject({ ok: true });
  expect((await pieza(page, id)).locked).toBe(false);
  expect(errs, errs.join('\n')).toEqual([]);
});

test('desagrupar un grupo bloqueado se rechaza con `locked` y el motivo que muestra la app; el grupo sigue', async ({ page }) => {
  const errs = await abrir(page, 1024, 768);
  const ids = [await crear(page, 'box', undefined, [0, 0, 0]), await crear(page, 'box', undefined, [60, 0, 0])];
  const grupo = await page.evaluate((all) => {
    const s = (window as any).__s.getState();
    const g = s.groupObjects(all);
    s.setGroupFlag(g.id, 'locked', true);
    return g.id as string;
  }, ids);
  const res = await mandar(page, 'ungroup', { groupId: grupo });
  expect(res).toMatchObject({ ok: false, errorCode: 'locked' });
  const { grupos, avisos } = await page.evaluate(() => {
    const s = (window as any).__s.getState();
    return { grupos: s.groups.map((g: any) => g.id), avisos: s.toastHistory.map((t: any) => t.text) };
  });
  expect(grupos).toEqual([grupo]);
  expect(avisos).toContain((res as { error: string }).error);
  expect(await mandar(page, 'ungroup', { groupId: 'nada' })).toMatchObject({ ok: false, errorCode: 'not-found' });
  expect(errs, errs.join('\n')).toEqual([]);
});

test('pintar un punto que no toca la pieza se rechaza y no la cambia; sobre la cara, pinta', async ({ page }) => {
  const errs = await abrir(page, 1024, 768);
  const id = await crear(page, 'box', { width: 20, height: 20, depth: 20 });
  const antes = await pieza(page, id);
  const fuera = await mandar(page, 'paint_object', { objectId: id, color: '#ff0000', localPoint: [200, 0, 0] });
  expect(fuera).toMatchObject({ ok: false, errorCode: 'precondition' });
  expect(await pieza(page, id)).toEqual(antes);
  expect(await mandar(page, 'paint_object', { objectId: id, color: '#ff0000', localPoint: [10, 0, 10] })).toMatchObject({ ok: true });
  expect(await pieza(page, id)).toMatchObject({ pasos: antes.pasos + 1, colores: 2 });
  expect(errs, errs.join('\n')).toEqual([]);
});

test('exportar con un negativo que atraviesa la pieza: lo avisan el comando y el diálogo, y el archivo sale igual', async ({ page }) => {
  test.setTimeout(120_000);
  const errs = await abrir(page, 1024, 768);
  const cubo = await crear(page, 'box', { width: 20, height: 20, depth: 20 }, [0, 0, 0]);
  const broca = await crear(page, 'cylinder', { radiusTop: 3, radiusBottom: 3, height: 40 }, [0, 0, 0]);
  await mandar(page, 'transform_object', { objectId: cubo, name: 'Cubo' });
  await mandar(page, 'transform_object', { objectId: broca, name: 'Broca' });
  await mandar(page, 'set_object_role', { objectIds: [broca], role: 'negative' });
  const res = await mandar(page, 'export_stl', { returnBytes: true }) as { result: { triangleCount: number }; warnings: unknown[] };
  expect(res).toMatchObject({ ok: true, result: { triangleCount: 12 }, warnings: [{ code: 'EXPORT_NEGATIVE_NOT_APPLIED', params: { names: 'Broca', pieces: 'Cubo' } }] });

  const aviso = page.getByText(/Cubo sale sin el hueco de Broca/);
  await expect(aviso).toHaveCount(0);
  await page.getByRole('button', { name: 'Exportar', exact: true }).first().click();
  const dialogo = page.getByRole('dialog', { name: 'Exportar modelo' });
  await dialogo.getByRole('radio', { name: /^STL/ }).check({ force: true });
  const [descarga] = await Promise.all([page.waitForEvent('download'), dialogo.getByRole('button', { name: /^Exportar \S+\.stl$/ }).click()]);
  const bytes = readFileSync(await descarga.path());
  expect(bytes.readUInt32LE(80)).toBe(12);
  await expect(aviso.first()).toBeVisible();

  // Con la resta aplicada ya no hay de qué avisar.
  expect(await mandar(page, 'boolean_operation', { operation: 'subtract', targetId: cubo, toolIds: [broca] })).toMatchObject({ ok: true });
  expect(await mandar(page, 'export_stl', { returnBytes: true })).not.toHaveProperty('warnings');
  expect(errs, errs.join('\n')).toEqual([]);
});
