import { useCallback, useEffect, useState } from 'react';
import {
  BadgeCheck,
  CloudOff,
  Download,
  LogOut,
  MessageCircle,
  ShieldAlert,
  Smartphone,
  Sprout,
  Store,
  User,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { AccessibilityWidget } from './components/AccessibilityWidget';
import { AuthVerifyModal } from './components/AuthVerifyModal';
import { FraudReportModal } from './components/FraudReportModal';
import { HarvestDetailModal } from './components/HarvestDetailModal';
import { OfflineSyncModal } from './components/OfflineSyncModal';
import { ProducerProfileModal } from './components/ProducerProfileModal';
import { ConsumerProfilePage } from './pages/ConsumerProfilePage';
import { DealsPage } from './pages/DealsPage';
import { MarketplacePage } from './pages/MarketplacePage';
import { ModerationPage } from './pages/ModerationPage';
import { ProducerDashboardPage } from './pages/ProducerDashboardPage';
import { ProducersPage } from './pages/ProducersPage';
import { TermsPage } from './pages/TermsPage';
import { api, ApiError } from './services/api';
import {
  clearFailedSyncItems,
  getCacheCount,
  getSyncQueue,
  removeSyncItem,
  subscribeOfflineStore,
  type SyncQueueItem,
} from './services/offlineStore';
import {
  getLastSyncTimestamp,
  registerAppServiceWorker,
  syncOfflineQueue,
} from './services/syncEngine';
import type {
  Category,
  ContactInquiry,
  District,
  HarvestItem,
  ProducerSummary,
  SystemOptions,
  UserMe,
} from './types/api';

type AppTab = 'market' | 'producers' | 'farm' | 'profile' | 'deals' | 'moderation';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const TOKEN_STORAGE_KEY = 'qhatuagro_auth_token';
const LEGACY_TOKEN_KEY = 'agromantaro_auth_token';

function readStoredToken(): string | null {
  return (
    localStorage.getItem(TOKEN_STORAGE_KEY) ||
    sessionStorage.getItem(TOKEN_STORAGE_KEY) ||
    localStorage.getItem(LEGACY_TOKEN_KEY)
  );
}

function saveStoredToken(newToken: string, rememberDevice: boolean): void {
  localStorage.removeItem(LEGACY_TOKEN_KEY);
  if (rememberDevice) {
    localStorage.setItem(TOKEN_STORAGE_KEY, newToken);
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  } else {
    sessionStorage.setItem(TOKEN_STORAGE_KEY, newToken);
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

function clearStoredToken(): void {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  localStorage.removeItem(LEGACY_TOKEN_KEY);
  sessionStorage.removeItem(TOKEN_STORAGE_KEY);
}

export function App() {
  const viewParam =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('view')
      : null;

  if (viewParam === 'terminos') {
    return <TermsPage />;
  }

  return <MainApp />;
}

function MainApp() {
  const [token, setToken] = useState<string | null>(() => readStoredToken());
  const [currentUser, setCurrentUser] = useState<UserMe | null>(null);
  const [activeTab, setActiveTab] = useState<AppTab>(() => {
    const t = new URLSearchParams(window.location.search).get('tab');
    if (t === 'producers' || t === 'farm' || t === 'deals' || t === 'moderation') return t;
    return 'market';
  });

  // Datos principales
  const [districts, setDistricts] = useState<District[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [options, setOptions] = useState<SystemOptions | null>(null);
  const [harvests, setHarvests] = useState<HarvestItem[]>([]);
  const [producers, setProducers] = useState<ProducerSummary[]>([]);
  const [myHarvests, setMyHarvests] = useState<HarvestItem[]>([]);
  const [sentInquiries, setSentInquiries] = useState<ContactInquiry[]>([]);
  const [receivedInquiries, setReceivedInquiries] = useState<ContactInquiry[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  // Modales
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register' | 'verify'>('login');
  const [selectedHarvest, setSelectedHarvest] = useState<HarvestItem | null>(null);
  const [selectedProducerId, setSelectedProducerId] = useState<number | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    userId: number;
    userName: string;
    harvestId?: number | null;
    harvestTitle?: string | null;
  } | null>(null);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [installHelpOpen, setInstallHelpOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // PWA & Offline
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isStandalone] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone)
    );
  });
  const [syncQueue, setSyncQueue] = useState<SyncQueueItem[]>([]);
  const [cacheCount, setCacheCount] = useState(0);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(() => getLastSyncTimestamp());
  const [syncing, setSyncing] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 5000);
  };

  const refreshOfflineMetrics = useCallback(async () => {
    const [q, cnt] = await Promise.all([getSyncQueue(), getCacheCount()]);
    setSyncQueue(q);
    setCacheCount(cnt);
    setLastSyncAt(getLastSyncTimestamp());
  }, []);

  const loadData = useCallback(
    async (activeToken: string | null) => {
      try {
        const [dists, cats, opts, harvs, prods] = await Promise.all([
          api.getDistricts(),
          api.getCategories(false, activeToken),
          api.getOptions(),
          api.getHarvests({}, activeToken),
          api.getProducers({}, activeToken),
        ]);
        setDistricts(dists);
        setCategories(cats);
        setOptions(opts);
        setHarvests(harvs);
        setProducers(prods);
      } catch {
        // Fallback cache ya manejado en api.ts
      } finally {
        setLoadingCatalog(false);
      }

      if (activeToken) {
        try {
          const me = await api.getMe(activeToken);
          setCurrentUser(me);
          const inqPromise = api.getMyInquiries(activeToken);
          const minePromise =
            me.role === 'PRODUCER' ? api.getMyHarvests(activeToken) : Promise.resolve([]);
          const [inqs, mine] = await Promise.all([inqPromise, minePromise]);
          setSentInquiries(inqs.sent);
          setReceivedInquiries(inqs.received);
          setMyHarvests(mine);
        } catch (err) {
          if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
            clearStoredToken();
            setToken(null);
            setCurrentUser(null);
          }
        }
      } else {
        setCurrentUser(null);
        setMyHarvests([]);
        setSentInquiries([]);
        setReceivedInquiries([]);
      }
      refreshOfflineMetrics();
    },
    [refreshOfflineMetrics]
  );

  const triggerSync = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await syncOfflineQueue(token, false);
      await refreshOfflineMetrics();
      if (res.syncedCount > 0) {
        showToast(`Se publicaron ${res.syncedCount} borrador(es) guardados sin señal.`);
        await loadData(token);
      }
    } finally {
      setSyncing(false);
    }
  }, [token, refreshOfflineMetrics, loadData]);

  useEffect(() => {
    loadData(token);
  }, [token, loadData]);

  // Deep-links para compartir por WhatsApp: ?producer=ID, ?harvest=ID o ?install=1 (desde QR)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pId = Number(params.get('producer'));
    const hId = Number(params.get('harvest'));
    const wantsInstall = params.get('install') === '1';
    if (wantsInstall && !isStandalone) {
      setInstallHelpOpen(true);
    }
    if (pId > 0) {
      setSelectedProducerId(pId);
    } else if (hId > 0) {
      api
        .getHarvestDetail(hId, token)
        .then((h) => setSelectedHarvest(h))
        .catch(() => {});
    }
  }, [token, isStandalone]);

  useEffect(() => {
    registerAppServiceWorker(() => {
      triggerSync();
    });
    const unsub = subscribeOfflineStore(() => {
      refreshOfflineMetrics();
    });
    const onOnline = () => {
      setIsOnline(true);
      triggerSync();
    };
    const onOffline = () => setIsOnline(false);
    const onInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onInstall);
    refreshOfflineMetrics();

    return () => {
      unsub();
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onInstall);
    };
  }, [refreshOfflineMetrics, triggerSync]);

  const handleOpenAuth = (mode: 'login' | 'register' | 'verify') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  };

  const handleAuthSuccess = (
    newToken: string,
    user: UserMe,
    stayForKyc = false,
    rememberDevice = true
  ) => {
    saveStoredToken(newToken, rememberDevice);
    setToken(newToken);
    setCurrentUser(user);
    if (!stayForKyc) {
      if (user.role === 'PRODUCER') setActiveTab('farm');
      else if (user.role === 'ADMIN') setActiveTab('moderation');
    }
  };

  const handleKycCompleted = (verifiedUser: UserMe) => {
    setCurrentUser(verifiedUser);
    showToast('¡Identidad verificada! Tu sello de confianza ya está activo.');
    loadData(token);
    if (verifiedUser.role === 'PRODUCER') setActiveTab('farm');
  };

  const handleLogout = () => {
    clearStoredToken();
    setToken(null);
    setCurrentUser(null);
    if (activeTab === 'farm' || activeTab === 'deals' || activeTab === 'moderation') {
      setActiveTab('market');
    }
  };

  const handleInstallClick = () => {
    setInstallHelpOpen(true);
  };

  const handleDirectInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const res = await installPrompt.userChoice;
    if (res.outcome === 'accepted') {
      setInstallPrompt(null);
      setInstallHelpOpen(false);
      showToast('QhatuAgro se está instalando en tu dispositivo.');
    }
  };

  const pendingSyncCount = syncQueue.filter((q) => q.status === 'PENDING').length;

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Saltar al contenido
      </a>

      <header className="site-header">
        <div className="header-inner">
          <button
            type="button"
            className="brand-btn"
            onClick={() => setActiveTab('market')}
          >
            <img src="/images/logo-qhatuagro.png" alt="QhatuAgro" className="brand-logo-img" />
            <div>
              <strong>QhatuAgro</strong>
              <span>Mercado Directo Verificado</span>
            </div>
          </button>

          <nav className="desktop-nav" aria-label="Navegación principal">
            <button
              type="button"
              className={`nav-link ${activeTab === 'market' ? 'active' : ''}`}
              onClick={() => setActiveTab('market')}
            >
              <Store size={16} /> Cosechas
            </button>
            <button
              type="button"
              className={`nav-link ${activeTab === 'producers' ? 'active' : ''}`}
              onClick={() => setActiveTab('producers')}
            >
              <Users size={16} /> Productores
            </button>
            {currentUser?.role === 'PRODUCER' && (
              <button
                type="button"
                className={`nav-link ${activeTab === 'farm' ? 'active' : ''}`}
                onClick={() => setActiveTab('farm')}
              >
                <Sprout size={16} /> Mi Chacra
              </button>
            )}
            {currentUser?.role === 'CONSUMER' && (
              <button
                type="button"
                className={`nav-link ${activeTab === 'profile' ? 'active' : ''}`}
                onClick={() => setActiveTab('profile')}
              >
                <User size={16} /> Mi Perfil
              </button>
            )}
            {currentUser && currentUser.role !== 'ADMIN' && (
              <button
                type="button"
                className={`nav-link ${activeTab === 'deals' ? 'active' : ''}`}
                onClick={() => setActiveTab('deals')}
              >
                <MessageCircle size={16} /> Negociaciones ({sentInquiries.length})
              </button>
            )}
            {currentUser?.role === 'ADMIN' && (
              <button
                type="button"
                className={`nav-link ${activeTab === 'moderation' ? 'active' : ''}`}
                onClick={() => setActiveTab('moderation')}
              >
                <ShieldAlert size={16} /> Moderación
                {currentUser.open_reports_count > 0 && (
                  <span className="nav-badge">{currentUser.open_reports_count}</span>
                )}
              </button>
            )}
          </nav>

          <div className="header-right">
            <button
              type="button"
              className={`status-pill ${isOnline ? 'online' : 'offline'}`}
              onClick={() => setSyncModalOpen(true)}
              title="Estado de conexión y borradores offline"
            >
              {isOnline ? <Wifi size={14} /> : <CloudOff size={14} />}
              <span>{isOnline ? 'En línea' : 'Sin señal'}</span>
              {pendingSyncCount > 0 && <strong className="pill-count">{pendingSyncCount}</strong>}
            </button>

            <AccessibilityWidget />

            {!isStandalone && (
              <button
                type="button"
                className="btn btn-ghost btn-sm install-app-btn"
                onClick={handleInstallClick}
                title="Instalar QhatuAgro en tu celular o PC"
              >
                <Download size={15} /> <span className="install-btn-text">Instalar app</span>
              </button>
            )}

            {currentUser ? (
              <div className="user-header-chip">
                <div className="user-header-text">
                  <strong>{currentUser.full_name.split(' ')[0]}</strong>
                  <span>
                    {currentUser.verification_status === 'VERIFIED_BETA' ? (
                      <>
                        <BadgeCheck size={13} className="verified-icon" /> Verificado
                      </>
                    ) : currentUser.verification_status === 'PENDING' ? (
                      'Falta DNI/Rostro'
                    ) : (
                      currentUser.verification_status
                    )}
                  </span>
                </div>
                {currentUser.verification_status === 'PENDING' && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => handleOpenAuth('verify')}
                  >
                    Verificar DNI
                  </button>
                )}
                <button
                  type="button"
                  className="icon-btn"
                  onClick={handleLogout}
                  title="Cerrar sesión"
                  aria-label="Cerrar sesión"
                >
                  <LogOut size={17} />
                </button>
              </div>
            ) : (
              <div className="row-gap-sm">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => handleOpenAuth('login')}
                >
                  Ingresar
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => handleOpenAuth('register')}
                >
                  Registrarme
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {currentUser?.verification_status === 'PENDING' && (
        <div className="top-action-banner warn">
          <span>
            Tu cuenta fue creada, pero falta completar tu verificación de identidad para desbloquear
            WhatsApp y publicar cosechas.
          </span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => handleOpenAuth('verify')}
          >
            Completar verificación ahora
          </button>
        </div>
      )}

      {currentUser?.verification_status === 'SUSPENDED' && (
        <div className="top-action-banner danger">
          <span>
            <strong>Cuenta suspendida temporalmente:</strong>{' '}
            {currentUser.suspension_reason || 'En revisión por denuncias de fraude.'}
          </span>
        </div>
      )}

      {toastMsg && (
        <div className="toast-floating" role="status">
          {toastMsg}
        </div>
      )}

      <main id="main-content" className="app-main">
        {activeTab === 'market' && (
          <MarketplacePage
            harvests={harvests}
            producers={producers}
            categories={categories}
            districts={districts}
            currentUser={currentUser}
            loading={loadingCatalog}
            onSelectHarvest={(h) => setSelectedHarvest(h)}
            onSelectProducer={(pid) => setSelectedProducerId(pid)}
            onRequireAuth={handleOpenAuth}
            onGoToProducerDashboard={() => setActiveTab('farm')}
          />
        )}

        {activeTab === 'producers' && (
          <ProducersPage
            producers={producers}
            districts={districts}
            loading={loadingCatalog}
            onSelectProducer={(pid) => setSelectedProducerId(pid)}
            onRequireRegisterProducer={() => handleOpenAuth('register')}
          />
        )}

        {activeTab === 'farm' && currentUser && token && (
          <ProducerDashboardPage
            currentUser={currentUser}
            token={token}
            categories={categories}
            districts={districts}
            options={options}
            myHarvests={myHarvests}
            receivedInquiries={receivedInquiries}
            onRefreshAll={() => loadData(token)}
            onUserUpdated={(u) => setCurrentUser(u)}
            onRequireVerify={() => handleOpenAuth('verify')}
          />
        )}

        {activeTab === 'profile' && currentUser?.role === 'CONSUMER' && token && (
          <ConsumerProfilePage
            currentUser={currentUser}
            token={token}
            districts={districts}
            onUserUpdated={(u) => setCurrentUser(u)}
            onRequireVerify={() => handleOpenAuth('verify')}
          />
        )}

        {activeTab === 'deals' && currentUser && token && (
          <DealsPage
            sentInquiries={sentInquiries}
            token={token}
            onRefresh={() => loadData(token)}
            onSelectProducer={(pid) => setSelectedProducerId(pid)}
            onOpenReport={(producerId, producerName, harvestId, harvestTitle) =>
              setReportTarget({
                userId: producerId,
                userName: producerName,
                harvestId,
                harvestTitle,
              })
            }
          />
        )}

        {activeTab === 'moderation' && currentUser?.role === 'ADMIN' && token && (
          <ModerationPage
            token={token}
            categories={categories}
            onRefreshGlobal={() => loadData(token)}
          />
        )}
      </main>

      <nav className="mobile-bottom-nav" aria-label="Navegación móvil">
        <button
          type="button"
          className={activeTab === 'market' ? 'active' : ''}
          onClick={() => setActiveTab('market')}
        >
          <Store size={19} />
          <span>Cosechas</span>
        </button>
        <button
          type="button"
          className={activeTab === 'producers' ? 'active' : ''}
          onClick={() => setActiveTab('producers')}
        >
          <Users size={19} />
          <span>Productores</span>
        </button>
        {currentUser?.role === 'PRODUCER' && (
          <button
            type="button"
            className={activeTab === 'farm' ? 'active' : ''}
            onClick={() => setActiveTab('farm')}
          >
            <Sprout size={19} />
            <span>Mi Chacra</span>
          </button>
        )}
        {currentUser?.role === 'CONSUMER' && (
          <button
            type="button"
            className={activeTab === 'profile' ? 'active' : ''}
            onClick={() => setActiveTab('profile')}
          >
            <User size={19} />
            <span>Mi Perfil</span>
          </button>
        )}
        {currentUser && currentUser.role !== 'ADMIN' && (
          <button
            type="button"
            className={activeTab === 'deals' ? 'active' : ''}
            onClick={() => setActiveTab('deals')}
          >
            <MessageCircle size={19} />
            <span>Pedidos</span>
          </button>
        )}
        {currentUser?.role === 'ADMIN' && (
          <button
            type="button"
            className={activeTab === 'moderation' ? 'active' : ''}
            onClick={() => setActiveTab('moderation')}
          >
            <ShieldAlert size={19} />
            <span>Moderar</span>
          </button>
        )}
      </nav>

      <AuthVerifyModal
        isOpen={authModalOpen}
        initialMode={authModalMode}
        districts={districts}
        pendingUser={currentUser}
        pendingToken={token}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={handleAuthSuccess}
        onKycCompleted={handleKycCompleted}
      />

      <HarvestDetailModal
        harvest={selectedHarvest}
        currentUser={currentUser}
        token={token}
        onClose={() => setSelectedHarvest(null)}
        onOpenProducer={(pid) => {
          setSelectedHarvest(null);
          setSelectedProducerId(pid);
        }}
        onRequireAuth={(mode) => {
          setSelectedHarvest(null);
          handleOpenAuth(mode);
        }}
        onOpenReport={(producerId, producerName, harvestId, harvestTitle) =>
          setReportTarget({ userId: producerId, userName: producerName, harvestId, harvestTitle })
        }
        onInquiryCreated={() => {
          loadData(token);
        }}
      />

      <ProducerProfileModal
        producerId={selectedProducerId}
        currentUser={currentUser}
        token={token}
        onClose={() => setSelectedProducerId(null)}
        onSelectHarvest={(h) => {
          setSelectedProducerId(null);
          setSelectedHarvest(h);
        }}
        onRequireAuth={(mode) => {
          setSelectedProducerId(null);
          handleOpenAuth(mode);
        }}
        onOpenReport={(producerId, producerName) =>
          setReportTarget({ userId: producerId, userName: producerName })
        }
      />

      {token && reportTarget && (
        <FraudReportModal
          isOpen
          token={token}
          reportedUserId={reportTarget.userId}
          reportedUserName={reportTarget.userName}
          harvestId={reportTarget.harvestId}
          harvestTitle={reportTarget.harvestTitle}
          onClose={() => setReportTarget(null)}
          onSubmitted={(autoSuspended) => {
            showToast(
              autoSuspended
                ? 'Denuncia registrada. La cuenta fue suspendida preventivamente para revisión.'
                : 'Denuncia enviada al equipo de Moderación.'
            );
            loadData(token);
          }}
        />
      )}

      <OfflineSyncModal
        isOpen={syncModalOpen}
        onClose={() => setSyncModalOpen(false)}
        isOnline={isOnline}
        queue={syncQueue}
        cacheCount={cacheCount}
        lastSyncAt={lastSyncAt}
        syncing={syncing}
        onSyncNow={triggerSync}
        onRemoveItem={(id) => removeSyncItem(id)}
        onClearFailed={() => clearFailedSyncItems()}
      />

      {installHelpOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="install-help-title">
          <div className="modal-card">
            <div className="modal-header">
              <div className="auth-modal-brand">
                <img src="/images/logo-qhatuagro.png" alt="QhatuAgro" className="auth-modal-logo" />
                <div>
                  <h2 id="install-help-title">Instalar QhatuAgro en tu celular</h2>
                  <p className="muted-sm">Accede directo desde tu pantalla de inicio como una app nativa.</p>
                </div>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setInstallHelpOpen(false)}
                aria-label="Cerrar"
              >
                <X size={20} />
              </button>
            </div>

            <div className="stack-form">
              <div
                className="panel-card"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                  gap: '0.65rem',
                }}
              >
                <img
                  src="/images/qr-qhatuagro.png"
                  alt="Código QR para instalar QhatuAgro en tu celular"
                  style={{
                    width: 210,
                    height: 210,
                    borderRadius: 12,
                    border: '1px solid var(--border-subtle)',
                    background: '#ffffff',
                    padding: 8,
                  }}
                />
                <div>
                  <strong>Escanea este QR con la cámara de tu celular</strong>
                  <p className="muted-sm">
                    Abre <strong>https://qhatuagro.duckdns.org</strong> directo en tu teléfono e
                    instálala en tu pantalla de inicio.
                  </p>
                </div>
                <div className="row-gap-sm" style={{ justifyContent: 'center' }}>
                  {installPrompt && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={handleDirectInstall}
                    >
                      <Download size={15} /> Instalar en este dispositivo
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      navigator.clipboard?.writeText('https://qhatuagro.duckdns.org');
                      showToast('Enlace https://qhatuagro.duckdns.org copiado.');
                    }}
                  >
                    <Smartphone size={15} /> Copiar enlace
                  </button>
                </div>
              </div>

              <div className="form-grid-2">
                <div className="panel-card">
                  <h4>Android (Chrome / Edge)</h4>
                  <p className="muted-sm">
                    Menú <strong>⋮</strong> → <strong>“Instalar aplicación”</strong> o{' '}
                    <strong>“Agregar a pantalla principal”</strong>.
                  </p>
                </div>
                <div className="panel-card">
                  <h4>iPhone / iPad (Safari)</h4>
                  <p className="muted-sm">
                    Botón <strong>Compartir</strong> → <strong>“Agregar a inicio”</strong>.
                  </p>
                </div>
              </div>
            </div>

            <div className="modal-footer-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setInstallHelpOpen(false)}
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
