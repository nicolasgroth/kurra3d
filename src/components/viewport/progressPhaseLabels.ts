/**
 * @file src/components/viewport/progressPhaseLabels.ts
 * @description Textos del cuadro de operación: nombre de la operación (`progress.op.<nombre>`, con familias para los
 * nombres armados: piezas modulares, importar como módulo y primitivas), la fase en palabras (cortes, importar,
 * simplificar, guardar, suavizar, encaje y las fases del motor), «paso n de m» y el motivo de Cancelar apagado.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { t, type TranslationKey } from '../../i18n';
import type { LanguageCode } from '../../types/kura';
import { formatNumber } from '../../utils/plural';
import { phaseView } from '../fitCheck/fitCheckView';
import { smoothProgressText } from '../inspector/SmoothStatus';
import { progressPhaseLabel } from '../split/splitProgress';
import { importPhaseLabel } from './importProgress';
import { savePhaseLabel } from './saveProgressLabel';
import { simplifyPhaseLabel } from './simplifyProgress';

const PRIMITIVE_NAMES = new Set(['box', 'cylinder', 'tube', 'sphere', 'cone', 'torus', 'prism', 'text']);

/** Texto de una clave o null si no existe (el diccionario devuelve la clave tal cual). */
function known(language: LanguageCode, key: string, params?: Record<string, string>): string | null {
  const text = t(language, key as TranslationKey, params);
  return text === key ? null : text;
}

/** Nombre visible de una operación (`boolean:union`, `plane_cut`, `modular_negative_box`…). */
export function operationLabel(language: LanguageCode, name: string): string {
  const own = known(language, `progress.op.${name}`);
  if (own) return own;
  const family = name.startsWith('modular_') ? 'modular'
    : name.startsWith('import_module_') ? 'import_module'
      : PRIMITIVE_NAMES.has(name) ? 'primitive' : null;
  return (family && known(language, `progress.op.${family}`)) ?? t(language, 'progress.op.generic');
}

/**
 * Nombre de la operación dentro de «¿Cancelar …?»: la forma propia de la pregunta (`progress.cancelOp.<name>`) cuando el
 * nombre del cuadro es un gerundio («Guardando el proyecto») o el genérico; si no, el mismo nombre del cuadro.
 */
export function cancelOperationLabel(language: LanguageCode, name: string): string {
  const own = known(language, `progress.cancelOp.${name}`);
  if (own) return own;
  const label = operationLabel(language, name);
  return label === t(language, 'progress.op.generic') ? t(language, 'progress.cancelOp.generic') : label;
}

/** Fases con nombre fijo → su clave. */
const NAMED_PHASES: Record<string, string> = {
  init: 'progress.phase.init',
  compute: 'progress.phase.compute',
  'repair:weld': 'progress.phase.weld',
  'repair:shells': 'progress.phase.shells',
  'repair:verify': 'progress.phase.verify',
  'detail:prepare': 'progress.phase.prepareMesh',
  'detail:guard': 'progress.phase.guard',
  'detail:verify': 'progress.phase.verify',
  'zones:topology': 'progress.phase.topology',
  'zones:proxy': 'progress.phase.proxy',
  'zones:detect': 'progress.phase.zones',
  'zones:edits': 'progress.phase.edits',
  'zones:plan': 'progress.phase.plan',
  'open:decode': 'progress.phase.read',
  'open:scene': 'progress.phase.scene',
  'fit:measure': 'progress.phase.fitMeasure',
  'orient:candidates': 'progress.phase.orientCandidates',
  'connectors:check': 'progress.phase.connectors',
  'export:build': 'progress.phase.build',
  'export:write': 'progress.phase.write',
};

function enginePhaseText(language: LanguageCode, phase: string): string | null {
  const named = NAMED_PHASES[phase];
  if (named) return known(language, named);
  if (phase.startsWith('smooth:')) return smoothProgressText(language, phase);
  if (/^(prepare|pair):\d+\/\d+$/.test(phase)) return phaseView(language, phase).text;
  if (phase.startsWith('detail:protect:')) return known(language, 'progress.phase.protect');
  const refine = /^detail:refine:(\d+)\/(\d+)$/.exec(phase);
  if (refine) return known(language, 'progress.phase.refine', { done: formatNumber(language, Number(refine[1])), total: formatNumber(language, Number(refine[2])) });
  return null;
}

/**
 * Operaciones cuyo cálculo es uno solo y el motor no informa fases propias (solo `init` y `compute`): el texto de
 * `compute` dice qué hace esa operación en vez del genérico «Calculando». No inventa pasos ni porcentaje.
 */
const COMPUTE_TEXT: Record<string, string> = {
  hollow: 'progress.phase.hollow',
  plane_cut: 'progress.phase.planeCut',
};

/**
 * Fase en palabras, o null si la fase no se conoce (el cuadro muestra solo el nombre y el tiempo). `operation` es el
 * nombre de la operación en curso: con él, `compute` usa el texto propio de esa operación si lo tiene.
 */
export function progressPhaseText(language: LanguageCode, phase: string | null | undefined, operation?: string): string | null {
  if (!phase) return null;
  if (phase === 'compute' && operation && COMPUTE_TEXT[operation]) return known(language, COMPUTE_TEXT[operation]);
  return progressPhaseLabel(language, phase) ?? importPhaseLabel(language, phase) ?? simplifyPhaseLabel(language, phase)
    ?? savePhaseLabel(language, phase) ?? enginePhaseText(language, phase);
}

/** «Paso n de m». */
export function progressStepText(language: LanguageCode, step: { index: number; count: number }): string {
  return t(language, 'progress.step', { index: formatNumber(language, step.index), count: formatNumber(language, step.count) });
}

/** Motivo de Cancelar apagado (`BusyProgress.cancelBlocked`), o null si la clave no existe. */
export function cancelBlockedText(language: LanguageCode, key: string | undefined): string | null {
  return key ? known(language, key) : null;
}
