import { CheckCircle2, CloudOff, RefreshCw, Trash2, UploadCloud, X } from 'lucide-react';
import type { SyncQueueItem } from '../services/offlineStore';

interface OfflineSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  isOnline: boolean;
  queue: SyncQueueItem[];
  cacheCount: number;
  lastSyncAt: string | null;
  syncing: boolean;
  onSyncNow: () => void;
  onRemoveItem: (id: string) => void;
  onClearFailed: () => void;
}

export function OfflineSyncModal({
  isOpen,
  onClose,
  isOnline,
  queue,
  cacheCount,
  lastSyncAt,
  syncing,
  onSyncNow,
  onRemoveItem,
  onClearFailed,
}: OfflineSyncModalProps) {
  if (!isOpen) return null;

  const pendingCount = queue.filter((q) => q.status === 'PENDING').length;
  const failedCount = queue.filter((q) => q.status === 'FAILED').length;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="sync-modal-title">
      <div className="modal-card modal-wide">
        <div className="modal-header">
          <div>
            <h2 id="sync-modal-title">Modo Offline y Borradores de Chacra</h2>
            <p className="muted-sm">
              Publica cosechas o consulta el catálogo guardado incluso sin señal móvil.
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <div className="sync-summary-grid">
          <div className={`sync-stat-card ${isOnline ? 'online' : 'offline'}`}>
            <span className="sync-stat-label">Conexión</span>
            <strong>{isOnline ? 'En línea' : 'Sin señal (Offline)'}</strong>
          </div>
          <div className="sync-stat-card">
            <span className="sync-stat-label">Pendientes de subir</span>
            <strong className="tabular">{pendingCount}</strong>
          </div>
          <div className="sync-stat-card">
            <span className="sync-stat-label">Listas en caché</span>
            <strong className="tabular">{cacheCount}</strong>
          </div>
        </div>

        {lastSyncAt && (
          <p className="muted-sm" style={{ marginTop: '0.75rem' }}>
            Última sincronización: <strong>{new Date(lastSyncAt).toLocaleString('es-PE')}</strong>
          </p>
        )}

        <div className="sync-actions-row">
          <button
            type="button"
            className="btn btn-primary"
            disabled={!isOnline || syncing || queue.length === 0}
            onClick={onSyncNow}
          >
            <RefreshCw size={16} className={syncing ? 'spin' : ''} />
            {syncing ? 'Subiendo borradores...' : 'Sincronizar ahora'}
          </button>
          {failedCount > 0 && (
            <button type="button" className="btn btn-ghost" onClick={onClearFailed}>
              <Trash2 size={16} /> Limpiar fallidos ({failedCount})
            </button>
          )}
        </div>

        <div className="sync-queue-list">
          {queue.length === 0 ? (
            <div className="empty-inline">
              <CheckCircle2 size={20} />
              <span>Todos tus borradores están al día. No hay cosechas pendientes de subir.</span>
            </div>
          ) : (
            queue.map((item) => (
              <div key={item.id} className={`sync-queue-item ${item.status === 'FAILED' ? 'failed' : ''}`}>
                <div className="sync-item-main">
                  <div className="sync-item-top">
                    {item.status === 'PENDING' ? <UploadCloud size={16} /> : <CloudOff size={16} />}
                    <strong>{item.label}</strong>
                    <span className={`badge ${item.status === 'PENDING' ? 'badge-warn' : 'badge-danger'}`}>
                      {item.status === 'PENDING' ? 'En cola' : 'Con observación'}
                    </span>
                  </div>
                  <p className="muted-sm">
                    Guardado el {new Date(item.createdAt).toLocaleString('es-PE')}
                  </p>
                  {item.lastError && <p className="error-inline">{item.lastError}</p>}
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  title="Descartar borrador"
                  onClick={() => onRemoveItem(item.id)}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
