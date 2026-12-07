import { useEffect, useState, type FormEvent } from 'react';
import { Camera, ShieldCheck, Sprout, UserCheck, X } from 'lucide-react';
import { api, ApiError } from '../services/api';
import type { District, UserMe } from '../types/api';
import { compressImageFile } from '../utils/imageCompress';
import { DELIVERY_LABELS, PAYMENT_LABELS } from '../utils/labels';
import { FaceScanBeta } from './FaceScanBeta';
import { PhoneInputPE } from './PhoneInputPE';

interface AuthVerifyModalProps {
  isOpen: boolean;
  initialMode?: 'login' | 'register' | 'verify';
  districts: District[];
  pendingUser: UserMe | null;
  pendingToken: string | null;
  onClose: () => void;
  onAuthSuccess: (token: string, user: UserMe, stayForKyc?: boolean, rememberDevice?: boolean) => void;
  onKycCompleted: (user: UserMe) => void;
}

export function AuthVerifyModal({
  isOpen,
  initialMode = 'login',
  districts,
  pendingUser,
  pendingToken,
  onClose,
  onAuthSuccess,
  onKycCompleted,
}: AuthVerifyModalProps) {
  const [tab, setTab] = useState<'login' | 'register' | 'verify'>(initialMode);

  // Login
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [rememberDevice, setRememberDevice] = useState(true);

  // Registro
  const [role, setRole] = useState<'PRODUCER' | 'CONSUMER'>('CONSUMER');
  const [fullName, setFullName] = useState('');
  const [dni, setDni] = useState('');
  const [whatsapp, setWhatsapp] = useState('+51');
  const [districtId, setDistrictId] = useState<number>(districts[0]?.id || 1);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);

  // Campos de productor
  const [farmName, setFarmName] = useState('');
  const [communityName, setCommunityName] = useState('');
  const [ruc, setRuc] = useState('');
  const [experienceYears, setExperienceYears] = useState('3');
  const [hectares, setHectares] = useState('');
  const [addressReference, setAddressReference] = useState('');
  const [bio, setBio] = useState('');
  const [deliveryModes, setDeliveryModes] = useState<string[]>(['RECOJO_CHACRA', 'ENTREGA_MERCADO']);
  const [paymentMethods, setPaymentMethods] = useState<string[]>(['EFECTIVO', 'YAPE', 'PLIN']);
  const [pendingFarmPhotos, setPendingFarmPhotos] = useState<Array<{ file: File; preview: string }>>([]);

  const [activeToken, setActiveToken] = useState<string | null>(pendingToken);
  const [activeUser, setActiveUser] = useState<UserMe | null>(pendingUser);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      if (pendingUser && pendingUser.verification_status === 'PENDING' && pendingToken) {
        setActiveUser(pendingUser);
        setActiveToken(pendingToken);
        setTab('verify');
      } else {
        setTab(initialMode);
      }
      if (districts.length > 0 && !districtId) {
        setDistrictId(districts[0].id);
      }
    }
  }, [isOpen, initialMode, pendingUser, pendingToken, districts, districtId]);

  if (!isOpen) return null;

  const toggleItem = (list: string[], code: string, setter: (next: string[]) => void) => {
    if (list.includes(code)) {
      if (list.length === 1) return;
      setter(list.filter((c) => c !== code));
    } else {
      setter([...list, code]);
    }
  };

  const handleAddRegistrationPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    const remainingSlots = Math.max(0, 5 - pendingFarmPhotos.length);
    const selected = Array.from(files).slice(0, remainingSlots);
    const nextItems: Array<{ file: File; preview: string }> = [];
    for (const f of selected) {
      try {
        const compressed = await compressImageFile(f, 1280, 0.82);
        nextItems.push({ file: compressed, preview: URL.createObjectURL(compressed) });
      } catch {
        // Ignorar archivo inválido
      }
    }
    if (nextItems.length > 0) {
      setPendingFarmPhotos((prev) => [...prev, ...nextItems].slice(0, 5));
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.login(identifier.trim(), loginPassword, rememberDevice);
      if (res.user.verification_status === 'PENDING') {
        setActiveToken(res.access_token);
        setActiveUser(res.user);
        onAuthSuccess(res.access_token, res.user, true, rememberDevice);
        setTab('verify');
      } else {
        onAuthSuccess(res.access_token, res.user, false, rememberDevice);
        onClose();
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo iniciar sesión.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const payload: Record<string, unknown> = {
        full_name: fullName.trim(),
        email: email.trim(),
        password,
        role,
        dni: dni.trim(),
        whatsapp_phone: whatsapp.trim(),
        district_id: districtId || (districts[0]?.id ?? null),
      };
      if (role === 'PRODUCER') {
        payload.farm_name = farmName.trim();
        payload.community_name = communityName.trim();
        payload.ruc = ruc.trim() || null;
        payload.experience_years = Number(experienceYears) || 0;
        payload.hectares = hectares.trim() ? Number(hectares) : null;
        payload.address_reference = addressReference.trim();
        payload.bio = bio.trim();
        payload.delivery_modes = deliveryModes;
        payload.payment_methods = paymentMethods;
      }

      if (!termsAccepted) {
        setError('Debes aceptar los Términos y Condiciones para crear tu cuenta.');
        setLoading(false);
        return;
      }
      const res = await api.register(payload);
      let finalUser = res.user;

      if (role === 'PRODUCER' && pendingFarmPhotos.length > 0) {
        const uploadedUrls: string[] = [];
        for (const item of pendingFarmPhotos) {
          try {
            const up = await api.uploadImage(item.file, res.access_token);
            uploadedUrls.push(up.url);
          } catch {
            // No bloquear registro si una foto falla
          }
        }
        if (uploadedUrls.length > 0) {
          try {
            finalUser = await api.updateMyProducerProfile(
              { farm_photos: uploadedUrls },
              res.access_token
            );
          } catch {
            // noop
          }
        }
        setPendingFarmPhotos([]);
      }

      if (finalUser.verification_status === 'PENDING') {
        setActiveToken(res.access_token);
        setActiveUser(finalUser);
        onAuthSuccess(res.access_token, finalUser, true, true);
        setTab('verify');
      } else {
        onAuthSuccess(res.access_token, finalUser, false, true);
        onClose();
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error al registrar la cuenta.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="auth-modal-title">
      <div className="modal-card modal-wide">
        <div className="modal-header">
          <div className="auth-modal-brand">
            <img src="/images/logo-qhatuagro.png" alt="QhatuAgro" className="auth-modal-logo" />
            <div>
              <h2 id="auth-modal-title">
                {tab === 'verify'
                  ? 'Paso 2: Verificación de Identidad'
                  : tab === 'register'
                    ? 'Crear cuenta en QhatuAgro'
                    : 'Ingresar a QhatuAgro'}
              </h2>
              <p className="muted-sm">
                {tab === 'verify'
                  ? `Cuenta creada para ${activeUser?.full_name || 'ti'}. Completa tu verificación para operar.`
                  : 'Comercio directo del Valle del Mantaro.'}
              </p>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        {tab !== 'verify' && (
          <div className="tab-switcher">
            <button
              type="button"
              className={`tab-pill ${tab === 'login' ? 'active' : ''}`}
              onClick={() => {
                setError(null);
                setTab('login');
              }}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              className={`tab-pill ${tab === 'register' ? 'active' : ''}`}
              onClick={() => {
                setError(null);
                setTab('register');
              }}
            >
              Crear cuenta
            </button>
          </div>
        )}

        {error && <div className="alert-danger">{error}</div>}

        {tab === 'login' && (
          <form onSubmit={handleLogin} className="stack-form">
            <label className="field">
              <span>Correo electrónico o DNI (8 dígitos)</span>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="tu@correo.com o 71234567"
              />
            </label>

            <label className="field">
              <span>Contraseña</span>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="••••••••"
              />
            </label>

            <label className="consent-checkbox">
              <input
                type="checkbox"
                checked={rememberDevice}
                onChange={(e) => setRememberDevice(e.target.checked)}
              />
              <span>Mantener sesión guardada en este dispositivo (30 días)</span>
            </label>

            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Ingresando...' : 'Ingresar a mi cuenta'}
            </button>
          </form>
        )}

        {tab === 'register' && (
          <form onSubmit={handleRegister} className="stack-form">
            <div className="role-selector-grid">
              <button
                type="button"
                className={`role-card ${role === 'CONSUMER' ? 'selected' : ''}`}
                onClick={() => setRole('CONSUMER')}
              >
                <UserCheck size={20} />
                <div>
                  <strong>Soy Consumidor / Comprador</strong>
                  <span>Ver WhatsApp de productores y negociar cosechas</span>
                </div>
              </button>
              <button
                type="button"
                className={`role-card ${role === 'PRODUCER' ? 'selected' : ''}`}
                onClick={() => setRole('PRODUCER')}
              >
                <Sprout size={20} />
                <div>
                  <strong>Soy Productor Agrícola</strong>
                  <span>Crear mi perfil de chacra y publicar mis productos</span>
                </div>
              </button>
            </div>

            <div className="form-grid-2">
              <label className="field">
                <span>Nombre completo (igual al DNI)</span>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ej. Marisol Quispe Huamán"
                />
              </label>

              <label className="field">
                <span>DNI (8 dígitos, único por cuenta)</span>
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  maxLength={8}
                  pattern="\d{8}"
                  value={dni}
                  onChange={(e) => setDni(e.target.value.replace(/\D/g, ''))}
                  placeholder="71234567"
                />
              </label>

              <label className="field">
                <span>WhatsApp (Perú, 9 dígitos)</span>
                <PhoneInputPE value={whatsapp} onChange={setWhatsapp} required />
              </label>

              <label className="field">
                <span>Distrito principal</span>
                <select
                  value={districtId}
                  onChange={(e) => setDistrictId(Number(e.target.value))}
                >
                  {districts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.province})
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Correo electrónico</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nombre@correo.com"
                />
              </label>

              <label className="field">
                <span>Contraseña (mínimo 8 caracteres)</span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 8 caracteres"
                />
              </label>
            </div>

            {role === 'PRODUCER' && (
              <div className="producer-reg-box">
                <h3>Datos de tu Chacra o Parcela</h3>
                <div className="form-grid-2">
                  <label className="field">
                    <span>Nombre de chacra / fundo / asociación</span>
                    <input
                      type="text"
                      required
                      value={farmName}
                      onChange={(e) => setFarmName(e.target.value)}
                      placeholder="Ej. Fundo Santa Rosa"
                    />
                  </label>
                  <label className="field">
                    <span>Comunidad campesina o anexo</span>
                    <input
                      type="text"
                      value={communityName}
                      onChange={(e) => setCommunityName(e.target.value)}
                      placeholder="Ej. Anexo La Libertad"
                    />
                  </label>
                  <label className="field">
                    <span>RUC (opcional, 11 dígitos)</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={11}
                      value={ruc}
                      onChange={(e) => setRuc(e.target.value.replace(/\D/g, ''))}
                      placeholder="Opcional: 10... o 20..."
                    />
                  </label>
                  <label className="field">
                    <span>Años de experiencia</span>
                    <input
                      type="number"
                      min={0}
                      max={80}
                      value={experienceYears}
                      onChange={(e) => setExperienceYears(e.target.value)}
                    />
                  </label>
                  <label className="field">
                    <span>Área cultivada (hectáreas, opcional)</span>
                    <input
                      type="number"
                      step="0.1"
                      min={0}
                      value={hectares}
                      onChange={(e) => setHectares(e.target.value)}
                      placeholder="Ej. 2.5"
                    />
                  </label>
                  <label className="field">
                    <span>Referencia de ubicación</span>
                    <input
                      type="text"
                      value={addressReference}
                      onChange={(e) => setAddressReference(e.target.value)}
                      placeholder="Ej. A 10 min de la plaza de Sicaya"
                    />
                  </label>
                </div>

                <label className="field">
                  <span>Presentación breve de tu producción</span>
                  <textarea
                    rows={2}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Qué cultivas, época de cosecha y cómo trabajas tu tierra..."
                  />
                </label>

                <div className="form-grid-2">
                  <div className="field">
                    <span>Modalidades de entrega</span>
                    <div className="chip-check-group">
                      {Object.entries(DELIVERY_LABELS).map(([code, label]) => (
                        <button
                          key={code}
                          type="button"
                          className={`chip-toggle ${deliveryModes.includes(code) ? 'active' : ''}`}
                          onClick={() => toggleItem(deliveryModes, code, setDeliveryModes)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="field">
                    <span>Medios de pago que aceptas</span>
                    <div className="chip-check-group">
                      {Object.entries(PAYMENT_LABELS).map(([code, label]) => (
                        <button
                          key={code}
                          type="button"
                          className={`chip-toggle ${paymentMethods.includes(code) ? 'active' : ''}`}
                          onClick={() => toggleItem(paymentMethods, code, setPaymentMethods)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="field">
                  <span>Fotos de tu chacra o productos (opcional — también puedes adjuntarlas después)</span>
                  <div className="upload-photos-row">
                    {pendingFarmPhotos.map((item, idx) => (
                      <div key={item.preview + idx} className="uploaded-thumb-item">
                        <img src={item.preview} alt={`Foto chacra ${idx + 1}`} />
                        <button
                          type="button"
                          onClick={() =>
                            setPendingFarmPhotos((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label="Quitar foto"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                    {pendingFarmPhotos.length < 5 && (
                      <label className="add-photo-tile">
                        <Camera size={18} />
                        <span>Agregar foto</span>
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          onChange={(e) => handleAddRegistrationPhotos(e.target.files)}
                        />
                      </label>
                    )}
                  </div>
                </div>
              </div>
            )}

            <label className="consent-checkbox">
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => setTermsAccepted(e.target.checked)}
                required
              />
              <span>
                He leído y acepto los{' '}
                <a
                  href="/?view=terminos"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-link-btn"
                >
                  Términos y Condiciones y Política de Privacidad
                </a>{' '}
                de QhatuAgro.
              </span>
            </label>

            <button type="submit" className="btn btn-primary" disabled={loading || !termsAccepted}>
              <ShieldCheck size={17} />
              {loading ? 'Registrando...' : 'Crear mi cuenta'}
            </button>
          </form>
        )}

        {tab === 'verify' && activeToken && activeUser && (
          <FaceScanBeta
            token={activeToken}
            userRole={activeUser.role}
            onVerified={(verifiedUser) => {
              onKycCompleted(verifiedUser);
              onClose();
            }}
            onCancel={onClose}
          />
        )}
      </div>
    </div>
  );
}
