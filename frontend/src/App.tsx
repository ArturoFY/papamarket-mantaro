import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Calculator,
  ClipboardList,
  CloudOff,
  Download,
  LogIn,
  LogOut,
  RefreshCw,
  Sprout,
  Store,
  Wifi,
} from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { OfflineSyncModal } from './components/OfflineSyncModal';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { LogisticsPage } from './pages/LogisticsPage';
import { MarketplacePage } from './pages/MarketplacePage';
import { OperationsPage } from './pages/OperationsPage';
import { api, ApiError } from './services/api';
import {
  getCacheCount,
  getSyncQueue,
  removeSyncItem,
  subscribeOfflineStore,
  type SyncQueueItem,
} from './services/offlineStore';
import {
  getLastSyncTimestamp,
  registerServiceWorker,
  syncOfflineQueue,
} from './services/syncEngine';
import type { Category, District, Market, Product, TokenResponse, UserPublic } from './types/api';

type ActiveTab = 'market' | 'operations' | 'logistics' | 'analytics';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const STORAGE_TOKEN_KEY = 'papamarket_mantaro_token';
const STORAGE_USER_KEY = 'papamarket_mantaro_user';

function getInitialTab(): ActiveTab {
  const param = new URLSearchParams(window.location.search).get('tab');
  if (param === 'market' || param === 'operations' || param === 'logistics' || param === 'analytics') {
    return param;
  }
  return 'market';
}

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>(getInitialTab);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(STORAGE_TOKEN_KEY));
  const [user, setUser] = useState<UserPublic | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_USER_KEY);
      return raw ? (JSON.parse(raw) as UserPublic) : null;
    } catch {
      return null;
    }
  });
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showSyncModal, setShowSyncModal] = useState(false);

  const [districts, setDistricts] = useState<District[]>([]);
  const [markets, setMarkets] = useState<Market[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [logisticsProduct, setLogisticsProduct] = useState<Product | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  // Estado PWA & Offline-First
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncQueue, setSyncQueue] = useState<SyncQueueItem[]>([]);
  const [cacheCount, setCacheCount] = useState(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() => getLastSyncTimestamp());
  const [syncBanner, setSyncBanner] = useState<{ type: 'ok' | 'warn'; msg: string } | null>(null);

  // Instalación PWA en celular
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const nav = navigator as Navigator & { standalone?: boolean };
    return (
      window.matchMedia?.('(display-mode: standalone)').matches === true || nav.standalone === true
    );
  });

  const tokenRef = useRef<string | null>(token);
  tokenRef.current = token;

  const refreshQueueState = useCallback(async () => {
    const [q, count] = await Promise.all([getSyncQueue(), getCacheCount()]);
    setSyncQueue(q);
    setCacheCount(count);
    setLastSyncedAt(getLastSyncTimestamp());
  }, []);

  const loadMasterReferences = useCallback(async () => {
    try {
      const [d, m, c] = await Promise.all([
        api.getDistricts(false),
        api.getMarkets(),
        api.getCategories(),
      ]);
      setDistricts(d);
      setMarkets(m);
      setCategories(c);
    } catch {
      // Mantiene datos actuales si no hay caché ni conexión aún
    }
  }, []);

  const triggerSync = useCallback(
    async (includeFailed = false) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      setIsSyncing(true);
      try {
        const res = await syncOfflineQueue(tokenRef.current, includeFailed);
        await api.warmOfflineCache(tokenRef.current);
        await loadMasterReferences();
        await refreshQueueState();

        if (res.syncedCount > 0) {
          setRefreshTick((n) => n + 1);
          setSyncBanner({
            type: 'ok',
            msg: `Conexión restablecida: se sincronizaron ${res.syncedCount} operación(es) guardada(s) sin internet.`,
          });
        } else if (res.failedCount > 0) {
          setSyncBanner({
            type: 'warn',
            msg: `Hay ${res.failedCount} operación(es) con conflicto al sincronizar. Toca el indicador de red para revisarlas.`,
          });
        }
      } finally {
        setIsSyncing(false);
      }
    },
    [loadMasterReferences, refreshQueueState]
  );

  // Suscripción a cambios en IndexedDB y carga inicial
  useEffect(() => {
    loadMasterReferences();
    refreshQueueState();
    const unsub = subscribeOfflineStore(() => {
      refreshQueueState();
    });
    return unsub;
  }, [loadMasterReferences, refreshQueueState]);

  // Precalentar caché offline al iniciar en línea
  useEffect(() => {
    if (isOnline) {
      api
        .warmOfflineCache(token)
        .then(refreshQueueState)
        .catch(() => {});
    }
  }, [isOnline, token, refreshQueueState]);

  // Escuchar conectividad online/offline, Service Worker e instalación PWA
  useEffect(() => {
    registerServiceWorker(() => {
      triggerSync(false);
    });

    const handleOnline = () => {
      setIsOnline(true);
      triggerSync(false);
    };
    const handleOffline = () => {
      setIsOnline(false);
      setSyncBanner({
        type: 'warn',
        msg: 'Sin conexión a internet. Puedes seguir usando la app; tus cambios se guardarán y sincronizarán automáticamente.',
      });
    };
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
      setSyncBanner({
        type: 'ok',
        msg: 'PapaMarket Mantaro se instaló correctamente en tu dispositivo.',
      });
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, [triggerSync]);

  // Auto-ocultar banner informativo tras 7 segundos
  useEffect(() => {
    if (!syncBanner) return;
    const id = window.setTimeout(() => setSyncBanner(null), 7000);
    return () => window.clearTimeout(id);
  }, [syncBanner]);

  // Restaurar sesión manteniendo perfil en caché offline (solo cerrar sesión ante HTTP 401 real)
  useEffect(() => {
    if (!token) {
      setUser(null);
      localStorage.removeItem(STORAGE_USER_KEY);
      return;
    }
    if (!isOnline) return;
    api
      .me(token)
      .then((u) => {
        setUser(u);
        localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(u));
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) {
          localStorage.removeItem(STORAGE_TOKEN_KEY);
          localStorage.removeItem(STORAGE_USER_KEY);
          setToken(null);
          setUser(null);
        }
      });
  }, [token, isOnline]);

  const handleAuthSuccess = (auth: TokenResponse) => {
    localStorage.setItem(STORAGE_TOKEN_KEY, auth.access_token);
    localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(auth.user));
    setToken(auth.access_token);
    setUser(auth.user);
    setShowAuthModal(false);
    // Si había operaciones pendientes esperando sesión, sincronizar
    if (navigator.onLine) {
      window.setTimeout(() => triggerSync(true), 250);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem(STORAGE_TOKEN_KEY);
    localStorage.removeItem(STORAGE_USER_KEY);
    setToken(null);
    setUser(null);
  };

  const handleInstallApp = async () => {
    if (!deferredPrompt) {
      setShowSyncModal(true);
      return;
    }
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  };

  const handleJumpToLogistics = (product: Product) => {
    setLogisticsProduct(product);
    setActiveTab('logistics');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const switchTab = (tab: ActiveTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const pendingCount = syncQueue.length;

  return (
    <>
      <a href="#contenido-principal" className="skip-link">
        Saltar al contenido principal
      </a>

      <header className="site-header">
        <div className="header-inner">
          <button
            type="button"
            className="brand-lockup"
            onClick={() => switchTab('market')}
            aria-label="Ir al inicio de PapaMarket Mantaro"
          >
            <div className="brand-mark">
              <Sprout size={20} />
            </div>
            <div>
              <div className="brand-title">PapaMarket Mantaro</div>
              <div className="brand-subtitle">Valle del Mantaro · PEN / kg</div>
            </div>
          </button>

          {/* Navegación de escritorio */}
          <nav className="main-nav desktop-nav" aria-label="Módulos del sistema">
            <button
              type="button"
              id="nav-market"
              className={`nav-btn ${activeTab === 'market' ? 'active' : ''}`}
              onClick={() => switchTab('market')}
            >
              <Store size={16} />
              Mercado
            </button>
            <button
              type="button"
              id="nav-operations"
              className={`nav-btn ${activeTab === 'operations' ? 'active' : ''}`}
              onClick={() => switchTab('operations')}
            >
              <ClipboardList size={16} />
              Inventarios y Pedidos
            </button>
            <button
              type="button"
              id="nav-logistics"
              className={`nav-btn ${activeTab === 'logistics' ? 'active' : ''}`}
              onClick={() => switchTab('logistics')}
            >
              <Calculator size={16} />
              Logística
            </button>
            <button
              type="button"
              id="nav-analytics"
              className={`nav-btn ${activeTab === 'analytics' ? 'active' : ''}`}
              onClick={() => switchTab('analytics')}
            >
              <BarChart3 size={16} />
              Analítica
            </button>
          </nav>

          <div className="header-actions">
            {/* Indicador interactivo de estado Offline / Sincronización */}
            <button
              type="button"
              id="btn-sync-status"
              className={`sync-pill ${
                isSyncing ? 'sync-pill-syncing' : isOnline ? 'sync-pill-online' : 'sync-pill-offline'
              }`}
              onClick={() => setShowSyncModal(true)}
              title="Ver estado de conexión, cola offline e instalación en celular"
            >
              {isSyncing ? (
                <RefreshCw size={14} className="spin" />
              ) : isOnline ? (
                <Wifi size={14} />
              ) : (
                <CloudOff size={14} />
              )}
              <span className="sync-pill-text">
                {isSyncing ? 'Sincronizando' : isOnline ? 'En línea' : 'Sin conexión'}
              </span>
              {pendingCount > 0 && <span className="sync-badge">{pendingCount}</span>}
            </button>

            {/* Botón rápido de instalar en celular (si aún no está instalada) */}
            {!isStandalone && deferredPrompt && (
              <button
                type="button"
                id="btn-install-pwa"
                className="btn btn-accent btn-sm hide-xs"
                onClick={handleInstallApp}
              >
                <Download size={15} />
                Instalar app
              </button>
            )}

            {user ? (
              <>
                <div className="user-chip hide-sm">
                  <span style={{ fontWeight: 600 }}>{user.full_name.split(' ')[0]}</span>
                  <span className="role-tag">{user.role}</span>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleLogout}
                  title="Cerrar sesión"
                  aria-label="Cerrar sesión"
                >
                  <LogOut size={16} />
                  <span className="hide-xs">Salir</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                id="btn-open-auth"
                className="btn btn-primary btn-sm"
                onClick={() => setShowAuthModal(true)}
              >
                <LogIn size={16} />
                <span>Ingresar</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Banner persistente cuando está sin conexión o cuando termina una sincronización */}
      {(!isOnline || syncBanner) && (
        <div className="status-strip-wrap">
          <div
            className={`status-strip ${
              !isOnline || syncBanner?.type === 'warn' ? 'status-strip-warn' : 'status-strip-ok'
            }`}
            role="status"
          >
            <span>
              {syncBanner
                ? syncBanner.msg
                : `Modo sin conexión activo. ${
                    pendingCount > 0
                      ? `Tienes ${pendingCount} operación(es) lista(s) para sincronizar al volver la señal.`
                      : 'Catálogo, rutas y calculadora logística disponibles localmente.'
                  }`}
            </span>
            <button
              type="button"
              className="status-strip-btn"
              onClick={() => setShowSyncModal(true)}
            >
              Ver detalles
            </button>
          </div>
        </div>
      )}

      <main id="contenido-principal" className="page-shell">
        {activeTab === 'market' && (
          <MarketplacePage
            key={`mkt-${refreshTick}`}
            districts={districts}
            markets={markets}
            categories={categories}
            user={user}
            token={token}
            onRequireAuth={() => setShowAuthModal(true)}
            onGoToLogistics={handleJumpToLogistics}
            onOrderCreated={() => {
              refreshQueueState();
            }}
          />
        )}

        {activeTab === 'operations' && (
          <OperationsPage
            key={`ops-${refreshTick}`}
            user={user}
            token={token}
            districts={districts}
            categories={categories}
            onRequireAuth={() => setShowAuthModal(true)}
            onDataChanged={() => {
              refreshQueueState();
              setRefreshTick((n) => n + 1);
            }}
          />
        )}

        {activeTab === 'logistics' && (
          <LogisticsPage
            districts={districts}
            markets={markets}
            token={token}
            preselectedProduct={logisticsProduct}
          />
        )}

        {activeTab === 'analytics' && <AnalyticsPage key={`ana-${refreshTick}`} user={user} token={token} />}
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <div>
            <strong>PapaMarket Mantaro</strong> — Reto Agroconecta Mantaro · Track 2: Integración de Sistemas
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <span>Valle del Mantaro, Junín · PEN / kg · America/Lima · Ley N° 29733</span>
            {!isStandalone && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleInstallApp}
              >
                <Download size={14} />
                Instalar en celular
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Barra de navegación inferior fija para celulares (Mobile-First) */}
      <nav className="mobile-bottom-nav" aria-label="Navegación móvil">
        <button
          type="button"
          className={`mobile-nav-item ${activeTab === 'market' ? 'active' : ''}`}
          onClick={() => switchTab('market')}
        >
          <Store size={20} />
          <span>Mercado</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-item ${activeTab === 'operations' ? 'active' : ''}`}
          onClick={() => switchTab('operations')}
        >
          <ClipboardList size={20} />
          <span>Pedidos</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-item ${activeTab === 'logistics' ? 'active' : ''}`}
          onClick={() => switchTab('logistics')}
        >
          <Calculator size={20} />
          <span>Fletes</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-item ${activeTab === 'analytics' ? 'active' : ''}`}
          onClick={() => switchTab('analytics')}
        >
          <BarChart3 size={20} />
          <span>Demanda</span>
        </button>
      </nav>

      {showAuthModal && (
        <AuthModal
          districts={districts}
          onClose={() => setShowAuthModal(false)}
          onSuccess={handleAuthSuccess}
        />
      )}

      {showSyncModal && (
        <OfflineSyncModal
          isOnline={isOnline}
          isSyncing={isSyncing}
          queue={syncQueue}
          cacheCount={cacheCount}
          lastSyncedAt={lastSyncedAt}
          canInstallNative={Boolean(deferredPrompt)}
          isStandalone={isStandalone}
          isSecureContext={typeof window !== 'undefined' ? window.isSecureContext : false}
          onSyncNow={(includeFailed) => triggerSync(includeFailed)}
          onRemoveItem={async (id) => {
            await removeSyncItem(id);
            await refreshQueueState();
          }}
          onInstallApp={handleInstallApp}
          onClose={() => setShowSyncModal(false)}
        />
      )}
    </>
  );
}

export default App;
