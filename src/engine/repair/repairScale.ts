/**
 * @file src/engine/repair/repairScale.ts
 * @description Tolerancias de Reparar medidas contra el tamaño del modelo (no contra las unidades del archivo): soldadura,
 * corrimiento, área degenerada y piso de volumen; y la regla única de «parte diminuta» que comparten el diagnóstico y
 * Reparar.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

/** Tope de la soldadura automática (mm): de 100 mm hacia arriba la soldadura es esta. */
export const MAX_AUTO_WELD_MM = 1e-3;
/** Piso de la soldadura automática: el mismo de la definición única de malla cerrada (`CLOSURE_WELD_MM`). */
const MIN_AUTO_WELD_MM = 1e-6;
/** Soldadura automática como fracción del lado mayor del modelo. */
const AUTO_WELD_FRACTION = 1e-5;
/** El corrimiento al separar partes que se tocan es este múltiplo de la soldadura automática. */
const NUDGE_PER_WELD = 2;
/** Piso de volumen: fracción del cubo del lado mayor de la parte más grande. */
const MIN_VOLUME_FRACTION = 1e-9;

/**
 * Una parte es diminuta si el lado mayor de su caja mide menos que esta fracción del lado mayor de la parte más grande.
 * La parte más grande nunca es diminuta. En una malla que no necesita arreglo, el diagnóstico cuenta exactamente las
 * partes que quitaría `removeTinyShells`; en una malla rota la cuenta puede diferir, porque la reparación cambia las
 * partes (las suelda, las separa o les cierra agujeros) antes de aplicar la regla.
 */
export const TINY_SHELL_FRACTION = 0.01;

/** Soldadura automática (mm) para un modelo cuyo lado mayor mide `modelSize`: `max(1e-6, min(1e-3, 1e-5 × L))`. */
export function autoWeldMm(modelSize: number): number {
  return Math.max(MIN_AUTO_WELD_MM, Math.min(MAX_AUTO_WELD_MM, AUTO_WELD_FRACTION * modelSize));
}

/** Tope del área degenerada (mm²): su valor de 100 mm hacia arriba. */
export const MAX_DEGENERATE_AREA_MM2 = 1e-10;
/** El área degenerada es esta fracción del cuadrado de la soldadura automática. */
const DEGENERATE_AREA_PER_WELD2 = 1e-4;

/**
 * Área (mm²) bajo la cual un triángulo es degenerado en un modelo de lado mayor `modelSize`: `1e-4 × autoWeldMm(L)²`
 * (1e-10 de 100 mm hacia arriba, 1e-14 con lado 1, piso 1e-16). La usan el diagnóstico y Reparar.
 */
export function degenerateAreaMm2(modelSize: number): number {
  return Math.min(MAX_DEGENERATE_AREA_MM2, DEGENERATE_AREA_PER_WELD2 * autoWeldMm(modelSize) ** 2);
}

/** Corrimiento (mm) de las copias al separar partes que se tocan: dos veces la soldadura automática. */
export function splitNudgeMm(modelSize: number): number {
  return NUDGE_PER_WELD * autoWeldMm(modelSize);
}

/** Volumen bajo el cual una parte se considera sin volumen: `1e-9 × (lado mayor de la parte más grande)³`. */
export function minShellVolume(largestShellSize: number): number {
  return MIN_VOLUME_FRACTION * largestShellSize ** 3;
}

/** Marca de «diminuta» de cada parte a partir del lado mayor de su caja (`shellSizes`), según `TINY_SHELL_FRACTION`. */
export function tinyShellFlags(shellSizes: readonly number[]): boolean[] {
  const largest = shellSizes.reduce((a, b) => Math.max(a, b), 0);
  return shellSizes.map((s) => s < TINY_SHELL_FRACTION * largest);
}

/** Múltiplo de la unidad de redondeo de float32 (2⁻²⁴) que se admite como error de posición de un vértice. */
const FLOAT32_SLACK = 16 * 2 ** -24;

/**
 * Separación (mm) bajo la cual dos caras que comparten una arista se consideran coincidentes alrededor de ella: la mayor
 * entre la soldadura automática del modelo (lo que Reparar ya trata como la misma posición) y la resolución de float32
 * en las coordenadas del modelo (`16 × 2⁻²⁴ × |coordenada| máxima`), porque fuera de los ejes o lejos del origen los
 * vértices de dos caras de un mismo plano se redondean por separado y dejan de ser exactamente coplanares.
 */
export function coincidentFaceMm(positions: ArrayLike<number>): number {
  let maxAbs = 0;
  for (let i = 0; i < positions.length; i++) maxAbs = Math.max(maxAbs, Math.abs(positions[i]));
  return Math.max(autoWeldMm(positionsExtent(positions)), FLOAT32_SLACK * maxAbs);
}

/** Lado mayor de la caja de todas las posiciones (`positions` xyz). */
export function positionsExtent(positions: ArrayLike<number>): number {
  const mn = [Infinity, Infinity, Infinity];
  const mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i + 2 < positions.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const x = positions[i + k];
      if (x < mn[k]) mn[k] = x;
      if (x > mx[k]) mx[k] = x;
    }
  }
  const size = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]);
  return Number.isFinite(size) ? size : 0;
}
