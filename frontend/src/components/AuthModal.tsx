import { useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { api, ApiError } from '../services/api';
import type { District, TokenResponse } from '../types/api';

interface AuthModalProps {
  districts: District[];
  onClose: () => void;
  onSuccess: (auth: TokenResponse) => void;
}

export function AuthModal({ districts, onClose, onSuccess }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('comprador@papamarket.pe');
  const [password, setPassword] = useState('Mantaro2026!');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<'PRODUCTOR' | 'COMPRADOR'>('PRODUCTOR');
  const [phone, setPhone] = useState('');
  const [organization, setOrganization] = useState('');
  const [districtId, setDistrictId] = useState<number>(districts[0]?.id ?? 1);
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fillDemo = (demoEmail: string, demoPass: string) => {
    setMode('login');
    setEmail(demoEmail);
    setPassword(demoPass);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const auth =
        mode === 'login'
          ? await api.login(email, password)
          : await api.register({
              full_name: fullName,
              email,
              password,
              role,
              phone: phone || undefined,
              organization_name: organization || undefined,
              district_id: districtId,
              privacy_consent_accepted: consent,
            });
      onSuccess(auth);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo completar la autenticación.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="auth-modal-title">
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <h2 id="auth-modal-title" style={{ fontSize: '1.35rem' }}>
              {mode === 'login' ? 'Ingresar a PapaMarket Mantaro' : 'Crear cuenta de productor o comprador'}
            </h2>
            <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)', marginTop: '0.2rem' }}>
              Acceso seguro con control de roles (RBAC) y protección de datos.
            </p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Cerrar ventana">
            <X size={18} />
          </button>
        </div>

        <div className="subtabs" style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
          <button
            type="button"
            className={`subtab-btn ${mode === 'login' ? 'active' : ''}`}
            onClick={() => {
              setMode('login');
              setError(null);
            }}
          >
            Iniciar sesión
          </button>
          <button
            type="button"
            className={`subtab-btn ${mode === 'register' ? 'active' : ''}`}
            onClick={() => {
              setMode('register');
              setEmail('');
              setPassword('');
              setError(null);
            }}
          >
            Registrarse
          </button>
        </div>

        {mode === 'login' && (
          <div className="notice-box notice-info" style={{ marginBottom: '1rem', flexDirection: 'column', gap: '0.5rem' }}>
            <div style={{ fontWeight: 700, fontSize: '0.82rem' }}>
              Cuentas de demostración para evaluación (Track 2):
            </div>
            <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => fillDemo('productor@papamarket.pe', 'Mantaro2026!')}
              >
                Productor (Concepción)
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => fillDemo('comprador@papamarket.pe', 'Mantaro2026!')}
              >
                Comprador (Huancayo)
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => fillDemo('admin@papamarket.pe', 'AdminMantaro2026!')}
              >
                Administrador
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="notice-box notice-danger" style={{ marginBottom: '1rem' }} role="alert">
            <span>{error}</span>
          </div>
        )}

        <form className="form-stack" onSubmit={handleSubmit}>
          {mode === 'register' && (
            <>
              <div className="field-group">
                <label className="field-label" htmlFor="reg-name">
                  Nombre completo
                </label>
                <input
                  id="reg-name"
                  className="input"
                  required
                  minLength={3}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ej. Juana Vilcahuamán Quispe"
                />
              </div>

              <div className="two-col">
                <div className="field-group">
                  <label className="field-label" htmlFor="reg-role">
                    Perfil de usuario
                  </label>
                  <select
                    id="reg-role"
                    className="select"
                    value={role}
                    onChange={(e) => setRole(e.target.value as 'PRODUCTOR' | 'COMPRADOR')}
                  >
                    <option value="PRODUCTOR">Productor agrícola</option>
                    <option value="COMPRADOR">Comprador / Mayorista</option>
                  </select>
                </div>

                <div className="field-group">
                  <label className="field-label" htmlFor="reg-district">
                    Distrito
                  </label>
                  <select
                    id="reg-district"
                    className="select"
                    value={districtId}
                    onChange={(e) => setDistrictId(Number(e.target.value))}
                  >
                    {districts.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.province})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="two-col">
                <div className="field-group">
                  <label className="field-label" htmlFor="reg-org">
                    Asociación / Empresa (opcional)
                  </label>
                  <input
                    id="reg-org"
                    className="input"
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder="Ej. Coop. Agraria Sicaya"
                  />
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor="reg-phone">
                    Teléfono / WhatsApp
                  </label>
                  <input
                    id="reg-phone"
                    className="input"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+51 964 ..."
                  />
                </div>
              </div>
            </>
          )}

          <div className="field-group">
            <label className="field-label" htmlFor="auth-email">
              Correo electrónico
            </label>
            <input
              id="auth-email"
              type="email"
              className="input"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="usuario@dominio.pe"
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="auth-pass">
              Contraseña {mode === 'register' && '(mín. 8 caracteres)'}
            </label>
            <input
              id="auth-pass"
              type="password"
              className="input"
              required
              minLength={mode === 'register' ? 8 : 1}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>

          {mode === 'register' && (
            <label
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '0.6rem',
                fontSize: '0.82rem',
                color: 'var(--ink-secondary)',
                background: 'var(--bg-subtle)',
                padding: '0.75rem',
                borderRadius: 'var(--radius-sm)',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                style={{ marginTop: '0.2rem' }}
              />
              <span>
                Autorizo el tratamiento de mis datos personales con fines exclusivamente comerciales y logísticos dentro
                de AgroMarket Mantaro, conforme a la <strong>Ley N° 29733</strong> (Protección de Datos Personales del
                Perú).
              </span>
            </label>
          )}

          <button type="submit" className="btn btn-primary" disabled={loading} style={{ width: '100%' }}>
            <ShieldCheck size={17} />
            {loading ? 'Validando credenciales...' : mode === 'login' ? 'Ingresar al sistema' : 'Crear cuenta verificada'}
          </button>
        </form>
      </div>
    </div>
  );
}
