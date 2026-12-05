/**
 * @file src/components/modules/splitZones/__tests__/zoneColorGeometry.test.ts
 * @description La geometría de la capa de colores de «Por zonas» con una malla real (el muñeco grueso y las etiquetas de
 * `resolveZonesForMesh`): la base (posiciones y normales sin índices) se arma sola, sin las etiquetas; cada triángulo
 * recibe el color de su zona; la malla del objeto no cambia; y con etiquetas de otra malla no hay colores. También los
 * textos de cada estado de frontera, bloqueo y aviso en los 6 idiomas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { SUPPORTED_LANGUAGES } from '../../../../types/kura';
import { resolveZonesForMesh } from '../../../../engine/zones/resolveZones';
import type { ZonesResult } from '../../../../engine/zones/zoneTypes';
import { coarseMannequinMesh } from '../../../../engine/zones/__tests__/zoneFixtures';
import { t } from '../../../../i18n';
import type { MeshData } from '../../../../types/kura';
import { BOUNDARY_STATUS_KEYS, CUT_BLOCKER_KEYS, WARNING_KEYS } from '../zoneDisplay';
import { zoneBaseBuffers, zoneColorValues } from '../zoneColorGeometry';

describe('capa de colores con el muñeco real', () => {
  let mesh: MeshData;
  let result: ZonesResult;
  beforeAll(async () => {
    mesh = await coarseMannequinMesh();
    result = await resolveZonesForMesh(mesh, { method: 'branches', sensitivity: 0.1, edits: [] });
  }, 60_000);

  it('la base es una copia sin índices con normales unitarias y no depende de las etiquetas', () => {
    const before = Array.from(mesh.positions.slice(0, 30));
    const base = zoneBaseBuffers(mesh);
    const triangles = mesh.indices.length / 3;
    expect(base.positions.length).toBe(triangles * 9);
    expect(base.normals.length).toBe(triangles * 9);
    for (let i = 0; i < triangles; i += Math.max(1, Math.floor(triangles / 50))) {
      expect(Math.hypot(base.normals[i * 9], base.normals[i * 9 + 1], base.normals[i * 9 + 2])).toBeCloseTo(1, 4);
    }
    expect(Array.from(mesh.positions.slice(0, 30))).toEqual(before);
  });

  it('cada triángulo lleva el color de su zona y hay un color por zona', () => {
    const colors = zoneColorValues(mesh.indices.length / 3, result.labels, result.zones.map((z) => z.color));
    expect(colors).not.toBeNull();
    const seen = new Set<string>();
    for (let tri = 0; tri < result.labels.length; tri += 1) {
      const expected = new THREE.Color(result.zones[result.labels[tri]].color);
      for (let corner = 0; corner < 3; corner += 1) {
        const o = tri * 9 + corner * 3;
        expect(colors![o]).toBeCloseTo(expected.r, 5);
        expect(colors![o + 1]).toBeCloseTo(expected.g, 5);
        expect(colors![o + 2]).toBeCloseTo(expected.b, 5);
      }
      seen.add(result.zones[result.labels[tri]].id);
    }
    expect(seen.size).toBe(result.zones.length);
    expect(result.zones).toHaveLength(6);
  });

  it('con etiquetas de otra malla no hay colores', () => {
    expect(zoneColorValues(mesh.indices.length / 3, new Int32Array(3), ['#ff0000'])).toBeNull();
  });
});

describe('textos de estados y bloqueos', () => {
  it('cada estado de frontera, bloqueo y aviso tiene su texto en los 6 idiomas', () => {
    const keys = [...Object.values(BOUNDARY_STATUS_KEYS), ...Object.values(CUT_BLOCKER_KEYS), ...Object.values(WARNING_KEYS)];
    expect(Object.keys(BOUNDARY_STATUS_KEYS).sort()).toEqual(['cycle', 'dirty', 'not-flat', 'ok']);
    expect(Object.keys(CUT_BLOCKER_KEYS).sort()).toEqual(['MESH_INVALID', 'ZONES_CYCLE', 'ZONES_SINGLE']);
    for (const lang of SUPPORTED_LANGUAGES) {
      for (const key of keys) {
        const text = t(lang.code, key);
        expect(text, `${lang.code} ${key}`).not.toBe(key);
        expect(text.trim().length).toBeGreaterThan(3);
      }
    }
  });
});
