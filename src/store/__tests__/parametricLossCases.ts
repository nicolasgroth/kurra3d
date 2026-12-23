/**
 * @file src/store/__tests__/parametricLossCases.ts
 * @description Tabla de operaciones que dejan una pieza sin edición por parámetros, para `parametricLossGuard.store.test.ts`:
 * cómo preparar la escena, qué piezas los pierden, la acción del store, el comando del bus equivalente y lo que devuelve
 * la acción al cancelar.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { PlaneCutOptions, SceneObject, Vec3 } from '../../types/kura';
import { SMOOTH_UI_DEFAULTS } from '../smoothParams';
import { useKuraStore } from '../useKuraStore';
import { addBox, byId, store } from './storeTestUtils';

export const select = (...ids: string[]) => useKuraStore.setState({ selectedIds: ids });
const text = async () => (await store().createPrimitive('text', { text: 'AB', fontSize: 14, height: 4 }))!;
const sphere = async (radius = 10, position: Vec3 = [0, 0, 0]) => (await store().createPrimitive('sphere', { radius }, { position }))!;

const CUT: PlaneCutOptions = {
  axis: 'x', offset: 0, connectorType: 'none', connectorSize: 4, connectorDepth: 6, connectorCount: 0, tolerance: 0.25, keepMode: 'both',
};
export const BED = { widthMm: 220, depthMm: 220, heightMm: 250 };
const PROJECT = { kind: 'text' as const, text: 'A', mode: 'emboss' as const, axis: '+z' as const, widthMm: 10, depthMm: 1, colorHex: '#ff0000' };

/** Tetraedro de 10 mm en STL de texto. */
function tetraStl(): ArrayBuffer {
  const v = [[0, 0, 0], [10, 0, 0], [0, 10, 0], [0, 0, 10]];
  const body = [[0, 2, 1], [0, 1, 3], [1, 2, 3], [0, 3, 2]]
    .map((f) => `facet normal 0 0 0\nouter loop\n${f.map((i) => `vertex ${v[i].join(' ')}`).join('\n')}\nendloop\nendfacet`).join('\n');
  return new TextEncoder().encode(`solid t\n${body}\nendsolid t\n`).buffer as ArrayBuffer;
}

export interface ParamsLossCase {
  /** Prepara la escena y dice qué piezas se nombran, la acción del store y el comando del bus equivalente. */
  setup: () => Promise<{ lose: SceneObject[]; run: () => unknown; command?: [string, Record<string, unknown>] }>;
  title: string;
  /** Lo que devuelve la acción al cancelar. */
  empty: unknown;
}

export const PARAMS_LOSS_CASES: Record<string, ParamsLossCase> = {
  unir: {
    title: 'Unir quita los parámetros', empty: null,
    setup: async () => {
      const a = await addBox(20), b = await sphere(8, [10, 0, 0]);
      return { lose: [a, b], run: () => store().runBooleanOnSelection('union', a.id, b.id), command: ['boolean_operation', { op: 'union', targetId: a.id, toolId: b.id }] };
    },
  },
  'restar (solo importa la base)': {
    title: 'Restar quita los parámetros', empty: null,
    setup: async () => {
      const a = await addBox(20), b = await sphere(8, [10, 0, 0]);
      return { lose: [a], run: () => store().runBooleanOnSelection('subtract', a.id, b.id), command: ['boolean_operation', { op: 'subtract', targetId: a.id, toolId: b.id }] };
    },
  },
  intersectar: {
    title: 'Intersectar quita los parámetros', empty: null,
    setup: async () => {
      const a = await addBox(20), b = await sphere(8, [10, 0, 0]);
      return { lose: [a, b], run: () => store().runBooleanOnSelection('intersect', a.id, b.id), command: ['boolean_operation', { op: 'intersect', targetId: a.id, toolId: b.id }] };
    },
  },
  'aplicar restas (solo los sólidos)': {
    title: 'Aplicar restas quita los parámetros', empty: false,
    setup: async () => {
      const a = await addBox(20);
      await addBox(8, [10, 0, 0], { role: 'negative' });
      select();
      return { lose: [a], run: () => store().applyHolesOnSolids() };
    },
  },
  combinar: {
    title: 'Combinar en un objeto quita los parámetros', empty: null,
    setup: async () => {
      const a = await addBox(20), b = await addBox(10, [40, 0, 0]);
      return { lose: [a, b], run: () => store().combineObjects([a.id, b.id]), command: ['combine_objects', { objectIds: [a.id, b.id] }] };
    },
  },
  ahuecar: {
    title: 'Ahuecar quita los parámetros', empty: false,
    setup: async () => {
      const a = await addBox(20);
      return { lose: [a], run: () => store().hollowObject(a.id, { enabled: true, wallThickness: 2 }), command: ['hollow_object', { id: a.id, wallThickness: 2 }] };
    },
  },
  simplificar: {
    title: 'Simplificar puede quitar los parámetros', empty: false,
    setup: async () => {
      const a = await sphere();
      return { lose: [a], run: () => store().simplifySelectedMesh(a.id, 0.3), command: ['simplify_mesh', { id: a.id, toleranceMm: 0.3 }] };
    },
  },
  refinar: {
    title: 'Refinar malla quita los parámetros', empty: false,
    setup: async () => {
      const a = await addBox(20);
      return { lose: [a], run: () => store().refineSelectedMesh(a.id, 5), command: ['refine_mesh', { id: a.id, targetEdgeLengthMm: 5 }] };
    },
  },
  suavizar: {
    title: 'Suavizar puede quitar los parámetros', empty: false,
    setup: async () => {
      const a = await sphere();
      return { lose: [a], run: () => store().applySmooth(a.id, { ...SMOOTH_UI_DEFAULTS, keepSharpEdges: false }), command: ['smooth_mesh', { objectId: a.id, iterations: 3, preserveSharpEdges: false }] };
    },
  },
  espejar: {
    title: 'Espejar quita los parámetros', empty: false,
    setup: async () => {
      const a = await addBox(20);
      return { lose: [a], run: () => store().mirrorObject(a.id, 'x'), command: ['mirror_object', { id: a.id, axis: 'x' }] };
    },
  },
  textura: {
    title: 'Aplicar textura quita los parámetros', empty: false,
    setup: async () => {
      const a = await addBox(20);
      return { lose: [a], run: () => store().applyTextureToObject(a.id, { pattern: 'fuzzy', depth: 0.4, scale: 1 }), command: ['apply_texture', { id: a.id, pattern: 'fuzzy', depth: 0.4, scale: 1 }] };
    },
  },
  goma: {
    title: 'Esculpir / Borrar quita los parámetros', empty: undefined,
    setup: async () => {
      const a = await addBox(20);
      return { lose: [a], run: () => store().eraseSphereOnObject(a.id, [10, 20, 10], 4) };
    },
  },
  proyectar: {
    title: 'Proyectar texto o SVG quita los parámetros', empty: null,
    setup: async () => {
      const a = await addBox(20);
      return { lose: [a], run: () => store().projectOnObjectSurface(a.id, PROJECT), command: ['project_on_surface', { id: a.id, ...PROJECT }] };
    },
  },
  'cortar por plano': {
    title: 'Cortar quita los parámetros', empty: [],
    setup: async () => {
      const a = await addBox(20);
      return { lose: [a], run: () => store().planeCutObject(a.id, CUT), command: ['plane_cut', { id: a.id, axis: 'x', offset: 0, connectorType: 'none' }] };
    },
  },
  'dividir para la cama': {
    title: 'Dividir para imprimir quita los parámetros', empty: null,
    setup: async () => {
      const a = (await store().createPrimitive('box', { width: 300, height: 20, depth: 20 }))!;
      return { lose: [a], run: () => store().splitObjectForBed(a.id, { bed: BED, plan: {}, execute: {}, dryRun: false }), command: ['split_for_bed', { id: a.id, connectorType: 'none' }] };
    },
  },
  'separar piezas sueltas': {
    title: 'Separar piezas sueltas quita los parámetros', empty: [],
    setup: async () => {
      const a = await text();
      return { lose: [a], run: () => store().splitDisconnectedObject(a.id), command: ['split_disconnected', { id: a.id }] };
    },
  },
  'separar por colores': {
    title: 'Separar por colores quita los parámetros', empty: [],
    setup: async () => {
      const a = await addBox(20);
      const faceColors = Array.from({ length: a.mesh.indices.length / 3 }, (_, i) => (i < 2 ? '#ff0000' : '#0000ff'));
      useKuraStore.setState((s) => ({ objects: s.objects.map((o) => (o.id === a.id ? { ...o, mesh: { ...o.mesh, faceColors } } : o)) }));
      return { lose: [byId(a.id)!], run: () => store().splitObjectByColor(a.id), command: ['split_by_color', { id: a.id }] };
    },
  },
  'separar una sub-parte': {
    title: 'Separar quita los parámetros', empty: null,
    setup: async () => {
      const a = await text();
      const region = (await store().detectObjectStructures(a.id))!.regions[0].id;
      return { lose: [a], run: () => store().extractDetectedStructure(region, true), command: ['extract_structure', { regionId: region, removeFromSource: true }] };
    },
  },
  'separar todas las sub-partes': {
    title: 'Separar todas quita los parámetros', empty: [],
    setup: async () => {
      const a = await text();
      await store().detectObjectStructures(a.id);
      return { lose: [a], run: () => store().splitAllDetectedObjectStructures(a.id) };
    },
  },
  'reparar soldando más lejos': {
    title: 'Reparar malla quita los parámetros', empty: null,
    setup: async () => {
      const a = (await store().createPrimitive('sphere', { radius: 1, segments: 64 }))!;
      return { lose: [a], run: () => store().repairObjectMesh(a.id, { weldMm: 0.2 }), command: ['repair_mesh', { id: a.id, weldMm: 0.2 }] };
    },
  },
  'reemplazar por archivo': {
    title: 'Reemplazar por archivo quita los parámetros', empty: false,
    setup: async () => {
      const a = await addBox(20);
      return { lose: [a], run: () => store().replaceObjectMesh(a.id, { name: 'otra.stl', buffer: tetraStl() }) };
    },
  },
  'patrón con unión': {
    title: 'Unir quita los parámetros', empty: null,
    setup: async () => {
      const a = await addBox(20);
      return {
        lose: [a],
        run: () => store().applyPattern({ kind: 'linear', ids: [a.id], union: true, spec: { axis: 'x', count: 3, mode: 'step', distanceMm: 15 } }),
        command: ['pattern_linear', { ids: [a.id], axis: 'x', count: 3, mode: 'step', distanceMm: 15, union: true }],
      };
    },
  },
  'espejo con plano, sin conservar la original': {
    title: 'Espejar quita los parámetros', empty: null,
    setup: async () => {
      const a = await addBox(20);
      return { lose: [a], run: () => store().applyPattern({ kind: 'mirror', ids: [a.id], union: false, spec: { axis: 'x', base: 'object', offsetMm: 0, keepOriginal: false } }) };
    },
  },
};
