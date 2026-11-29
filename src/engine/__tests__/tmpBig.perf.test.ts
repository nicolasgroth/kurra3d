import { it } from 'vitest';
import { readSTL } from '../io/stl';
import { initManifoldEngine, meshDataToManifold } from '../manifoldKernel';
import { ensureMeshopt, meshoptInputOf } from '../simplify/meshoptDecimate';
import { CandidatePool } from '../simplify/simplifyCandidates';
import { bvhOf, manifoldMesh, genusAndBodies } from '../simplify';
const fs = (globalThis as any).process.getBuiltinModule('node:fs');
it('big', async () => {
  const wasm = await initManifoldEngine(); await ensureMeshopt();
  const b = fs.readFileSync('G:/proyectos/kura3d/.eval-tmp/modelos/busto_pablo_victor.stl');
  const mesh = readSTL(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), 'b.stl').parts[0].mesh;
  const orig = meshDataToManifold(wasm, mesh);
  const g = genusAndBodies(orig);
  const om = manifoldMesh(orig); const bvh = bvhOf(om);
  const pool = new CandidatePool({ wasm, input: meshoptInputOf(orig, false), originalMesh: om, originalBvh: () => bvh, maxScale: 1, opts: {}, progressMax: 99 });
  const rows: string[] = [`orig ${orig.numTri()} g ${g.genus} b ${g.bodies}`];
  for (const k of [0, 8, 16]) {
    const t0 = performance.now();
    const c = pool.byLevel(k, 0.2)!;
    rows.push(`k${k}: ${c.triangles} g ${c.genus} exceeds0.2 ${pool.exceeds(c, 0.2)} dense ${pool.dense(c).toFixed(3)} ${((performance.now() - t0) / 1000).toFixed(0)}s`);
  }
  for (const n of [2_000_000, 1_500_000]) {
    const c = pool.byCount(n)!;
    rows.push(`n${n}: ${c.triangles} g ${c.genus} dense ${pool.dense(c).toFixed(3)}`);
  }
  console.log(rows.join('\n'));
}, 1800000);
