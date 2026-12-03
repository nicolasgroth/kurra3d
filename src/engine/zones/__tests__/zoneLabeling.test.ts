/**
 * @file src/engine/zones/__tests__/zoneLabeling.test.ts
 * @description La limpieza de zonas llega a su punto fijo aunque haga falta encadenar muchas fusiones: con el muñeco
 * etiquetado al azar (miles de trozos diminutos), toda zona queda conexa y sobre el 1 % del área.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { enforceConnectedZones, labelAreas, ZONE_MIN_AREA_FRACTION } from '../zoneLabeling';
import { buildZoneTopology } from '../zoneTopology';
import { mannequinMesh } from './zoneFixtures';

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
});
