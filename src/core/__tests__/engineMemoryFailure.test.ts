/**
 * @file src/core/__tests__/engineMemoryFailure.test.ts
 * @description Falla de memoria del WASM forzada (la plataforma rechaza `WebAssembly.Memory.grow`, simulado con
 * `devGrowLimit` antes de instanciar Manifold): Ahuecar por la ruta en proceso (la misma del Worker y del cliente sin
 * Worker) da `ENGINE_OUT_OF_MEMORY` y nunca una malla; la operación siguiente, sin límite, corre sobre un módulo nuevo
 * y da la misma malla que una corrida limpia; un solo rechazo que Emscripten resuelve reintentando también se
 * descarta (criterio 2). Lo mismo con una resta y un corte por plano. Antes de la protección, la primera prueba fallaba
 * con `memory access out of bounds` o una malla dañada y la segunda con el módulo dañado.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, describe, expect, it } from 'vitest';
import { installGrowRefusal, setGrowRefusal, simulatedRefusals } from '../../engine/devGrowLimit';
import { createPrimitiveMesh, isEngineError } from '../../engine';
import { discardManifoldModule } from '../../engine/manifoldKernel';
import { closureCounts } from '../../engine/repair/meshTopology';
import { signedVolumeMm3 } from '../../engine/meshOrientation';
import { makeObject } from '../../engine/__tests__/geometryTestUtils';
import { runEngineTaskInProcess, type EngineTaskArgs } from '../operations/engineTasks';
import { createKeyedNaming } from '../scene/resultNames';
import { APP_BUILD_POLICY, makeId } from '../scene/sceneObjects';
import type { MeshData, SceneObject } from '../../types/kura';

// Antes de que el motor envuelva `grow` (al instanciar Manifold): así el rechazo llega como uno de la plataforma.
installGrowRefusal();

/** Tamaño inicial del heap de esta compilación de Manifold (medido: 16 MB). */
const INITIAL_HEAP = 16 * 1024 * 1024;

const naming = createKeyedNaming((key) => key, { color: (hex) => hex, structure: (_r, id) => id });
const ctx = { policy: APP_BUILD_POLICY, newId: () => makeId('mesh'), naming };

/** Esfera r15 de 48 segmentos: su ahuecado lleva el heap de 16 a ~27 MB (1–2 s). */
async function sphere(): Promise<SceneObject> {
  return makeObject('s', await createPrimitiveMesh('sphere', { radius: 15, segments: 48 }));
}

async function hollow(obj: SceneObject): Promise<MeshData> {
  const change = await runEngineTaskInProcess(ctx, 'hollow', { obj, options: { enabled: true, wallThickness: 1.2 } });
  return change.patches[0].patch.mesh as MeshData;
}

/** Huella exacta de la malla (posiciones e índices). */
function fingerprint(mesh: MeshData): string {
  let h = 2166136261;
  const f = new Float32Array(1);
  const u = new Uint32Array(f.buffer);
  for (const v of mesh.positions) { f[0] = v; h = Math.imul(h ^ u[0], 16777619); }
  for (const i of mesh.indices) h = Math.imul(h ^ i, 16777619);
  return `${mesh.positions.length}/${mesh.indices.length}/${(h >>> 0).toString(16)}`;
}

/** Huella de varias mallas, en orden. */
const fingerprints = (meshes: MeshData[]) => meshes.map(fingerprint).join(' · ');

/** Cada malla cerrada y bien orientada (sin bordes abiertos, no múltiples ni mal orientados). */
function expectClosed(meshes: MeshData[]): void {
  for (const m of meshes) {
    const c = closureCounts(m.positions, m.indices);
    expect(c.boundaryEdges + c.nonManifoldEdges + c.misorientedEdges).toBe(0);
  }
}

/**
 * Falla forzada y recuperación de una operación: con el crecimiento rechazado da `ENGINE_OUT_OF_MEMORY`; sin límite, el
 * módulo nuevo da exactamente las mallas de una corrida limpia (módulo recién cargado sin límite).
 */
async function failThenRecover(run: () => Promise<MeshData[]>): Promise<MeshData[]> {
  discardManifoldModule();
  const before = simulatedRefusals();
  setGrowRefusal({ aboveBytes: INITIAL_HEAP });
  await expectOutOfMemory(run());
  expect(simulatedRefusals()).toBeGreaterThan(before);

  setGrowRefusal(null);
  const recovered = await run();
  discardManifoldModule();
  const clean = await run();
  expect(fingerprints(recovered)).toBe(fingerprints(clean));
  expectClosed(recovered);
  return recovered;
}

async function expectOutOfMemory(promise: Promise<unknown>): Promise<void> {
  const err = await promise.then(() => null, (e: unknown) => e);
  expect(err, 'debía fallar sin entregar malla').not.toBeNull();
  expect(isEngineError(err) ? err.code : String(err)).toBe('ENGINE_OUT_OF_MEMORY');
}

describe('falla de memoria del WASM forzada (ruta en proceso)', () => {
  afterEach(() => setGrowRefusal(null));

  it('con el crecimiento rechazado Ahuecar da ENGINE_OUT_OF_MEMORY; la siguiente sin límite da la malla de una corrida limpia', async () => {
    const obj = await sphere();
    discardManifoldModule(); // módulo nuevo: heap inicial de 16 MB
    const before = simulatedRefusals();
    setGrowRefusal({ aboveBytes: INITIAL_HEAP });
    await expectOutOfMemory(hollow(obj));
    expect(simulatedRefusals()).toBeGreaterThan(before);

    setGrowRefusal(null);
    const recovered = await hollow(obj);
    const c = closureCounts(recovered.positions, recovered.indices);
    expect(c.boundaryEdges + c.nonManifoldEdges + c.misorientedEdges).toBe(0);
    // Esfera r15 menos esfera r13,8: ~3.164 mm³ de pared (la malla poligonal queda un poco por debajo).
    expect(signedVolumeMm3(recovered)).toBeGreaterThan(2900);
    expect(signedVolumeMm3(recovered)).toBeLessThan(3200);

    discardManifoldModule();
    const clean = await hollow(obj);
    expect(fingerprint(recovered)).toBe(fingerprint(clean));
  }, 60_000);

  it('un solo rechazo que Emscripten resuelve reintentando también descarta el resultado (criterio 2)', async () => {
    const obj = await sphere();
    discardManifoldModule();
    const before = simulatedRefusals();
    setGrowRefusal({ aboveBytes: INITIAL_HEAP, times: 1 });
    await expectOutOfMemory(hollow(obj));
    // Un único rechazo: Emscripten reintentó con menos sobrecrecimiento y el cálculo habría terminado bien.
    expect(simulatedRefusals() - before).toBe(1);

    setGrowRefusal(null);
    await expect(hollow(obj)).resolves.toBeTruthy();
  }, 60_000);

  it('resta: con el crecimiento rechazado da ENGINE_OUT_OF_MEMORY; la siguiente sin límite da la malla de una corrida limpia', async () => {
    // Esferas de 192 segmentos: la resta lleva el heap sobre 16 MB (medido: 6 rechazos, ~120 ms).
    const a = makeObject('a', await createPrimitiveMesh('sphere', { radius: 15, segments: 192 }));
    const b = { ...makeObject('b', await createPrimitiveMesh('sphere', { radius: 12, segments: 192 })), position: [8, 0, 0] as [number, number, number] };
    const subtract = async () => {
      const { result } = await runEngineTaskInProcess(ctx, 'boolean', { target: a, tools: [b], op: 'subtract' });
      return [result!.mesh];
    };
    const [mesh] = await failThenRecover(subtract);
    // Menos que la esfera r15 (≈14.137 mm³) y más que la mitad: la r12 corrida 8 mm solo le muerde un lado.
    const v = signedVolumeMm3(mesh);
    expect(v).toBeGreaterThan(7000);
    expect(v).toBeLessThan(13_500);
  }, 60_000);

  it('corte por plano: con el crecimiento rechazado da ENGINE_OUT_OF_MEMORY; la siguiente sin límite da las mitades de una corrida limpia', async () => {
    // Esfera de 256 segmentos: el corte lleva el heap sobre 16 MB (medido: 6 rechazos, ~120 ms).
    const obj = makeObject('s', await createPrimitiveMesh('sphere', { radius: 15, segments: 256 }));
    const options = {
      axis: 'y', offset: 0, connectorType: 'dowel', connectorSize: 3, connectorDepth: 4, tolerance: 0.25, connectorCount: 1, keepMode: 'both',
    } as EngineTaskArgs<'planeCut'>['options'];
    const cut = async () => (await runEngineTaskInProcess(ctx, 'planeCut', { obj, options })).parts.map((p) => p.mesh);
    const halves = await failThenRecover(cut);
    expect(halves).toHaveLength(2);
    // Las dos mitades suman la esfera poligonal menos los alojamientos del pasador (r 3 mm + holgura, 4 mm por lado).
    const whole = signedVolumeMm3(obj.mesh);
    const sum = signedVolumeMm3(halves[0]) + signedVolumeMm3(halves[1]);
    expect(sum).toBeLessThan(whole);
    expect(sum).toBeGreaterThan(whole - 600);
  }, 60_000);
});
