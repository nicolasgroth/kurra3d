/**
 * @file src/store/recentModelStorage.ts
 * @description Transacciones de IndexedDB para las copias locales de modelos recientes.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
export const RECENT_MODELS_LIMIT = 6;
export const RECENT_MODELS_BYTES = 256 * 1024 * 1024;

export type StoredFile = { name: string; data: Blob };
export interface StoredModel {
  id: string;
  file: StoredFile;
  materials: StoredFile[];
  asReference: boolean;
  time: number;
  order: number;
}

const STORE = 'models';
const DB_NAME = 'kurra-foco-recent-models';
const validFile = (f: StoredFile | null, types: RegExp) =>
  !!f && typeof f.name === 'string' && types.test(f.name) && f.data instanceof Blob && f.data.size > 0;

/** Conserva el orden del lote y cuenta también las bibliotecas de materiales de cada OBJ. */
export function recentWindow(models: readonly StoredModel[]) {
  let remaining = RECENT_MODELS_BYTES;
  const result: StoredModel[] = [];
  const seen = new Set<string>();
  for (const row of models) {
    if (result.length >= RECENT_MODELS_LIMIT) break;
    if (!row || typeof row.id !== 'string' || seen.has(row.id) ||
        !Number.isFinite(row.time) || !Number.isInteger(row.order) || typeof row.asReference !== 'boolean' ||
        !validFile(row.file, /\.(stl|3mf|obj|ply)$/i) || !Array.isArray(row.materials) ||
        !row.materials.every(f => validFile(f, /\.mtl$/i))) continue;
    const bytes = row.materials.reduce((n, f) => n + f.data.size, row.file.data.size);
    if (bytes > remaining) continue;
    seen.add(row.id);
    remaining -= bytes;
    result.push(row);
  }
  return result;
}

type Change =
  | { type: 'load' }
  | { type: 'clear' }
  | { type: 'remove'; id: string }
  | { type: 'save'; rows: StoredModel[]; updating: Set<string> };

/**
 * Las lecturas de IndexedDB entregan referencias Blob. El Worker solo abre la que se elige.
 * Leer la lista y sustituir las entradas en la misma transacción evita que dos ventanas
 * sobrescriban la lista completa o que un fallo de cuota borre primero los modelos antiguos.
 */
export function recentStorage(change: Change): Promise<StoredModel[]> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    let blocked = false;
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onblocked = () => { blocked = true; reject(new Error('IndexedDB blocked')); };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) { db.close(); return; }
      let rows: StoredModel[] = [];
      try {
        const tx = db.transaction(STORE, change.type === 'load' ? 'readonly' : 'readwrite');
        tx.oncomplete = () => resolve(rows);
        tx.onabort = () => reject(tx.error ?? new Error('IndexedDB aborted'));
        const store = tx.objectStore(STORE);
        if (change.type === 'clear') { store.clear(); return; }
        if (change.type === 'remove') { store.delete(change.id); return; }
        const all = store.getAll();
        all.onsuccess = () => {
          const older = (all.result as StoredModel[]).sort((a, b) => b.time - a.time || a.order - b.order);
          if (change.type === 'load') { rows = recentWindow(older); return; }
          // Si otra ventana ya borró un modelo, reabrir una fila obsoleta nunca lo vuelve a crear.
          const incoming = change.rows.filter(row =>
            !change.updating.has(row.id) || older.some(item => item.id === row.id));
          rows = recentWindow([...incoming, ...older]);
          const retained = new Set(rows.map(r => r.id));
          for (const row of older) if (!retained.has(row.id)) store.delete(row.id);
          for (const row of incoming) if (rows.includes(row)) store.put(row);
        };
      } catch (error) {
        reject(error);
      } finally {
        // El cierre espera a que termine la transacción y no bloquea actualizaciones futuras.
        db.close();
      }
    };
  });
}
