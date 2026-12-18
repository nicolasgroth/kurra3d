/** @license AGPL-3.0-or-later */
import { create } from 'zustand';
import { isTauriRuntime } from '../utils/platformBridge';
import { isRecentRememberEnabled } from '../utils/recentProjects';
import { listNativeRecents } from '../project/nativeRecents';
import type { ModelImportSource } from './modelIoActions';

interface RecentModel {
  id: number;
  file: ModelImportSource;
  materials: readonly ModelImportSource[];
  asReference: boolean;
  time: number;
}

const LIMIT = 6;
let generation = 0;
let serial = 0;
export const useRecentModels = create<{ items: RecentModel[] }>(() => ({ items: [] }));

export function clearRecentModels() {
  generation++;
  useRecentModels.setState({ items: [] });
}

/**
 * Solo durante esta sesión. Se recuerda cómo volver a leer el archivo elegido, nunca los
 * buffers transferidos al Worker ni una copia de la malla. Un OBJ reutiliza sus MTL.
 */
export async function rememberModelImports(files: readonly ModelImportSource[], asReference: boolean) {
  const start = generation;
  let enabled: boolean;
  try {
    enabled = isTauriRuntime() ? (await listNativeRecents()).enabled : isRecentRememberEnabled();
  } catch {
    // Una preferencia nativa inaccesible no puede hacer fallar una importación correcta.
    return;
  }
  if (generation !== start) return;
  if (!enabled) return clearRecentModels();

  const materials = files.filter(f => /\.mtl$/i.test(f.name));
  const models = files.filter(f => /\.(stl|3mf|obj|ply)$/i.test(f.name));
  if (!models.length) return;
  const time = Date.now();
  const fresh = models.slice(0, LIMIT).map(file => ({
    id: ++serial, file, materials: /\.obj$/i.test(file.name) ? materials : [], asReference, time,
  }));
  // Dos carpetas pueden contener piezas con el mismo nombre. Solo una reimportación
  // del mismo origen debe mover su entrada al principio en vez de crear un duplicado.
  const older = useRecentModels.getState().items.filter(item => !fresh.some(next => next.file === item.file));
  useRecentModels.setState({ items: [...fresh, ...older].slice(0, LIMIT) });
}
