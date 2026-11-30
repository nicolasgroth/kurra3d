/**
 * @file src/components/modules/sectionView/sectionCapColors.ts
 * @description Colores de la tapa de la Vista de corte por contraste con el color de cada pieza. La tapa de siempre
 * es rosa con borde vino; si la pieza se le parece (diferencia de color CIE76 en Lab menor que `MIN_CAP_DELTA_E`),
 * se elige entre unas pocas parejas de relleno y borde la que más se aleja del color de la pieza. El borde de una
 * sección que no cierra es ámbar, o azul si la pieza es de un tono parecido. Funciones puras, sin three.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

export interface SectionCapColors {
  /** Relleno de la sección. */
  fill: string;
  /** Borde de una sección que cierra. */
  edge: string;
  /** Borde de una sección que no cierra (malla abierta o cuerpos que se cruzan). */
  openEdge: string;
}

/** Diferencia mínima (CIE76) para que la tapa se distinga de la pieza a simple vista con holgura. */
export const MIN_CAP_DELTA_E = 40;

export const DEFAULT_CAP_COLORS: SectionCapColors = { fill: '#f43f5e', edge: '#4c0519', openEdge: '#f59e0b' };

/** Parejas de relleno y borde, en orden de preferencia (la primera es la tapa de siempre). */
const CAP_CANDIDATES: ReadonlyArray<Pick<SectionCapColors, 'fill' | 'edge'>> = [
  { fill: DEFAULT_CAP_COLORS.fill, edge: DEFAULT_CAP_COLORS.edge },
  { fill: '#06b6d4', edge: '#083344' },
  { fill: '#facc15', edge: '#422006' },
  { fill: '#a855f7', edge: '#3b0764' },
  { fill: '#84cc16', edge: '#1a2e05' },
  { fill: '#ffffff', edge: '#0f172a' },
];
const OPEN_EDGE_CANDIDATES = [DEFAULT_CAP_COLORS.openEdge, '#2563eb', '#ffffff'];

type Lab = [number, number, number];

function parseHex(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

const toLinear = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const labF = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);

/** sRGB → CIELAB (iluminante D65). */
function toLab(rgb: [number, number, number]): Lab {
  const [r, g, b] = rgb.map(toLinear);
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const fx = labF(x), fy = labF(y), fz = labF(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/** Diferencia de color CIE76 entre dos colores hex (Infinity si alguno no se puede leer). */
export function colorDeltaE(a: string, b: string): number {
  const ra = parseHex(a), rb = parseHex(b);
  if (!ra || !rb) return Infinity;
  const la = toLab(ra), lb = toLab(rb);
  return Math.hypot(la[0] - lb[0], la[1] - lb[1], la[2] - lb[2]);
}

/** El primer candidato que se distingue de la pieza, o el que más se aleja si ninguno llega al mínimo. */
function pick<T>(candidates: readonly T[], colorOf: (c: T) => string, piece: string): T {
  let best = candidates[0], bestDelta = -1;
  for (const c of candidates) {
    const delta = colorDeltaE(colorOf(c), piece);
    if (delta >= MIN_CAP_DELTA_E) return c;
    if (delta > bestDelta) [best, bestDelta] = [c, delta];
  }
  return best;
}

const cache = new Map<string, SectionCapColors>();

/** Colores de la tapa para una pieza de ese color (la tapa de siempre si el color no se puede leer). */
export function sectionCapColors(pieceColor: string): SectionCapColors {
  const cached = cache.get(pieceColor);
  if (cached) return cached;
  let colors = DEFAULT_CAP_COLORS;
  if (parseHex(pieceColor)) {
    const cap = pick(CAP_CANDIDATES, (c) => c.fill, pieceColor);
    const openEdge = pick(OPEN_EDGE_CANDIDATES, (c) => c, pieceColor);
    colors = cap.fill === DEFAULT_CAP_COLORS.fill && openEdge === DEFAULT_CAP_COLORS.openEdge ? DEFAULT_CAP_COLORS : { ...cap, openEdge };
  }
  cache.set(pieceColor, colors);
  return colors;
}
