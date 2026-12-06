/**
 * @file src/engine/detail/index.ts
 * @description API pública de «Detallar» (`docs/diseno/DETALLAR.md`): función pura `detailMesh`, opciones, informe y
 * códigos de aviso.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

export { detailMesh, DETAIL_PROTECT_ROUNDS } from './detailMesh';
export {
  DETAIL_WARNING_CODES,
  resolveDetailOptions,
  type DetailOptions,
  type DetailReport,
  type DetailResult,
  type DetailWarning,
  type DetailWarningCode,
  type ResolvedDetailOptions,
} from './detailOptions';
export { DETAIL_SAG_MARGIN } from './detailEdges';
export { DETAIL_LADDER_START, DETAIL_STEP_GROWTH } from './detailRefine';
