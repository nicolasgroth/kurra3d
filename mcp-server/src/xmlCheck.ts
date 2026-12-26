/**
 * @file mcp-server/src/xmlCheck.ts
 * @description Recorrido de un XML sin decodificar que comprueba que esté bien formado (etiquetas cerradas en orden,
 * atributos entre comillas y sin repetir, entidades conocidas y una sola raíz) mientras entrega sus elementos. Lineal y
 * sin armar un árbol: el modelo de un 3MF puede pesar cientos de MB. No admite DOCTYPE, así que no hay entidades externas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { isUtf8 } from 'node:buffer';
import { MAX_XML_TAG_LENGTH } from '../../src/engine/io/xmlScan';

/** El XML no está bien formado. */
export class XmlFormatError extends Error {}

export interface XmlVisitor {
  /** Elemento que abre, con su nombre sin prefijo, sus atributos (con el nombre como viene) y el de quien lo contiene. */
  open?(name: string, attrs: Attributes, parent: string | undefined): void;
  close?(name: string): void;
}

/** Atributos de una etiqueta, sin decodificar entidades. Se reutiliza: solo vale durante la llamada que lo recibe. */
export class Attributes {
  readonly names: string[] = [];
  private readonly values: string[] = [];

  get(name: string): string | undefined {
    const at = this.names.indexOf(name);
    return at < 0 ? undefined : this.values[at];
  }

  clear(): void {
    this.names.length = this.values.length = 0;
  }

  add(name: string, value: string): void {
    if (this.names.includes(name)) throw new XmlFormatError('repeated attribute');
    if (this.names.push(name) > MAX_ATTRIBUTES) throw new XmlFormatError('too many attributes');
    this.values.push(value);
  }
}

const LT = 60;
const GT = 62;
const SLASH = 47;
const BANG = 33;
const QUESTION = 63;
const AMPERSAND = 38;
const EQUALS = 61;
const DOUBLE_QUOTE = 34;
const SINGLE_QUOTE = 39;
/** Anidación máxima: un 3MF no pasa de unos 10 niveles. */
const MAX_DEPTH = 256;
/** Por etiqueta: el mayor de un 3MF real (`<model>` con sus espacios de nombres) trae unos 10. */
const MAX_ATTRIBUTES = 256;
const ENTITY = /^&(?:amp|lt|gt|quot|apos|#\d{1,7}|#x[0-9a-fA-F]{1,6});/;

export const localName = (qualified: string) => qualified.slice(qualified.indexOf(':') + 1);

const isSpace = (c: number) => c === 32 || c === 9 || c === 10 || c === 13;
/** Lo que no puede ir en un nombre: espacios, `= / < > " ' &`. */
const endsName = (c: number) =>
  isSpace(c) || c === EQUALS || c === SLASH || c === LT || c === GT || c === DOUBLE_QUOTE || c === SINGLE_QUOTE || c === AMPERSAND;

/**
 * Lee lo que hay entre `<` y `>` de una etiqueta que abre y deja sus atributos en `attrs`. A mano y no con expresiones
 * regulares: se llama una vez por vértice y por triángulo.
 */
function readTag(tag: string, attrs: Attributes): { name: string; selfClosing: boolean } {
  attrs.clear();
  let i = 0;
  const readName = () => {
    const from = i;
    while (i < tag.length && !endsName(tag.charCodeAt(i))) i++;
    if (i === from) throw new XmlFormatError('damaged tag');
    return tag.slice(from, i);
  };
  const skipSpace = () => {
    const from = i;
    while (i < tag.length && isSpace(tag.charCodeAt(i))) i++;
    return i > from;
  };
  const name = readName();
  for (;;) {
    const spaced = skipSpace();
    if (i === tag.length) return { name, selfClosing: false };
    if (tag.charCodeAt(i) === SLASH && i === tag.length - 1) return { name, selfClosing: true };
    if (!spaced) throw new XmlFormatError('damaged tag');
    const attribute = readName();
    skipSpace();
    if (tag.charCodeAt(i++) !== EQUALS) throw new XmlFormatError('attribute without a value');
    skipSpace();
    const quote = tag.charCodeAt(i);
    const close = quote === DOUBLE_QUOTE || quote === SINGLE_QUOTE ? tag.indexOf(tag[i], i + 1) : -1;
    if (close < 0) throw new XmlFormatError('attribute without quotes');
    const value = tag.slice(i + 1, close);
    if (value.includes('<')) throw new XmlFormatError('damaged tag');
    attrs.add(attribute, value);
    i = close + 1;
  }
}

/** Índice del `>` que cierra la etiqueta que empieza en `from`: uno entre comillas no la cierra. */
function tagEnd(xml: Buffer, from: number): number {
  let quote = 0;
  const end = Math.min(xml.length, from + MAX_XML_TAG_LENGTH);
  for (let i = from; i < end; i++) {
    const c = xml[i];
    if (quote !== 0) {
      if (c === quote) quote = 0;
    } else if (c === DOUBLE_QUOTE || c === SINGLE_QUOTE) quote = c;
    else if (c === GT) return i;
  }
  throw new XmlFormatError('unclosed tag');
}

function after(xml: Buffer, text: string, from: number): number {
  const at = xml.indexOf(text, from, 'latin1');
  if (at < 0) throw new XmlFormatError(`missing ${text}`);
  return at + text.length;
}

/**
 * Recorre `xml` completo. Lanza `XmlFormatError` en cuanto algo no está bien formado.
 *
 * @returns El nombre del elemento raíz, sin prefijo.
 */
export function walkXml(xml: Buffer, visitor: XmlVisitor = {}): string {
  if (!isUtf8(xml)) throw new XmlFormatError('not UTF-8');
  const stack: string[] = [];
  const attrs = new Attributes();
  let root: string | undefined;
  let ampersand = xml.indexOf(AMPERSAND);
  /** Las `&` de `[from, to)` empiezan una entidad conocida. */
  const checkEntities = (from: number, to: number) => {
    if (ampersand >= 0 && ampersand < from) ampersand = xml.indexOf(AMPERSAND, from);
    while (ampersand >= 0 && ampersand < to) {
      if (!ENTITY.test(xml.toString('latin1', ampersand, Math.min(to, ampersand + 12)))) throw new XmlFormatError('unknown entity');
      ampersand = xml.indexOf(AMPERSAND, ampersand + 1);
    }
  };
  /** Texto entre etiquetas: fuera de la raíz solo caben espacios. */
  const checkText = (from: number, to: number) => {
    if (from === to) return;
    checkEntities(from, to);
    if (stack.length === 0 && xml.toString('latin1', from, to).trim() !== '') throw new XmlFormatError('text outside the root element');
  };

  // Marca de orden de bytes al comienzo.
  let pos = xml.length >= 3 && xml[0] === 0xef && xml[1] === 0xbb && xml[2] === 0xbf ? 3 : 0;
  while (pos < xml.length) {
    const lt = xml.indexOf(LT, pos);
    checkText(pos, lt < 0 ? xml.length : lt);
    if (lt < 0) break;
    const kind = xml[lt + 1];
    if (kind === QUESTION) {
      pos = after(xml, '?>', lt + 2);
    } else if (kind === BANG) {
      if (xml.toString('latin1', lt, lt + 4) === '<!--') pos = after(xml, '-->', lt + 4);
      else if (stack.length > 0 && xml.toString('latin1', lt, lt + 9) === '<![CDATA[') pos = after(xml, ']]>', lt + 9);
      else throw new XmlFormatError('DOCTYPE or unknown declaration');
    } else if (kind === SLASH) {
      const gt = tagEnd(xml, lt + 2);
      const name = xml.toString('latin1', lt + 2, gt).trimEnd();
      if (stack.pop() !== name) throw new XmlFormatError('closing tag that does not match');
      visitor.close?.(localName(name));
      pos = gt + 1;
    } else {
      const gt = tagEnd(xml, lt + 1);
      const { name, selfClosing } = readTag(xml.toString('latin1', lt + 1, gt), attrs);
      checkEntities(lt, gt);
      const parent = stack.at(-1);
      if (parent === undefined) {
        if (root !== undefined) throw new XmlFormatError('more than one root element');
        root = localName(name);
      }
      visitor.open?.(localName(name), attrs, parent === undefined ? undefined : localName(parent));
      if (selfClosing) visitor.close?.(localName(name));
      else if (stack.push(name) > MAX_DEPTH) throw new XmlFormatError('nested too deep');
      pos = gt + 1;
    }
  }
  if (root === undefined || stack.length > 0) throw new XmlFormatError('unclosed element');
  return root;
}
