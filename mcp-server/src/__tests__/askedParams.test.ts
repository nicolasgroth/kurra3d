/**
 * @file mcp-server/src/__tests__/askedParams.test.ts
 * @description Lo que se pide en una herramienta se cumple o se rechaza, igual con la app y sin ella: los argumentos que
 * no declara no se ignoran, y la app lee todos los que sí declara (nombre, colocación, límites, material).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { Euler, Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { useKuraStore } from '../../../src/store/useKuraStore';
import { exactWorldBounds } from '../../../src/core/scene/meshBox';
import { computeObjectWorldCenter } from '../../../src/core/scene/sceneObjects';
import { MODES, openSide, type Side } from './liveParityTestUtils.js';
import { session } from './mcpSessionTestUtils.js';

type Piece = { id: string; name: string; role?: string; position: number[] };
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>';
const { executeCommand } = useKuraStore.getState();
afterEach(() => useKuraStore.setState({ executeCommand }));

const scene = async (side: Side) => (await side.call('kura_get_scene_state')).result.objects as Piece[];

describe.each(MODES)('lo pedido se cumple o se rechaza, %s', (mode) => {
  it.each([{ dropToBed: true }, { centerOnBed: true }, { role: 'negative' }, { colour: 'x' }])('mover con %j se rechaza entero y lo nombra', async (extra) => {
    const side = await openSide(mode);
    const objectId = await side.box();
    const before = await scene(side);
    const res = await side.call('kura_transform_object', { objectId, position: [30, -10, 50], ...extra });
    expect(res.isError).toBe(true);
    expect(res.text).toContain(Object.keys(extra)[0]);
    expect(await scene(side)).toEqual(before);
  });

  it('una medida que la primitiva no tiene se rechaza', async () => {
    const side = await openSide(mode);
    const res = await side.call('kura_create_primitive', { primitiveType: 'box', params: { width: 10, largo: 40 } });
    expect(res.isError).toBe(true);
    expect(res.text).toContain('largo');
  });

  it('la booleana con `keepTools` deja las piezas y con `resultName` nombra el resultado', async () => {
    const side = await openSide(mode);
    const [target, tool] = [await side.box(20), await side.box(10)];
    const res = await side.call('kura_boolean_operation', { operation: 'subtract', targetId: target, toolIds: [tool], keepTools: true, resultName: 'Final' });
    expect(res.isError, res.text).toBe(false);
    const { resultId, consumedIds } = res.result as { resultId: string; consumedIds: string[] };
    expect(consumedIds).toEqual([]);
    expect(res.text).not.toContain('PARAMETERS_LOST');
    const objects = await scene(side);
    expect(objects.map((o) => o.id).sort()).toEqual([target, tool, resultId].sort());
    expect(objects.find((o) => o.id === resultId)!.name).toBe('Final');
  });

  it('la envolvente de una sola pieza usa esa, aunque haya otra seleccionada', async () => {
    const side = await openSide(mode);
    const small = await side.box(20);
    await side.box(50);
    const res = await side.call('kura_convex_hull', { objectIds: [small] });
    expect(res.isError, res.text).toBe(false);
    expect(res.text).toMatch(/"volumeMm3": ?(8000|7999\.9)/);
  });

  it('sin `placement` las piezas nuevas no se enciman, tampoco un negativo con un sólido seleccionado', async () => {
    const side = await openSide(mode);
    for (const extra of [{}, {}, { role: 'negative' }]) {
      await side.call('kura_create_primitive', { primitiveType: 'box', params: { width: 20, depth: 20, height: 20 }, ...extra });
    }
    const [a, b, hole] = (await scene(side)).map((o) => o.position);
    expect([a, b, hole]).toEqual([[0, 0, 0], [25, 0, 0], [-25, 0, 0]]);
  });

  it('un agujero roscado con `targetId` queda centrado en la cara superior de esa pieza', async () => {
    const side = await openSide(mode);
    const targetId = await side.box(30, { position: [50, 20, 0] });
    await side.box();
    const res = await side.call('kura_create_thread', { kind: 'hole', diameterMm: 8, lengthMm: 10, targetId });
    expect(res.isError, res.text).toBe(false);
    const [x, y, z] = (await scene(side)).find((o) => o.role === 'negative')!.position;
    expect([x, y]).toEqual([50, 20]);
    expect(z).toBeCloseTo(20.5, 1);
  });

  it.each([
    ['union', 'Union of 3 parts'], ['intersect', 'Intersection of 3 parts'], ['subtract', 'A − B − C'],
  ])('sin nombre, el resultado de %s se llama igual con la app y sin ella', async (operation, wanted) => {
    const side = await openSide(mode);
    const [targetId, ...toolIds] = [
      await side.box(20, { name: 'A' }), await side.box(10, { name: 'B', position: [10, 0, 0] }), await side.box(10, { name: '− C', position: [10, 0, 5] }),
    ];
    await side.call('kura_boolean_operation', { operation, targetId, toolIds });
    expect((await scene(side)).map((o) => o.name)).toEqual([wanted]);
  });

  it('sin nombre, un SVG se llama igual con la app y sin ella', async () => {
    const side = await openSide(mode);
    const res = await side.call('kura_import_svg', { svgContent: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0H10V10H0Z"/></svg>' });
    expect(res.isError, res.text).toBe(false);
    expect((await scene(side)).map((o) => o.name)).toEqual(['SVG']);
  });

  it.each([
    ['kura_add_keyhole', { screwMm: 4 }], ['kura_add_cable_pass', { shape: 'round', widthMm: 6 }],
  ])('%s sirve también en una pieza oculta', async (tool, args) => {
    const side = await openSide(mode);
    const hostId = await side.box(60);
    await side.call('kura_transform_object', { objectId: hostId, visible: false });
    const res = await side.call(tool, { hostId, face: 'front', ...args });
    expect(res.isError, res.text).toBe(false);
  });

  it('las piezas de un molde quedan apoyadas en la cama', async () => {
    const side = await openSide(mode);
    await side.call('kura_generate_mold', { objectId: await side.box(), mode: 'core_cavity', cavityWallMm: 3 });
    expect((await scene(side)).slice(1).map((o) => o.position[2])).toEqual([0, 0]);
  });

  it('tras ajustar a la cama, la escena informa las medidas nuevas', async () => {
    const side = await openSide(mode);
    await side.call('kura_fit_to_bed', { objectIds: [await side.box(20)], dryRun: false, alternative: 'scale', bedWidthMm: 20, bedDepthMm: 20, bedHeightMm: 20, marginMm: 2.5 });
    expect((await side.call('kura_get_scene_state')).text).toMatch(/"volumeMm3": ?(3375|3374\.9|3375\.0)/);
  });

  it('el nombre pedido es el del resultado: rosca y envolvente', async () => {
    const side = await openSide(mode);
    const id = await side.box();
    await side.call('kura_create_thread', { kind: 'nut', diameterMm: 8, name: 'Mi tuerca' });
    await side.call('kura_convex_hull', { objectIds: [id], name: 'Mi funda' });
    expect((await scene(side)).map((o) => o.name)).toEqual(expect.arrayContaining(['Mi tuerca', 'Mi funda']));
  });

  it.each([
    ['kura_create_thread', { kind: 'nut', diameterMm: 8 }],
    ['kura_import_svg', { svgContent: SVG }],
  ])('%s con `placement: origin` queda en el centro aunque esté ocupado', async (tool, args) => {
    const side = await openSide(mode);
    const box = await side.box();
    for (const [placement, centered] of [['origin', true], ['free', false]] as const) {
      expect((await side.call(tool, { ...args, placement })).isError).toBe(false);
      const [x, y] = (await scene(side)).at(-1)!.position;
      expect(Math.hypot(x, y) < 1e-3, placement).toBe(centered);
    }
    expect((await scene(side))[0].id).toBe(box);
  });

  it('el molde con `placement: origin` queda sobre la pieza', async () => {
    const side = await openSide(mode);
    const objectId = await side.box();
    for (const [placement, over] of [['origin', true], ['free', false]] as const) {
      const before = (await scene(side)).length;
      expect((await side.call('kura_generate_mold', { objectId, mode: 'direct_1part', placement })).isError).toBe(false);
      const [x, y] = (await scene(side))[before].position;
      expect(Math.hypot(x, y) < 5, placement).toBe(over);
    }
  });

  it('detectar estructuras respeta `maxRegions`, también después de una detección completa', async () => {
    const side = await openSide(mode);
    const objectIds: string[] = [];
    for (const x of [-60, -20, 20, 60]) objectIds.push(await side.box(20, { position: [x, 0, 10] }));
    const res = await side.call('kura_boolean_operation', { operation: 'union', targetId: objectIds[0], toolIds: objectIds.slice(1) });
    expect(res.isError, res.text).toBe(false);
    const objectId = res.result.resultId;
    const regions = async (args: Record<string, unknown>) => (await side.call('kura_detect_structures', { objectId, creaseAngleDeg: 30, ...args })).result.regions.length as number;
    const all = await regions({});
    expect(all).toBeGreaterThan(2);
    expect(await regions({ maxRegions: 2 })).toBeLessThanOrEqual(2);
    expect(await regions({})).toBe(all);
  });

  it('el peso se calcula con el material pedido', async () => {
    const side = await openSide(mode);
    const objectId = await side.box();
    const weight = async (args: Record<string, unknown>) => (await side.call('kura_analyze_printability', { objectId, ...args })).result.estimatedWeightGrams as number;
    expect(await weight({ materialPreset: 'abs' })).toBeLessThan(await weight({ materialPreset: 'pla_matte' }));
  });

  it('seis exportaciones a la vez al mismo archivo terminan bien', async () => {
    const side = await openSide(mode);
    await side.box();
    const all = await Promise.all(Array.from({ length: 6 }, () => side.call('kura_export_stl', { outputPath: 'a.stl' })));
    expect(all.filter((r) => r.isError).map((r) => r.text)).toEqual([]);
  });
});

it('el pincel de `kura_paint_object` mide 5 mm aunque la persona tenga otro en su panel', async () => {
  const side = await openSide('con la app');
  useKuraStore.setState({ paintRadiusMm: 1 });
  const res = await side.call('kura_paint_object', { objectId: await side.box(20), color: '#ff0000', localPoint: [0, 0, 23] });
  useKuraStore.setState({ paintRadiusMm: 5 });
  expect(res.isError, res.text).toBe(false);
});

describe('la app lee todos los argumentos que declara la herramienta', () => {
  /** Lo mismo que otro argumento que la app sí lee (`id`, `type`…), que el servidor envía al lado. */
  const ALIASES = new Set(['objectId', 'primitiveType', 'units']);
  const bed = { bedWidthMm: 200, bedDepthMm: 200, bedHeightMm: 200, marginMm: 5 };

  /** Los que no se pueden pedir junto con los demás de su fila. */
  const APART: Record<string, string[]> = {
    kura_create_thread: ['targetId'], kura_fit_to_bed: ['alternative'], kura_simplify_mesh: ['targetTriangles', 'targetPercent'],
  };

  it.each<[tool: string, args: Record<string, unknown>]>([
    ['kura_create_primitive', { primitiveType: 'box', params: { width: 10 }, name: 'A', position: [0, 0, 5], rotation: [0, 0, 0], scale: [1, 1, 1], color: '#ff0000', isHole: false, role: 'solid', placement: 'origin' }],
    ['kura_create_thread', { kind: 'bolt', diameterMm: 8, pitchMm: 1.25, lengthMm: 10, clearanceMm: 0.2, includeHead: true, name: 'A', placement: 'free' }],
    ['kura_import_svg', { svgContent: SVG, name: 'A', depth: 3, targetWidth: 20, curveSegments: 8, placement: 'free' }],
    ['kura_transform_object', { position: [0, 0, 10], rotation: [0, 0, 0], scale: [1, 1, 1], name: 'A', isHole: false, visible: true, locked: false }],
    ['kura_hollow_object', { wallThickness: 2, drainHole: true, drainHoleRadius: 2 }],
    ['kura_plane_cut', { axis: 'z', offset: 0, connectorType: 'dowel', connectorSize: 4, connectorDepth: 5, tolerance: 0.2, connectorCount: 2, keepMode: 'both', keptHalfPlacement: 'inPlace' }],
    ['kura_generate_mold', { mode: 'direct_2part', wallMarginMm: 6, boxWallMm: 3, splitAxis: 'y', pourSpout: true, pourSpoutRadiusMm: 4, keyToleranceMm: 0.2, cavityWallMm: 3, placement: 'free' }],
    ['kura_analyze_printability', { materialPreset: 'abs', infillPercent: 20, overhangAngleDeg: 45 }],
    ['kura_detect_structures', { creaseAngleDeg: 30, minRegionPercent: 1, maxRegions: 5 }],
    ['kura_colorize_structures', { creaseAngleDeg: 30 }],
    ['kura_refine_mesh', { targetEdgeLengthMm: 8, smooth: false }],
    ['kura_fit_to_bed', { dryRun: true, ...bed }],
    ['kura_orient_for_print', { overhangAngleDeg: 45, ignoreBed: false, language: 'es', ...bed }],
    ['kura_repair_mesh', { maxHoleMm: 5, weldMm: 0.01, removeTinyShells: true }],
    ['kura_apply_texture', { pattern: 'knurling', depth: 0.5, scale: 2 }],
    ['kura_project_on_surface', { kind: 'text', text: 'A', svgContent: SVG, mode: 'emboss', axis: '+z', widthMm: 10, depthMm: 1, colorHex: '#ff0000', offsetU: 1, offsetV: 1 }],
    ['kura_smooth_mesh', { strength: 0.5, iterations: 2, preserveSharpEdges: true, sharpAngleDeg: 40, zoneColor: '#ff0000', falloffRings: 1, allowVolumeChange: true }],
    ['kura_simplify_mesh', { dryRun: true, mode: 'tolerance', toleranceMm: 0.1, onDestructive: 'force', allowDestructive: false }],
    ['kura_paint_object', { color: '#ff0000', localPoint: [0, 0, 20] }],
  ])('%s', async (tool, args) => {
    const read = new Set<string>();
    let sent: Record<string, unknown> = {};
    useKuraStore.setState({
      executeCommand: (request, source) => {
        read.clear();
        sent = { ...(request.params as Record<string, unknown>) };
        const params = new Proxy(sent, {
          get: (target, key) => (read.add(String(key)), Reflect.get(target, key)),
          has: (target, key) => (read.add(String(key)), Reflect.has(target, key)),
        });
        return executeCommand({ ...request, params } as typeof request, source);
      },
    });
    const side = await openSide('con la app');
    const objectId = await side.box();
    // Suavizar solo una zona pide que esté pintada.
    if ('zoneColor' in args) await side.call('kura_paint_object', { objectId, color: args.zoneColor, localPoint: [0, 0, 20] });
    const creates = /create|import/.test(tool);
    const reply = await side.call(tool, creates ? args : tool === 'kura_fit_to_bed' ? { objectIds: [objectId], ...args } : { objectId, ...args });
    expect(reply.isError, reply.text).toBe(false);
    expect(Object.keys(args).filter((name) => !(name in sent))).toEqual([]);
    // La fila los trae todos: un argumento nuevo sin probar hace fallar esto.
    const { client } = await session();
    const declared = Object.keys((await client.listTools()).tools.find((t) => t.name === tool)!.inputSchema.properties!);
    expect(declared.filter((name) => !(name in args) && !/^objectIds?$/.test(name))).toEqual(APART[tool] ?? []);
    expect(Object.keys(args).filter((name) => !read.has(name) && !ALIASES.has(name))).toEqual([]);
  });
});

describe('un agujero roscado con `targetId` sobre una pieza escalada o inclinada', () => {
  it.each<[string, Record<string, unknown>]>([
    ['con escala 2 en Z', { scale: [1, 1, 2] }],
    ['girada 30° en X', { rotation: [Math.PI / 6, 0, 0] }],
    ['escalada y girada', { scale: [1.5, 1, 2], rotation: [Math.PI / 6, 0, 0] }],
    ['acostada, de 30 × 30 × 100', { scale: [1, 1, 10 / 3], rotation: [Math.PI / 2, 0, 0] }],
    ['ancha y baja, girada en dos ejes y levantada', { scale: [2, 1, 0.5], rotation: [0.4, 0.3, 0], position: [-20, 15, 40] }],
  ])('%s: queda en el mismo lugar con la app y sin ella, y abre la superficie', async (_how, pose) => {
    const placed = [];
    for (const mode of MODES) {
      const side = await openSide(mode);
      const targetId = await side.box(30, { position: [50, 20, 0] });
      expect((await side.call('kura_transform_object', { objectId: targetId, ...pose })).isError).toBe(false);
      const res = await side.call('kura_create_thread', { kind: 'hole', diameterMm: 8, lengthMm: 10, targetId });
      expect(res.isError, res.text).toBe(false);
      const target = side.objects().find((o) => o.id === targetId)!;
      const hole = exactWorldBounds(side.objects().find((o) => o.role === 'negative')!);
      placed.push(hole);
      const center = computeObjectWorldCenter(target);
      expect((hole.minX + hole.maxX) / 2).toBeCloseTo(center[0], 2);
      expect((hole.minZ + hole.maxZ) / 2).toBeCloseTo(center[2], 2);
      // Su tope asoma 0,5 mm sobre lo más alto de la superficie en su contorno: la menor altura entre las caras de la caja.
      const faces = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)].flatMap((axis, k) => {
        const n = axis.applyEuler(new Euler(...target.rotation));
        return Math.abs(n.y) < 1e-6 ? [] : [{ n: n.multiplyScalar(Math.sign(n.y)), half: 15 * Math.abs(target.scale[k]) }];
      });
      const reach = (hole.maxX - hole.minX) / 2;
      const rim = Array.from({ length: 360 }, (_, d) => [Math.cos((d * Math.PI) / 180) * reach, Math.sin((d * Math.PI) / 180) * reach]);
      const surface = Math.max(...rim.map(([dx, dz]) => Math.min(...faces.map(({ n, half }) => (half - n.x * dx - n.z * dz) / n.y))));
      expect(Math.abs(hole.maxY - 0.5 - center[1] - surface)).toBeLessThan(0.1);
      expect((await side.call('kura_boolean_operation', { operation: 'subtract', targetId, toolIds: [res.result.id] })).isError).toBe(false);
    }
    for (const key of ['minX', 'maxX', 'minY', 'maxY', 'minZ', 'maxZ'] as const) expect(placed[1][key], key).toBeCloseTo(placed[0][key], 2);
  });
});
