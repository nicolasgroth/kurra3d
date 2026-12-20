/**
 * @file src/utils/recentProjects.ts
 * @description Lista de proyectos recientes de la versión web (máximo 8) guardada en localStorage. Solo se
 * conserva el nombre del archivo y la fecha: la web no tiene ruta reabrible. En escritorio la lista vive en
 * Rust (`src/project/nativeRecents.ts`). Aquí también está la preferencia «Recordar proyectos recientes».
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

export interface RecentProject {
  name: string;
  /** Marca de tiempo (ms) de la última apertura o guardado. */
  openedAt: number;
}

export const RECENT_PROJECTS_KEY = 'kura3d-recent-projects';
export const RECENT_REMEMBER_KEY = 'kura3d-recent-remember';
export const MAX_RECENT_PROJECTS = 8;
const MAX_NAME_LENGTH = 120;

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Descarta entradas mal formadas y recorta a 8; nunca lanza. */
export function parseRecentProjects(raw: string | null): RecentProject[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const list: RecentProject[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const { name, openedAt } = item as Record<string, unknown>;
      if (typeof name !== 'string' || !name.trim() || typeof openedAt !== 'number' || !Number.isFinite(openedAt)) continue;
      const clean = name.trim().slice(0, MAX_NAME_LENGTH);
      if (seen.has(clean)) continue;
      seen.add(clean);
      list.push({ name: clean, openedAt });
      if (list.length >= MAX_RECENT_PROJECTS) break;
    }
    return list;
  } catch {
    return [];
  }
}

export function loadRecentProjects(storage: StorageLike | null = defaultStorage()): RecentProject[] {
  try {
    return parseRecentProjects(storage?.getItem(RECENT_PROJECTS_KEY) ?? null);
  } catch {
    return [];
  }
}

// Si el disco está lleno, la desactivación sigue siendo efectiva en esta pestaña.
let disabledHere = false;

/** null significa que no se pudo comprobar la preferencia. Nunca autoriza guardar el archivo. */
export function recentPreference(storage: StorageLike | null = defaultStorage()): boolean | null {
  if (disabledHere && storage === defaultStorage()) return false;
  try {
    return storage ? storage.getItem(RECENT_REMEMBER_KEY) !== '0' : null;
  } catch {
    return null;
  }
}

export function isRecentRememberEnabled(storage: StorageLike | null = defaultStorage()): boolean {
  return recentPreference(storage) === true;
}

/** Cambia la preferencia; al desactivarla se borra la lista guardada. */
export function setRecentRememberEnabled(enabled: boolean, storage: StorageLike | null = defaultStorage()): boolean {
  const local = storage === defaultStorage();
  let persisted = false;
  try {
    if (enabled) storage?.removeItem(RECENT_REMEMBER_KEY);
    else storage?.setItem(RECENT_REMEMBER_KEY, '0');
    persisted = !!storage && (storage.getItem(RECENT_REMEMBER_KEY) !== '0') === enabled;
  } catch {
    // Se informa a Ajustes del fallo sin interrumpir el borrado.
  }
  if (local) disabledHere = !persisted;
  if (!enabled) clearRecentProjects(storage);
  return persisted;
}

/** Agrega (o sube al primer lugar) un proyecto y devuelve la lista resultante. */
export function addRecentProject(
  name: string,
  now: number = Date.now(),
  storage: StorageLike | null = defaultStorage(),
): RecentProject[] {
  const clean = name.trim().slice(0, MAX_NAME_LENGTH);
  const current = loadRecentProjects(storage);
  const preference = recentPreference(storage);
  if (!clean || preference === false) return current;
  const next = [{ name: clean, openedAt: now }, ...current.filter((item) => item.name !== clean)]
    .slice(0, MAX_RECENT_PROJECTS);
  try {
    if (preference) storage?.setItem(RECENT_PROJECTS_KEY, JSON.stringify(next));
  } catch {
    // Almacenamiento lleno o bloqueado: la lista de la sesión sigue funcionando.
  }
  return next;
}

export function clearRecentProjects(storage: StorageLike | null = defaultStorage()): void {
  try {
    storage?.removeItem(RECENT_PROJECTS_KEY);
  } catch {
    // Sin almacenamiento disponible no hay nada que borrar.
  }
}
