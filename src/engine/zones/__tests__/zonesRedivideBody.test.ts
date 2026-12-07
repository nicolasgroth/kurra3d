/**
 * @file src/engine/zones/__tests__/zonesRedivideBody.test.ts
 * @description «Volver a dividir» sobre un cuerpo suelto entero (consulta 18): sin sensibilidad explícita usa la de la
 * receta y da la misma partición que la detección anterior al cambio daba para ese cuerpo (huellas tomadas con el
 * motor anterior), también con copia reducida; con sensibilidad explícita usa la pedida; si la detección de ese
 * cuerpo daría una sola zona, sigue como antes (estrechamiento); en una zona que no es un cuerpo entero no cambia
 * nada. El aviso `ZONES_BODIES_KEPT_WHOLE` cuenta los cuerpos que siguen enteros después de las ediciones y sobrevive
 * al caché de la detección base.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeAll, describe, expect, it } from 'vitest';
import type { MeshData } from '../../../types/kura';
import { resolveZonesForMesh } from '../resolveZones';
import { createZonesBaseCache } from '../zoneBaseCache';
import type { ZoneEdit, ZoneRecipe, ZonesResult } from '../zoneTypes';
import { concatMeshes, coarseMannequinMesh, mannequinMesh, reliefBaseMesh, sphereMesh, thinBodyMesh } from './zoneFixtures';
import { partitionHash, zoneAt } from './zoneTestUtils';

const recipe = (edits: ZoneEdit[] = [], sensitivity = 0.1): ZoneRecipe => ({ method: 'branches', sensitivity, edits });
const range = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => a + i);
const keptWarning = (r: ZonesResult) => r.warnings.find((w) => w.code === 'ZONES_BODIES_KEPT_WHOLE');

describe('volver a dividir un cuerpo suelto entero', () => {
  let mesh: MeshData;
  let man: number[];
  let base: number[];
  let thin: number[];
  let first: ZonesResult;
  const idOf = (r: ZonesResult, tris: number[]) => r.zones[r.labels[tris[0]]].id;

  beforeAll(async () => {
    const parts = [await coarseMannequinMesh(), await reliefBaseMesh(), await thinBodyMesh()];
    const [a, b, c] = parts.map((m) => m.indices.length / 3);
    mesh = concatMeshes(...parts);
    man = range(0, a);
    base = range(a, a + b);
    thin = range(a + b, a + b + c);
    first = await resolveZonesForMesh(mesh, recipe());
  }, 60_000);

  it('sin sensibilidad da lo que la detección anterior daba para ese cuerpo, y el aviso deja de contarlo', async () => {
    const cache = createZonesBaseCache();
    await resolveZonesForMesh(mesh, recipe(), { cache }, undefined, 'multi');
    const one = await resolveZonesForMesh(mesh, recipe([{ type: 'redivide', zone: idOf(first, base) }]), { cache }, undefined, 'multi');
    expect(partitionHash(one.labels, base)).toBe('3:411282af');
    expect(keptWarning(one)).toEqual({ code: 'ZONES_BODIES_KEPT_WHOLE', zones: [idOf(one, thin)], params: { count: 1 } });
    const both = await resolveZonesForMesh(
      mesh, recipe([{ type: 'redivide', zone: idOf(first, base) }, { type: 'redivide', zone: idOf(first, thin) }]), { cache }, undefined, 'multi',
    );
    expect(partitionHash(both.labels, thin)).toBe('2:d1fd2f83');
    expect(both.zones).toHaveLength(11);
    expect(keptWarning(both)).toBeUndefined();
    // Las tres resoluciones usaron la misma detección guardada: el aviso no depende del caché.
    expect(cache.stats()).toMatchObject({ detections: 1, reused: 2 });
  }, 60_000);

  it('con sensibilidad explícita usa la pedida', async () => {
    const fromBase = await resolveZonesForMesh(mesh, recipe([{ type: 'redivide', zone: idOf(first, base) }]));
    const other = await resolveZonesForMesh(mesh, recipe([], 0.2));
    const explicit = await resolveZonesForMesh(mesh, recipe([{ type: 'redivide', zone: idOf(other, base), sensitivity: 0.1 }], 0.2));
    expect(partitionHash(explicit.labels, base)).toBe(partitionHash(fromBase.labels, base));
  }, 60_000);

  it('en una zona que no es un cuerpo entero no cambia nada', async () => {
    const arm = zoneAt(mesh, first, [30, 0, 40]);
    const result = await resolveZonesForMesh(mesh, recipe([{ type: 'redivide', zone: arm }]));
    expect(partitionHash(result.labels, man)).toBe('7:9d440131');
    expect(keptWarning(result)?.params).toEqual({ count: 2 });
  }, 60_000);
});

describe('volver a dividir un cuerpo entero que la detección no divide', () => {
  it('sigue como antes: la esfera se parte por su estrechamiento', async () => {
    const man = await coarseMannequinMesh();
    const n = man.indices.length / 3;
    const mesh = concatMeshes(man, await sphereMesh(12));
    const first = await resolveZonesForMesh(mesh, recipe());
    expect(first.zones).toHaveLength(7);
    const sphere = zoneAt(mesh, first, [0, 0, 12]);
    const result = await resolveZonesForMesh(mesh, recipe([{ type: 'redivide', zone: sphere }]));
    expect(result.zones).toHaveLength(8);
    expect(partitionHash(result.labels, range(n, mesh.indices.length / 3))).toBe('2:6a208741');
  }, 60_000);
});

describe('volver a dividir un cuerpo entero grande (copia reducida)', () => {
  it('usa la misma copia que la detección y da su misma partición', async () => {
    const sphere = await sphereMesh(45);
    const mesh = concatMeshes(sphere, await mannequinMesh());
    const ns = sphere.indices.length / 3;
    const n = mesh.indices.length / 3;
    const options = { proxyTriangles: Math.floor(n / 2) };
    const first = await resolveZonesForMesh(mesh, recipe(), options);
    // La esfera (más volumen) es el principal; el muñeco queda entero.
    expect(first.zones).toHaveLength(2);
    const body = range(ns, n);
    const result = await resolveZonesForMesh(mesh, recipe([{ type: 'redivide', zone: first.zones[first.labels[ns]].id }]), options);
    expect(partitionHash(result.labels, body)).toBe('6:6413d177');
  }, 60_000);
});
