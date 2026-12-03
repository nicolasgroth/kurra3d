/**
 * @file src/engine/zones/__tests__/zonesPlan.test.ts
 * @description Criterios 8 y 9 de «Dividir por zonas» (lote 1): el plan marca `not-flat` una frontera ondulada (banda
 * curva en una esfera), `cycle` un asa pegada a una caja por dos puntos, `too-big` las zonas cuya pieza no cabe en una
 * cama de 50 mm (núcleo y brazos del muñeco, no la cabeza ni las piernas) y ninguna con una cama grande. Una malla
 * abierta se detecta y se edita, pero no se puede cortar (`MESH_INVALID`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeAll, describe, expect, it } from 'vitest';
import type { MeshData } from '../../../types/kura';
import { resolveZonesForMesh } from '../resolveZones';
import { createZonesBaseCache } from '../zoneBaseCache';
import { enforceConnectedZones, type ZoneLabeling } from '../zoneLabeling';
import { planZones } from '../zonePlan';
import { buildZoneTopology, type ZoneTopology } from '../zoneTopology';
import type { ZoneRecipe } from '../zoneTypes';
import { handleOnBoxMesh, mannequinMesh, sphereMesh } from './zoneFixtures';
import { zoneAt } from './zoneTestUtils';

const BRANCHES: ZoneRecipe = { method: 'branches', sensitivity: 0.1, edits: [] };

/** Etiquetas a mano: `zoneOf(centro del triángulo)` da el índice de zona; ids `z1…`. */
function labelBy(topo: ZoneTopology, count: number, zoneOf: (c: [number, number, number]) => number): ZoneLabeling {
  const labels = new Int32Array(topo.triangleCount);
  for (let t = 0; t < topo.triangleCount; t++) {
    labels[t] = zoneOf([topo.triCentroid[3 * t], topo.triCentroid[3 * t + 1], topo.triCentroid[3 * t + 2]]);
  }
  const ids = Array.from({ length: count }, (_, i) => `z${i + 1}`);
  return enforceConnectedZones(topo, { labels, ids, cutPlanes: new Map() });
}

describe('plan de corte por zonas', () => {
  it('una banda ondulada en una esfera tiene fronteras no planas', async () => {
    const topo = buildZoneTopology(await sphereMesh(30));
    // Banda alrededor del ecuador que sube y baja 9 mm tres veces por vuelta (Y interna = arriba).
    const wave = (c: [number, number, number]) => c[1] - 9 * Math.sin(3 * Math.atan2(c[2], c[0]));
    const labeling = labelBy(topo, 3, (c) => (wave(c) > 6 ? 0 : wave(c) < -6 ? 2 : 1));
    const plan = planZones(topo, labeling);
    expect(plan.zones).toHaveLength(3);
    expect(plan.boundaries).toHaveLength(2);
    for (const b of plan.boundaries) {
      expect(b.flat).toBe(false);
      expect(b.status).toBe('not-flat');
    }
    expect(plan.warnings.filter((w) => w.code === 'ZONES_BOUNDARY_NOT_FLAT')).toHaveLength(2);
  }, 60_000);

  it('un asa pegada a una caja por dos puntos es un ciclo y bloquea el corte', async () => {
    const topo = buildZoneTopology(await handleOnBoxMesh());
    // El asa es lo que queda sobre la cara de arriba de la caja (Y interna > 20).
    const labeling = labelBy(topo, 2, (c) => (c[1] > 20.01 ? 1 : 0));
    const plan = planZones(topo, labeling);
    expect(plan.zones).toHaveLength(2);
    expect(plan.boundaries).toHaveLength(1);
    expect(plan.boundaries[0].loops).toBe(2);
    expect(plan.boundaries[0].status).toBe('cycle');
    expect(plan.canCut).toBe(false);
    expect(plan.cutBlockers).toContain('ZONES_CYCLE');
    expect(plan.warnings.some((w) => w.code === 'ZONES_CYCLE')).toBe(true);
  }, 60_000);

  describe('cama', () => {
    let mesh: MeshData;
    // La cama no cambia la detección base: las dos camas (y las dos corridas de la malla abierta) parten de la misma.
    const cache = createZonesBaseCache();
    beforeAll(async () => {
      mesh = await mannequinMesh();
    }, 60_000);

    it('con una cama de 50 mm no caben el núcleo ni los brazos; sí la cabeza y las piernas', async () => {
      const result = await resolveZonesForMesh(mesh, BRANCHES, { bed: { widthMm: 50, depthMm: 50, heightMm: 50 }, cache }, undefined, 'muneco');
      const status = (p: [number, number, number]) => result.zones.find((z) => z.id === zoneAt(mesh, result, p))!.status;
      expect(status([0, 0, 70])).toBe('too-big');
      expect(status([30, 0, 40])).toBe('too-big');
      expect(status([-30, 0, 40])).toBe('too-big');
      expect(status([0, 0, 137])).toBe('ok');
      expect(status([10, 0, 10])).toBe('ok');
      expect(status([-10, 0, 10])).toBe('ok');
      expect(result.warnings.filter((w) => w.code === 'ZONES_PIECE_TOO_BIG')).toHaveLength(3);
    }, 60_000);

    it('con una cama grande todas caben', async () => {
      const result = await resolveZonesForMesh(mesh, BRANCHES, { bed: { widthMm: 300, depthMm: 300, heightMm: 300 }, cache }, undefined, 'muneco');
      expect(result.zones.every((z) => z.status === 'ok' && z.fits === true)).toBe(true);
      expect(result.warnings.some((w) => w.code === 'ZONES_PIECE_TOO_BIG')).toBe(false);
    }, 60_000);

    it('una malla abierta se detecta y se edita, pero no se puede cortar', async () => {
      // Se quitan los triángulos de la coronilla: queda un agujero.
      const { positions: P, indices: I } = mesh;
      const kept: number[] = [];
      for (let t = 0; t < I.length / 3; t++) {
        const top = [0, 1, 2].every((k) => P[3 * I[3 * t + k] + 1] > 136);
        if (!top) kept.push(I[3 * t], I[3 * t + 1], I[3 * t + 2]);
      }
      expect(kept.length).toBeLessThan(I.length);
      const open: MeshData = { positions: P, indices: new Uint32Array(kept) };
      const result = await resolveZonesForMesh(open, BRANCHES, { cache }, undefined, 'abierta');
      expect(result.zones.length).toBeGreaterThanOrEqual(2);
      expect(result.mesh.closed).toBe(false);
      expect(result.mesh.openEdges).toBeGreaterThan(0);
      expect(result.canCut).toBe(false);
      expect(result.cutBlockers).toContain('MESH_INVALID');
      expect(result.warnings.some((w) => w.code === 'MESH_INVALID')).toBe(true);
      const [a, b] = result.boundaries[0].zones;
      const merged = await resolveZonesForMesh(open, { ...BRANCHES, edits: [{ type: 'merge', zones: [a, b] }] }, { cache }, undefined, 'abierta');
      expect(merged.zones).toHaveLength(result.zones.length - 1);
      expect(merged.cutBlockers).toContain('MESH_INVALID');
    }, 60_000);
  });
});
