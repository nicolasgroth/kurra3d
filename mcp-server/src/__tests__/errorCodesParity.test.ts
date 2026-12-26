/**
 * @file mcp-server/src/__tests__/errorCodesParity.test.ts
 * @description La misma llamada que no se puede hacer responde un error con el mismo código con la app conectada (por el
 * puente real) y sin ella. Sin la app, además, todo rechazo trae código: solo lectura, límite de llamadas, lo que
 * necesita la app abierta y un fallo del disco.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MODES, openSide, type Side } from './liveParityTestUtils.js';

type Call = [tool: string, args: Record<string, unknown>];
/** Prepara la escena y devuelve la llamada que se rechaza. */
type Case = (side: Side) => Promise<Call>;

const RED = '#ff0000';
const locked = async (side: Side) => {
  const objectId = await side.box();
  await side.call('kura_transform_object', { objectId, locked: true });
  return objectId;
};
const reference = async (side: Side) => {
  const id = await side.box();
  await side.call('kura_set_object_role', { objectIds: [id], role: 'reference' });
  return id;
};
const negative = (side: Side) => side.box(10, { role: 'negative', isHole: true });
const far = (side: Side) => side.box(20, { position: [90, 0, 10] });

const CASES: Array<[what: string, code: string, make: Case]> = [
  ['borrar una pieza que no existe', 'not-found', async () => ['kura_delete_object', { objectId: 'nada' }]],
  ['mover una pieza que no existe', 'not-found', async () => ['kura_transform_object', { objectId: 'nada', position: [0, 0, 0] }]],
  ['borrar una pieza bloqueada', 'locked', async (s) => ['kura_delete_object', { objectId: await locked(s) }]],
  ['ahuecar una pieza bloqueada', 'locked', async (s) => ['kura_hollow_object', { objectId: await locked(s), wallThickness: 2 }]],
  ['ahuecar con una pared más gruesa que la pieza', 'HOLLOW_WALL_TOO_THICK', async (s) => ['kura_hollow_object', { objectId: await s.box(), wallThickness: 15 }]],
  ['cortar por fuera de la pieza', 'CUT_PLANE_OUTSIDE', async (s) => ['kura_plane_cut', { objectId: await s.box(), axis: 'z', offset: 500 }]],
  ['restar una pieza que no toca', 'BOOLEAN_NO_EFFECT', async (s) => ['kura_boolean_operation', { operation: 'subtract', targetId: await s.box(), toolIds: [await far(s)] }]],
  ['intersectar piezas que no se tocan', 'BOOLEAN_NO_EFFECT', async (s) => ['kura_boolean_operation', { operation: 'intersect', targetId: await s.box(), toolIds: [await far(s)] }]],
  ['unir una pieza consigo misma', 'precondition', async (s) => { const id = await s.box(); return ['kura_boolean_operation', { operation: 'union', targetId: id, toolIds: [id] }]; }],
  ['restar dos veces la misma pieza', 'invalid-params', async (s) => { const b = await s.box(10); return ['kura_boolean_operation', { operation: 'subtract', targetId: await s.box(), toolIds: [b, b] }]; }],
  ['envolver una referencia con otra pieza seleccionada', 'precondition', async (s) => { const id = await reference(s); await s.box(); return ['kura_convex_hull', { objectIds: [id] }]; }],
  ['unir con una referencia', 'precondition', async (s) => ['kura_boolean_operation', { operation: 'union', targetId: await s.box(), toolIds: [await reference(s)] }]],
  ['ahuecar una referencia', 'precondition', async (s) => ['kura_hollow_object', { objectId: await reference(s), wallThickness: 2 }]],
  ['separar por color una pieza sin pintar', 'precondition', async (s) => ['kura_split_by_color', { objectId: await s.box() }]],
  ['separar por color una pieza de un solo color', 'precondition', async (s) => {
    const objectId = await s.box();
    await s.call('kura_paint_object', { objectId, color: RED });
    return ['kura_split_by_color', { objectId }];
  }],
  ['pintar un punto que no toca la pieza', 'precondition', async (s) => ['kura_paint_object', { objectId: await s.box(), color: RED, localPoint: [100, 100, 100] }]],
  ['extraer una subestructura que no existe', 'not-found', async (s) => ['kura_extract_structure', { objectId: await s.box(), regionId: 'nada' }]],
  ['elegir una impresora que no existe', 'not-found', async () => ['kura_set_printer_profile', { profileId: 'nada' }]],
  ['distribuir con otra separación', 'invalid-params', async (s) => ['kura_align_objects', { objectIds: [await s.box()], mode: 'arrange_grid', spacingMm: 33 }]],
  ['un agujero roscado sobre una pieza que no existe', 'not-found', async () => ['kura_create_thread', { kind: 'hole', diameterMm: 8, targetId: 'nada' }]],
  ['un agujero roscado sobre una pieza bloqueada', 'locked', async (s) => ['kura_create_thread', { kind: 'hole', diameterMm: 8, targetId: await locked(s) }]],
  ['un agujero roscado sobre una referencia', 'precondition', async (s) => ['kura_create_thread', { kind: 'hole', diameterMm: 8, targetId: await reference(s) }]],
  ['un perno sobre una pieza', 'invalid-params', async (s) => ['kura_create_thread', { kind: 'bolt', diameterMm: 8, targetId: await s.box() }]],
  ['una medida de otra primitiva', 'invalid-params', async () => ['kura_create_primitive', { primitiveType: 'sphere', params: { width: 10 } }]],
  ['bordes en una primitiva que no los tiene', 'invalid-params', async () => ['kura_create_primitive', { primitiveType: 'sphere', params: { edgeStyle: 'round' } }]],
  ['bordes verticales en un cilindro', 'invalid-params', async () => ['kura_create_primitive', { primitiveType: 'cylinder', params: { edgeStyle: 'round', edgeScope: 'vertical' } }]],
  ['editar con una medida de otra primitiva', 'invalid-params', async (s) => ['kura_update_primitive_params', { objectId: await s.box(), params: { radius: 5 } }]],
  ['proyectar un texto sin decir cuál', 'PROJECTION_EMPTY_TEXT', async (s) => ['kura_project_on_surface', { objectId: await s.box(), kind: 'text', mode: 'emboss' }]],
  ['proyectar un SVG sin contenido', 'PROJECTION_EMPTY_SVG', async (s) => ['kura_project_on_surface', { objectId: await s.box(), kind: 'svg', mode: 'emboss' }]],
  ['orientar una pieza bloqueada', 'locked', async (s) => ['kura_orient_for_print', { objectId: await locked(s) }]],
  ['orientar un negativo', 'precondition', async (s) => ['kura_orient_for_print', { objectId: await negative(s) }]],
  ['girar una referencia', 'precondition', async (s) => ['kura_apply_orientation', { objectId: await reference(s), quaternion: [0, 0, 0, 1] }]],
  ['cambiar el rol sin decir cuál', 'invalid-params', async (s) => ['kura_set_object_role', { objectIds: [await s.box()] }]],
  ['cambiar el rol de varias con una bloqueada', 'locked', async (s) => ['kura_set_object_role', { objectIds: [await s.box(), await locked(s)], role: 'negative' }]],
  ['exportar una escena vacía', 'precondition', async () => ['kura_export_stl', { outputPath: 'a.stl' }]],
  ['exportar una pieza que no existe', 'not-found', async (s) => { await s.box(); return ['kura_export_3mf', { outputPath: 'a.3mf', objectIds: ['nada'] }]; }],
  ['exportar una placa que no existe', 'not-found', async (s) => { await s.box(); return ['kura_export_obj', { outputPath: 'a.obj', plateId: 'nada' }]; }],
  ['exportar con un argumento que no existe', 'invalid-params', async (s) => { await s.box(); return ['kura_export_3mf', { outputPath: 'a.3mf', scale: 2 }]; }],
  ['exportar con un nombre demasiado largo', 'invalid-params', async (s) => { await s.box(); return ['kura_export_stl', { outputPath: `${'a'.repeat(300)}.stl` }]; }],
  ['exportar fuera de la carpeta', 'invalid-params', async (s) => { await s.box(); return ['kura_export_stl', { outputPath: '../a.stl' }]; }],
];

describe.each(CASES)('%s', (_what, code, make) => {
  it.each(MODES)(`${code}, %s`, async (mode) => {
    const side = await openSide(mode);
    const [tool, args] = await make(side);
    const before = (await side.call('kura_get_scene_state')).result;
    const res = await side.call(tool, args);
    expect(res, res.text).toMatchObject({ isError: true, code });
    expect((await side.call('kura_get_scene_state')).result).toEqual(before);
    // El texto empieza con el mismo código y sigue con un motivo.
    expect(res.text).toMatch(new RegExp(`^\\[${code}\\] \\S.{10}`));
  });
});

describe('rechazos del propio servidor', () => {
  it.each(MODES)('en solo lectura, `read-only`, %s', async (mode) => {
    const side = await openSide(mode, { readOnly: true });
    expect(await side.call('kura_create_primitive', { primitiveType: 'box' })).toMatchObject({ isError: true, code: 'read-only' });
    expect(await side.call('kura_export_stl', { outputPath: 'a.stl' })).toMatchObject({ isError: true, code: 'read-only' });
    expect((await side.call('kura_get_scene_state')).isError).toBe(false);
  });

  it('al pasar el límite de llamadas por minuto, `busy`', async () => {
    const side = await openSide('sin la app', { rateLimitPerMin: 1 });
    expect((await side.call('kura_get_scene_state')).isError).toBe(false);
    expect(await side.call('kura_get_scene_state')).toMatchObject({ isError: true, code: 'busy' });
  });

  it('lo que necesita la app abierta, `precondition`', async () => {
    const side = await openSide('sin la app');
    const calls: Call[] = [
      ['kura_ungroup', { groupId: 'g' }], ['kura_group_objects', { objectIds: [await side.box()] }], ['kura_capture_viewport', {}],
    ];
    for (const [tool, args] of calls) expect(await side.call(tool, args), tool).toMatchObject({ isError: true, code: 'precondition' });
  });

  it('un destino que no se puede escribir trae código', async () => {
    const side = await openSide('sin la app');
    await side.box();
    await mkdir(join(side.exportDir, 'a.stl'));
    expect(await side.call('kura_export_stl', { outputPath: 'a.stl' })).toMatchObject({ isError: true, code: 'invalid-params' });
  });
});
