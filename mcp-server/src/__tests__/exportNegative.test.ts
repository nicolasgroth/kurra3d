/**
 * @file mcp-server/src/__tests__/exportNegative.test.ts
 * @description Exportar una pieza que un negativo sin aplicar atraviesa avisa con `EXPORT_NEGATIVE_NOT_APPLIED` en STL, 3MF
 * y OBJ, con la app conectada (por el puente real) y sin ella; el archivo no cambia, y sin contacto no hay aviso.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MODES, openSide, type Mode, type Side } from './liveParityTestUtils.js';

const FORMATS = ['stl', '3mf', 'obj'] as const;
const CODE = 'EXPORT_NEGATIVE_NOT_APPLIED';

/** Cilindro negativo de 6 mm de diámetro y 40 de alto en `x`; el cubo de 20 mm está en el origen. */
async function negative(side: Side, x = 0): Promise<string> {
  const { result } = await side.call('kura_create_primitive', {
    primitiveType: 'cylinder', params: { radiusTop: 3, radiusBottom: 3, height: 40 }, name: 'Drill', position: [x, 0, 10],
  });
  expect((await side.call('kura_set_object_role', { objectIds: [result.id], role: 'negative' })).isError).toBe(false);
  return result.id;
}

async function scene(mode: Mode, x?: number) {
  const side = await openSide(mode);
  const cube = await side.box(20, { name: 'Cube' });
  return { side, cube, hole: await negative(side, x) };
}

/** Exporta y devuelve los avisos de la respuesta y los bytes escritos. */
async function exported(side: Side, format: (typeof FORMATS)[number], name: string, extra: Record<string, unknown> = {}) {
  const outputPath = `${name}.${format}`;
  const reply = await side.call(`kura_export_${format}`, { outputPath, ...extra });
  expect(reply.isError, reply.text).toBe(false);
  const { warnings = [], triangles } = JSON.parse(reply.text);
  return { warnings: warnings as Array<{ code: string; params: Record<string, unknown>; message: string }>, triangles, bytes: await readFile(join(side.exportDir, outputPath)) };
}

describe.each(MODES)('exportar con un negativo sin aplicar, %s', (mode) => {
  it.each(FORMATS)('%s: avisa qué pieza sale sin el hueco, y el archivo es el de siempre', async (format) => {
    const { side, hole } = await scene(mode);
    const out = await exported(side, format, 'a');
    expect(out.warnings).toEqual([{
      code: CODE, params: { count: 1, names: 'Drill', ids: hole, pieceCount: 1, pieces: 'Cube' },
      message: 'Cube comes out without the hole from Drill: that negative is not applied and is not exported. Apply the subtractions and export again.',
    }]);
    expect(out.triangles).toBe(12);
    if (format === '3mf') return;
    // Sin el negativo a la vista no hay aviso y los bytes son los mismos.
    await side.call('kura_transform_object', { objectId: hole, visible: false });
    const plain = await exported(side, format, 'a');
    expect(plain.warnings).toEqual([]);
    expect(plain.bytes.equals(out.bytes)).toBe(true);
  });

  it('también cuando se pide solo la pieza', async () => {
    const { side, cube } = await scene(mode);
    expect((await exported(side, 'stl', 'a', { objectIds: [cube] })).warnings.map((w) => w.code)).toEqual([CODE]);
  });

  it.each(FORMATS)('%s: un negativo que no toca la pieza no avisa', async (format) => {
    const { side } = await scene(mode, 60);
    expect((await exported(side, format, 'a')).warnings).toEqual([]);
  });

  it('con la resta aplicada no avisa', async () => {
    const { side, cube, hole } = await scene(mode);
    expect((await side.call('kura_boolean_operation', { operation: 'subtract', targetId: cube, toolIds: [hole] })).isError).toBe(false);
    expect((await exported(side, 'stl', 'a')).warnings).toEqual([]);
  });
});
