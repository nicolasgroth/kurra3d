/**
 * @file src/engine/io/stlAscii.ts
 * @description STL en texto (ASCII) transcrito del STL binario del motor (80 B de cabecera + 50 B por triángulo): la
 * geometría es idéntica en los dos formatos. Lo usan el comando `export_stl` de la app con `binary: false` y el MCP sin
 * la app, así que los dos escriben el mismo archivo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

/**
 * Transcribe un STL binario a STL ASCII equivalente (mismas normales y vértices, en notación exponencial). `solidName`
 * es el nombre del sólido (`BRAND.name`): los escritores de formatos reciben la marca por parámetro.
 */
export function binaryStlToAscii(bytes: Uint8Array, solidName: string): string {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const triCount = view.getUint32(80, true);
  const f = (offset: number) => view.getFloat32(offset, true).toExponential(6);
  const lines: string[] = [`solid ${solidName}`];
  for (let t = 0; t < triCount; t++) {
    const base = 84 + t * 50;
    lines.push(`  facet normal ${f(base)} ${f(base + 4)} ${f(base + 8)}`, '    outer loop');
    for (let v = 0; v < 3; v++) {
      const o = base + 12 + v * 12;
      lines.push(`      vertex ${f(o)} ${f(o + 4)} ${f(o + 8)}`);
    }
    lines.push('    endloop', '  endfacet');
  }
  lines.push(`endsolid ${solidName}`);
  return `${lines.join('\n')}\n`;
}
