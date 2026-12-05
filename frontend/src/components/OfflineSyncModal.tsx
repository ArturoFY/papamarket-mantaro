import {
  AlertCircle,
  CheckCircle2,
  CloudOff,
  Download,
  RefreshCw,
  Smartphone,
  Trash2,
  Wifi,
  X,
} from 'lucide-react';
import { formatDateTimeLima } from '../services/api';
import type { SyncQueueItem } from '../services/offlineStore';

interface OfflineSyncModalProps {
  isOnline: boolean;
  isSyncing: boolean;
  queue: SyncQueueItem[];
  cacheCount: number;
  lastSyncedAt: string | null;
  canInstallNative: boolean;
  isStandalone: boolean;
  isSecureContext: boolean;
  onSyncNow: (includeFailed?: boolean) => void;
  onRemoveItem: (id: string) => void;
  onInstallApp: () => void;
  onClose: () => void;
}

export function OfflineSyncModal({
  isOnline,
  isSyncing,
  queue,
  cacheCount,
  lastSyncedAt,
  canInstallNative,
  isStandalone,
  isSecureContext,
  onSyncNow,
  onRemoveItem,
  onInstallApp,
  onClose,
}: OfflineSyncModalProps) {
  const pendingCount = queue.filter((q) => q.status === 'PENDING' || q.status === 'SYNCING').length;
  const failedCount = queue.filter((q) => q.status === 'FAILED').length;
  const isIOS =
    typeof navigator !== 'undefined' && /iPad|iPhone|iPod/.test(navigator.userAgent);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="sync-modal-title">
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <h2 id="sync-modal-title" style={{ fontSize: '1.28rem' }}>
              Modo Sin Conexión e Instalación Móvil
            </h2>
            <p style={{ fontSize: '0.83rem', color: 'var(--ink-muted)', marginTop: '0.2rem' }}>
              Sincronización automática y respaldo local en IndexedDB.
            </p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <div className="form-stack">
          {/* Estado de conectividad */}
          <div className={`notice-box ${isOnline ? 'notice-ok' : 'notice-warn'}`}>
            {isOnline ? (
              <Wifi size={20} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
            ) : (
              <CloudOff size={20} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
            )}
            <div style={{ flex: 1 }}>
              <strong>{isOnline ? 'Conectado a internet' : 'Trabajando sin conexión (Modo Campo)'}</strong>
              <div style={{ fontSize: '0.82rem', marginTop: '0.2rem' }}>
                {isOnline
                  ? 'Las operaciones se envían en tiempo real y se respaldan localmente.'
                  : 'Puede consultar catálogo, rutas, analítica, simular fletes y registrar pedidos o mermas. Todo se sincronizará automáticamente al recuperar señal.'}
              </div>
              <div style={{ fontSize: '0.78rem', marginTop: '0.4rem', opacity: 0.9 }}>
                <strong>Datos en caché local:</strong> {cacheCount} módulos ·{' '}
                <strong>Última sincronización:</strong>{' '}
                {lastSyncedAt ? formatDateTimeLima(lastSyncedAt) : 'Aún pendiente'}
              </div>
            </div>
          </div>

          {/* Cola de sincronización */}
          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.5rem',
                marginBottom: '0.6rem',
                flexWrap: 'wrap',
              }}
            >
              <h3 style={{ fontSize: '1.05rem' }}>
                Cola de sincronización ({queue.length})
              </h3>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={!isOnline || isSyncing || queue.length === 0}
                onClick={() => onSyncNow(true)}
              >
                <RefreshCw size={14} className={isSyncing ? 'spin' : undefined} />
                {isSyncing ? 'Sincronizando...' : 'Sincronizar ahora'}
              </button>
            </div>

            {queue.length === 0 ? (
              <div
                style={{
                  padding: '1rem',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.6rem',
                  fontSize: '0.86rem',
                  color: 'var(--ink-secondary)',
                }}
              >
                <CheckCircle2 size={18} color="var(--status-ok)" />
                <span>Todo está al día. No hay operaciones pendientes de envío.</span>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                {queue.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      padding: '0.75rem 0.85rem',
                      background: 'var(--bg-elevated)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: '0.75rem',
                    }}
                  >
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                        <span
                          className={`badge ${
                            item.status === 'FAILED'
                              ? 'badge-danger'
                              : item.status === 'SYNCING'
                              ? 'badge-info'
                              : 'badge-warn'
                          }`}
                        >
                          {item.status === 'FAILED'
                            ? 'CONFLICTO / REVISAR'
                            : item.status === 'SYNCING'
                            ? 'ENVIANDO...'
                            : 'PENDIENTE'}
                        </span>
                        <span style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                          {formatDateTimeLima(item.createdAt)}
                        </span>
                      </div>
                      <div style={{ fontWeight: 600, fontSize: '0.88rem', marginTop: '0.3rem' }}>
                        {item.label}
                      </div>
                      {item.errorMessage && (
                        <div
                          style={{
                            fontSize: '0.79rem',
                            color: 'var(--status-danger)',
                            marginTop: '0.25rem',
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: '0.3rem',
                          }}
                        >
                          <AlertCircle size={14} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
                          <span>{item.errorMessage}</span>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => onRemoveItem(item.id)}
                      title="Descartar de la cola local"
                      aria-label={`Descartar ${item.label}`}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
                {(pendingCount > 0 || failedCount > 0) && (
                  <p style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                    Las operaciones se procesan en orden cronológico (FIFO) apenas haya conexión.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Instalación en celular (PWA) */}
          <div
            style={{
              borderTop: '1px solid var(--border-subtle)',
              paddingTop: '1rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.6rem',
            }}
          >
            <h3 style={{ fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Smartphone size={18} color="var(--brand-primary)" />
              Instalar PapaMarket en tu celular
            </h3>

            {isStandalone ? (
              <div className="notice-box notice-ok">
                <CheckCircle2 size={18} style={{ flexShrink: 0 }} />
                <span>Ya estás usando PapaMarket Mantaro como aplicación instalada en tu dispositivo.</span>
              </div>
            ) : canInstallNative ? (
              <button type="button" className="btn btn-accent" onClick={onInstallApp}>
                <Download size={17} />
                Instalar aplicación en este dispositivo
              </button>
            ) : (
              <div className="notice-box notice-info" style={{ flexDirection: 'column', gap: '0.4rem' }}>
                {isIOS ? (
                  <span>
                    <strong>En iPhone / iPad (Safari):</strong> toca el botón <strong>Compartir</strong> (cuadrado con
                    flecha hacia arriba) y selecciona <strong>“Agregar a pantalla de inicio”</strong>.
                  </span>
                ) : (
                  <span>
                    <strong>En Android (Chrome / Edge):</strong> abre el menú superior <strong>⋮</strong> y selecciona{' '}
                    <strong>“Instalar aplicación”</strong> o <strong>“Agregar a la pantalla principal”</strong>.
                  </span>
                )}
                {!isSecureContext && (
                  <span style={{ fontSize: '0.79rem', color: 'var(--status-warn)' }}>
                    Nota técnica: Para activar la instalación PWA completa y el Service Worker offline en celulares, el
                    sitio debe servirse bajo <strong>HTTPS</strong> (dominio con certificado TLS) o en{' '}
                    <code>localhost</code>.
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
