/**
 * @file src/engine/zones/__tests__/zonesMainBody.test.ts
 * @description Cuerpo principal en «Ramas» de «Dividir por zonas» (consulta 18, «Solo el principal»): con dos o más
 * cuerpos sueltos sobre el 1 % del área, solo el principal (el de mayor volumen encerrado; con aristas abiertas, el de
 * mayor área; empate, el de menor índice) se divide en ramas y los demás quedan enteros con el aviso
 * `ZONES_BODIES_KEPT_WHOLE` (sin contar las cavidades, que no bloquea cortar). Un modelo de un solo cuerpo da las
 * mismas etiquetas que antes del cambio (huellas tomadas con el motor anterior), con y sin copia reducida; «Costuras»
 * no cambia; un cuerpo entero que no cabe en la cama queda `too-big` sin dividirse; y la huella de la detección lleva
 * su versión, así que una receta con la huella anterior da `ZONES_STALE`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeAll, describe, expect, it } from 'vitest';
import type { MeshData } from '../../../types/kura';
import { makeObject } from '../../__tests__/geometryTestUtils';
import { EngineError } from '../../engineErrors';
import { resolveZones, resolveZonesForMesh } from '../resolveZones';
import { keptWholeBodies, mainBodyIndex, zoneBodies } from '../zoneBodies';
import { buildZoneProxy } from '../zoneProxy';
import { buildZoneTopology } from '../zoneTopology';
import type { ZoneRecipe } from '../zoneTypes';
import { concatMeshes, coarseMannequinMesh, mannequinMesh, mechanicalMesh, reliefBaseMesh, thinBodyMesh } from './zoneFixtures';
import { labelsHash, partitionHash } from './zoneTestUtils';

const BRANCHES: ZoneRecipe = { method: 'branches', sensitivity: 0.1, edits: [] };
const range = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => a + i);

/** Caja cerrada de lados `size` desde `min`, caras hacia afuera (o hacia adentro con `inward`: una cavidad). */
function boxMesh(min: [number, number, number], size: [number, number, number], inward = false): MeshData {
  const positions: number[] = [];
  for (let i = 0; i < 8; i++) positions.push(min[0] + (i & 1 ? size[0] : 0), min[1] + (i & 2 ? size[1] : 0), min[2] + (i & 4 ? size[2] : 0));
  const faces = [0, 4, 6, 0, 6, 2, 1, 3, 7, 1, 7, 5, 0, 1, 5, 0, 5, 4, 2, 6, 7, 2, 7, 3, 0, 2, 3, 0, 3, 1, 4, 5, 7, 4, 7, 6];
  if (inward) for (let k = 0; k < faces.length; k += 3) [faces[k + 1], faces[k + 2]] = [faces[k + 2], faces[k + 1]];
  return { positions: Float32Array.from(positions), indices: Uint32Array.from(faces) };
}

const bodiesOf = (mesh: MeshData) => {
  const topo = buildZoneTopology(mesh);
  return { topo, bodies: zoneBodies(topo) };
};

describe('elección del cuerpo principal', () => {
  it('es el de mayor volumen aunque otro tenga más área', () => {
    // Placa de 80 × 80 × 1 (más área, 6400 mm³) y cubo de 20 (menos área, 8000 mm³).
    const { topo, bodies } = bodiesOf(concatMeshes(boxMesh([0, 0, 0], [80, 1, 80]), boxMesh([100, 0, 0], [20, 20, 20])));
    expect(topo.shellCount).toBe(2);
    expect(mainBodyIndex(topo, bodies)).toBe(1);
  });

  it('con aristas abiertas en un cuerpo sobre el 1 %, es el de mayor área', () => {
    const cube = boxMesh([100, 0, 0], [20, 20, 20]);
    const open = { positions: cube.positions, indices: cube.indices.slice(3) };
    const { topo, bodies } = bodiesOf(concatMeshes(boxMesh([0, 0, 0], [80, 1, 80]), open));
    expect(topo.openEdges).toBeGreaterThan(0);
    expect(mainBodyIndex(topo, bodies)).toBe(0);
  });

  it('en un empate gana el de menor índice', () => {
    const { topo, bodies } = bodiesOf(concatMeshes(boxMesh([0, 0, 0], [20, 20, 20]), boxMesh([300.5, -70.25, 41], [20, 20, 20])));
    expect(mainBodyIndex(topo, bodies)).toBe(0);
  });

  it('en un empate entre dos copias idénticas de una figura, lejos del origen, gana la de menor índice', async () => {
    // El redondeo de float32 en coordenadas absolutas no debe decidir el empate (el volumen se mide desde un origen
    // propio de cada cuerpo).
    const m = await mannequinMesh();
    const moved = (dx: number, dy: number): MeshData => {
      const positions = m.positions.slice();
      for (let i = 0; i < positions.length; i += 3) {
        positions[i] += dx;
        positions[i + 1] += dy;
      }
      return { positions, indices: m.indices };
    };
    for (const [a, b] of [[[-200.3, 0], [200.7, 13.1]], [[200.7, 13.1], [-200.3, 0]], [[0, 0], [0.0001, 0]]] as const) {
      const { topo, bodies } = bodiesOf(concatMeshes(moved(a[0], a[1]), moved(b[0], b[1])));
      expect(topo.shellCount).toBe(2);
      expect(mainBodyIndex(topo, bodies)).toBe(0);
    }
  });

  it('una cavidad no es el principal ni cuenta como cuerpo entero; un cuerpo bajo el 1 % tampoco', () => {
    const mesh = concatMeshes(
      boxMesh([0, 0, 0], [20, 20, 20]), boxMesh([5, 5, 5], [10, 10, 10], true), boxMesh([40, 0, 0], [8, 8, 8]), boxMesh([60, 0, 0], [0.5, 0.5, 0.5]),
    );
    const { topo, bodies } = bodiesOf(mesh);
    expect(topo.shellCount).toBe(4);
    expect(bodies.volume[1]).toBeLessThan(0);
    expect(mainBodyIndex(topo, bodies)).toBe(0);
    expect(keptWholeBodies(topo, bodies)).toEqual([2]);
  });

  it('se elige en la malla completa: en la copia reducida es el mismo cuerpo', async () => {
    const mesh = concatMeshes(await mannequinMesh(), await reliefBaseMesh(), await thinBodyMesh());
    const topo = buildZoneTopology(mesh);
    const main = mainBodyIndex(topo, zoneBodies(topo));
    const proxy = await buildZoneProxy(topo, Math.floor(topo.triangleCount / 2));
    expect(proxy).not.toBeNull();
    const onProxy = mainBodyIndex(proxy!.topo, zoneBodies(proxy!.topo));
    let tri = 0;
    while (proxy!.topo.shellOfTri[tri] !== onProxy) tri++;
    expect(proxy!.fullShellOfTri[tri]).toBe(main);
    expect(main).toBe(0);
  }, 60_000);
});

describe('«Ramas» con varios cuerpos sueltos', () => {
  let mesh: MeshData;
  let counts: number[];

  beforeAll(async () => {
    const parts = [await coarseMannequinMesh(), await reliefBaseMesh(), await thinBodyMesh()];
    counts = parts.map((m) => m.indices.length / 3);
    mesh = concatMeshes(...parts);
  }, 60_000);

  const bodyTris = (b: number) => range(counts.slice(0, b).reduce((s, n) => s + n, 0), counts.slice(0, b + 1).reduce((s, n) => s + n, 0));

  it('divide solo el principal (como antes) y deja la base y el cuerpo delgado enteros, con aviso', async () => {
    const result = await resolveZonesForMesh(mesh, BRANCHES);
    // Antes del cambio: 11 zonas (muñeco 6, base 3, varilla 2).
    expect(result.zones).toHaveLength(8);
    expect(partitionHash(result.labels, bodyTris(0))).toBe('6:39456779');
    expect(partitionHash(result.labels, bodyTris(1))).toMatch(/^1:/);
    expect(partitionHash(result.labels, bodyTris(2))).toMatch(/^1:/);
    const kept = result.warnings.filter((w) => w.code === 'ZONES_BODIES_KEPT_WHOLE');
    expect(kept).toHaveLength(1);
    const ids = [1, 2].map((b) => result.zones[result.labels[bodyTris(b)[0]]].id);
    expect(kept[0]).toEqual({ code: 'ZONES_BODIES_KEPT_WHOLE', zones: [...ids].sort(), params: { count: 2 } });
    expect(result.cutBlockers).not.toContain('ZONES_BODIES_KEPT_WHOLE');
  }, 60_000);

  it('un cuerpo entero que no cabe en la cama queda too-big y no se divide solo', async () => {
    const result = await resolveZonesForMesh(mesh, BRANCHES, { bed: { widthMm: 50, depthMm: 50, heightMm: 200 } });
    const base = result.zones[result.labels[bodyTris(1)[0]]];
    expect(partitionHash(result.labels, bodyTris(1))).toMatch(/^1:/);
    expect(base.fits).toBe(false);
    expect(base.status).toBe('too-big');
    expect(result.zones).toHaveLength(8);
  }, 60_000);

  it('«Costuras» no cambia (misma huella que antes del cambio, sin aviso de cuerpos enteros)', async () => {
    const seams = await resolveZonesForMesh(mesh, { method: 'seams', sensitivity: 0.1, edits: [] }, {}, makeObject('o', mesh));
    expect(seams.zones).toHaveLength(12);
    expect(labelsHash(seams)).toBe('56509109');
    expect(seams.warnings.some((w) => w.code === 'ZONES_BODIES_KEPT_WHOLE')).toBe(false);
  }, 60_000);

  it('con copia reducida divide el mismo cuerpo', async () => {
    const fine = concatMeshes(await mannequinMesh(), await reliefBaseMesh(), await thinBodyMesh());
    const n = fine.indices.length / 3;
    const result = await resolveZonesForMesh(fine, BRANCHES, { proxyTriangles: Math.floor(n / 2) });
    expect(result.mesh.detectedTriangles).toBeLessThan(n);
    expect(result.zones).toHaveLength(8);
    expect(result.warnings.find((w) => w.code === 'ZONES_BODIES_KEPT_WHOLE')?.params).toEqual({ count: 2 });
  }, 60_000);
});

describe('un solo cuerpo: mismas etiquetas que antes del cambio', () => {
  it('el muñeco, con y sin copia reducida, y la pieza mecánica', async () => {
    const man = await mannequinMesh();
    const n = man.indices.length / 3;
    const full = await resolveZonesForMesh(man, BRANCHES);
    expect(labelsHash(full)).toBe('89cd9ccb');
    expect(full.warnings.some((w) => w.code === 'ZONES_BODIES_KEPT_WHOLE')).toBe(false);
    expect(labelsHash(await resolveZonesForMesh(man, BRANCHES, { proxyTriangles: Math.floor(n / 2) }))).toBe('dcea5efa');
    expect(labelsHash(await resolveZonesForMesh(await mechanicalMesh(), BRANCHES))).toBe('281cdbd9');
  }, 120_000);
});

describe('huella con versión de la detección', () => {
  it('una receta armada con la huella anterior a este cambio da ZONES_STALE', async () => {
    const tet = { positions: new Float32Array([0, 0, 0, 10, 0, 0, 0, 10, 0, 0, 0, 10]), indices: new Uint32Array([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]) };
    // Huella de este tetraedro con la detección anterior (todos los cuerpos divididos en ramas).
    const before = '4:cf362a5316e220f9';
    const now = await resolveZones(makeObject('t', tet), BRANCHES);
    expect(now.meshFingerprint).not.toBe(before);
    expect(now.meshFingerprint).toMatch(/^4:[0-9a-f]{16}$/);
    const stale = await resolveZones(makeObject('t', tet), BRANCHES, { expectFingerprint: before }).then(() => null, (e: unknown) => e);
    expect((stale as EngineError).code).toBe('ZONES_STALE');
  });
});
