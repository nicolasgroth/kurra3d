/**
 * @file src/engine/zones/zoneBaseCache.ts
 * @description Caché de la detección base de «Dividir por zonas» (etiquetas e ids antes de las ediciones), por
 * (huella de la malla, método, sensibilidad). Unir, volver a dividir, cortar, renombrar y deshacer resuelven la receta
 * entera de nuevo; con el caché, la detección (lo caro: segundos en mallas de millones) corre una sola vez. El motor
 * no guarda estado: el caché lo crea y lo pasa quien llama (el Worker de la app, el servidor MCP). Acotado por
 * entradas (LRU): cada una ocupa 4 bytes por triángulo (unos 10 MB con 2,4 millones).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

/** Detección base guardada: etiqueta por triángulo soldado, ids iniciales y sobre cuántos triángulos se buscó. */
export interface ZoneBaseEntry {
  labels: Int32Array;
  ids: string[];
  detectedTriangles: number;
}

export interface ZonesBaseCacheStats {
  entries: number;
  /** Detecciones guardadas (cada una corrió el motor). */
  detections: number;
  /** Veces que se reusó una detección guardada. */
  reused: number;
}

export interface ZonesBaseCache {
  /** Copia de la detección guardada para `key` (las ediciones modifican la que reciben). */
  get(key: string): ZoneBaseEntry | undefined;
  /** Guarda una copia de `entry`. */
  set(key: string, entry: ZoneBaseEntry): void;
  stats(): ZonesBaseCacheStats;
}

/** Entradas por omisión: unas pocas mallas a la vez (unos 40 MB con 2,4 millones de triángulos). */
export const ZONES_BASE_CACHE_ENTRIES = 4;

const copy = (e: ZoneBaseEntry): ZoneBaseEntry => ({ labels: e.labels.slice(), ids: e.ids.slice(), detectedTriangles: e.detectedTriangles });

export function createZonesBaseCache(maxEntries = ZONES_BASE_CACHE_ENTRIES): ZonesBaseCache {
  const entries = new Map<string, ZoneBaseEntry>();
  let detections = 0;
  let reused = 0;
  return {
    get(key) {
      const found = entries.get(key);
      if (!found) return undefined;
      // La usada pasa al final: se descarta primero la que lleva más tiempo sin usarse.
      entries.delete(key);
      entries.set(key, found);
      reused++;
      return copy(found);
    },
    set(key, entry) {
      entries.delete(key);
      entries.set(key, copy(entry));
      detections++;
      while (entries.size > Math.max(1, maxEntries)) entries.delete(entries.keys().next().value as string);
    },
    stats: () => ({ entries: entries.size, detections, reused }),
  };
}

/** Clave de la detección base. */
export const zonesBaseKey = (meshKey: string, method: string, sensitivity: number): string => `${meshKey}|${method}|${sensitivity}`;
