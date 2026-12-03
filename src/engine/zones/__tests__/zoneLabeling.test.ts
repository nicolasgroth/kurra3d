/**
 * @file src/engine/zones/__tests__/zoneLabeling.test.ts
 * @description La limpieza de zonas llega a su punto fijo aunque haga falta encadenar muchas fusiones: con el muñeco
 * etiquetado al azar (miles de trozos diminutos), toda zona queda conexa y sobre el 1 % del área. Un trozo pequeño que
 * la malla deja sin aristas compartidas sigue en su zona sin que la limpieza falle; si las pasadas no alcanzan, el
 * error es tipado (`ZONES_CLEANUP_FAILED`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { EngineError } from '../../engineErrors';
import { enforceConnectedZones, labelAreas, ZONE_MIN_AREA_FRACTION } from '../zoneLabeling';
import { buildZoneTopology } from '../zoneTopology';
import { mannequinMesh, sphereMesh } from './zoneFixtures';

describe('enforceConnectedZones', () => {
  it('con etiquetas al azar deja zonas conexas y sobre el 1 %', async () => {
    const topo = buildZoneTopology(await mannequinMesh());
    let seed = 11;
    const rand = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
    const ids = Array.from({ length: 40 }, (_, i) => `z${i + 1}`);
    const labels = Int32Array.from({ length: topo.triangleCount }, () => Math.floor(rand() * ids.length));
    const labeling = enforceConnectedZones(topo, { labels, ids, cutPlanes: new Map() });
    const areas = labelAreas(topo, labeling);
    const alive = labeling.ids.map((id, i) => i).filter((i) => labeling.ids[i] !== '');
    expect(alive.length).toBeGreaterThan(0);
    for (const l of alive) {
      expect(areas[l]).toBeGreaterThanOrEqual(ZONE_MIN_AREA_FRACTION * topo.totalArea);
      // Conexa: un recorrido por aristas desde un triángulo suyo alcanza a todos.
      const tris = [...labeling.labels.keys()].filter((t) => labeling.labels[t] === l);
      const seen = new Set([tris[0]]);
      for (let h = 0, queue = [tris[0]]; h < queue.length; h++) {
        for (let e = 0; e < 3; e++) {
          const u = topo.triNbr[3 * queue[h] + e];
          if (u >= 0 && labeling.labels[u] === l && !seen.has(u)) {
            seen.add(u);
            queue.push(u);
          }
        }
      }
      expect(seen.size).toBe(tris.length);
    }
  }, 60_000);

  it('un trozo pequeño aislado por la malla sigue en su zona y la limpieza no falla', async () => {
    const sphere = await sphereMesh(30);
    // Tetraedro de 1 mm, lejos de la esfera: sin ninguna arista compartida con ella.
    const tetra = [80, 0, 0, 81, 0, 0, 80, 1, 0, 80, 0, 1];
    const base = sphere.positions.length / 3;
    const positions = Float32Array.from([...sphere.positions, ...tetra]);
    const indices = Uint32Array.from([...sphere.indices, ...[0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3].map((i) => base + i)]);
    const topo = buildZoneTopology({ positions, indices });
    // Media esfera por zona; el tetraedro, con la primera (una segunda componente suya, sin vecinas).
    const labels = new Int32Array(topo.triangleCount);
    for (let t = 0; t < topo.triangleCount; t++) {
      const x = topo.positions[3 * topo.indices[3 * t]];
      labels[t] = x > 50 ? 0 : x < 0 ? 0 : 1;
    }
    const labeling = enforceConnectedZones(topo, { labels, ids: ['z1', 'z2'], cutPlanes: new Map() });
    expect(labeling.ids).toEqual(['z1', 'z2']);
    const tetraTris = [...labeling.labels.keys()].filter((t) => topo.positions[3 * topo.indices[3 * t]] > 50);
    expect(tetraTris.length).toBe(4);
    for (const t of tetraTris) expect(labeling.labels[t]).toBe(0);
  });

  it('si las pasadas no alcanzan para el punto fijo, falla con ZONES_CLEANUP_FAILED', async () => {
    const topo = buildZoneTopology(await sphereMesh(30));
    let seed = 5;
    const rand = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
    const labels = Int32Array.from({ length: topo.triangleCount }, () => Math.floor(rand() * 20));
    const ids = Array.from({ length: 20 }, (_, i) => `z${i + 1}`);
    const error = (() => {
      try {
        enforceConnectedZones(topo, { labels, ids, cutPlanes: new Map() }, 1);
      } catch (e) {
        return e;
      }
      return null;
    })();
    expect(error).toBeInstanceOf(EngineError);
    expect((error as EngineError).code).toBe('ZONES_CLEANUP_FAILED');
    expect((error as EngineError).params).toEqual({ passes: 1 });
  });
});
