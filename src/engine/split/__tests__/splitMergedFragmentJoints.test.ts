/**
 * @file src/engine/split/__tests__/splitMergedFragmentJoints.test.ts
 * @description Dividir registra la unión de todo contacto de cara entre dos piezas, también cuando una pieza absorbió
 * un fragmento de otra celda y toca a sus vecinas desde ahí (defecto M2 del QA de Clásico, 19-dic-2026). Caso medido:
 * caja de 90 × 40 × 40 mm, hueca con pared de 2,2 mm, girada 0,35 rad, cama de 50 mm: antes, 8 contactos y 4 uniones,
 * en dos conjuntos sueltos («Coloca … aparte»). Barrido de 6 giros y 2 espesores de pared (2,2 mm, sin conectores, y 12 mm, con conectores): todo contacto sobre el área
 * mínima tiene unión, el plan cuenta las mismas uniones que la ejecución y ningún conector choca con otro ni con la
 * pared. Con Manifold real; el contacto se mide aparte, empujando una pieza 0,02 mm contra la otra.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import type { SplitJointRecord, Vec3 } from '../../../types/kura';
import { computeAssemblyInstructions } from '../../../core/assembly/assemblyInstructions';
import { stepLines } from '../../../core/assembly/assemblyInstructionsText';
import { initManifoldEngine, manifoldToMeshData, meshDataToManifold } from '../../manifoldKernel';
import { isMeshClosed } from '../../repair/meshTopology';
import { makeObject } from '../../__tests__/geometryTestUtils';
import { executeBedSplitGeometry, planBedSplit, type BedSplitResult } from '..';
import { worldPositions } from '../assemblyVoxels';
import { MIN_CONTACT_MM2 } from '../splitBodies';

let w: ManifoldToplevel;
beforeAll(async () => {
  w = await initManifoldEngine();
});

const BED = { widthMm: 50, depthMm: 50, heightMm: 50 };
const PUSH = 0.02;

/** Caja hueca de 90 × 40 × 40 (pared `wall`) apoyada como en la escena y girada `rz` en Z. */
function hollowBox(wall: number, rz: number) {
  const o = w.Manifold.cube([90, 40, 40], true);
  const h = w.Manifold.cube([90 - 2 * wall, 40 - 2 * wall, 40 - 2 * wall], true);
  const m = o.subtract(h);
  const mesh = manifoldToMeshData(m);
  [o, h, m].forEach((x) => x.delete());
  const volume = 90 * 40 * 40 - (90 - 2 * wall) * (40 - 2 * wall) * (40 - 2 * wall);
  return { obj: makeObject('hueca', mesh, { position: [0, 20, 0], rotation: [0, 0, rz] }), volume };
}

/** Piezas armadas en el mundo. El llamador libera. */
function worldSolids(res: BedSplitResult): Manifold[] {
  return res.parts.map((p) => meshDataToManifold(w, { ...p.mesh, positions: Float32Array.from(worldPositions(p.mesh, p.assembly.position, p.assembly.rotation)) }));
}

/** Contacto de cara entre cada par de piezas (mm²): volumen del solape al empujar una contra otra, dividido por el empuje. */
function contacts(res: BedSplitResult): Array<{ pair: string; area: number }> {
  const ms = worldSolids(res);
  const out: Array<{ pair: string; area: number }> = [];
  try {
    for (let a = 0; a < ms.length; a++) {
      for (let b = a + 1; b < ms.length; b++) {
        let area = 0;
        for (const d of [[PUSH, 0, 0], [-PUSH, 0, 0], [0, PUSH, 0], [0, -PUSH, 0], [0, 0, PUSH], [0, 0, -PUSH]] as Vec3[]) {
          const moved = ms[a].translate(d);
          const i = moved.intersect(ms[b]);
          area = Math.max(area, i.volume() / PUSH);
          moved.delete();
          i.delete();
        }
        out.push({ pair: [res.parts[a].code, res.parts[b].code].sort().join('–'), area });
      }
    }
  } finally {
    for (const m of ms) m.delete();
  }
  return out;
}

const pairsOf = (res: BedSplitResult) => new Set(res.joints.map((j) => [j.a.code, j.b.code].sort().join('–')));

/** Grupos de piezas unidas por alguna unión. */
function components(res: BedSplitResult): number {
  const parent = new Map(res.parts.map((p) => [p.code, p.code]));
  const find = (c: string): string => (parent.get(c) === c ? c : find(parent.get(c)!));
  for (const j of res.joints) parent.set(find(j.a.code), find(j.b.code));
  return new Set(res.parts.map((p) => find(p.code))).size;
}

/** Instrucciones de armado (es) del resultado, como las arma el panel a partir de las uniones de cada pieza. */
function instructionLines(res: BedSplitResult): string[] {
  const records: SplitJointRecord[] = res.joints.map((j) => ({
    label: j.label, axis: j.axis, position: j.position, a: j.a.code, b: j.b.code, kind: j.kind === 'lap' ? 'lap' : j.kind,
    connector: j.connector, connectorCenters: j.connectorCenters, contactAreaMm2: j.contactAreaMm2,
  } as SplitJointRecord));
  const parts = res.parts.map((p) => {
    const pos = worldPositions(p.mesh, p.assembly.position, p.assembly.rotation);
    let bottom = Infinity;
    for (let i = 1; i < pos.length; i += 3) bottom = Math.min(bottom, pos[i]);
    return { id: p.code, code: p.code, name: p.code, volumeMm3: p.volumeMm3, bottomMm: bottom, joints: records.filter((r) => r.a === p.code || r.b === p.code) };
  });
  return computeAssemblyInstructions({ parts }).steps.flatMap((s) => stepLines('es', s).main);
}

async function split(wall: number, rz: number) {
  const { obj, volume } = hollowBox(wall, rz);
  const plan = await planBedSplit(obj, BED, {});
  const res = await executeBedSplitGeometry(obj, plan, {});
  return { plan, res, volume };
}

describe('dividir: uniones de piezas que absorbieron fragmentos (M2)', () => {
  it('caja medida (pared 2,2 mm, giro 0,35 rad): los 8 contactos de 100 mm² o más quedan como unión, en un solo conjunto', async () => {
    const { plan, res, volume } = await split(2.2, 0.35);
    // El caso sí funde fragmentos: es lo que dejaba caras sin unión
    expect(res.warnings.some((x) => x.code === 'SPLIT_FRAGMENT_MERGED')).toBe(true);
    const big = contacts(res).filter((c) => c.area >= 100);
    expect(big).toHaveLength(8);
    const registered = pairsOf(res);
    expect(big.filter((c) => !registered.has(c.pair)).map((c) => c.pair)).toEqual([]);
    // Las cuatro que faltaban (códigos de este marco de motor; en la escena del QA eran B1a–A1b, B1a–B1c, B1a–C1b, C1b–B1c)
    for (const p of ['A2–B1', 'B1–C2', 'B1–B3', 'A2–B3']) expect(registered.has(p), p).toBe(true);
    expect(components(res)).toBe(1);
    const lines = instructionLines(res);
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.filter((l) => /aparte/.test(l))).toEqual([]);
    // Pared de 2,2 mm: no admite conector; todas quedan para pegar, con su aviso
    expect(res.joints.every((j) => j.kind === 'glue')).toBe(true);
    for (const j of res.joints) {
      expect(res.warnings.some((x) => x.code === 'SPLIT_JOINT_GLUE_ONLY' && (x as { params?: { label?: string } }).params?.label === j.label), j.label).toBe(true);
    }
    // El plan anuncia las mismas uniones que la ejecución; volumen y cierre sin cambio
    expect(plan.occupancy?.joints).toBe(res.joints.length);
    const sum = res.parts.reduce((s, p) => s + p.volumeMm3, 0);
    expect(Math.abs(sum - volume) / volume).toBeLessThan(1e-3);
    for (const p of res.parts) expect(isMeshClosed(p.mesh.positions, p.mesh.indices), p.code).toBe(true);
  }, 120_000);

  const turns = [0, 0.15, 0.35, 0.6, Math.PI / 4, 1.1];
  for (const wall of [2.2, 12]) {
    it(`barrido de 6 giros con pared de ${wall} mm: todo contacto sobre el área mínima tiene unión y ningún conector choca`, async () => {
      for (const rz of turns) {
        const { plan, res } = await split(wall, rz);
        const registered = pairsOf(res);
        // Sobre el área mínima del motor (1 mm²) con margen para el error de medir empujando las mallas
        const missing = contacts(res).filter((c) => c.area > MIN_CONTACT_MM2 + 4 && !registered.has(c.pair));
        expect(missing.map((c) => `${c.pair}: ${c.area.toFixed(1)} mm²`), `giro ${rz}`).toEqual([]);
        expect(components(res), `giro ${rz}`).toBe(1);
        expect(plan.occupancy?.joints, `giro ${rz}`).toBe(res.joints.length);
        // Con pared de 12 mm hay conectores: ninguno choca con otro ni deja menos de la pared mínima al exterior
        if (wall >= 12) expect(res.joints.some((j) => j.kind === 'connector'), `giro ${rz}`).toBe(true);
        expect(res.assembly?.ok, `giro ${rz}`).toBe(true);
        expect(res.assembly?.clashes ?? [], `giro ${rz}`).toEqual([]);
        // Toda unión sin conector lo explica con un aviso
        for (const j of res.joints.filter((x) => x.kind === 'glue')) {
          const said = res.warnings.some((x) => /^(SPLIT_JOINT_(GLUE_ONLY|NO_CONNECTOR)|ASSEMBLY_JOINT_GLUED_FOR_ORDER)$/.test(x.code) && (x as { params?: { label?: string } }).params?.label === j.label);
          expect(said, `giro ${rz}, unión ${j.label}`).toBe(true);
        }
        for (const p of res.parts) expect(isMeshClosed(p.mesh.positions, p.mesh.indices), `giro ${rz}, ${p.code}`).toBe(true);
      }
    }, 300_000);
  }
});
