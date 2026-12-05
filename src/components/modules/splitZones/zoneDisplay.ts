/**
 * @file src/components/modules/splitZones/zoneDisplay.ts
 * @description Datos para mostrar de una zona en el panel de «Por zonas»: nombre (el propio o «Zona N», el mismo con que se nombran las piezas), centro de la zona en ejes del usuario (valor inicial del corte propio) y qué avisos y bloqueos explica el panel.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import type { DetectZonesReport } from '../../../core/bus/splitZonesSchema';
import type { ZoneBoundaryStatus, ZoneWarningCode } from '../../../engine/zones';
import { toUserPosition } from '../../../core/scene/displayAxes';
import { t, type TranslationKey } from '../../../i18n';
import type { LanguageCode, SceneObject, Vec3 } from '../../../types/kura';

type ReportZone = DetectZonesReport['zones'][number];

/** Nombre de la zona: el que le dio la persona o «Zona N» (como las piezas cortadas). */
export function zoneDisplayName(language: LanguageCode, zone: Pick<ReportZone, 'id' | 'name'>): string {
  return zone.name ?? t(language, 'object.name.zone', { n: zone.id.slice(1) });
}

/**
 * Centro de la caja de la zona en mundo, en ejes del usuario (X derecha, Y fondo, Z arriba): el valor inicial del
 * corte propio, que debe pasar por la zona. `null` si las etiquetas no corresponden a la malla.
 */
export function zoneCenterUser(obj: Pick<SceneObject, 'mesh' | 'position' | 'rotation' | 'scale'>, labels: Int32Array, zoneIndex: number): Vec3 | null {
  const { positions, indices } = obj.mesh;
  if (labels.length !== indices.length / 3) return null;
  const matrix = new THREE.Matrix4().compose(
    new THREE.Vector3(...obj.position),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(obj.rotation[0], obj.rotation[1], obj.rotation[2], 'XYZ')),
    new THREE.Vector3(...obj.scale),
  );
  const box = new THREE.Box3();
  const p = new THREE.Vector3();
  let any = false;
  for (let tri = 0; tri < labels.length; tri += 1) {
    if (labels[tri] !== zoneIndex) continue;
    for (let corner = 0; corner < 3; corner += 1) {
      const v = indices[tri * 3 + corner] * 3;
      box.expandByPoint(p.set(positions[v], positions[v + 1], positions[v + 2]).applyMatrix4(matrix));
      any = true;
    }
  }
  if (!any) return null;
  const c = box.getCenter(new THREE.Vector3());
  return toUserPosition([c.x, c.y, c.z]);
}

/** Textos del estado de cada frontera (todos los estados del motor tienen el suyo: lo exige el tipo). */
export const BOUNDARY_STATUS_KEYS = {
  ok: 'zones.boundary.status.ok',
  'not-flat': 'zones.boundary.status.not-flat',
  dirty: 'zones.boundary.status.dirty',
  cycle: 'zones.boundary.status.cycle',
} as const satisfies Record<ZoneBoundaryStatus, TranslationKey>;

/** Textos de cada motivo por el que el informe no deja cortar. */
export const CUT_BLOCKER_KEYS = {
  MESH_INVALID: 'zones.blocker.MESH_INVALID',
  ZONES_CYCLE: 'zones.blocker.ZONES_CYCLE',
  ZONES_SINGLE: 'zones.blocker.ZONES_SINGLE',
} as const satisfies Record<DetectZonesReport['cutBlockers'][number], TranslationKey>;

/** Avisos de la detección que el panel explica con texto propio (el resto va en la lista de zonas y fronteras). */
export const WARNING_KEYS = {
  ZONES_NO_NARROWING: 'zones.warning.ZONES_NO_NARROWING',
  ZONES_SEAMS_SLOW: 'zones.warning.ZONES_SEAMS_SLOW',
  MESH_INVALID: 'zones.warning.MESH_INVALID',
} as const satisfies Partial<Record<ZoneWarningCode, TranslationKey>>;

export function warningText(language: LanguageCode, w: DetectZonesReport['warnings'][number]): string | null {
  const key = (WARNING_KEYS as Partial<Record<string, TranslationKey>>)[w.code];
  return key ? t(language, key, w.params as Record<string, string | number> | undefined) : null;
}

/** Por qué no se puede cortar con el informe vigente, o `null` si se puede. */
export function cutBlockedText(language: LanguageCode, report: DetectZonesReport): string | null {
  if (report.canCut) return null;
  const blocker = report.cutBlockers[0];
  return blocker ? t(language, CUT_BLOCKER_KEYS[blocker]) : null;
}

/**
 * Mensaje del motor con los ids internos reemplazados por lo que la persona ve: el nombre de cada zona detectada (en
 * lugar de «z5») y el del objeto (en lugar de su id). Un id que no es de una zona conocida se deja tal cual.
 */
export function friendlyError(
  language: LanguageCode, message: string, zones: ReadonlyArray<Pick<ReportZone, 'id' | 'name'>>, object: { id: string; name: string } | undefined,
): string {
  let out = message;
  if (object) {
    // Solo el id completo (nunca un trozo de otra palabra).
    const backslash = String.fromCharCode(92);
    const escaped = [...object.id].map((c) => ('.*+?^${}()|[]'.includes(c) || c === backslash ? backslash + c : c)).join('');
    out = out.replace(new RegExp(String.raw`(?<![\p{L}\p{N}_])${escaped}(?![\p{L}\p{N}_])`, 'gu'), () => object.name);
  }
  return out.replace(/\bz\d+(?:\.\d+)*\b/g, (id) => {
    const zone = zones.find((z) => z.id === id);
    return zone ? zoneDisplayName(language, zone) : id;
  });
}
