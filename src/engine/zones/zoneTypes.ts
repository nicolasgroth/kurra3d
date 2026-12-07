/**
 * @file src/engine/zones/zoneTypes.ts
 * @description Tipos de «Dividir por zonas» en el motor (ejes internos: X derecha, Y arriba, Z al frente). La receta
 * (`ZoneRecipe`) es lo que la persona decidió, en datos chicos y serializables: método, sensibilidad, ediciones
 * (unir, volver a dividir, corte propio, renombrar) y nombres. `resolveZones` da con ella siempre el mismo resultado:
 * zonas (id, nombre, color, área, tamaños, si cabe en la cama), fronteras con su plano, planitud, lazos, pureza y
 * completitud previstas y estado, avisos y si se puede cortar. Solo lectura: no corta nada.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Vec3 } from '../../types/kura';
import type { SplitManualCut } from '../split/splitTypes';
import type { Plane } from './zoneLinalg';

export type ZoneMethod = 'branches' | 'seams';
export const ZONE_METHODS: readonly ZoneMethod[] = ['branches', 'seams'];

/** Una edición de la receta (cada una es un paso que «Deshacer edición» puede sacar). */
export type ZoneEdit =
  | { type: 'merge'; zones: string[] }
  | { type: 'redivide'; zone: string; sensitivity?: number }
  | { type: 'cut'; zone: string; cut: SplitManualCut }
  | { type: 'rename'; zone: string; name: string };

export interface ZoneRecipe {
  method: ZoneMethod;
  sensitivity: number;
  edits: readonly ZoneEdit[];
  /** Nombre propio por id de zona (se aplica al final, después de las ediciones). */
  names?: Readonly<Record<string, string>>;
}

/** Cama para saber si la pieza prevista de cada zona cabe (ejes internos: ancho X, alto Y, fondo Z). */
export interface ZoneBed {
  widthMm: number;
  depthMm: number;
  heightMm: number;
  /** Margen por lado (mm, por defecto el de Dividir). */
  marginMm?: number;
}

export interface ZoneInfo {
  id: string;
  /** Nombre propio, o `null` (la interfaz muestra «Zona N»). */
  name: string | null;
  color: string;
  areaMm2: number;
  /** Porcentaje del área total (0–100). */
  areaPct: number;
  triangles: number;
  /** Caja alineada a los ejes (ejes internos). */
  sizeMm: Vec3;
  /** Caja orientada de la pieza prevista, de mayor a menor. */
  pieceSizeMm: Vec3;
  /** Cabe en la cama (con giro, sin diagonal); `null` sin cama. */
  fits: boolean | null;
  status: 'ok' | 'too-big';
}

export type ZoneBoundaryStatus = 'ok' | 'not-flat' | 'dirty' | 'cycle';

export interface ZoneBoundary {
  zones: [string, string];
  /**
   * Zona que sale como pieza en el corte previsto: la hoja en el orden de corte (de hojas a núcleo); en un ciclo, la
   * de menor área.
   */
  piece: string;
  /** Plano del corte (el que usa la ejecución). */
  plane: Plane;
  /**
   * `cut`: el plano exacto de un corte propio; `fit`: el de mejor ajuste a la frontera (PCA); `refined`: el de PCA
   * afinado para mejorar la pureza y la completitud simuladas.
   */
  planeSource: 'fit' | 'refined' | 'cut';
  /** Paso del orden de corte (1 = primero), o `null` si la frontera está en un ciclo y no se puede cortar. */
  cutStep: number | null;
  rmsMm: number;
  maxMm: number;
  /** Tamaño del lazo (mm) y desvíos relativos a él. */
  loopSizeMm: number;
  rmsRel: number;
  maxRel: number;
  flat: boolean;
  loops: number;
  /**
   * Superficie de la pieza prevista que es de la zona (0–1) y superficie de la zona que se lleva (0–1), simulando el
   * corte en su paso del orden (sin las piezas ya separadas). La planitud (`rmsMm`, `maxMm`) se mide contra el plano
   * de PCA (o el del corte propio).
   */
  purity: number;
  completeness: number;
  /**
   * Volumen estimado (mm³) de la pieza prevista, sin Manifold (con las zonas ya separadas dentro: cota superior). Una
   * pieza que quedaría bajo el umbral de fragmentos sigue con su vecina sin cortarla.
   */
  pieceVolumeMm3: number;
  status: ZoneBoundaryStatus;
}

export type ZoneWarningCode =
  | 'ZONES_BOUNDARY_NOT_FLAT'
  | 'ZONES_CUT_DIRTY'
  | 'ZONES_CYCLE'
  | 'ZONES_PIECE_TOO_BIG'
  | 'ZONES_NO_NARROWING'
  /** Informativo: en «Ramas», cuerpos sueltos que quedaron enteros (solo se divide el principal); no bloquea cortar. */
  | 'ZONES_BODIES_KEPT_WHOLE'
  | 'ZONES_SEAMS_SLOW'
  | 'MESH_INVALID';

export interface ZoneWarning {
  code: ZoneWarningCode;
  zones?: string[];
  params?: Record<string, number | string>;
}

export interface ZoneMeshInfo {
  triangles: number;
  shells: number;
  openEdges: number;
  nonManifoldEdges: number;
  /** Cerrada: sin aristas abiertas (Manifold puede aceptarla para cortar). */
  closed: boolean;
  /** Triángulos sobre los que se buscaron las ramas: menos que `triangles` si se usó una copia reducida. */
  detectedTriangles: number;
}

export interface ZonesPlan {
  zones: ZoneInfo[];
  boundaries: ZoneBoundary[];
  warnings: ZoneWarning[];
  canCut: boolean;
  /** Por qué no se puede cortar todavía. */
  cutBlockers: Array<'MESH_INVALID' | 'ZONES_CYCLE' | 'ZONES_SINGLE'>;
  mesh: ZoneMeshInfo;
}

/** Resultado de `resolveZones`: el plan y la zona de cada triángulo de la malla de entrada. */
export interface ZonesResult extends ZonesPlan {
  /** Índice en `zones` de cada triángulo de la malla de entrada. */
  labels: Int32Array;
}

/** Resultado de `resolveZones` sobre un objeto: además, la huella de su malla en mundo (para saber si sigue vigente). */
export interface ZonesObjectResult extends ZonesResult {
  meshFingerprint: string;
}
