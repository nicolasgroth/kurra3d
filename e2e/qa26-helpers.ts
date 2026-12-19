/**
 * @file e2e/qa26-helpers.ts
 * @description Ayudantes de los recorridos QA26 (lote 7, interfaz Clásica): abre la web sin selector nativo de guardado,
 * recoge errores de consola, guarda/abre `.kura` por los botones reales del panel Proyecto y resume la escena en números
 * (posiciones, escalas, colores, estados, triángulos, volumen, grupos, placas, unidades, cama) para comparar antes/después.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { enlazarStores } from './store-link';

export const URL26 = process.env.KURA_URL ?? 'http://127.0.0.1:5189/';

/** Abre la web (sin `showSaveFilePicker`: guardar descarga), descarta borradores viejos y enlaza `window.__s`. */
export async function abrirWeb(page: Page, opciones: { descartar?: boolean; ancho?: number; alto?: number } = {}): Promise<string[]> {
  const errs: string[] = [];
  page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(`console.error: ${m.text()}`); });
  await page.setViewportSize({ width: opciones.ancho ?? 1280, height: opciones.alto ?? 800 });
  await page.addInitScript(() => { delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await recargar(page, opciones.descartar !== false, true);
  return errs;
}

/** Va a la web (o recarga) y espera el motor; con `descartar` rechaza un borrador ofrecido. */
export async function recargar(page: Page, descartar: boolean, primera = false): Promise<void> {
  if (primera) await page.goto(URL26); else await page.reload();
  await page.getByText('Manifold WASM Listo').waitFor({ timeout: 90_000 });
  if (descartar) await descartarBorrador(page);
  await enlazarStores(page);
}

export async function descartarBorrador(page: Page): Promise<void> {
  const d = page.getByRole('button', { name: 'Descartar', exact: true }).first();
  if (await d.waitFor({ state: 'visible', timeout: 3_000 }).then(() => true, () => false)) {
    await d.click();
    const c = page.getByRole('dialog', { name: 'Descartar borrador' });
    if (await c.waitFor({ state: 'visible', timeout: 3_000 }).then(() => true, () => false)) {
      await c.getByRole('button', { name: 'Descartar', exact: true }).click();
    }
  }
}

export const panelProyecto = async (page: Page) => {
  const p = page.getByTestId('panel-project-file');
  if (!(await p.isVisible().catch(() => false))) await page.getByRole('button', { name: /^Proyecto/ }).first().click();
  await expect(p).toBeVisible();
  return p;
};

/** Pulsa un botón de archivo del panel Proyecto ('Nuevo proyecto', 'Abrir proyecto…', 'Guardar proyecto', 'Guardar proyecto como…'). */
export async function botonArchivo(page: Page, nombre: string) {
  return (await panelProyecto(page)).getByRole('button', { name: nombre, exact: true });
}

/** Guarda con el botón dado y devuelve los bytes y el nombre sugerido de la descarga. */
export async function guardarDescarga(page: Page, nombre = 'Guardar proyecto'): Promise<{ bytes: Buffer; nombre: string; ruta: string }> {
  const d = page.waitForEvent('download', { timeout: 120_000 });
  await (await botonArchivo(page, nombre)).click();
  const dl = await d;
  const ruta = (await dl.path())!;
  return { bytes: readFileSync(ruta), nombre: dl.suggestedFilename(), ruta };
}

/** Confirma la descarga («Ya lo guardé») si el aviso está visible: deja el proyecto como guardado. */
export async function yaLoGuarde(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Ya lo guardé', exact: true }).click();
}

/** Abre un `.kura` por el botón Abrir (selector de archivos real). Con cambios sin guardar el diálogo se atiende aparte. */
export async function abrirKuraPorBoton(page: Page, archivo: string | { name: string; mimeType: string; buffer: Buffer }) {
  const chooser = page.waitForEvent('filechooser');
  await (await botonArchivo(page, 'Abrir proyecto…')).click();
  await (await chooser).setFiles(archivo);
}

export const dirtyBoton = (page: Page) => page.locator('.kura-project-trigger .kura-project-dirty');
export const estaSucio = async (page: Page) => !(await dirtyBoton(page).evaluate((e) => e.classList.contains('is-clean')));
export const tituloProyecto = (page: Page) => page.locator('.kura-project-trigger').first().getAttribute('aria-label');

/** Suelta un archivo sobre la ventana como lo haría el usuario arrastrándolo desde el explorador. */
export async function soltarArchivo(page: Page, nombre: string, bytes: Buffer, tipo = 'application/octet-stream'): Promise<void> {
  await page.evaluate(({ nombre: n, b64, tipo: t }) => {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bin], n, { type: t }));
    for (const tipoEvento of ['dragenter', 'dragover', 'drop']) {
      window.dispatchEvent(new DragEvent(tipoEvento, { dataTransfer: dt, bubbles: true, cancelable: true }));
    }
  }, { nombre, b64: bytes.toString('base64'), tipo });
}

/** Resumen numérico de la escena guardable (sin mallas crudas: triángulos, volumen y suma de coordenadas). */
export function resumenEscena(page: Page): Promise<any> {
  return page.evaluate(() => {
    const s = (window as any).__s.getState();
    const r = (v: number[] | undefined) => (v ?? []).map((x) => +x.toFixed(4));
    const gn = new Map<string, string>(s.groups.map((g: any) => [g.id, g.name]));
    const pn = new Map<string, string>(s.plates.map((q: any) => [q.id, q.name]));
    const objetos = s.objects.map((o: any) => {
      let suma = 0;
      const p = o.mesh?.positions ?? [];
      for (let i = 0; i < p.length; i++) suma += p[i] * ((i % 7) + 1);
      return {
        nombre: o.name, pos: r(o.position), rot: r(o.rotation), esc: r(o.scale), color: o.color, rol: o.role, grupo: o.groupRef ? gn.get(o.groupRef) ?? null : null, placa: o.plateRef ? pn.get(o.plateRef) ?? null : null,
        visible: o.visible, bloqueado: o.locked, tri: o.stats?.triangles, vol: Math.round(o.stats?.volumeMm3 ?? 0),
        verts: p.length / 3, suma: +suma.toFixed(3),
      };
    }).sort((a: any, b: any) => a.nombre.localeCompare(b.nombre));
    const grupos = s.groups.map((g: any) => ({ nombre: g.name, padre: g.parentId ? gn.get(g.parentId) : null, visible: g.visible, bloqueado: g.locked, miembros: s.objects.filter((o: any) => o.groupRef === g.id).map((o: any) => o.name).sort() }));
    const placas = s.plates.map((q: any) => ({ nombre: q.name, nota: q.description ?? null, origen: r(q.origin), cama: q.bed ? [q.bed.widthMm, q.bed.depthMm] : null, objetos: s.objects.filter((o: any) => o.plateRef === q.id).map((o: any) => o.name).sort() }));
    void pn;
    return { objetos, grupos, placas, unidad: s.unitSystem, cama: s.printerProfile, camaPropia: s.customBedDimensions, rejilla: s.snapGridMm, layout: s.layout, seccion: s.sectionPlane };
  });
}

export const pasosAtras = (page: Page) => page.evaluate(() => (window as any).__s.getState().past.length as number);
export const pasosAdelante = (page: Page) => page.evaluate(() => (window as any).__s.getState().future.length as number);
export const nObjetos = (page: Page) => page.evaluate(() => (window as any).__s.getState().objects.length as number);

/** Crea una primitiva por el store (medir) y devuelve su id. */
export async function crearPrimitiva(page: Page, tipo: string, nombre: string, posicion: [number, number, number], params?: Record<string, unknown>): Promise<string> {
  return page.evaluate(async ([t, n, p, pr]) => {
    const o = await (window as any).__s.getState().createPrimitive(t, pr, { name: n, position: p });
    return o.id as string;
  }, [tipo, nombre, posicion, params] as const);
}

// ---------------------------------------------------------------------------------------------------------------
// Importar y exportar (QA26): generadores de OBJ/PLY, lectores propios de bytes y medidas de la escena.
// ---------------------------------------------------------------------------------------------------------------

/** Vértice i del cubo unidad: x=bit0, y=bit1, z=bit2. Caras (cuadriláteros) con orientación hacia afuera. */
export const CUBO_CARAS: number[][] = [[1, 3, 7, 5], [0, 4, 6, 2], [2, 6, 7, 3], [0, 1, 5, 4], [4, 5, 7, 6], [0, 2, 3, 1]];
export const cuboVerts = (lado: number, centro: [number, number, number]): number[][] =>
  Array.from({ length: 8 }, (_, i) => [0, 1, 2].map((k) => centro[k] + (((i >> k) & 1) - 0.5) * lado));

export interface Medida { min: number[]; max: number[]; vol: number; tris: number }

/** Caja y volumen con signo de una malla indexada (triángulos). */
export function medirMalla(pos: ArrayLike<number>, idx: ArrayLike<number>): Medida {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < idx.length; i++) for (let k = 0; k < 3; k++) { const v = pos[idx[i] * 3 + k]; min[k] = Math.min(min[k], v); max[k] = Math.max(max[k], v); }
  let vol = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const [ax, ay, az] = [pos[a], pos[a + 1], pos[a + 2]], [bx, by, bz] = [pos[b], pos[b + 1], pos[b + 2]], [cx, cy, cz] = [pos[c], pos[c + 1], pos[c + 2]];
    vol += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
  }
  return { min, max, vol, tris: idx.length / 3 };
}

/** OBJ con un cubo hecho de cuadriláteros. `negativos` usa índices relativos; `crlf` usa CRLF. */
export function objCuboQuads(lado: number, centro: [number, number, number], opc: { negativos?: boolean; crlf?: boolean; nombre?: string; mtl?: string; usemtl?: string[] } = {}): string {
  const v = cuboVerts(lado, centro);
  const L: string[] = [];
  if (opc.mtl) L.push(`mtllib ${opc.mtl}`);
  L.push(`o ${opc.nombre ?? 'cubo'}`);
  v.forEach((p) => L.push(`v ${p.join(' ')}`));
  CUBO_CARAS.forEach((c, i) => {
    if (opc.usemtl?.[i]) L.push(`usemtl ${opc.usemtl[i]}`);
    L.push('f ' + c.map((k) => (opc.negativos ? k - 8 : k + 1)).join(' '));
  });
  return L.join(opc.crlf ? '\r\n' : '\n') + (opc.crlf ? '\r\n' : '\n');
}

/** Lector OBJ propio: devuelve cada objeto `o` con su caja y volumen (fan, Y-up tal cual está en el archivo) y los `usemtl` usados. */
export function leerObj(texto: string): { objetos: Array<Medida & { nombre: string; mats: string[] }>; mtllib: string[] } {
  const pos: number[] = [];
  const objs: Array<{ nombre: string; idx: number[]; mats: Set<string> }> = [];
  const mtllib: string[] = [];
  let cur: (typeof objs)[number] | null = null;
  for (const raw of texto.split(/\r?\n/)) {
    const l = raw.trim();
    if (l.startsWith('mtllib ')) mtllib.push(l.slice(7).trim());
    else if (l.startsWith('o ')) { cur = { nombre: l.slice(2).trim(), idx: [], mats: new Set() }; objs.push(cur); }
    else if (l.startsWith('v ')) pos.push(...l.slice(2).trim().split(/\s+/).map(Number));
    else if (l.startsWith('usemtl ')) cur?.mats.add(l.slice(7).trim());
    else if (l.startsWith('f ')) {
      const f = l.slice(2).trim().split(/\s+/).map((t) => { const n = parseInt(t.split('/')[0], 10); return n > 0 ? n - 1 : pos.length / 3 + n; });
      if (!cur) { cur = { nombre: '', idx: [], mats: new Set() }; objs.push(cur); }
      for (let k = 1; k + 1 < f.length; k++) cur.idx.push(f[0], f[k], f[k + 1]);
    }
  }
  return { objetos: objs.map((o) => ({ nombre: o.nombre, mats: [...o.mats], ...medirMalla(pos, o.idx) })), mtllib };
}

/** Lector PLY propio (binario little endian con vertex x,y,z,r,g,b y cara con r,g,b como el exportador). Devuelve Z-up tal cual. */
export function leerPlyBin(b: Uint8Array): { pos: number[]; idx: number[]; colorCara: string[]; colorVert: string[]; cabecera: string } {
  const txt = Buffer.from(b).toString('latin1');
  const fin = txt.indexOf('end_header\n') + 'end_header\n'.length;
  const cabecera = txt.slice(0, fin);
  const nv = +/element vertex (\d+)/.exec(cabecera)![1], nf = +/element face (\d+)/.exec(cabecera)![1];
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let o = fin;
  const pos: number[] = [], colorVert: string[] = [], idx: number[] = [], colorCara: string[] = [];
  const hx = (r: number, g: number, bl: number) => '#' + [r, g, bl].map((c) => c.toString(16).padStart(2, '0')).join('');
  for (let i = 0; i < nv; i++) { pos.push(dv.getFloat32(o, true), dv.getFloat32(o + 4, true), dv.getFloat32(o + 8, true)); colorVert.push(hx(b[o + 12], b[o + 13], b[o + 14])); o += 15; }
  for (let i = 0; i < nf; i++) { idx.push(dv.getInt32(o + 1, true), dv.getInt32(o + 5, true), dv.getInt32(o + 9, true)); colorCara.push(hx(b[o + 13], b[o + 14], b[o + 15])); o += 16; }
  return { pos, idx, colorCara, colorVert, cabecera };
}

/** Escribe un PLY del cubo. `formato`: ascii | le | be. `color`: 'vertice' | 'cara' | 'ninguno'. `quads` usa 4 vértices por cara. Z-up. */
export function plyCubo(lado: number, centro: [number, number, number], formato: 'ascii' | 'le' | 'be', color: 'vertice' | 'cara' | 'ninguno', quads: boolean): Buffer {
  const v = cuboVerts(lado, centro);
  const caras: number[][] = quads ? CUBO_CARAS : CUBO_CARAS.flatMap((c) => [[c[0], c[1], c[2]], [c[0], c[2], c[3]]]);
  const colV = (i: number) => [i * 30 % 256, 255 - i * 30, 128];
  const colF = (i: number) => [i % 2 ? 255 : 10, 20, i % 2 ? 20 : 255];
  const head = ['ply', `format ${formato === 'ascii' ? 'ascii' : formato === 'le' ? 'binary_little_endian' : 'binary_big_endian'} 1.0`, `element vertex 8`, 'property float x', 'property float y', 'property float z'];
  if (color === 'vertice') head.push('property uchar red', 'property uchar green', 'property uchar blue');
  head.push(`element face ${caras.length}`, 'property list uchar int vertex_indices');
  if (color === 'cara') head.push('property uchar red', 'property uchar green', 'property uchar blue');
  head.push('end_header');
  if (formato === 'ascii') {
    const L = [...head];
    v.forEach((p, i) => L.push([...p, ...(color === 'vertice' ? colV(i) : [])].join(' ')));
    caras.forEach((c, i) => L.push([c.length, ...c, ...(color === 'cara' ? colF(i) : [])].join(' ')));
    return Buffer.from(L.join('\n') + '\n');
  }
  const le = formato === 'le';
  const partes: Buffer[] = [Buffer.from(head.join('\n') + '\n')];
  v.forEach((p, i) => {
    const b = Buffer.alloc(12 + (color === 'vertice' ? 3 : 0));
    p.forEach((c, k) => (le ? b.writeFloatLE(c, k * 4) : b.writeFloatBE(c, k * 4)));
    if (color === 'vertice') colV(i).forEach((c, k) => b.writeUInt8(c, 12 + k));
    partes.push(b);
  });
  caras.forEach((c, i) => {
    const b = Buffer.alloc(1 + c.length * 4 + (color === 'cara' ? 3 : 0));
    b.writeUInt8(c.length, 0);
    c.forEach((x, k) => (le ? b.writeInt32LE(x, 1 + k * 4) : b.writeInt32BE(x, 1 + k * 4)));
    if (color === 'cara') colF(i).forEach((x, k) => b.writeUInt8(x, 1 + c.length * 4 + k));
    partes.push(b);
  });
  return Buffer.concat(partes);
}

/** Importa archivos por el selector real del botón Importar 3D. */
export async function importarArchivos(page: Page, archivos: Array<{ name: string; buffer: Buffer; mimeType?: string }>): Promise<void> {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Importar 3D', exact: true }).first().click();
  await (await chooser).setFiles(archivos.map((a) => ({ name: a.name, mimeType: a.mimeType ?? 'application/octet-stream', buffer: a.buffer })));
}

/** Medidas de cada objeto de la escena en mundo (Y-up): caja, volumen con signo, triángulos y estadísticas del store. */
export function medidasEscena(page: Page): Promise<Array<{ nombre: string; min: number[]; max: number[]; vol: number; tris: number; volStore: number; cerrada: boolean; color: string; colores: string[]; id: string }>> {
  return page.evaluate(async () => {
    const { applyTransformToMesh } = await import('/src/engine/primitives.ts');
    const s = (window as any).__s.getState();
    return s.objects.map((o: any) => {
      const m = applyTransformToMesh(o.mesh, o.position, o.rotation, o.scale);
      const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < m.positions.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], m.positions[i + k]); max[k] = Math.max(max[k], m.positions[i + k]); }
      let vol = 0;
      const p = m.positions, ix = m.indices;
      for (let t = 0; t < ix.length; t += 3) {
        const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
        vol += (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])) / 6;
      }
      const colores = [...new Set<string>((m.faceColors ?? []).filter(Boolean))];
      return { id: o.id, nombre: o.name, min, max, vol, tris: ix.length / 3, volStore: o.stats.volumeMm3, cerrada: o.stats.isManifold, color: o.color, colores };
    });
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Imágenes de prueba (QA26 formas): PNG RGBA escrito a mano con zlib.
// ---------------------------------------------------------------------------------------------------------------
import { deflateSync } from 'node:zlib';

/** PNG RGBA de `w` × `h`; `pixel(x, y)` devuelve [r, g, b, a]. */
export function pngRgba(w: number, h: number, pixel: (x: number, y: number) => [number, number, number, number]): Buffer {
  const crcTabla = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = crcTabla[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const trozo = (tipo: string, datos: Buffer) => {
    const t = Buffer.concat([Buffer.from(tipo), datos]);
    const len = Buffer.alloc(4); len.writeUInt32BE(datos.length);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(t));
    return Buffer.concat([len, t, c]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const crudo = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = pixel(x, y); const o = y * (w * 4 + 1) + 1 + x * 4; crudo[o] = p[0]; crudo[o + 1] = p[1]; crudo[o + 2] = p[2]; crudo[o + 3] = p[3]; }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), trozo('IHDR', ihdr), trozo('IDAT', deflateSync(crudo)), trozo('IEND', Buffer.alloc(0))]);
}

// ---------------------------------------------------------------------------------------------------------------
// Editar la malla (QA26): STL defectuosos generados a mano y medidas de caja.
// ---------------------------------------------------------------------------------------------------------------
export type Tri = number[][];

const CARAS_CUBO: number[][] = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];

/** Triángulos de un cubo (lado, esquina mínima) con las caras hacia afuera; `sin` quita triángulos por índice (agujeros). */
export function trisCubo(lado: number, o: [number, number, number] = [0, 0, 0], sin: number[] = []): Tri[] {
  const p = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]].map((v) => v.map((c, k) => c * lado + o[k]));
  return CARAS_CUBO.filter((_, i) => !sin.includes(i)).map((c) => c.map((k) => p[k]));
}
export const invertir = (t: Tri[]): Tri[] => t.map(([a, b, c]) => [a, c, b]);

/** STL binario (el vértice se repite por triángulo: sin soldar, como un STL real). */
export function stlBinario(tris: Tri[]): Buffer {
  const b = Buffer.alloc(84 + tris.length * 50);
  b.writeUInt32LE(tris.length, 80);
  tris.forEach((t, i) => {
    const o = 84 + i * 50;
    t.forEach((v, j) => v.forEach((c, k) => b.writeFloatLE(c, o + 12 + j * 12 + k * 4)));
  });
  return b;
}
