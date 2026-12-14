/**
 * @file src/engine/zones/__tests__/zonesRepairPieces.test.ts
 * @description «Dividir por zonas» repara las piezas o pregunta (lote zonas-reparar-o-preguntar). Criterio 2: la pieza
 * mecánica con un pellizco (`pinchedMechanicalMesh`) sale con todas sus piezas cerradas y sin pellizcos, el volumen de la
 * pieza reparada cambia menos de 1 % y la suma cuadra con el original (criterio 9). Criterio 3: un solo aviso
 * `ZONES_PIECES_REPAIRED` con la zona y la cantidad. Criterio 4: si la reparación no sirve, la pieza pellizcada llega con
 * `ZONES_PIECE_PINCHED` y sin pregunta. Criterio 5: una pieza forzada abierta (el cierre inyectado de `devOpenPiece`, al
 * que le falta el 40 % de arriba: tapar ese agujero cambia el volumen más de 1 %) no se repara; con `onOpenPieces`
 * 'ask' (por omisión) el motor la informa (zona, aristas abiertas, agujero mayor), con 'cut' entrega todo con
 * `SPLIT_PART_NOT_CLOSED` y sus uniones para pegar, y con 'cancel' da `ZONES_CUT_FAILED` (motivo `open`). Una pieza
 * a la que solo le falta un triángulo sí se repara (criterio 2 sobre piezas abiertas). Los dos avisos nuevos tienen su
 * texto en los 6 idiomas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it, vi } from 'vitest';
import { TRANSLATIONS } from '../../../i18n/translations';
import type { LanguageCode } from '../../../types/kura';
import { EngineError, engineWarning, localizeEngineWarning } from '../../engineErrors';
import { signedVolumeMm3 } from '../../meshOrientation';
import { closureCounts, CLOSURE_WELD_MM, isMeshClosed } from '../../repair/meshTopology';
import { SPLIT_DEFAULTS } from '../../split/splitPlan';
import { closeSplitMesh } from '../../split/splitMeshClean';
import type { SplitCloser } from '../../split/splitFinish';
import { devOpenPieceCloser } from '../devOpenPiece';
import { createZonesBaseCache } from '../zoneBaseCache';
import { splitObjectByZones } from '../zoneSplit';
import type { ZoneSplitOptions } from '../zoneSplitGeometry';
import { BRANCHES, mannequinObject } from './zoneCutTestUtils';
import { mechanicalMesh, pinchedMechanicalMesh } from './zoneFixtures';

const repairState = vi.hoisted(() => ({ fail: null as null | 'MESH_REPAIR_FAILED' | 'MESH_REPAIR_EMPTY' }));
vi.mock('../../repair', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../repair')>();
  return {
    ...real,
    repairMeshVerified: vi.fn(async (...args: Parameters<typeof real.repairMeshVerified>) => {
      if (repairState.fail === 'MESH_REPAIR_FAILED') throw new EngineError('MESH_REPAIR_FAILED', { holes: 0, boundary: 0, nonManifold: 1, sizeMm: 0 });
      if (repairState.fail === 'MESH_REPAIR_EMPTY') throw new EngineError('MESH_REPAIR_EMPTY');
      return real.repairMeshVerified(...args);
    }),
  };
});

const pinches = (m: { positions: ArrayLike<number>; indices: ArrayLike<number> }) =>
  closureCounts(m.positions, m.indices, CLOSURE_WELD_MM).nonManifoldEdges;

async function cut(mesh: Promise<import('../../../types/kura').MeshData>, execute: ZoneSplitOptions = {}) {
  const obj = mannequinObject(await mesh, 'pieza');
  return splitObjectByZones(obj, BRANCHES, { resolve: { cache: createZonesBaseCache() }, execute: { connector: null, ...execute } });
}

describe('piezas con pellizcos (criterios 2, 3, 4 y 9)', () => {
  it('la pieza pellizcada sale reparada: cerrada, sin pellizcos, volumen < 1 % y un aviso con zona y cantidad', async () => {
    const { plan, split } = await cut(pinchedMechanicalMesh());
    expect(plan.zones).toHaveLength(4);
    expect(split.parts).toHaveLength(4);
    for (const part of split.parts) {
      expect(isMeshClosed(part.mesh.positions, part.mesh.indices), part.code).toBe(true);
      expect(pinches(part.mesh), part.code).toBe(0);
    }
    const repaired = split.warnings.filter((w) => w.code === 'ZONES_PIECES_REPAIRED');
    expect(repaired).toHaveLength(1);
    expect(repaired[0].params).toEqual({ zones: 'z2', count: 1 });
    expect(split.warnings.some((w) => w.code === 'ZONES_PIECE_PINCHED')).toBe(false);
    expect(split.openPieces).toEqual([]);
    // Volumen: cada pieza como la sólida de Manifold (< 1 %), y la suma como el original (criterio 9).
    const z2 = split.parts[split.partZones.indexOf(plan.zones.findIndex((z) => z.id === 'z2'))];
    expect(Math.abs(signedVolumeMm3(z2.mesh) - z2.volumeMm3) / z2.volumeMm3).toBeLessThan(0.01);
    const total = split.parts.reduce((s, p) => s + signedVolumeMm3(p.mesh), 0);
    expect(Math.abs(total - split.sourceVolumeMm3) / split.sourceVolumeMm3).toBeLessThan(1e-4);
  }, 120_000);

  it.each(['MESH_REPAIR_FAILED', 'MESH_REPAIR_EMPTY'] as const)('si la reparación falla (%s), la pieza llega con su pellizco y ZONES_PIECE_PINCHED, sin pregunta', async (code) => {
    repairState.fail = code;
    try {
      const { split } = await cut(pinchedMechanicalMesh());
      const pinched = split.warnings.filter((w) => w.code === 'ZONES_PIECE_PINCHED');
      expect(pinched).toHaveLength(1);
      expect(pinched[0].params).toMatchObject({ zone: 'z2' });
      expect(Number(pinched[0].params.edges)).toBeGreaterThan(0);
      expect(split.warnings.some((w) => w.code === 'ZONES_PIECES_REPAIRED')).toBe(false);
      expect(split.openPieces).toEqual([]);
      expect(split.parts).toHaveLength(4);
    } finally {
      repairState.fail = null;
    }
  }, 120_000);

  it('un modelo sin pellizcos no lleva avisos de reparación', async () => {
    const { split } = await cut(mechanicalMesh());
    expect(split.warnings.filter((w) => w.code.startsWith('ZONES_PIECE'))).toEqual([]);
    expect(split.openPieces).toEqual([]);
  }, 120_000);
});

describe('piezas abiertas: reparar o preguntar (criterio 5)', () => {
  const open = devOpenPieceCloser('z2');

  it("'ask' (por omisión): informa la pieza abierta con su zona, aristas abiertas y agujero mayor", async () => {
    const { plan, split } = await cut(mechanicalMesh(), { closeMesh: open });
    expect(split.openPieces).toHaveLength(1);
    const piece = split.openPieces[0];
    expect(plan.zones[split.partZones[piece.part]].id).toBe('z2');
    expect(piece.openEdges).toBeGreaterThan(0);
    expect(piece.holeSizeMm).toBeGreaterThan(1);
  }, 120_000);

  it("'cut': entrega todas las piezas; la abierta con SPLIT_PART_NOT_CLOSED y sus uniones para pegar", async () => {
    const { plan, split } = await cut(mechanicalMesh(), { closeMesh: open, onOpenPieces: 'cut', connector: SPLIT_DEFAULTS.connector });
    expect(split.parts).toHaveLength(plan.zones.length);
    const z2 = split.parts.find((p) => p.code === 'z2')!;
    expect(isMeshClosed(z2.mesh.positions, z2.mesh.indices)).toBe(false);
    expect(split.warnings).toContainEqual({ code: 'SPLIT_PART_NOT_CLOSED', params: { code: 'z2' } });
    const ofZ2 = split.joints.filter((j) => j.a.code === 'z2' || j.b.code === 'z2');
    expect(ofZ2.length).toBeGreaterThan(0);
    for (const j of ofZ2) expect(j.kind).toBe('glue');
    expect(split.warnings.some((w) => w.code === 'SPLIT_JOINT_MESH_OPEN')).toBe(true);
    // Las demás piezas siguen cerradas.
    for (const p of split.parts.filter((q) => q.code !== 'z2')) expect(isMeshClosed(p.mesh.positions, p.mesh.indices), p.code).toBe(true);
  }, 120_000);

  it("'cancel': ZONES_CUT_FAILED con motivo open y la zona", async () => {
    const err = await cut(mechanicalMesh(), { closeMesh: open, onOpenPieces: 'cancel' }).then(() => null, (e: unknown) => e);
    expect(err).toBeInstanceOf(EngineError);
    expect((err as EngineError).code).toBe('ZONES_CUT_FAILED');
    expect((err as EngineError).params).toEqual({ zones: 'z2', reason: 'open' });
  }, 120_000);

  it("'cancel' con dos piezas abiertas nombra las dos zonas", async () => {
    const z2 = devOpenPieceCloser('z2');
    const z3 = devOpenPieceCloser('z3');
    const twoOpen: SplitCloser = (wasm, mesh, body) => (body.code === 'z3' ? z3 : z2)(wasm, mesh, body);
    const err = await cut(mechanicalMesh(), { closeMesh: twoOpen, onOpenPieces: 'cancel' }).then(() => null, (e: unknown) => e);
    expect(err).toBeInstanceOf(EngineError);
    expect((err as EngineError).params).toEqual({ zones: 'z2, z3', reason: 'open' });
  }, 120_000);

  it('una pieza a la que solo le falta un triángulo se repara: sin pregunta ni SPLIT_PART_NOT_CLOSED', async () => {
    const missingOne: SplitCloser = (wasm, mesh, body) => {
      const closed = closeSplitMesh(wasm, mesh);
      if (body.code !== 'z2') return closed;
      return { mesh: { positions: closed.mesh.positions, indices: closed.mesh.indices.slice(0, -3) }, closed: false };
    };
    const { split } = await cut(mechanicalMesh(), { closeMesh: missingOne });
    expect(split.openPieces).toEqual([]);
    expect(split.warnings.some((w) => w.code === 'SPLIT_PART_NOT_CLOSED')).toBe(false);
    expect(split.warnings.find((w) => w.code === 'ZONES_PIECES_REPAIRED')?.params).toEqual({ zones: 'z2', count: 1 });
    for (const p of split.parts) expect(isMeshClosed(p.mesh.positions, p.mesh.indices), p.code).toBe(true);
  }, 120_000);
});

describe('textos de los avisos (criterios 3 y 4)', () => {
  it('ZONES_PIECES_REPAIRED y ZONES_PIECE_PINCHED en los 6 idiomas, con sus datos y sin placeholders sueltos', () => {
    const cases = [
      engineWarning('ZONES_PIECES_REPAIRED', { zones: 'z2, z5', count: 2 }),
      engineWarning('ZONES_PIECE_PINCHED', { zone: 'z3', edges: 4 }),
    ];
    for (const lang of Object.keys(TRANSLATIONS) as LanguageCode[]) {
      for (const w of cases) {
        const msg = localizeEngineWarning(lang, w);
        expect(msg, `${lang} ${w.code}`).not.toContain(w.code);
        expect(msg).not.toMatch(/\{[a-z]+\}/i);
        for (const v of Object.values(w.params)) expect(msg).toContain(String(v));
      }
    }
  });
});
