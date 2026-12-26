/**
 * @file mcp-server/src/__tests__/threeMfTestUtils.ts
 * @description 3MF mínimos y válidos para las pruebas de exportación, con las partes que se quieran cambiar o quitar.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { strToU8, zipSync } from 'fflate';

/** Modelo con un objeto de `triangles` triángulos (todos sobre los mismos tres vértices) y su ítem. */
export const threeMfModel = (triangles = 1) =>
  '<model><resources><object id="1"><mesh><vertices><vertex x="0" y="0" z="0" /><vertex x="1" y="0" z="0" /><vertex x="0" y="1" z="0" /></vertices>' +
  `<triangles>${'<triangle v1="0" v2="1" v3="2" />'.repeat(triangles)}</triangles></mesh></object></resources><build><item objectid="1" /></build></model>`;

const PARTS: Record<string, string> = {
  '[Content_Types].xml': '<Types />',
  '_rels/.rels': '<Relationships><Relationship Target="/3D/3dmodel.model" Id="r" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel" /></Relationships>',
  '3D/3dmodel.model': threeMfModel(),
};

/** El paquete mínimo con `changes` encima: `null` quita la parte. */
export function threeMf(changes: Record<string, string | null> = {}): Buffer {
  const parts = Object.entries({ ...PARTS, ...changes }).filter((part): part is [string, string] => part[1] !== null);
  return Buffer.from(zipSync(Object.fromEntries(parts.map(([name, text]) => [name, strToU8(text)]))));
}
