import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Ban,
  CheckCircle2,
  Eye,
  KeyRound,
  Plus,
  Settings,
  ShieldAlert,
  Trash2,
  Users,
} from 'lucide-react';
import { api, ApiError } from '../services/api';
import type {
  Category,
  FraudReport,
  ModerationDashboard,
  UserModerationItem,
  VerificationStatus,
} from '../types/api';
import { FRAUD_REASON_LABELS, VERIFICATION_LABELS } from '../utils/labels';

interface ModerationPageProps {
  token: string;
  categories: Category[];
  onRefreshGlobal: () => void;
}

export function ModerationPage({ token, categories, onRefreshGlobal }: ModerationPageProps) {
  const [subTab, setSubTab] = useState<'reports' | 'users' | 'categories' | 'settings'>('reports');
  const [dashboard, setDashboard] = useState<ModerationDashboard | null>(null);
  const [reports, setReports] = useState<FraudReport[]>([]);
  const [users, setUsers] = useState<UserModerationItem[]>([]);
  const [allCategories, setAllCategories] = useState<Category[]>(categories);
  const [statusFilter, setStatusFilter] = useState<string>('OPEN');
  const [notesByReport, setNotesByReport] = useState<Record<number, string>>({});

  // Configuración global de verificación DNI + validación facial
  const [requireKyc, setRequireKyc] = useState<boolean>(true);
  const [applyToExisting, setApplyToExisting] = useState<boolean>(true);
  const [savingSettings, setSavingSettings] = useState<boolean>(false);

  // Cambio de contraseña por Admin
  const [resetPwdUserId, setResetPwdUserId] = useState<number | null>(null);
  const [newUserPassword, setNewUserPassword] = useState('');
  const [resettingPwd, setResettingPwd] = useState(false);

  // Visor KYC privado
  const [kycPreview, setKycPreview] = useState<{
    title: string;
    dniUrl: string | null;
    selfieUrl: string | null;
  } | null>(null);

  // Nueva categoría oficial
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadModeration = useCallback(async () => {
    try {
      const [dash, reps, usrs, cats, pubSettings] = await Promise.all([
        api.getModerationDashboard(token),
        api.getModerationReports(statusFilter || null, token),
        api.getModerationUsers(token),
        api.getCategories(true, token),
        api.getPublicSettings(),
      ]);
      setDashboard(dash);
      setReports(reps);
      setUsers(usrs);
      setAllCategories(cats);
      setRequireKyc(pubSettings.require_kyc_verification);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error al cargar consola de moderación.');
    }
  }, [token, statusFilter]);

  useEffect(() => {
    loadModeration();
  }, [loadModeration]);

  const handleSaveKycSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await api.updateModerationSettings(
        {
          require_kyc_verification: requireKyc,
          apply_to_existing_users: applyToExisting,
        },
        token
      );
      setFeedback(res.message);
      await loadModeration();
      onRefreshGlobal();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo guardar la configuración.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleInspectKyc = async (
    label: string,
    dniFilename: string | null,
    selfieFilename: string | null
  ) => {
    setError(null);
    try {
      const [dniUrl, selfieUrl] = await Promise.all([
        dniFilename ? api.fetchPrivateKycBlobUrl(dniFilename, token) : Promise.resolve(null),
        selfieFilename ? api.fetchPrivateKycBlobUrl(selfieFilename, token) : Promise.resolve(null),
      ]);
      setKycPreview({ title: label, dniUrl, selfieUrl });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudieron cargar los documentos KYC.');
    }
  };

  const handleResolveReport = async (
    reportId: number,
    action: 'DISMISS' | 'SUSPEND_USER' | 'BAN_USER' | 'REACTIVATE_USER'
  ) => {
    setError(null);
    setFeedback(null);
    try {
      await api.resolveModerationReport(
        reportId,
        { action, admin_notes: notesByReport[reportId] || '' },
        token
      );
      setFeedback(`Acción ${action} aplicada correctamente.`);
      await loadModeration();
      onRefreshGlobal();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo resolver el reporte.');
    }
  };

  const handleChangeUserStatus = async (userId: number, verification_status: VerificationStatus) => {
    try {
      await api.updateModerationUserStatus(
        userId,
        { verification_status, reason: `Cambio directo por moderación (${verification_status}).` },
        token
      );
      setFeedback('Estado de usuario actualizado.');
      await loadModeration();
      onRefreshGlobal();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo actualizar usuario.');
    }
  };

  const handleResetUserPassword = async (userId: number) => {
    if (newUserPassword.trim().length < 8) {
      setError('La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }
    setResettingPwd(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await api.adminResetUserPassword(userId, newUserPassword.trim(), token);
      setFeedback(res.message);
      setResetPwdUserId(null);
      setNewUserPassword('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo cambiar la contraseña.');
    } finally {
      setResettingPwd(false);
    }
  };

  const handleCreateOfficialCategory = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.createCategory(
        { name: newCatName.trim(), description: newCatDesc.trim(), icon_name: 'sprout' },
        token
      );
      setNewCatName('');
      setNewCatDesc('');
      setFeedback('Categoría oficial agregada.');
      await loadModeration();
      onRefreshGlobal();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo crear la categoría.');
    }
  };

  const handleToggleCategory = async (cat: Category, field: 'is_official' | 'is_active') => {
    try {
      await api.updateCategory(cat.id, { [field]: !cat[field] }, token);
      await loadModeration();
      onRefreshGlobal();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo actualizar categoría.');
    }
  };

  const handleDeleteCategory = async (catId: number) => {
    try {
      await api.deleteCategory(catId, token);
      await loadModeration();
      onRefreshGlobal();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo eliminar categoría.');
    }
  };

  return (
    <div className="page-container">
      <div className="section-head-row">
        <div>
          <h2>Consola de Moderación y Anti-Fraude</h2>
          <p className="muted-sm">
            Auditoría de denuncias, verificación de identidad, categorías y reglas del sistema.
          </p>
        </div>
        <div className="subtabs-row">
          <button
            type="button"
            className={`tab-pill ${subTab === 'reports' ? 'active' : ''}`}
            onClick={() => setSubTab('reports')}
          >
            Denuncias ({dashboard?.open_reports ?? 0})
          </button>
          <button
            type="button"
            className={`tab-pill ${subTab === 'users' ? 'active' : ''}`}
            onClick={() => setSubTab('users')}
          >
            Usuarios ({dashboard?.total_users ?? users.length})
          </button>
          <button
            type="button"
            className={`tab-pill ${subTab === 'categories' ? 'active' : ''}`}
            onClick={() => setSubTab('categories')}
          >
            Categorías ({allCategories.length})
          </button>
          <button
            type="button"
            className={`tab-pill ${subTab === 'settings' ? 'active' : ''}`}
            onClick={() => setSubTab('settings')}
          >
            <Settings size={14} style={{ verticalAlign: 'text-bottom', marginRight: 4 }} />
            Configuración
          </button>
        </div>
      </div>

      {dashboard && (
        <div className="kpi-strip">
          <div className="kpi-card">
            <span>Productores Verificados</span>
            <strong className="tabular">{dashboard.verified_producers}</strong>
          </div>
          <div className="kpi-card">
            <span>Consumidores Verificados</span>
            <strong className="tabular">{dashboard.verified_consumers}</strong>
          </div>
          <div className="kpi-card">
            <span>Cosechas Activas</span>
            <strong className="tabular">{dashboard.active_harvests}</strong>
          </div>
          <div className="kpi-card">
            <span>Suspendidos / Baneados</span>
            <strong className="tabular">
              {dashboard.suspended_users} / {dashboard.banned_users}
            </strong>
          </div>
          <div className="kpi-card">
            <span>Denuncias Abiertas</span>
            <strong className="tabular">{dashboard.open_reports}</strong>
          </div>
        </div>
      )}

      {feedback && <div className="alert-info">{feedback}</div>}
      {error && <div className="alert-danger">{error}</div>}

      {kycPreview && (
        <div className="panel-card kyc-inspector-panel">
          <div className="label-action-row">
            <h4>Inspección privada de identidad — {kycPreview.title}</h4>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setKycPreview(null)}>
              Cerrar visor
            </button>
          </div>
          <div className="form-grid-2">
            <div>
              <span className="spec-label">Foto DNI</span>
              {kycPreview.dniUrl ? (
                <img src={kycPreview.dniUrl} alt="DNI privado" className="kyc-inspect-img" />
              ) : (
                <p className="muted-sm">Sin DNI adjunto.</p>
              )}
            </div>
            <div>
              <span className="spec-label">Foto de validación facial</span>
              {kycPreview.selfieUrl ? (
                <img src={kycPreview.selfieUrl} alt="Selfie privada" className="kyc-inspect-img" />
              ) : (
                <p className="muted-sm">Sin selfie adjunta.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {subTab === 'reports' && (
        <div className="panel-card">
          <div className="label-action-row" style={{ marginBottom: '0.85rem' }}>
            <h3>Denuncias registradas</h3>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="compact-select"
            >
              <option value="OPEN">Pendientes (OPEN)</option>
              <option value="">Todas</option>
              <option value="ACTION_SUSPENDED">Suspendidas</option>
              <option value="ACTION_BANNED">Baneadas</option>
              <option value="REVIEWED_DISMISSED">Desestimadas</option>
            </select>
          </div>

          {reports.length === 0 ? (
            <div className="empty-inline">
              <CheckCircle2 size={18} /> No hay denuncias en esta vista.
            </div>
          ) : (
            <div className="inquiries-list">
              {reports.map((rep) => (
                <div key={rep.id} className="inquiry-card">
                  <div className="inquiry-top">
                    <div>
                      <strong>
                        Reportado: {rep.reported_user_name} ({rep.reported_user_role}) — DNI {rep.reported_user_dni}
                      </strong>
                      <p className="muted-sm">
                        WhatsApp: {rep.reported_user_whatsapp} • Estado actual:{' '}
                        <strong>{VERIFICATION_LABELS[rep.reported_user_status] || rep.reported_user_status}</strong>
                      </p>
                      <p className="muted-sm">
                        Denunciado por: <strong>{rep.reporter_name}</strong> • Motivo:{' '}
                        <strong>{FRAUD_REASON_LABELS[rep.reason] || rep.reason}</strong>
                      </p>
                      <p style={{ marginTop: '0.4rem' }}>{rep.details}</p>
                      {rep.evidence_image_url && (
                        <a
                          href={rep.evidence_image_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-link-btn"
                        >
                          Ver captura de evidencia adjunta
                        </a>
                      )}
                    </div>
                    <span className={`badge ${rep.status === 'OPEN' ? 'badge-danger' : 'badge-info'}`}>
                      {rep.status}
                    </span>
                  </div>

                  <div className="moderation-controls">
                    {(rep.dni_photo_filename || rep.selfie_photo_filename) && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          handleInspectKyc(
                            `${rep.reported_user_name} (DNI ${rep.reported_user_dni})`,
                            rep.dni_photo_filename,
                            rep.selfie_photo_filename
                          )
                        }
                      >
                        <Eye size={14} /> Inspeccionar DNI + Selfie KYC
                      </button>
                    )}

                    <input
                      type="text"
                      placeholder="Nota de resolución para auditoría..."
                      value={notesByReport[rep.id] ?? rep.admin_notes}
                      onChange={(e) =>
                        setNotesByReport((prev) => ({ ...prev, [rep.id]: e.target.value }))
                      }
                    />
                  </div>

                  <div className="inquiry-actions">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => handleResolveReport(rep.id, 'DISMISS')}
                    >
                      Desestimar
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleResolveReport(rep.id, 'SUSPEND_USER')}
                    >
                      <ShieldAlert size={14} /> Suspender
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={() => handleResolveReport(rep.id, 'BAN_USER')}
                    >
                      <Ban size={14} /> Bloquear definitivo
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => handleResolveReport(rep.id, 'REACTIVATE_USER')}
                    >
                      Reactivar cuenta
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {subTab === 'users' && (
        <div className="panel-card">
          <h3>
            <Users size={18} style={{ verticalAlign: 'text-bottom' }} /> Directorio de Usuarios Registrados
          </h3>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Usuario</th>
                  <th>Rol / Distrito</th>
                  <th>DNI / WhatsApp</th>
                  <th>Estado</th>
                  <th>KYC</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <strong>{u.full_name}</strong>
                      <div className="muted-sm">{u.email}</div>
                    </td>
                    <td>
                      {u.role}
                      <div className="muted-sm">{u.district_name || '—'}</div>
                    </td>
                    <td className="tabular">
                      DNI {u.dni}
                      <div className="muted-sm">{u.whatsapp_phone}</div>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          u.verification_status === 'VERIFIED_BETA'
                            ? 'badge-ok'
                            : u.verification_status === 'PENDING'
                              ? 'badge-warn'
                              : 'badge-danger'
                        }`}
                      >
                        {u.verification_status}
                      </span>
                      {u.open_reports_count > 0 && (
                        <div className="danger-text" style={{ fontSize: '0.78rem' }}>
                          {u.open_reports_count} denuncias
                        </div>
                      )}
                    </td>
                    <td>
                      {u.dni_photo_filename ? (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() =>
                            handleInspectKyc(u.full_name, u.dni_photo_filename, u.selfie_photo_filename)
                          }
                        >
                          <Eye size={14} /> Ver KYC
                        </button>
                      ) : (
                        <span className="muted-sm">Sin KYC</span>
                      )}
                    </td>
                    <td>
                      <div className="row-gap-sm">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            setResetPwdUserId(resetPwdUserId === u.id ? null : u.id);
                            setNewUserPassword('');
                          }}
                        >
                          <KeyRound size={14} /> Cambiar clave
                        </button>
                        {u.role !== 'ADMIN' && (
                          <>
                            {u.verification_status !== 'VERIFIED_BETA' && (
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => handleChangeUserStatus(u.id, 'VERIFIED_BETA')}
                              >
                                Activar
                              </button>
                            )}
                            {u.verification_status === 'VERIFIED_BETA' && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleChangeUserStatus(u.id, 'SUSPENDED')}
                              >
                                Suspender
                              </button>
                            )}
                            {u.verification_status !== 'BANNED' && (
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                onClick={() => handleChangeUserStatus(u.id, 'BANNED')}
                              >
                                Banear
                              </button>
                            )}
                          </>
                        )}
                      </div>
                      {resetPwdUserId === u.id && (
                        <div className="quick-edit-row" style={{ marginTop: '0.45rem' }}>
                          <input
                            type="password"
                            minLength={8}
                            placeholder="Nueva clave (mín. 8)"
                            value={newUserPassword}
                            onChange={(e) => setNewUserPassword(e.target.value)}
                            style={{ width: '165px' }}
                          />
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={resettingPwd}
                            onClick={() => handleResetUserPassword(u.id)}
                          >
                            {resettingPwd ? 'Guardando...' : 'Guardar'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => {
                              setResetPwdUserId(null);
                              setNewUserPassword('');
                            }}
                          >
                            Cancelar
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'categories' && (
        <div className="panel-card stack-form">
          <h3>Gestión de Categorías Agrícolas</h3>
          <form onSubmit={handleCreateOfficialCategory} className="inline-cat-form">
            <input
              type="text"
              required
              minLength={2}
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="Nueva categoría oficial..."
            />
            <input
              type="text"
              value={newCatDesc}
              onChange={(e) => setNewCatDesc(e.target.value)}
              placeholder="Descripción breve..."
            />
            <button type="submit" className="btn btn-primary btn-sm">
              <Plus size={15} /> Crear oficial
            </button>
          </form>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Categoría</th>
                  <th>Origen</th>
                  <th>Cosechas activas</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {allCategories.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <strong>{c.name}</strong>
                      <div className="muted-sm">{c.description}</div>
                    </td>
                    <td>
                      {c.is_official
                        ? 'Oficial'
                        : `Comunidad (${c.created_by_name || 'Productor'})`}
                    </td>
                    <td className="tabular">{c.active_harvests_count}</td>
                    <td>
                      <span className={`badge ${c.is_active ? 'badge-ok' : 'badge-danger'}`}>
                        {c.is_active ? 'Activa' : 'Inactiva'}
                      </span>
                    </td>
                    <td>
                      <div className="row-gap-sm">
                        {!c.is_official && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleToggleCategory(c, 'is_official')}
                          >
                            Hacer oficial
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => handleToggleCategory(c, 'is_active')}
                        >
                          {c.is_active ? 'Desactivar' : 'Activar'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm danger-text"
                          onClick={() => handleDeleteCategory(c.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'settings' && (
        <form onSubmit={handleSaveKycSettings} className="panel-card stack-form">
          <h3>Configuración de Verificación de Identidad</h3>
          <p className="muted-sm">
            Controla si el registro y acceso completo en QhatuAgro exige escanear DNI y realizar la
            validación facial. Al guardar puedes actualizar automáticamente el estado de todos los
            usuarios existentes (excepto cuentas suspendidas o bloqueadas).
          </p>

          <label className="consent-checkbox">
            <input
              type="checkbox"
              checked={requireKyc}
              onChange={(e) => setRequireKyc(e.target.checked)}
            />
            <span>
              <strong>Exigir verificación de DNI y validación facial</strong> para nuevos registros y
              usuarios sin documentos KYC registrados.
            </span>
          </label>

          <label className="consent-checkbox">
            <input
              type="checkbox"
              checked={applyToExisting}
              onChange={(e) => setApplyToExisting(e.target.checked)}
            />
            <span>
              <strong>Aplicar este cambio a todos los usuarios existentes ahora</strong> (si se
              desactiva la exigencia, todos los usuarios pendientes quedan verificados; si se activa,
              los usuarios sin foto de DNI ni validación facial pasan a pendiente).
            </span>
          </label>

          <div className="alert-info">
            <span>
              Estado actual seleccionado:{' '}
              <strong>
                {requireKyc
                  ? 'Verificación con DNI y rostro ACTIVA'
                  : 'Verificación con DNI y rostro OPCIONAL (acceso directo)'}
              </strong>
            </span>
          </div>

          <div>
            <button type="submit" className="btn btn-primary" disabled={savingSettings}>
              <CheckCircle2 size={16} />{' '}
              {savingSettings ? 'Aplicando configuración...' : 'Guardar y actualizar usuarios'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
