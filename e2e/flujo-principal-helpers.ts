/**
 * @file e2e/flujo-principal-helpers.ts
 * @description Utilidades del recorrido `flujo-principal.spec.ts`, sin el importador ni el estado de la app: genera los
 * modelos de prueba (una caja cerrada con cavidades interiores cerradas y piezas de colores) como 3MF, y lee los archivos
 * que la app exporta (3MF suelto o ZIP de 3MF) con un lector mínimo propio: descomprime (fflate), toma
 * `<basematerials>`, `<object>`/`<mesh>`, `<build>` y las placas de `Metadata/model_settings.config`, y mide cada pieza
 * (volumen con signo, caja envolvente, si la malla está cerrada y bien orientada).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

export type Vec3 = [number, number, number];

/** Malla indexada en Z arriba (la convención de 3MF). */
export interface Malla {
  vertices: Vec3[];
  triangulos: Array<[number, number, number]>;
}

/** Caja alineada [min, max]. */
export interface Caja {
  min: Vec3;
  max: Vec3;
}

const volumenCaja = (c: Caja) => (c.max[0] - c.min[0]) * (c.max[1] - c.min[1]) * (c.max[2] - c.min[2]);

/**
 * Agrega a `malla` las 12 caras de una caja: hacia afuera (sólido) o hacia adentro (`haciaAdentro`, la pared de una
 * cavidad, que encierra aire).
 */
function agregarCaja(malla: Malla, c: Caja, haciaAdentro: boolean): void {
  const base = malla.vertices.length;
  const [x0, y0, z0] = c.min;
  const [x1, y1, z1] = c.max;
  malla.vertices.push([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
  const caras: Array<[number, number, number]> = [
    [0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7],
    [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5],
    [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7],
  ];
  for (const [a, b, d] of caras) malla.triangulos.push(haciaAdentro ? [base + a, base + d, base + b] : [base + a, base + b, base + d]);
}

/** Sólido cerrado `exterior` con cavidades cerradas `cavidades` (deben quedar estrictamente dentro y sin tocarse). */
export function cajaConCavidades(exterior: Caja, cavidades: Caja[]): { malla: Malla; volumenNeto: number; volumenCavidades: number } {
  const malla: Malla = { vertices: [], triangulos: [] };
  agregarCaja(malla, exterior, false);
  for (const c of cavidades) agregarCaja(malla, c, true);
  const volumenCavidades = cavidades.reduce((s, c) => s + volumenCaja(c), 0);
  return { malla, volumenNeto: volumenCaja(exterior) - volumenCavidades, volumenCavidades };
}

/** Caja maciza (una pieza de color). */
export function cajaMaciza(c: Caja): Malla {
  const malla: Malla = { vertices: [], triangulos: [] };
  agregarCaja(malla, c, false);
  return malla;
}

const NS = 'xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"';
const RELS =
  '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>';
const TIPOS =
  '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>';

/** 3MF estándar con una pieza por entrada; el color (si viene) va por `<basematerials>` + `pid`/`pindex`. */
export function escribir3mf(piezas: Array<{ nombre: string; malla: Malla; color?: string }>): Buffer {
  const colores = [...new Set(piezas.map((p) => p.color).filter((c): c is string => Boolean(c)))];
  const materiales = colores.length
    ? `<basematerials id="1">${colores.map((c, i) => `<base name="Color ${i + 1}" displaycolor="${c.toUpperCase()}FF"/>`).join('')}</basematerials>`
    : '';
  const objetos = piezas.map((p, i) => {
    const color = p.color ? ` pid="1" pindex="${colores.indexOf(p.color)}"` : '';
    const v = p.malla.vertices.map(([x, y, z]) => `<vertex x="${x}" y="${y}" z="${z}"/>`).join('');
    const t = p.malla.triangulos.map(([a, b, c]) => `<triangle v1="${a}" v2="${b}" v3="${c}"/>`).join('');
    return `<object id="${i + 2}" type="model" name="${p.nombre}"${color}><mesh><vertices>${v}</vertices><triangles>${t}</triangles></mesh></object>`;
  });
  const build = piezas.map((_, i) => `<item objectid="${i + 2}"/>`).join('');
  const modelo = `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" ${NS}><resources>${materiales}${objetos.join('')}</resources><build>${build}</build></model>`;
  const zip = zipSync({ '[Content_Types].xml': strToU8(TIPOS), '_rels/.rels': strToU8(RELS), '3D/3dmodel.model': strToU8(modelo) });
  return Buffer.from(zip);
}

// ——— Lector mínimo ———

/** Una pieza leída de un 3MF exportado, ya en coordenadas de su `<item>`. */
export interface PiezaLeida {
  nombre: string;
  /** Color base `#RRGGBB` (mayúsculas) o null si el objeto no declara material. */
  color: string | null;
  /** Número de placa (`plater_id`) en `model_settings.config`, o null si el archivo no declara placas. */
  placa: number | null;
  malla: Malla;
}

/** Medidas de una pieza. */
export interface Medidas {
  volumen: number;
  caja: Caja;
  /** Cada arista la comparten exactamente dos triángulos, en sentidos opuestos (cerrada y orientada). */
  cerrada: boolean;
  triangulos: number;
}

const atributos = (s: string): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const m of s.matchAll(/([\w:]+)\s*=\s*"([^"]*)"/g)) out[m[1]] = m[2];
  return out;
};

/** Matriz 3MF de 12 números (columnas de 3 + traslación) aplicada a un punto. */
function aplicar(m: number[], [x, y, z]: Vec3): Vec3 {
  return [x * m[0] + y * m[3] + z * m[6] + m[9], x * m[1] + y * m[4] + z * m[7] + m[10], x * m[2] + y * m[5] + z * m[8] + m[11]];
}

/** Lee un 3MF (bytes del paquete) y devuelve una pieza por cada `<item>` del `<build>`. */
export function leer3mf(bytes: Uint8Array): PiezaLeida[] {
  const zip = unzipSync(bytes);
  const ruta = Object.keys(zip).find((n) => /^3D\/[^/]+\.model$/i.test(n));
  if (!ruta) throw new Error(`3MF sin modelo: ${Object.keys(zip).join(', ')}`);
  const xml = strFromU8(zip[ruta]);
  const paletas = new Map<string, string[]>();
  for (const m of xml.matchAll(/<basematerials\b([^>]*)>([\s\S]*?)<\/basematerials>/g)) {
    const id = atributos(m[1]).id;
    paletas.set(id, [...m[2].matchAll(/<base\b([^>]*)\/?>/g)].map((b) => (atributos(b[1]).displaycolor ?? '').slice(0, 7).toUpperCase()));
  }
  const objetos = new Map<string, { nombre: string; color: string | null; malla: Malla }>();
  for (const m of xml.matchAll(/<object\b([^>]*)>([\s\S]*?)<\/object>/g)) {
    const a = atributos(m[1]);
    const vertices = [...m[2].matchAll(/<vertex\b([^>]*)\/>/g)].map((v) => {
      const p = atributos(v[1]);
      return [Number(p.x), Number(p.y), Number(p.z)] as Vec3;
    });
    const triangulos = [...m[2].matchAll(/<triangle\b([^>]*)\/>/g)].map((t) => {
      const p = atributos(t[1]);
      return [Number(p.v1), Number(p.v2), Number(p.v3)] as [number, number, number];
    });
    const color = a.pid !== undefined && a.pindex !== undefined ? paletas.get(a.pid)?.[Number(a.pindex)] ?? null : null;
    objetos.set(a.id, { nombre: a.name ?? '', color, malla: { vertices, triangulos } });
  }
  // Placas: object_id → plater_id.
  const placaDe = new Map<string, number>();
  const config = Object.keys(zip).find((n) => /model_settings\.config$/i.test(n));
  if (config) {
    for (const p of strFromU8(zip[config]).matchAll(/<plate>([\s\S]*?)<\/plate>/g)) {
      const id = /key="plater_id"\s+value="(\d+)"/.exec(p[1]);
      // Una placa sin número no es una placa válida: el lector falla en vez de devolver NaN y dar un falso verde.
      if (!id) throw new Error('placa sin plater_id en model_settings.config');
      for (const inst of p[1].matchAll(/key="object_id"\s+value="(\d+)"/g)) placaDe.set(inst[1], Number(id[1]));
    }
  }
  const build = /<build\b[^>]*>([\s\S]*?)<\/build>/.exec(xml)?.[1] ?? '';
  return [...build.matchAll(/<item\b([^>]*)\/?>/g)].map((it) => {
    const a = atributos(it[1]);
    const obj = objetos.get(a.objectid);
    if (!obj) throw new Error(`item sin objeto ${a.objectid}`);
    const t = a.transform ? a.transform.trim().split(/\s+/).map(Number) : null;
    const vertices = t ? obj.malla.vertices.map((v) => aplicar(t, v)) : obj.malla.vertices;
    return { nombre: obj.nombre, color: obj.color, placa: placaDe.get(a.objectid) ?? null, malla: { vertices, triangulos: obj.malla.triangulos } };
  });
}

/** Entradas de un ZIP (nombre → bytes). */
export function leerZip(bytes: Uint8Array): Record<string, Uint8Array> {
  return unzipSync(bytes);
}

/** Volumen con signo, caja envolvente y cierre de una malla. Los vértices repetidos se unen por posición (1e-4 mm). */
export function medir(malla: Malla): Medidas {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const v of malla.vertices) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], v[k]); max[k] = Math.max(max[k], v[k]); }
  let volumen = 0;
  for (const [a, b, c] of malla.triangulos) {
    const [p, q, r] = [malla.vertices[a], malla.vertices[b], malla.vertices[c]];
    volumen += (p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6;
  }
  const canon = new Map<string, number>();
  const id = malla.vertices.map((v) => {
    const k = v.map((x) => Math.round(x * 1e4)).join(',');
    let i = canon.get(k);
    if (i === undefined) canon.set(k, (i = canon.size));
    return i;
  });
  // Cada arista dirigida a→b debe aparecer una sola vez y su opuesta b→a también una sola vez.
  // Un triángulo que colapsa al unir vértices no tiene área ni aristas propias: no cuenta.
  const dirigidas = new Map<string, number>();
  for (const t of malla.triangulos) {
    const [a, b, c] = t.map((i) => id[i]);
    if (a === b || b === c || a === c) continue;
    for (const [u, w] of [[a, b], [b, c], [c, a]]) dirigidas.set(`${u}>${w}`, (dirigidas.get(`${u}>${w}`) ?? 0) + 1);
  }
  let cerrada = dirigidas.size > 0;
  for (const [k, n] of dirigidas) {
    const [u, w] = k.split('>');
    if (n !== 1 || dirigidas.get(`${w}>${u}`) !== 1) { cerrada = false; break; }
  }
  return { volumen, caja: { min, max }, cerrada, triangulos: malla.triangulos.length };
}

/** Las cajas `a` y `b` se pisan (con holgura `eps` en mm) en las tres direcciones. */
export function cajasSePisan(a: Caja, b: Caja, eps = 0.01): boolean {
  return [0, 1, 2].every((k) => a.min[k] < b.max[k] - eps && a.max[k] > b.min[k] + eps);
}

/** El punto `p` está dentro de la caja `c` (con holgura `eps`). */
export function puntoDentro(p: Vec3, c: Caja, eps = 1e-6): boolean {
  return [0, 1, 2].every((k) => p[k] >= c.min[k] - eps && p[k] <= c.max[k] + eps);
}

/**
 * Volumen con signo de cada casco (triángulos unidos por vértices compartidos, unidos por posición): un sólido con una
 * cavidad cerrada da un casco positivo (el exterior) y uno negativo (la pared de la cavidad, orientada hacia adentro).
 */
export function componentes(malla: Malla): number[] {
  const canon = new Map<string, number>();
  const id = malla.vertices.map((v) => {
    const k = v.map((x) => Math.round(x * 1e4)).join(',');
    let i = canon.get(k);
    if (i === undefined) canon.set(k, (i = canon.size));
    return i;
  });
  const padre = Array.from({ length: canon.size }, (_, i) => i);
  const raiz = (i: number): number => {
    while (padre[i] !== i) i = padre[i] = padre[padre[i]];
    return i;
  };
  for (const t of malla.triangulos) {
    const [a, b, c] = t.map((i) => raiz(id[i]));
    padre[b] = a;
    padre[raiz(c)] = raiz(a);
  }
  const volumenes = new Map<number, number>();
  for (const [a, b, c] of malla.triangulos) {
    const [p, q, r] = [malla.vertices[a], malla.vertices[b], malla.vertices[c]];
    const v = (p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6;
    const k = raiz(id[a]);
    volumenes.set(k, (volumenes.get(k) ?? 0) + v);
  }
  return [...volumenes.values()];
}
