/**
 * @file src/store/recentModelImports.ts
 * @description Coordina el registro, restauración y borrado de archivos de modelos recientes.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { create } from 'zustand';
import { isTauriRuntime } from '../utils/platformBridge';
import { recentPreference, RECENT_REMEMBER_KEY } from '../utils/recentProjects';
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
type Status = 'idle' | 'saving' | 'deleting' | 'unavailable' | 'error';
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
    return isTauriRuntime() ? (await listNativeRecents()).enabled : recentPreference();
  } catch {
    // Si la preferencia nativa no se puede comprobar, no se publican archivos privados.
    return null;
  }
}

// Una copia recuperada nunca debe volver a tratarse como una selección nueva tras olvidarla.
const restoredSources = new WeakSet<ModelImportSource>();
function source({ name, data }: StoredFile): ModelImportSource {
  const file = { name, size: data.size, read: async () => data };
  restoredSources.add(file);
  return file;
}
const restore = (row: StoredModel): RecentModel => ({
  id: row.id, time: row.time, asReference: row.asReference, saved: true,
  file: source(row.file), materials: row.materials.map(source),
});

type Deletion = { type: 'clear' } | { type: 'remove'; id: string };
const CHANNEL = 'kurra-models-changed';
const sender = nextId();

function forget(change: Deletion) {
  const items = change.type === 'clear' ? [] : getState().items.filter(item => item.id !== change.id);
  setState({ items, status: 'idle' });
}

// Se envían únicamente avisos de borrado e identificadores aleatorios. Los nombres y
// archivos permanecen en el almacenamiento de su origen.
function notifyDeletion(change: Deletion) {
  try {
    const channel = new BroadcastChannel(CHANNEL);
    channel.postMessage({ ...change, sender });
    channel.close();
  } catch { /* El control transaccional de IndexedDB también protege sin canal. */ }
}

/** Mantiene la vista al día al olvidar modelos desde otra pestaña o ventana. */
export function subscribeRecentModels() {
  const external = (change: Deletion) => {
    generation++;
    forget(change);
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === RECENT_REMEMBER_KEY && event.newValue === '0') external({ type: 'clear' });
  };
  window.addEventListener('storage', onStorage);
  let channel: BroadcastChannel | undefined;
  try {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = ({ data }) => {
      if (data?.sender === sender) return;
      if (data?.type === 'clear' || (data?.type === 'remove' && typeof data.id === 'string')) external(data);
    };
  } catch { /* Pestañas aisladas o navegador sin BroadcastChannel. */ }
  return () => {
    channel?.close();
    window.removeEventListener('storage', onStorage);
  };
}

async function erase(change: Deletion, ifPresent = false) {
  const epoch = ++generation;
  // Un acceso temporal no necesita una transacción. Vaciar *todo* siempre debe
  // comprobar el disco, incluso si la lista no llegó a cargarse en esta ventana.
  if (change.type === 'remove' && getState().items.some(item => item.id === change.id && !item.saved)) {
    forget(change);
    return true;
  }
  if (!available()) {
    const items = getState().items;
    setState({ items: change.type === 'clear' ? items.filter(item => item.saved) : items, status: 'error' });
    return false;
  }
  // Mantener las filas y el botón para reintentar si el disco rechaza el borrado.
  setState({ status: 'deleting' });
  let deleted = false;
  await enqueue(async () => {
    await recentStorage(change.type === 'clear' && ifPresent ? { type: 'clear', ifPresent } : change);
    deleted = true;
    if (epoch === generation) forget(change);
    notifyDeletion(change);
  });
  return deleted;
}

export const clearRecentModels = () => erase({ type: 'clear' });

export function reportPreferenceFailure() {
  setState({ items: [], status: 'unavailable' });
}
export const removeRecentModel = (id: string) => erase({ type: 'remove', id });

export async function hydrateRecentModels() {
  const epoch = generation;
  const preference = await enabled();
  if (epoch !== generation) return;
  if (preference === null) { setState({ items: [], status: 'unavailable' }); return; }
  if (!preference) {
    setState({ items: [] });
    await erase({ type: 'clear' }, true);
    return;
  }
  if (!available()) { setState({ status: 'unavailable' }); return; }
  return enqueue(async () => {
    const rows = await recentStorage({ type: 'load' });
    if (generation !== epoch) return;
    // Una actualización de la lista no debe romper la reutilización de las mallas vivas.
    const previous = getState().items;
    const local = previous.filter(item => !item.saved);
    const restored = rows.filter(row => !local.some(item => item.id === row.id)).map(row => {
      const known = previous.find(item => item.id === row.id);
      return known ? { ...known, time: row.time } : restore(row);
    });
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
      if (!available() || epoch !== generation || (!isTauriRuntime() && !recentPreference())) return;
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
  if (epoch !== generation) return;
  if (preference === null) { setState({ items: [], status: 'unavailable' }); return; }
  if (!preference) { setState({ items: [], status: 'idle' }); return; }

  const materials = files.filter(f => /\.mtl$/i.test(f.name));
  const previous = getState().items;
  const models = files.filter(f => /\.(stl|3mf|obj|ply)$/i.test(f.name))
    .filter(f => !restoredSources.has(f) || previous.some(item => item.file === f))
    .slice(0, RECENT_MODELS_LIMIT);
  if (!models.length) return;
  const time = Date.now();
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
    // Otra ventana puede olvidar las copias mientras este lote espera en la cola
    // o mientras IndexedDB abre la transacción. Ningún lote anterior debe recrearlas.
    const isCurrent = () => generation === epoch;
    if (!isCurrent()) return;
    const updating = new Set(fresh.filter(item => item.saved).map(item => item.id));
    const kept = await recentStorage({ type: 'save', rows, updating, isCurrent });
    if (!isCurrent()) return;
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
