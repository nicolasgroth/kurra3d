/**
 * @file src/core/__tests__/splitZonesOperations.test.ts
 * @description Criterios 4, 7 y 10 de «Dividir por zonas» (lote 2) en la operación compartida por la app y el servidor
 * sin app (`executeSplitByZones`), con las opciones por defecto del esquema único (espiga, como `kura_split_for_bed`):
 * el muñeco da 5 uniones, cada una con su normal y con conector o «para pegar» con su propio aviso (el código de
 * unión sin conector y la etiqueta de esa unión), y la validación de armado no deja piezas trabadas; con una pared
 * mínima menor, las uniones cuya sección lo admite llevan espiga; con una base suelta debajo, la base sale entera como
 * su propia pieza; y las piezas se nombran por zona («Muñeco · Zona 2», o el nombre dado) en los 6 idiomas. El caso de
 * espigas con el muñeco fino está además en `splitZonesDowels.perf.test.ts`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeAll, describe, expect, it } from 'vitest';
import { makeObject } from '../../engine/__tests__/geometryTestUtils';
import { initManifoldEngine, manifoldToMeshData } from '../../engine/manifoldKernel';
import { signedVolumeMm3 } from '../../engine/meshOrientation';
import { coarseMannequinMesh, toInternal } from '../../engine/zones/__tests__/zoneFixtures';
import { t } from '../../i18n';
import type { LanguageCode as Language, MeshData, SceneObject } from '../../types/kura';
import { parseSplitByZones } from '../bus/splitZonesSchema';
import type { OperationContext } from '../operations/operationTypes';
import { executeSplitByZones } from '../operations/splitZonesOperations';
import { createKeyedNaming } from '../scene/resultNames';
import { APP_BUILD_POLICY } from '../scene/sceneObjects';

const LANGUAGES: Language[] = ['es', 'en', 'de', 'fr', 'hi', 'zh'];
const BED = { widthMm: 220, depthMm: 220, heightMm: 250 };

function context(language: Language = 'es'): OperationContext {
  let n = 0;
  const naming = createKeyedNaming((key, params) => t(language, key, params), { color: (hex) => hex, structure: (_r, id) => id });
  return { policy: APP_BUILD_POLICY, newId: () => `p${++n}`, naming };
}

/** Divide `obj` con los valores por defecto del esquema (más `params`). */
async function split(obj: SceneObject, params: Record<string, unknown> = {}, language: Language = 'es') {
  const request = parseSplitByZones({ objectId: obj.id, ...params });
  const out = await executeSplitByZones(context(language), {
    obj, recipe: request.recipe, resolve: { bed: request.bed }, execute: request.execute, bed: BED,
  });
  // Ninguna de estas figuras deja una pieza abierta: una pregunta sería un fallo.
  if (out.change === null) throw new Error('Pregunta inesperada por piezas abiertas');
  return out;
}

/** Base suelta bajo los pies del muñeco: disco de radio 35 y 5 mm de alto (ejes del usuario), 5 mm por debajo. */
async function looseBase(): Promise<MeshData> {
  const wasm = await initManifoldEngine();
  const disc = wasm.Manifold.cylinder(5, 35, 35, 64, false).translate([0, 0, -10]);
  const fine = disc.refineToLength(4);
  const mesh = manifoldToMeshData(fine);
  disc.delete();
  fine.delete();
  const p = mesh.positions;
  for (let i = 0; i < p.length; i += 3) [p[i], p[i + 1], p[i + 2]] = toInternal([p[i], p[i + 1], p[i + 2]]);
  return { positions: p, indices: mesh.indices };
}

function concat(a: MeshData, b: MeshData): MeshData {
  const positions = new Float32Array(a.positions.length + b.positions.length);
  positions.set(a.positions);
  positions.set(b.positions, a.positions.length);
  const indices = new Uint32Array(a.indices.length + b.indices.length);
  indices.set(a.indices);
  const offset = a.positions.length / 3;
  for (let i = 0; i < b.indices.length; i++) indices[a.indices.length + i] = b.indices[i] + offset;
  return { positions, indices };
}

const mannequin = async (mesh?: MeshData) => ({ ...makeObject('muneco', mesh ?? (await coarseMannequinMesh())), name: 'Muñeco' });

/** La división del muñeco con las opciones por defecto (y la zona z2 nombrada), compartida por los criterios 4 y 10. */
let byDefault: Awaited<ReturnType<typeof split>>;
beforeAll(async () => {
  byDefault = await split(await mannequin(), { names: { z2: 'Cabeza' } });
}, 120_000);

/** Avisos de una unión que quedó para pegar: el código de unión sin conector, con la etiqueta de esa unión. */
const GLUE_WARNINGS = new Set(['SPLIT_JOINT_GLUE_ONLY', 'SPLIT_JOINT_NO_CONNECTOR']);
type SplitOutcome = Awaited<ReturnType<typeof split>>;

/** Cada unión: normal unitaria y, o espiga, o «para pegar» con su propio aviso. Devuelve las uniones con espiga. */
function checkJoints({ result, change }: SplitOutcome): number {
  const warned = (label: string) => change.warnings.some((w) => GLUE_WARNINGS.has(w.code) && w.params?.label === label);
  let dowels = 0;
  for (const j of result.joints) {
    expect(j.normal).toBeDefined();
    expect(Math.hypot(...j.normal!)).toBeCloseTo(1, 9);
    if (j.kind === 'glue' || j.connectorCenters.length === 0) expect(warned(j.label), `unión ${j.label} sin aviso`).toBe(true);
    else {
      expect(j.connector?.type).toBe('dowel');
      dowels++;
    }
  }
  expect(result.assembly).toBeDefined();
  expect(result.assembly!.blocked).toEqual([]);
  return dowels;
}

describe('dividir por zonas con las opciones por defecto (espiga)', () => {
  it('5 uniones con normal y conector o «para pegar» con aviso; armado sin piezas trabadas (criterio 4)', async () => {
    const { result, change } = byDefault;
    expect(result.parts).toHaveLength(6);
    expect(result.joints).toHaveLength(5);
    checkJoints(byDefault);
    // Las piezas reemplazan al objeto en un solo cambio, con la zona como código de su `metadata.split`.
    expect(change.removedIds).toEqual(['muneco']);
    expect(result.parts.map((o) => o.metadata?.split?.code)).toEqual(result.partZones.map((z) => z.id));
  });

  it('con una pared mínima menor, las uniones cuya sección lo admite llevan espiga (criterio 4)', async () => {
    // Las secciones del muñeco quedan bajo la pared mínima por defecto (8 mm): con 4 mm, las que caben llevan espiga.
    const dowels = checkJoints(await split(await mannequin(), { minWallForConnectorMm: 4 }));
    expect(dowels).toBeGreaterThanOrEqual(3);
  }, 60_000);

  it('una base suelta sale entera como su propia pieza (criterio 7)', async () => {
    const base = await looseBase();
    const baseVolume = signedVolumeMm3(base);
    const { result } = await split(await mannequin(concat(await coarseMannequinMesh(), base)), { connectorType: 'none' });
    expect(result.parts).toHaveLength(7);
    expect(result.joints).toHaveLength(5);
    const volumes = result.parts.map((o) => signedVolumeMm3(o.mesh));
    const match = volumes.filter((v) => Math.abs(v - baseVolume) / baseVolume < 1e-6);
    expect(match).toHaveLength(1);
    // Sin cortar: ninguna unión toca la pieza de la base.
    const code = result.parts[volumes.findIndex((v) => Math.abs(v - baseVolume) / baseVolume < 1e-6)].metadata!.split!.code;
    expect(result.joints.some((j) => j.a.code === code || j.b.code === code)).toBe(false);
  }, 120_000);
});

describe('nombres de las piezas por zona (criterio 10)', () => {
  const src = { name: 'Muñeco' } as SceneObject;
  const expected: Record<Language, string> = {
    es: 'Muñeco · Zona 2', en: 'Muñeco · Zone 2', de: 'Muñeco · Zone 2', fr: 'Muñeco · Zone 2', hi: 'Muñeco · ज़ोन 2', zh: 'Muñeco · 区域 2',
  };
  it.each(LANGUAGES)('%s: «Zona N» por el id, o el nombre dado', (language) => {
    const naming = context(language).naming;
    expect(naming.zonePart(src, { id: 'z2', name: null })).toBe(expected[language]);
    expect(naming.zonePart(src, { id: 'z2.1', name: null })).toBe(expected[language].replace('2', '2.1'));
    expect(naming.zonePart(src, { id: 'z2', name: 'Cabeza' })).toBe('Muñeco · Cabeza');
  });

  it('las piezas del muñeco llevan el nombre de su zona', () => {
    const { result } = byDefault;
    const names = result.parts.map((o) => o.name);
    expect(names).toContain('Muñeco · Zona 1');
    expect(names).toContain('Muñeco · Cabeza');
    expect(result.partZones.find((z) => z.id === 'z2')?.name).toBe('Cabeza');
  });
});
