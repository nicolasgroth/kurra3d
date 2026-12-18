/** @license AGPL-3.0-or-later */
import { create } from 'zustand';
import { isTauriRuntime } from '../utils/platformBridge';
import { isRecentRememberEnabled } from '../utils/recentProjects';
import { listNativeRecents } from '../project/nativeRecents';
import type { ModelImportSource } from './modelIoActions';
import {
  RECENT_MODELS_LIMIT, RECENT_MODELS_BYTES, recentStorage,
  type StoredFile, type StoredModel,
} from './recentModelStorage';

interface RecentModel {
  id: string;
  file: ModelImportSource;
  materials: readonly ModelImportSource[];
  asReference: boolean;
  time: number;
  saved: boolean;
}
type Status = 'idle' | 'saving' | 'unavailable' | 'error';
export const useRecentModels = create<{ items: RecentModel[]; status: Status }>(() => ({ items: [], status: 'idle' }));
const { getState, setState } = useRecentModels;

let generation = 0;
let pending = Promise.resolve();
let serial = 0;
const nextId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${++serial}-${Math.random()}`;

function available() {
  try { return !!globalThis.indexedDB; } catch { return false; }
}

/** Serializar guardados y borrados evita que una importación anterior reaparezca al vaciar la lista. */
function enqueue(task: () => Promise<void>) {
  const epoch = generation;
  pending = pending.then(task).catch(() => {
    if (epoch === generation) setState({ status: 'error' });
  });
  return pending;
}

async function enabled() {
  try {
    return isTauriRuntime() ? (await listNativeRecents()).enabled : isRecentRememberEnabled();
  } catch {
    // Si la preferencia nativa no se puede comprobar, no se publican archivos privados.
    return null;
  }
}

const source = ({ name, data }: StoredFile): ModelImportSource => ({ name, size: data.size, read: async () => data });
const restore = (row: StoredModel): RecentModel => ({
  id: row.id, time: row.time, asReference: row.asReference, saved: true,
  file: source(row.file), materials: row.materials.map(source),
});

export function clearRecentModels() {
  const epoch = ++generation;
  const disk = available();
  setState({ items: [], status: disk ? 'saving' : 'idle' });
  if (disk) void enqueue(async () => {
    await recentStorage({ type: 'clear' });
    if (epoch === generation) setState({ status: 'idle' });
  });
}

export function removeRecentModel(id: string) {
  const epoch = ++generation;
  const disk = available();
  setState({ items: getState().items.filter(item => item.id !== id), status: disk ? 'saving' : 'idle' });
  if (disk) void enqueue(async () => {
    await recentStorage({ type: 'remove', id });
    if (epoch === generation) setState({ status: 'idle' });
  });
}

export async function hydrateRecentModels() {
  const epoch = generation;
  const preference = await enabled();
  if (epoch !== generation || preference === null) return;
  if (!preference) return clearRecentModels();
  if (!available()) return;
  return enqueue(async () => {
    const rows = await recentStorage({ type: 'load' });
    if (generation !== epoch) return;
    const local = getState().items.filter(item => !item.saved);
    const restored = rows.filter(row => !local.some(item => item.id === row.id)).map(restore);
    setState({ items: [...local, ...restored].slice(0, RECENT_MODELS_LIMIT), status: 'idle' });
  });
}

/**
 * El selector web entrega un File. En escritorio el Worker transfiere el ArrayBuffer y
 * lo desconecta, por lo que se toma una copia inmutable antes de la transferencia.
 * No se relee el disco ni se guarda geometría procesada.
 */
export function captureRecentFiles() {
  const files = new Map<ModelImportSource, Blob>();
  let remaining = RECENT_MODELS_BYTES;
  const epoch = generation;
  return {
    files, epoch,
    capture(file: ModelImportSource, data: ArrayBuffer | Blob) {
      if (!available() || epoch !== generation || (!isTauriRuntime() && !isRecentRememberEnabled())) return;
      const size = data instanceof Blob ? data.size : data.byteLength;
      if (!size || size > remaining) return;
      try {
        files.set(file, data instanceof Blob ? data : new Blob([data]));
        remaining -= size;
      } catch { /* La falta de espacio no debe impedir importar. */ }
    },
  };
}

export async function rememberModelImports(
  files: readonly ModelImportSource[], asReference: boolean, capture?: ReturnType<typeof captureRecentFiles>,
) {
  const epoch = capture?.epoch ?? generation;
  const preference = await enabled();
  if (epoch !== generation || preference === null) return;
  if (!preference) return clearRecentModels();

  const materials = files.filter(f => /\.mtl$/i.test(f.name));
  const models = files.filter(f => /\.(stl|3mf|obj|ply)$/i.test(f.name)).slice(0, RECENT_MODELS_LIMIT);
  if (!models.length) return;
  const time = Date.now();
  const previous = getState().items;
  // Dos carpetas pueden tener nombres iguales. Solo la misma entrada conserva su identificador.
  const fresh: RecentModel[] = models.map(file => {
    const old = previous.find(item => item.file === file);
    return {
      id: old?.id ?? nextId(), file, materials: /\.obj$/i.test(file.name) ? materials : [],
      asReference, time, saved: old?.saved ?? false,
    };
  });
  const older = previous.filter(item => !fresh.some(next => next.id === item.id));
  const items = [...fresh, ...older].slice(0, RECENT_MODELS_LIMIT);
  const rows: StoredModel[] = [];
  fresh.forEach((item, order) => {
    const data = capture?.files.get(item.file);
    if (!data || !item.materials.every(m => capture?.files.has(m))) return;
    rows.push({
      id: item.id, time, order, asReference, file: { name: item.file.name, data },
      materials: item.materials.map(m => ({ name: m.name, data: capture!.files.get(m)! })),
    });
  });
  setState({ items, status: rows.length ? 'saving' : capture && !available() ? 'unavailable' : 'idle' });
  if (!rows.length) return;
  return enqueue(async () => {
    const kept = await recentStorage({ type: 'save', rows });
    if (generation !== epoch) return;
    const saved = new Set(kept.map(r => r.id));
    // No retener las copias grandes que quedaron fuera del cupo al admitir un modelo nuevo.
    const current = getState().items.filter(item => !item.saved || saved.has(item.id));
    setState({
      items: current.map(item => {
        const row = rows.find(r => r.id === item.id);
        // El acceso de una copia guardada relee el Blob seleccionado, incluso en escritorio.
        return row && !item.saved && saved.has(row.id) ? restore(row) : item;
      }),
      status: 'idle',
    });
  });
}
