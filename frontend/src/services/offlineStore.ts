/**
 * Almacén Offline en IndexedDB para AgroMarket Mantaro.
 * - `api_cache`: Guarda lecturas de catálogo, distritos, mercados, rutas, lotes, pedidos y analítica.
 * - `sync_queue`: Cola FIFO persistente de operaciones realizadas sin internet para sincronizar al reconectar.
 */

const DB_NAME = 'papamarket_mantaro_offline_v1';
const DB_VERSION = 1;
const STORE_CACHE = 'api_cache';
const STORE_QUEUE = 'sync_queue';

export type OfflineActionType =
  | 'CREATE_ORDER'
  | 'CREATE_PRODUCT'
  | 'RECORD_MOVEMENT'
  | 'UPDATE_ORDER_STATUS'
  | 'SAVE_SIMULATION';

export interface SyncQueueItem {
  id: string;
  type: OfflineActionType;
  label: string;
  endpoint: string;
  method: 'POST' | 'PATCH';
  payload: Record<string, unknown>;
  createdAt: string;
  status: 'PENDING' | 'SYNCING' | 'FAILED';
  errorMessage?: string;
  retryCount: number;
}

export interface CachedEntry<T = unknown> {
  key: string;
  data: T;
  updatedAt: string;
}

type Listener = () => void;
const listeners = new Set<Listener>();

export function subscribeOfflineStore(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  });
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no disponible en este navegador.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_CACHE)) {
        db.createObjectStore(STORE_CACHE, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        const store = db.createObjectStore(STORE_QUEUE, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `off-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export async function setCachedData<T>(key: string, data: T): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CACHE, 'readwrite');
      tx.objectStore(STORE_CACHE).put({
        key,
        data,
        updatedAt: new Date().toISOString(),
      } satisfies CachedEntry<T>);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Fallback silencioso si el almacenamiento está restringido
  }
}

export async function getCachedData<T>(key: string): Promise<CachedEntry<T> | null> {
  try {
    const db = await openDb();
    return await new Promise<CachedEntry<T> | null>((resolve, reject) => {
      const tx = db.transaction(STORE_CACHE, 'readonly');
      const req = tx.objectStore(STORE_CACHE).get(key);
      req.onsuccess = () => resolve((req.result as CachedEntry<T> | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function getCacheCount(): Promise<number> {
  try {
    const db = await openDb();
    return await new Promise<number>((resolve, reject) => {
      const tx = db.transaction(STORE_CACHE, 'readonly');
      const req = tx.objectStore(STORE_CACHE).count();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return 0;
  }
}

export async function enqueueOfflineAction(input: {
  type: OfflineActionType;
  label: string;
  endpoint: string;
  method: 'POST' | 'PATCH';
  payload: Record<string, unknown>;
}): Promise<SyncQueueItem> {
  const item: SyncQueueItem = {
    id: makeId(),
    type: input.type,
    label: input.label,
    endpoint: input.endpoint,
    method: input.method,
    payload: input.payload,
    createdAt: new Date().toISOString(),
    status: 'PENDING',
    retryCount: 0,
  };
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_QUEUE, 'readwrite');
    tx.objectStore(STORE_QUEUE).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  notify();

  // Registrar Background Sync API si el navegador lo soporta
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.ready
      .then((reg) => {
        const syncReg = reg as ServiceWorkerRegistration & {
          sync?: { register: (tag: string) => Promise<void> };
        };
        return syncReg.sync?.register('papamarket-sync-queue');
      })
      .catch(() => {});
  }

  return item;
}

export async function getSyncQueue(): Promise<SyncQueueItem[]> {
  try {
    const db = await openDb();
    const items = await new Promise<SyncQueueItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readonly');
      const req = tx.objectStore(STORE_QUEUE).getAll();
      req.onsuccess = () => resolve((req.result as SyncQueueItem[]) || []);
      req.onerror = () => reject(req.error);
    });
    return items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  } catch {
    return [];
  }
}

export async function updateSyncItem(item: SyncQueueItem): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_QUEUE, 'readwrite');
    tx.objectStore(STORE_QUEUE).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  notify();
}

export async function removeSyncItem(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_QUEUE, 'readwrite');
    tx.objectStore(STORE_QUEUE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  notify();
}
