/**
 * Motor de sincronización automática Offline -> Online y registro del Service Worker PWA.
 */

import {
  getSyncQueue,
  removeSyncItem,
  updateSyncItem,
  type SyncQueueItem,
} from './offlineStore';

const API_BASE = import.meta.env.VITE_API_BASE || '/api/v1';
const LAST_SYNC_KEY = 'papamarket_mantaro_last_sync';

export interface SyncRunResult {
  syncedCount: number;
  failedCount: number;
  remainingCount: number;
  abortedOffline: boolean;
}

let activeSyncPromise: Promise<SyncRunResult> | null = null;

export function getLastSyncTimestamp(): string | null {
  return localStorage.getItem(LAST_SYNC_KEY);
}

export function setLastSyncTimestamp(): void {
  localStorage.setItem(LAST_SYNC_KEY, new Date().toISOString());
}

/**
 * Ejecuta la cola FIFO de operaciones guardadas sin internet.
 * - Si el servidor responde 2xx, elimina la operación de la cola.
 * - Si hay error de red, detiene el proceso y conserva el ítem en estado PENDING.
 * - Si el servidor responde 4xx (ej. 409 stock agotado mientras estuvo offline), marca FAILED con el detalle exacto.
 */
export async function syncOfflineQueue(
  token: string | null,
  includeFailed = false
): Promise<SyncRunResult> {
  if (activeSyncPromise) return activeSyncPromise;

  activeSyncPromise = (async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const q = await getSyncQueue();
      return { syncedCount: 0, failedCount: 0, remainingCount: q.length, abortedOffline: true };
    }

    const queue = await getSyncQueue();
    const candidates = queue.filter(
      (item) => item.status === 'PENDING' || (includeFailed && item.status === 'FAILED')
    );

    let syncedCount = 0;
    let failedCount = 0;
    let abortedOffline = false;

    for (const item of candidates) {
      const requiresAuth = item.type !== 'SAVE_SIMULATION';
      if (requiresAuth && !token) {
        await updateSyncItem({
          ...item,
          status: 'FAILED',
          errorMessage: 'Inicie sesión para sincronizar esta operación pendiente.',
        });
        failedCount += 1;
        continue;
      }

      const syncingItem: SyncQueueItem = { ...item, status: 'SYNCING', errorMessage: undefined };
      await updateSyncItem(syncingItem);

      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (token) headers.Authorization = `Bearer ${token}`;

        const res = await fetch(`${API_BASE}${item.endpoint}`, {
          method: item.method,
          headers,
          body: JSON.stringify(item.payload),
        });

        if (res.ok) {
          await removeSyncItem(item.id);
          syncedCount += 1;
        } else if (res.status >= 500) {
          // Error temporal del servidor: dejar pendiente para reintentar
          await updateSyncItem({
            ...item,
            status: 'PENDING',
            retryCount: item.retryCount + 1,
            errorMessage: `Servidor ocupado (HTTP ${res.status}). Se reintentará automáticamente.`,
          });
          abortedOffline = true;
          break;
        } else {
          // Error de negocio 4xx (ej. stock insuficiente 409 o permisos 403)
          let detail = `Error HTTP ${res.status} al sincronizar.`;
          try {
            const body = await res.json();
            if (typeof body.detail === 'string') detail = body.detail;
          } catch {
            // ignore
          }
          await updateSyncItem({
            ...item,
            status: 'FAILED',
            retryCount: item.retryCount + 1,
            errorMessage: detail,
          });
          failedCount += 1;
        }
      } catch {
        // Error de red (volvió a desconectarse)
        await updateSyncItem({
          ...item,
          status: 'PENDING',
          errorMessage: undefined,
        });
        abortedOffline = true;
        break;
      }
    }

    if (syncedCount > 0 || (!abortedOffline && candidates.length === 0)) {
      setLastSyncTimestamp();
    }

    const remaining = await getSyncQueue();
    return {
      syncedCount,
      failedCount,
      remainingCount: remaining.length,
      abortedOffline,
    };
  })().finally(() => {
    activeSyncPromise = null;
  });

  return activeSyncPromise;
}

export function registerServiceWorker(onTriggerSync: () => void): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

  const doRegister = () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        reg.update().catch(() => {});
      })
      .catch(() => {
        // En HTTP plano distinto de localhost el navegador bloquea SW por seguridad;
        // IndexedDB y la cola offline siguen funcionando normalmente.
      });
  };

  if (document.readyState === 'complete') {
    doRegister();
  } else {
    window.addEventListener('load', doRegister, { once: true });
  }

  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'TRIGGER_OFFLINE_SYNC') {
      onTriggerSync();
    }
  });
}
