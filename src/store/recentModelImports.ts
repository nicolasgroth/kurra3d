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
import { sameRecentModel } from './recentModelIdentity';
import {
  RECENT_MODELS_LIMIT, RECENT_MODELS_BYTES, recentStorage, withRecentModelLock,
  type StoredFile, type StoredModel,
} from './recentModelStorage';

interface RecentModel {
  id: string;
  file: ModelImportSource;
  materials: readonly ModelImportSource[];
  asReference: boolean;
  time: number;
  saved: boolean;
  /** Identificador que nunca se intentó escribir, incluso antes de recibir una confirmación. */
  sessionOnly?: boolean;
}
type Status = 'idle' | 'saving' | 'deleting' | 'unavailable' | 'error';
export const useRecentModels = create<{ items: RecentModel[]; status: Status; preferenceFailed?: boolean }>(() => ({ items: [], status: 'idle' }));
const { getState, setState } = useRecentModels;

// Solo vaciar o desactivar la lista invalida todos los lotes. Un borrado
// individual no debe interrumpir la confirmación de un archivo distinto.
let generation = 0;
let pending = Promise.resolve();
let removedDuringTask: Set<string> | undefined;
let serial = 0;
const nextId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${++serial}-${Math.random()}`;

function available() {
  try { return !!globalThis.indexedDB; } catch { return false; }
}

/** Serializar guardados y borrados evita que una importación anterior reaparezca al vaciar la lista. */
function enqueue(task: (removed: ReadonlySet<string>) => Promise<void>) {
  const epoch = generation;
  pending = pending.then(async () => {
    // La cola ejecuta una sola tarea. Los avisos externos que llegan durante
    // una lectura o comparación caducan al terminar, sin acumular ids.
    const removed = new Set<string>();
    removedDuringTask = removed;
    try {
      await task(removed);
    } catch {
      if (epoch === generation) setState({ status: 'error' });
    } finally {
      removedDuringTask = undefined;
    }
  });
  return pending;
}

/** La promesa nunca se rechaza. Un fallo de consulta devuelve null y prohíbe archivar el lote. */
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
const knownBlobs = new WeakMap<ModelImportSource, Blob>();
function source({ name, data }: StoredFile): ModelImportSource {
  const file = { name, size: data.size, read: async () => data };
  restoredSources.add(file);
  knownBlobs.set(file, data);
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
    if (change.type === 'clear') {
      generation++;
      forget(change);
    } else {
      removedDuringTask?.add(change.id);
      // El estado de una escritura o un reintento ajeno se conserva.
      setState({ items: getState().items.filter(item => item.id !== change.id) });
    }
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
  const epoch = change.type === 'clear' ? ++generation : generation;
  // saved describe la interfaz, no el disco. Una transacción ya confirmada
  // puede seguir mostrando la fila como temporal hasta resolver la promesa.
  if (!available()) {
    const items = getState().items;
    if (change.type === 'remove' && items.some(item => item.id === change.id && item.sessionOnly)) {
      // Una comparación de bytes pendiente conserva una vista anterior de la sesión.
      removedDuringTask?.add(change.id);
      forget(change);
      return true;
    }
    setState({ items: change.type === 'clear' ? items.filter(item => !item.sessionOnly) : items, status: 'error' });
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
  setState({ items: [], status: 'unavailable', preferenceFailed: true });
}

// Una consulta nativa fallida impide cargar o guardar archivos nuevos, pero
// las filas ya autorizadas siguen visibles. Desactivar sí vacía la lista.
function reportLookupFailure() {
  if (isTauriRuntime()) setState({ status: 'unavailable', preferenceFailed: true });
  else reportPreferenceFailure();
}

export const removeRecentModel = (id: string) => erase({ type: 'remove', id });

export async function hydrateRecentModels() {
  const epoch = generation;
  const preference = await (isTauriRuntime() ? nativeCapturePreference() : enabled());
  if (epoch !== generation) return;
  if (preference === null) return reportLookupFailure();
  if (!preference) {
    setState({ items: [] });
    await erase({ type: 'clear' }, true);
    return;
  }
  if (!available()) { setState({ status: 'unavailable', preferenceFailed: false }); return; }
  return enqueue(async removed => {
    const rows = await recentStorage({ type: 'load' });
    if (generation !== epoch) return;
    // Una actualización de la lista no debe romper la reutilización de las mallas vivas.
    const previous = getState().items;
    const local = previous.filter(item => !item.saved);
    const restored = rows.filter(row => !removed.has(row.id) && !local.some(item => item.id === row.id)).map(row => {
      const known = previous.find(item => item.id === row.id);
      return known ? { ...known, time: row.time } : restore(row);
    });
    setState({ items: [...local, ...restored].slice(0, RECENT_MODELS_LIMIT), status: 'idle', preferenceFailed: false });
  });
}

export const NATIVE_RECENTS_TIMEOUT_MS = 2_000;

// La consulta nativa se solapa con la lectura del lote. Si el puente deja de
// responder, la importación debe continuar sin guardar copias privadas.
function nativeCapturePreference(signal?: AbortSignal) {
  return new Promise<boolean | null>(resolve => {
    const skip = () => finish(null);
    const timer = setTimeout(skip, NATIVE_RECENTS_TIMEOUT_MS);
    function finish(value: boolean | null) {
      clearTimeout(timer);
      signal?.removeEventListener('abort', skip);
      resolve(value);
    }
    if (signal?.aborted) return skip();
    signal?.addEventListener('abort', skip, { once: true });
    void enabled().then(finish);
  });
}

/**
 * El selector web conserva el File. En escritorio se consulta la preferencia
 * una vez por lote antes de copiar los bytes que se transferirán al Worker.
 */
export function captureRecentFiles(signal?: AbortSignal) {
  const files = new Map<ModelImportSource, Blob>();
  let remaining = RECENT_MODELS_BYTES;
  const epoch = generation;
  const nativePreference = isTauriRuntime() ? nativeCapturePreference(signal) : undefined;
  return {
    files, epoch, nativePreference,
    async capture(file: ModelImportSource, data: ArrayBuffer | Blob) {
      const allowed = nativePreference ? await nativePreference : recentPreference();
      if (allowed !== true || signal?.aborted || epoch !== generation) return;
      // La fuente web ya conserva el File, también cuando IndexedDB está bloqueado.
      if (data instanceof Blob) knownBlobs.set(file, data);
      if (!available()) return;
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
  // Una negativa inicial vale para todo el lote. Si se permitió la captura,
  // volver a comprobar la preferencia antes de publicar tras una lectura larga.
  const initial = capture?.nativePreference;
  let preference = await (initial ?? enabled());
  if (initial && preference === true && epoch === generation) preference = await nativeCapturePreference();
  if (epoch !== generation) return;
  if (preference === null) return reportLookupFailure();
  if (!preference) { setState({ items: [], status: 'idle' }); return; }

  const materials = files.filter(f => /\.mtl$/i.test(f.name));
  const models = files.filter(f => /\.(stl|3mf|obj|ply)$/i.test(f.name));
  if (!models.length) return;
  if (capture?.files.size) setState({ status: 'saving' });

  const fromPicker = capture?.files.size && models.some(file => !restoredSources.has(file));
  const save = async (removed: ReadonlySet<string>) => {
    const isCurrent = () => generation === epoch;
    if (!isCurrent()) return;
    // El selector puede repetir un archivo guardado después de abrir la pestaña.
    // Reabrir una copia conocida ya tiene identificador y evita esta consulta.
    const disk = fromPicker ? await recentStorage({ type: 'load' }).catch(() => []) : [];
    if (!isCurrent()) return;
    const previous = getState().items;
    const remote = disk.filter(row => !previous.some(item => item.id === row.id)).map(restore);
    const fresh: RecentModel[] = [];
    const rows: StoredModel[] = [];
    const snapshot = (f: ModelImportSource) => capture?.files.get(f) ?? knownBlobs.get(f);
    const time = Date.now();
    for (const file of models) {
      if (fresh.length >= RECENT_MODELS_LIMIT) break;
      const incoming = { file, materials: /\.obj$/i.test(file.name) ? materials : [] };
      let match: RecentModel | undefined;
      for (const item of [...fresh, ...previous, ...remote]) {
        if (item.file.name === file.name && await sameRecentModel(item, incoming, snapshot)) {
          match = item;
          break;
        }
      }
      if (!isCurrent()) return;
      if (match && (fresh.includes(match) || removed.has(match.id))) continue;
      if (!match && restoredSources.has(file)) continue;
      const item: RecentModel = {
        ...incoming, id: match?.id ?? nextId(), saved: match?.saved ?? false, time, asReference,
      };
      const order = fresh.push(item) - 1;
      const data = capture?.files.get(file);
      if (!data || !item.materials.every(m => capture?.files.has(m))) {
        item.sessionOnly = !match || match.sessionOnly;
        continue;
      }
      rows.push({
        id: item.id, time, order, asReference, file: { name: file.name, data },
        materials: item.materials.map(m => ({ name: m.name, data: capture!.files.get(m)! })),
      });
    }
    const older = previous.filter(item => !fresh.some(next => next.id === item.id));
    const items = [...fresh, ...older].filter(item => !removed.has(item.id)).slice(0, RECENT_MODELS_LIMIT);
    setState({ items, preferenceFailed: false, status: rows.length ? 'saving' : capture && !available() ? 'unavailable' : 'idle' });
    if (!rows.length) return;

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
        return row && saved.has(row.id) ? restore(row) : item;
      }),
      status: 'idle',
    });
  };

  return enqueue(removed => fromPicker ? withRecentModelLock(() => save(removed)) : save(removed));
}
