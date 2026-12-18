/**
 * @file src/store/recentModelReuse.test.ts
 * @description Comprueba la reutilización de mallas sin compartir la posición de cada inserción.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { expect, it } from 'vitest';
import type { ImportedModel, PlacedPart } from '../engine';
import { rememberPlacement, reusePlacement } from './recentModelReuse';

it('solo reutiliza el mismo archivo y modo, sin arrastrar el hueco previo ni alterar el orden de las piezas', () => {
  const blob = new Blob(['3MF']);
  const model: ImportedModel = {
    format: '3mf', fileName: 'placas.3mf', hasPlacement: true, clusters: [],
    parts: [0, 1].map(i => ({
      name: 'pieza' + i, group: i, openEdges: 0,
      mesh: { positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), indices: new Uint32Array([0, 1, 2]) },
    })),
  };
  const placed: PlacedPart[] = [...model.parts].reverse().map(part => ({
    mesh: part.mesh, fileName: model.fileName, part, position: [11, 0, 0],
  }));
  rememberPlacement(blob, model, 'bed', placed);
  placed[0].position[0] = 77;
  const reuse = reusePlacement(blob, model.fileName, 'bed')!;
  expect(reuse.placed[0].position[0]).toBe(11);
  expect(reuse.placed[0].part).toBe(reuse.model.parts[1]);
  expect(reuse.placed[0].mesh).toBe(placed[0].mesh);
  expect(reusePlacement(blob, model.fileName, 'original')).toBeUndefined();
  expect(reusePlacement(blob, 'otro.3mf', 'bed')).toBeUndefined();
  expect(reusePlacement(new Blob(['3MF']), model.fileName, 'bed')).toBeUndefined();
});
