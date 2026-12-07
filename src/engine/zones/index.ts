/**
 * @file src/engine/zones/index.ts
 * @description API pública de «Dividir por zonas» en el motor: detección por ramas o costuras, ediciones de la receta,
 * plan sin Manifold (solo lectura) y corte local con uniones (`splitObjectByZones`, no toca la escena; repara las piezas
 * con pellizcos o abiertas y, si alguna sigue abierta, la informa para preguntar), con sus tipos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

export * from './zoneTypes';
export { resolveZones, resolveZonesForMesh, resolveZonesInWorld, ZONES_SEAMS_SLOW_TRIANGLES, type ResolveZonesOptions, type ZonesTarget } from './resolveZones';
export { createZonesBaseCache, type ZonesBaseCache } from './zoneBaseCache';
export { zonesMeshFingerprint } from './zoneFingerprint';
export { compareZoneIds, ZONE_MIN_AREA_FRACTION } from './zoneLabeling';
export { ZONE_CLEAN_COMPLETENESS, ZONE_CLEAN_PURITY, ZONE_FLAT_MAX_REL, ZONE_FLAT_RMS_REL, zoneColor } from './zonePlan';
export type { Plane as ZonePlane } from './zoneLinalg';
export { assertZonesCuttable, splitObjectByZones, type SplitByZonesOptions } from './zoneSplit';
export { setZoneCloseOverride, zonePartCode, type ZoneSplitOptions, type ZoneSplitResult } from './zoneSplitGeometry';
export {
  ZONE_REPAIR_MAX_VOLUME_CHANGE, ZONES_DEFAULT_ON_OPEN_PIECES, ZONES_ON_OPEN_PIECES, type ZoneOpenPiece, type ZonesOnOpenPieces,
} from './zonePieceRepair';
export { splitByZonePlane, ZONE_CUT_VOLUME_TOLERANCE, type ZoneCutter } from './zoneCutExecute';
