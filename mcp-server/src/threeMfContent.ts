/**
 * @file mcp-server/src/threeMfContent.ts
 * @description Comprobación de un paquete 3MF antes de escribirlo: que traiga sus partes (tipos de contenido, relaciones
 * y modelo), que su XML esté bien formado, que las coordenadas sean números, que los triángulos y los ítems nombren
 * vértices y objetos que existen y que tenga algo que imprimir. No juzga la malla (si está cerrada o se cruza).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { hasArea, NO_AREA } from './meshArea.js';
import { unzipBounded, DEFAULT_MAX_ZIP_ENTRIES } from '../../src/engine/io/boundedUnzip';
import { readZipDirectory } from '../../src/engine/io/zipCentralDirectory';
import { walkXml, XmlFormatError, type Attributes } from './xmlCheck.js';

/** Tope descomprimido de un 3MF: el puente no entrega más de 64 MiB y su XML se comprime unas 5 a 10 veces. */
const MAX_BYTES = 1024 * 1024 * 1024;
const CONTENT_TYPES = '[content_types].xml';
const RELATIONSHIPS = '_rels/.rels';
const SLICER_SETTINGS = 'metadata/model_settings.config';
const MODEL = /^3d\/.+\.model$/;

/** Lo que está mal en el archivo, en palabras para quien lo pidió. */
class ContentProblem extends Error {}

const partKey = (path: string) => path.replace(/^\/+/, '').toLowerCase();
const isPart = (key: string) => key === CONTENT_TYPES || key === RELATIONSHIPS || key === SLICER_SETTINGS || MODEL.test(key);

/** Las partes que se revisan, por su ruta en minúsculas y sin `/` inicial. */
function unzipParts(bytes: Buffer): Map<string, Buffer> {
  let declaredBytes = 0;
  try {
    declaredBytes = readZipDirectory(bytes, DEFAULT_MAX_ZIP_ENTRIES)
      .reduce((sum, entry) => (isPart(partKey(entry.name)) ? sum + entry.uncompressedSize : sum), 0);
    if (declaredBytes <= MAX_BYTES) {
      const parts = unzipBounded(bytes, (name) => isPart(partKey(name)), MAX_BYTES);
      return new Map(Object.entries(parts).map(([name, part]) => [partKey(name), Buffer.from(part.buffer, part.byteOffset, part.byteLength)]));
    }
  } catch {
    throw new ContentProblem('it is not a complete ZIP package');
  }
  throw new ContentProblem(`uncompressed it takes ${Math.ceil(declaredBytes / 2 ** 20)} MiB, over the limit of ${MAX_BYTES / 2 ** 20} MiB`);
}

/** Recorre una parte del paquete; `what` la nombra si está dañada. */
function walkPart(part: Buffer, what: string, root: string, visitor: Parameters<typeof walkXml>[1]): void {
  try {
    if (walkXml(part, visitor) === root) return;
  } catch (err) {
    if (!(err instanceof XmlFormatError)) throw err;
  }
  throw new ContentProblem(`${what} damaged`);
}

/** Modelo que nombran las relaciones del paquete. */
function rootModelKey(parts: ReadonlyMap<string, Buffer>): string {
  const relationships = parts.get(RELATIONSHIPS);
  if (!relationships) throw new ContentProblem('the package has no relationships (_rels/.rels)');
  let target: string | undefined;
  walkPart(relationships, 'its relationships (_rels/.rels) are', 'Relationships', {
    open: (name, attrs) => {
      if (name === 'Relationship' && attrs.get('Type')?.toLowerCase().endsWith('/3dmodel')) target ??= attrs.get('Target');
    },
  });
  if (target === undefined || !parts.has(partKey(target))) throw new ContentProblem('its relationships (_rels/.rels) name no 3D model');
  return partKey(target);
}

const isNumber = (value: string | undefined) => value !== undefined && value.trim() !== '' && Number.isFinite(Number(value));
const COORDINATES = ['x', 'y', 'z'] as const;
const CORNERS = ['v1', 'v2', 'v3'] as const;
/** Números de la matriz de colocación de una pieza. */
const TRANSFORM_NUMBERS = 12;

/** Referencias (`objectid`) a un objeto del mismo modelo: las de otro modelo llevan su ruta (`p:path`). */
const localReference = (attrs: Attributes) => (attrs.names.some((name) => name.endsWith(':path')) ? undefined : attrs.get('objectid') ?? '');

/** Revisa un modelo y devuelve cuántos triángulos trae y cuántos ítems imprime (`null` si no tiene `<build>`). */
function readModel(model: Buffer): { triangles: number; items: number | null } {
  const objects = new Set<string>();
  const references = new Set<string>();
  const resources = new Set<string>();
  const properties = new Set<string>();
  let triangles = 0;
  let items: number | null = null;
  // De la malla en curso: el índice más alto usado se compara al cerrarla.
  let points: number[] = [];
  let highest = -1;
  let area = false;
  const property = (attrs: Attributes) => {
    const id = attrs.get('pid');
    if (id !== undefined) properties.add(id);
  };
  walkPart(model, 'its 3D model is', 'model', {
    open: (name, attrs, parent) => {
      if (parent === 'resources' && name !== 'object') resources.add(attrs.get('id') ?? '');
      if (name === 'vertex' && parent === 'vertices') {
        for (const axis of COORDINATES) {
          const value = attrs.get(axis);
          if (!isNumber(value)) throw new ContentProblem('it has coordinates that are not numbers');
          points.push(Number(value));
        }
      } else if (name === 'triangle' && parent === 'triangles') {
        for (const corner of CORNERS) {
          const index = attrs.get(corner);
          if (index === undefined || !/^\d+$/.test(index)) throw new ContentProblem('it has triangles that cannot be read');
          highest = Math.max(highest, Number(index));
        }
        area ||= hasArea(points, 3 * Number(attrs.get('v1')), 3 * Number(attrs.get('v2')), 3 * Number(attrs.get('v3')));
        property(attrs);
        triangles++;
      } else if (name === 'mesh') {
        points = [];
        highest = -1;
      } else if (name === 'object') {
        objects.add(attrs.get('id') ?? '');
        property(attrs);
      } else if (name === 'component' || (name === 'item' && parent === 'build')) {
        const placement = attrs.get('transform')?.trim().split(/\s+/);
        if (placement && !(placement.length === TRANSFORM_NUMBERS && placement.every(isNumber))) throw new ContentProblem('it has parts whose placement cannot be read');
        const reference = localReference(attrs);
        if (reference !== undefined) references.add(reference);
        if (name === 'item') items = (items ?? 0) + 1;
      } else if (name === 'build') items ??= 0;
    },
    close: (name) => {
      if (name === 'mesh' && highest * 3 >= points.length) throw new ContentProblem('it has triangles with vertices that do not exist');
    },
  });
  if ([...references].some((id) => !objects.has(id))) throw new ContentProblem('it names objects that do not exist');
  if ([...properties].some((id) => !resources.has(id))) throw new ContentProblem('it names colors or materials that do not exist');
  if (triangles > 0 && !area) throw new ContentProblem(NO_AREA);
  return { triangles, items };
}

function countTriangles(bytes: Buffer): number {
  const parts = unzipParts(bytes);
  const models = [...parts].filter(([key]) => MODEL.test(key));
  if (models.length === 0) throw new ContentProblem('the package has no 3D model');
  const contentTypes = parts.get(CONTENT_TYPES);
  if (!contentTypes) throw new ContentProblem('the package has no content types ([Content_Types].xml)');
  walkPart(contentTypes, 'its content types ([Content_Types].xml) are', 'Types', {});
  const root = rootModelKey(parts);
  // Sin ellos el archivo sirve; dañados, el laminador descarta nombres, colores y placas.
  const settings = parts.get(SLICER_SETTINGS);
  if (settings) walkPart(settings, 'its slicer settings (model_settings.config) are', 'config', {});
  let triangles = 0;
  for (const [key, model] of models) {
    const read = readModel(model);
    // Puede traer más triángulos que los informados: las piezas ocultas y los negativos viajan sin imprimirse.
    triangles += read.triangles;
    if (key !== root) continue;
    if (read.items === null) throw new ContentProblem('its 3D model has no <build>');
    if (read.triangles > 0 && read.items === 0) throw new ContentProblem('its <build> is empty: nothing would be printed');
  }
  return triangles;
}

/** Triángulos que trae el 3MF, o por qué no sirve. */
export function threeMfContent(bytes: Buffer): { triangles: number } | { problem: string } {
  try {
    return { triangles: countTriangles(bytes) };
  } catch (err) {
    if (err instanceof ContentProblem) return { problem: err.message };
    throw err;
  }
}
