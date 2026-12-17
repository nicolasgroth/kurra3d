/**
 * @file src/engine/__tests__/threeMfPiecesExport.test.ts
 * @description Escritor 3MF con cada pieza como un objeto con sus partes (lote feat/exportar-piezas-3mf): criterio 1 (3
 * piezas de dos partes + 2 sueltas = 5 ítems de build; al releer, mismos vínculos, colores y posiciones), criterio 2
 * (una `<part>` por parte con el extrusor de su color) y las reglas de borde (una sola parte visible, partes en placas
 * distintas, agregados y negativos; nombre y extrusor del contenedor de la parte principal), más el 3MF de escena (`kura_scene.json` sigue apuntando a las mallas).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { BRAND } from '../../brand';
import { importPieceRefs } from '../../core/scene/pieceLinks';
import { applyTransformToMesh } from '../primitives';
import { exportSceneTo3MF } from '../io/threeMfExport';
import { read3MF } from '../io/threeMfImport';
import { piecePartGroups } from '../io/threeMfPieces';
import type { SceneObject } from '../../types/kura';
import { BASE_COLOR, LOGO_COLOR, LOOSE_COLOR, linkedScene, part, piece, writerCases } from './piecesExportScenes';

const files = (bytes: Uint8Array) => {
  const zip = unzipSync(bytes);
  return { model: strFromU8(zip['3D/3dmodel.model']), settings: strFromU8(zip['Metadata/model_settings.config']) };
};
const buildItems = (model: string) => [...model.matchAll(/<item objectid="(\d+)"/g)].map((m) => m[1]);
/** Contenedores: id y los ids de malla de sus componentes. */
const containers = (model: string) =>
  [...model.matchAll(/<object id="(\d+)" type="model" name="([^"]*)">\s*<components>([\s\S]*?)<\/components>/g)]
    .map((m) => ({ id: m[1], name: m[2], parts: [...m[3].matchAll(/objectid="(\d+)"/g)].map((c) => c[1]) }));
/** Objetos de `model_settings.config` con sus partes (id, nombre y extrusor). */
const settingsObjects = (settings: string) =>
  [...settings.matchAll(/<object id="(\d+)">([\s\S]*?)<\/object>/g)].map((m) => ({
    id: m[1],
    extruder: /<metadata key="extruder" value="(\d+)"\/>\s*(?:<metadata key="filament_slots"[^>]*>\s*)?<part/.exec(m[2])?.[1],
    parts: [...m[2].matchAll(/<part id="(\d+)" subtype="normal_part">\s*<metadata key="name" value="([^"]*)"\/>\s*<metadata key="extruder" value="(\d+)"\/>/g)]
      .map((p) => ({ id: p[1], name: p[2], extruder: Number(p[3]) })),
  }));
const plateInstances = (settings: string) =>
  [...settings.matchAll(/<plate>([\s\S]*?)<\/plate>/g)].map((m) => [...m[1].matchAll(/key="object_id" value="(\d+)"/g)].map((i) => i[1]));

/** Caja mundial (Y-up) de una malla. */
function bounds(positions: ArrayLike<number>) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) for (let a = 0; a < 3; a++) {
    lo[a] = Math.min(lo[a], positions[i + a]);
    hi[a] = Math.max(hi[a], positions[i + a]);
  }
  return [...lo, ...hi];
}
const worldBounds = (o: SceneObject) => bounds(applyTransformToMesh(o.mesh, o.position, o.rotation, o.scale).positions);
const toBuffer = (b: Uint8Array) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;

describe('cada pieza como un objeto con sus partes', () => {
  it('criterio 1: 3 piezas de dos partes y 2 sueltas dan 5 ítems; al releer, mismos vínculos, colores y posiciones', () => {
    const scene = linkedScene();
    const bytes = exportSceneTo3MF(scene, 'mm', undefined, BRAND);
    const { model } = files(bytes);
    expect(buildItems(model)).toHaveLength(5);
    const boxes = containers(model);
    expect(boxes.map((b) => b.parts)).toEqual([['2', '3'], ['5', '6'], ['7', '8']]);
    // Las mallas conservan su id (índice + 2) y los contenedores van después.
    expect(boxes.map((b) => b.id)).toEqual(['10', '11', '12']);
    expect(buildItems(model)).toEqual(['10', '4', '11', '12', '9']);
    expect(model).not.toMatch(/<component [^>]*transform=/);

    const back = read3MF(toBuffer(bytes), 'x.3mf');
    expect(back.parts).toHaveLength(8);
    const refs = importPieceRefs(back.parts.map((p) => ({ model: 0, format: '3mf', group: p.group ?? 0 })), (() => { let n = 0; return () => `r${n++}`; })());
    // Mismos vínculos: cada par (base, logo) comparte vínculo y las sueltas no tienen.
    const byName = new Map(back.parts.map((p, i) => [p.name, { part: p, ref: refs[i] }]));
    for (const o of scene) {
      const got = byName.get(o.name)!;
      expect(got, o.name).toBeDefined();
      expect(got.part.color).toBe(o.color);
      if (o.pieceRef) {
        const mate = scene.find((m) => m !== o && m.pieceRef === o.pieceRef)!;
        expect(got.ref).toBeDefined();
        expect(byName.get(mate.name)!.ref).toBe(got.ref);
      } else expect(got.ref).toBeUndefined();
      // Posición: la caja de la malla leída calza con la del objeto en mundo.
      const a = bounds(got.part.mesh.positions), b = worldBounds(o);
      a.forEach((v, k) => expect(Math.abs(v - b[k])).toBeLessThanOrEqual(1e-6));
    }
    expect(byName.get('Logo 2')!.part.mesh.faceColors?.slice(0, 3)).toEqual(['#ff0000', '#ff0000', LOGO_COLOR]);
  });

  it('criterio 2: model_settings.config trae una <part> por parte con el extrusor de su color', () => {
    const { settings } = files(exportSceneTo3MF(linkedScene(), 'mm', undefined, BRAND));
    const objs = settingsObjects(settings);
    // 2 sueltas + 3 piezas, en el orden del build.
    expect(objs.map((o) => o.id)).toEqual(['10', '4', '11', '12', '9']);
    const black = 1, yellow = 2, gray = 3;
    const pieces = objs.filter((o) => o.parts.length === 2);
    expect(pieces).toHaveLength(3);
    for (const o of pieces) {
      expect(o.extruder).toBe(String(black));
      expect(o.parts.map((p) => p.extruder)).toEqual([black, yellow]);
      expect(o.parts[0].name).toMatch(/^Base /);
      expect(o.parts[1].name).toMatch(/^Logo /);
    }
    expect(objs.find((o) => o.id === '4')!.parts).toEqual([{ id: '4', name: 'Suelta 1', extruder: gray }]);
    // La pieza 2 (logo pintado) declara los tres filamentos que usa; las demás, dos.
    expect(settings).toMatch(/<object id="11">\s*<metadata key="name" value="Base 2"\/>\s*<metadata key="extruder" value="1"\/>\s*<metadata key="filament_slots" value="1,2,4"\/>/);
    expect(settings).toMatch(/<object id="10">\s*<metadata key="name" value="Base 1"\/>\s*<metadata key="extruder" value="1"\/>\s*<metadata key="filament_slots" value="1,2"\/>/);
    // La placa nombra los contenedores, no las mallas de sus partes.
    expect(plateInstances(settings)).toEqual([['10', '4', '11', '12', '9']]);
    expect(settings).toContain('<metadata key="identify_id" value="10"/>');
  });

  it('el contenedor toma nombre y extrusor de la parte principal aunque no sea la primera', () => {
    // El logo (amarillo, extrusor 1) va antes que su base (negra, extrusor 2), que es la de mayor volumen.
    const [base, logo] = piece(1, 0, 0, 'p');
    const { settings } = files(exportSceneTo3MF([logo, base], 'mm', undefined, BRAND));
    const [container] = settingsObjects(settings);
    expect(container.parts.map((p) => [p.name, p.extruder])).toEqual([['Logo 1', 1], ['Base 1', 2]]);
    expect(container.extruder).toBe('2');
    expect(settings).toMatch(/<object id="4">\s*<metadata key="name" value="Base 1"\/>\s*<metadata key="extruder" value="2"\/>/);
  });

  it('borde: una pieza con una sola parte en lo exportado sale suelta, igual que hoy', () => {
    const hiddenLogo = linkedScene().map((o) => (o.name === 'Logo 1' ? { ...o, visible: false } : o));
    const { model } = files(exportSceneTo3MF(hiddenLogo, 'mm'));
    expect(containers(model).map((c) => c.parts)).toEqual([['4', '5'], ['6', '7']]);
    expect(buildItems(model)).toEqual(['2', '3', '9', '10', '8']);
    // Solo la selección de una parte: ningún contenedor.
    const only = linkedScene().filter((o) => o.name === 'Base 1' || o.pieceRef === undefined);
    expect(containers(files(exportSceneTo3MF(only, 'mm')).model)).toEqual([]);
  });

  it('borde: partes de una pieza en placas distintas salen sueltas, cada una en su placa', () => {
    const c = writerCases().find((x) => x.name === 'placas')!;
    const { model, settings } = files(exportSceneTo3MF(c.objects, c.unit, undefined, BRAND, c.scene, c.layout, c.meta, c.slicer));
    // Pieza 1 (A) y pieza 2 (B) juntas; la base de la 3 en B y su logo en A, sueltos.
    expect(containers(model).map((b) => b.parts)).toEqual([['2', '3'], ['5', '6']]);
    expect(plateInstances(settings)).toEqual([['10', '4', '8'], ['11', '7', '9']]);
    // El ítem del contenedor lleva el traslado de su placa; los componentes, ninguno.
    expect(model).toMatch(/<item objectid="11" transform="1 0 0 0 1 0 0 0 1 [-\d.]+ [-\d.]+ 0" \/>/);
    expect(model).not.toMatch(/<component [^>]*transform=/);
  });

  it('borde: agregados y negativos no cambian; el 3MF de escena sigue apuntando a las mallas', () => {
    const c = writerCases().find((x) => x.name === 'escena-completa')!;
    const bytes = exportSceneTo3MF(c.objects, c.unit, undefined, BRAND, c.scene, c.layout, c.meta, c.slicer);
    const { model } = files(bytes);
    // Logo 1 oculto: la base 1 sale suelta. El imán (agregado de la pieza 3) sale suelto como hoy; el hueco, sin ítem.
    const boxes = containers(model);
    expect(boxes.map((b) => b.parts)).toEqual([['4', '5'], ['6', '7']]);
    const names = new Map([...model.matchAll(/<object id="(\d+)" type="model" name="([^"]*)" pid/g)].map((m) => [m[1], m[2]]));
    const items = buildItems(model);
    expect(items.map((id) => names.get(id) ?? boxes.find((b) => b.id === id)?.name)).toEqual(['Base 1', 'Suelta 1', 'Base 2', 'Base 3', 'Suelta 2', 'Iman']);
    const meta = JSON.parse(strFromU8(unzipSync(bytes)['Metadata/kura_scene.json']));
    // Los ids de kura_scene.json son las mallas (índice + 2), como antes.
    expect(meta.objects.map((o: { objectId: string }) => o.objectId)).toEqual(c.objects.map((_, i) => String(i + 2)));
    const back = read3MF(toBuffer(bytes), 'x.3mf');
    expect(back.parts.map((p) => p.name).sort()).toEqual(c.objects.map((o) => o.name).sort());
  });

  it('la regla de qué partes salen juntas: misma pieza, misma placa, dos o más, sin agregados', () => {
    const objs = [
      ...piece(1, 0, 0, 'a'),
      part('Suelta', 12, LOOSE_COLOR, [40, 0, 0]),
      ...piece(2, 80, 0, 'b'),
      part('Agregado', 3, BASE_COLOR, [80, 0, 0], { pieceRef: 'b', metadata: { addon: { kind: 'magnet' } } as unknown as SceneObject['metadata'] }),
      part('Sola', 3, BASE_COLOR, [80, 0, 0], { pieceRef: 'c' }),
    ];
    expect(piecePartGroups(objs)).toEqual([[0, 1], [3, 4]]);
    expect(piecePartGroups(objs, (i) => (i === 4 ? 1 : 0))).toEqual([[0, 1]]);
    expect(piecePartGroups(objs, (i) => (i === 4 ? 'x' : i === 3 ? 'x' : 0))).toEqual([[0, 1], [3, 4]]);
  });
});
