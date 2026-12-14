/**
 * @file src/engine/__tests__/meshRepairTouching.test.ts
 * @description Reparar con partes cerradas que se tocan: en una arista con más de dos caras, las caras se emparejan por
 * cuerpo (orden por ángulo alrededor de la arista), así cada cuerpo sale como una parte cerrada propia y el volumen se
 * conserva; si emparejar deja la malla peor que sin emparejar, gana la de sin emparejar. Placas de cubos con las diagonales de contacto cruzadas, un bloque de 3×3×3, contacto por cara, arista y
 * vértice, caras de contacto iguales (se unen como siempre) y dos prismas que se tocan por la tapa.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { MeshData } from '../../types/kura';
import { diagnoseMesh, isMeshClosed, repairMeshData, repairMeshVerified } from '../repair';
import { boxesMesh, prismMesh, signedVolume, touchingCubesMesh, type FixtureBox } from './repairFixtures';

const merge = (...meshes: MeshData[]): MeshData => {
  const pos: number[] = [];
  const idx: number[] = [];
  for (const m of meshes) {
    const base = pos.length / 3;
    pos.push(...m.positions);
    for (const i of m.indices) idx.push(i + base);
  }
  return { positions: new Float32Array(pos), indices: new Uint32Array(idx), normals: new Float32Array(pos.length) };
};

/** La malla girada `deg` grados en X, Y y Z (en ese orden), escalada `k` y trasladada `t`, guardada en float32. */
function transformed(mesh: MeshData, deg: [number, number, number], t: [number, number, number] = [0, 0, 0], k = 1): MeshData {
  const [ax, ay, az] = deg.map((d) => (d * Math.PI) / 180);
  const out = new Float32Array(mesh.positions.length);
  for (let i = 0; i < out.length; i += 3) {
    let x = mesh.positions[i] * k, y = mesh.positions[i + 1] * k, z = mesh.positions[i + 2] * k;
    [y, z] = [y * Math.cos(ax) - z * Math.sin(ax), y * Math.sin(ax) + z * Math.cos(ax)];
    [x, z] = [x * Math.cos(ay) + z * Math.sin(ay), -x * Math.sin(ay) + z * Math.cos(ay)];
    [x, y] = [x * Math.cos(az) - y * Math.sin(az), x * Math.sin(az) + y * Math.cos(az)];
    out[i] = x + t[0];
    out[i + 1] = y + t[1];
    out[i + 2] = z + t[2];
  }
  return { positions: out, indices: mesh.indices.slice(), normals: new Float32Array(out.length) };
}

async function expectKept(mesh: MeshData, parts: number, maxVolumeChange = 1e-3) {
  const volume = signedVolume(mesh);
  const r = await repairMeshVerified(mesh);
  expect(r.report.after.closed).toBe(true);
  expect(r.report.after.clean).toBe(true);
  expect(r.report.after.nonManifoldEdges).toBe(0);
  expect(r.report.removedShells).toBe(0);
  expect(r.report.after.shells).toBe(parts);
  expect(Math.abs(signedVolume(r.mesh) - volume) / volume).toBeLessThan(maxVolumeChange);
  expect(isMeshClosed(r.mesh.positions, r.mesh.indices)).toBe(true);
  return r;
}

describe('Reparar: partes cerradas que se tocan', () => {
  it('placa de 5×5 cubos de 2 mm con diagonales cruzadas: se conservan los 25 y su volumen', async () => {
    await expectKept(touchingCubesMesh(5, 5, 1, 2), 25);
  });

  it('placa de 15×15 cubos con diagonales cruzadas: se conservan los 225', async () => {
    await expectKept(touchingCubesMesh(15, 15, 1, 2), 225);
  });

  it('bloque de 3×3×3 cubos (contacto en las tres direcciones): se conservan los 27', async () => {
    await expectKept(touchingCubesMesh(3, 3, 3, 2), 27);
  });

  it('dos cubos que comparten una cara, una arista o un vértice siguen saliendo bien', async () => {
    await expectKept(touchingCubesMesh(2, 1, 1, 2), 2);
    await expectKept(boxesMesh([{ c: [0, 0, 0], s: [2, 2, 2] }, { c: [2, 2, 0], s: [2, 2, 2] }]), 2);
    await expectKept(boxesMesh([{ c: [0, 0, 0], s: [2, 2, 2] }, { c: [2, 2, 2], s: [2, 2, 2] }]), 2);
  });

  it('con las diagonales iguales las caras de contacto se anulan y los cubos se unen, como siempre', async () => {
    const mesh = touchingCubesMesh(5, 5, 1, 2, false);
    const r = await repairMeshVerified(mesh);
    expect(r.report.after.closed).toBe(true);
    expect(r.report.after.shells).toBe(1);
    expect(Math.abs(signedVolume(r.mesh) - 200) / 200).toBeLessThan(1e-3);
  });

  it('dos prismas de 12 lados que se tocan por la tapa, triangulada distinto en cada uno', async () => {
    const a = prismMesh(12, 10, 5, 0, 'corner');
    const b = prismMesh(12, 10, 5, 5, 'center');
    const r = await expectKept(merge(a, b), 2);
    expect(diagnoseMesh(r.mesh).invertedShells).toBe(0);
  });

  it('una placa de 5×5 sin reparar ya es cerrada: repairMeshData no cambia su volumen', () => {
    const mesh = touchingCubesMesh(5, 5, 1, 2);
    const { mesh: out } = repairMeshData(mesh);
    expect(signedVolume(out)).toBeCloseTo(200, 1);
  });

  it('aviso REPAIR_VOLUME_CHANGED si Reparar cambia más de 1 % el volumen de una malla ya cerrada', async () => {
    // Lámina de 200 × 200 × 0,5 mm (20 000 mm³) y 200 cubos sueltos de 1,9 mm (1 372 mm³, 6,9 %)
    const list: FixtureBox[] = [{ c: [0, 0, -5], s: [200, 200, 0.5] }];
    for (let i = 0; i < 200; i++) list.push({ c: [-95 + (i % 20) * 10, -95 + Math.floor(i / 20) * 10, 5], s: [1.9, 1.9, 1.9] });
    const r = await repairMeshVerified(boxesMesh(list), { removeTinyShells: true });
    expect(r.report.removedShells).toBe(200);
    const w = r.warnings.find((x) => x.code === 'REPAIR_VOLUME_CHANGED');
    expect(w?.params).toMatchObject({ pct: -6.4 });
  });

  it('sin aviso de volumen en una reparación normal', async () => {
    const r = await repairMeshVerified(touchingCubesMesh(5, 5, 1, 2));
    expect(r.report.changed).toBe(true);
    expect(r.warnings.map((x) => x.code)).not.toContain('REPAIR_VOLUME_CHANGED');
  });

  describe('giradas y lejos del origen (float32): las caras de contacto ya no son exactamente coplanares', () => {
    const rot: [number, number, number] = [30, 20, 10];
    it('placa de 5×5 sin girar, en (1000, 1000, 1000)', async () => {
      await expectKept(transformed(touchingCubesMesh(5, 5, 1, 2), [0, 0, 0], [1000, 1000, 1000]), 25);
    });
    it('placa de 5×5 girada 30°/20°/10°', async () => {
      await expectKept(transformed(touchingCubesMesh(5, 5, 1, 2), rot), 25);
    });
    it('la misma, en (100, 50, 30)', async () => {
      await expectKept(transformed(touchingCubesMesh(5, 5, 1, 2), rot, [100, 50, 30]), 25);
    });
    it('placa de 15×15 girada, en (100, 50, 30)', async () => {
      await expectKept(transformed(touchingCubesMesh(15, 15, 1, 2), rot, [100, 50, 30]), 225);
    });
    it('bloque de 3×3×3 girado, en (−80, 120, 40)', async () => {
      await expectKept(transformed(touchingCubesMesh(3, 3, 3, 2), rot, [-80, 120, 40]), 27);
    });
    it('placa de 5×5 a escala 0,001, girada', async () => {
      // Lado 0,01: la soldadura toca su piso de 1e-6 (10 veces la proporcional) y el corrimiento de 2e-6 de las copias es
      // la milésima del cubo de 0,002, así que el volumen baja ~0,2 % (es el corrimiento, no las caras perdidas).
      await expectKept(transformed(touchingCubesMesh(5, 5, 1, 2), rot, [0, 0, 0], 0.001), 25, 5e-3);
    });
    it('placa de 5×5 de cubos de 20 mm, girada, en (100, 50, 30)', async () => {
      await expectKept(transformed(touchingCubesMesh(5, 5, 1, 20), rot, [100, 50, 30]), 25);
    });
    it('dos prismas tapa con tapa, girados', async () => {
      await expectKept(transformed(merge(prismMesh(12, 10, 5, 0, 'corner'), prismMesh(12, 10, 5, 5, 'center')), rot, [100, 50, 30]), 2);
    });
  });

  it('garantía: si emparejar deja la malla peor que sin emparejar, Reparar se queda con la de sin emparejar', () => {
    // 2×2 cubos que se tocan, con la mitad de las caras del primero al revés: los sentidos alternan por azar en alguna
    // arista y el emparejamiento une caras de cuerpos distintos.
    const mesh = touchingCubesMesh(2, 2, 1, 2);
    for (let t = 0; t < 6; t++) [mesh.indices[t * 3 + 1], mesh.indices[t * 3 + 2]] = [mesh.indices[t * 3 + 2], mesh.indices[t * 3 + 1]];
    const paired = repairMeshData(mesh, {}, undefined, 'paired');
    const plain = repairMeshData(mesh, {}, undefined, 'plain');
    expect(paired.report.after.nonManifoldEdges).toBeGreaterThan(0);
    expect(plain.report.after.nonManifoldEdges).toBe(0);
    const auto = repairMeshData(mesh);
    expect(auto.report.after.nonManifoldEdges).toBe(0);
    expect(auto.report.after.closed).toBe(true);
    expect(Array.from(auto.mesh.indices)).toEqual(Array.from(plain.mesh.indices));
  });
});
