/**
 * @file e2e/muestras-helpers.ts
 * @description Archivos de muestra que los recorridos arman al empezar, sin depender de carpetas fuera del repositorio:
 * cubo STL, STL roto y 3MF con una malla repetida; y soltarlos sobre la ventana como al arrastrarlos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import type { Page } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';
import { CUBO_CARAS, cuboVerts, stlBinario, trisCubo } from './qa26-helpers';

export interface Muestra { name: string; data: Uint8Array }

export const cuboStl = (name: string, lado: number): Muestra => ({ name, data: stlBinario(trisCubo(lado)) });

/** Archivo con extensión STL y contenido que no lo es. */
export const stlRoto = (name: string): Muestra => ({ name, data: strToU8('esto no es un modelo') });

/** 3MF con un cubo de 10 mm repetido `veces` en fila. */
export function cubosRepetidos3mf(name: string, veces: number): Muestra {
  const malla = `<vertices>${cuboVerts(10, [5, 5, 5]).map(([x, y, z]) => `<vertex x="${x}" y="${y}" z="${z}"/>`).join('')}</vertices>`
    + `<triangles>${CUBO_CARAS.flatMap(([a, b, c, d]) => [[a, b, c], [a, c, d]]).map(([a, b, c]) => `<triangle v1="${a}" v2="${b}" v3="${c}"/>`).join('')}</triangles>`;
  const items = Array.from({ length: veces }, (_, i) => `<item objectid="1" transform="1 0 0 0 1 0 0 0 1 ${i * 30} 0 0"/>`).join('');
  const modelo = '<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">'
    + `<resources><object id="1" type="model"><mesh>${malla}</mesh></object></resources><build>${items}</build></model>`;
  return {
    name,
    data: zipSync({
      '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'),
      '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="r0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'),
      '3D/3dmodel.model': strToU8(modelo),
    }),
  };
}

/** Suelta las muestras sobre la ventana, juntas, como al arrastrarlas desde una carpeta. */
export async function soltar(page: Page, muestras: readonly Muestra[]): Promise<void> {
  await page.evaluate((files) => {
    const dt = new DataTransfer();
    for (const f of files) dt.items.add(new File([new Uint8Array(f.data)], f.name));
    window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  }, muestras.map((m) => ({ name: m.name, data: [...m.data] })));
}
