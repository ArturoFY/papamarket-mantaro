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
const LAST_SYNC_KEY = 'agromantaro_last_sync';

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
      if (!token) break;

      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        };

        const response = await fetch(`${API_BASE}${item.endpoint}`, {
          method: item.method,
          headers,
          body: JSON.stringify(item.payload),
        });

        if (response.ok) {
          await removeSyncItem(item.id);
          syncedCount += 1;
          setLastSyncTimestamp();
          continue;
        }

        let detail = `Error HTTP ${response.status}`;
        try {
          const errJson = (await response.json()) as { detail?: string };
          if (errJson.detail) detail = errJson.detail;
        } catch {
          // noop
        }

        if (response.status >= 500) {
          abortedOffline = true;
          break;
        }

        const updated: SyncQueueItem = {
          ...item,
          status: 'FAILED',
          retryCount: item.retryCount + 1,
          lastError: detail,
        };
        await updateSyncItem(updated);
        failedCount += 1;
      } catch {
        abortedOffline = true;
        break;
      }
    }

    const remaining = await getSyncQueue();
    return {
      syncedCount,
      failedCount,
      remainingCount: remaining.length,
      abortedOffline,
    };
  })();

  try {
    return await activeSyncPromise;
  } finally {
    activeSyncPromise = null;
  }
}

export function registerAppServiceWorker(onTriggerSync: () => void): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

  const doRegister = () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
        reg.addEventListener('updatefound', () => {
          const next = reg.installing;
          if (!next) return;
          next.addEventListener('statechange', () => {
            if (next.state === 'installed' && navigator.serviceWorker.controller) {
              next.postMessage({ type: 'SKIP_WAITING' });
            }
          });
        });
      })
      .catch(() => {
        // Ignorado en HTTP plano fuera de localhost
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
