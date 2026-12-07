import { useState, type FormEvent } from 'react';
import { BadgeCheck, CheckCircle2, ShieldCheck, Upload, User as UserIcon } from 'lucide-react';
import { PhoneInputPE } from '../components/PhoneInputPE';
import { api, ApiError } from '../services/api';
import type { District, UserMe } from '../types/api';
import { compressImageFile } from '../utils/imageCompress';

interface ConsumerProfilePageProps {
  currentUser: UserMe;
  token: string;
  districts: District[];
  onUserUpdated: (user: UserMe) => void;
  onRequireVerify: () => void;
}

export function ConsumerProfilePage({
  currentUser,
  token,
  districts,
  onUserUpdated,
  onRequireVerify,
}: ConsumerProfilePageProps) {
  const [fullName, setFullName] = useState(currentUser.full_name);
  const [whatsapp, setWhatsapp] = useState(currentUser.whatsapp_phone);
  const [districtId, setDistrictId] = useState<number>(
    currentUser.district_id || districts[0]?.id || 1
  );
  const [avatarUrl, setAvatarUrl] = useState(currentUser.avatar_url || '');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const isVerified = currentUser.verification_status === 'VERIFIED_BETA';

  const handleUploadAvatar = async (file: File | undefined) => {
    if (!file) return;
    setUploadingAvatar(true);
    setFeedback(null);
    try {
      const compressed = await compressImageFile(file, 800, 0.84);
      const uploaded = await api.uploadImage(compressed, token);
      setAvatarUrl(uploaded.url);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'No se pudo subir la foto de perfil.',
      });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await api.updateMyProfile(
        {
          full_name: fullName.trim(),
          whatsapp_phone: whatsapp.trim(),
          district_id: districtId,
          avatar_url: avatarUrl || null,
        },
        token
      );
      onUserUpdated(updated);
      setFeedback({ type: 'ok', text: 'Tus datos personales se actualizaron correctamente.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'No se pudieron guardar tus cambios.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page-container">
      <div className="section-head-row">
        <div>
          <h2>Mi Perfil de Consumidor</h2>
          <p className="muted-sm">
            Actualiza tu nombre, WhatsApp de contacto, distrito y foto de perfil.
          </p>
        </div>
      </div>

      {!isVerified && currentUser.verification_status === 'PENDING' && (
        <div className="alert-warn" style={{ marginBottom: '1rem' }}>
          <span>
            Tu cuenta aún no está verificada. Completa la verificación de identidad para contactar
            productores por WhatsApp.
          </span>
          <button type="button" className="btn btn-primary btn-sm" onClick={onRequireVerify}>
            Verificarme ahora
          </button>
        </div>
      )}

      {feedback && (
        <div
          className={feedback.type === 'ok' ? 'alert-info' : 'alert-danger'}
          style={{ marginBottom: '1rem' }}
        >
          {feedback.text}
        </div>
      )}

      <form onSubmit={handleSave} className="panel-card stack-form" style={{ maxWidth: 720 }}>
        <div className="producer-mini-top">
          <div className="avatar-lg">
            {avatarUrl ? (
              <img src={avatarUrl} alt={fullName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              <UserIcon size={30} />
            )}
          </div>
          <div>
            <strong>{currentUser.full_name}</strong>
            <div className="muted-sm">
              {currentUser.email} • DNI {currentUser.dni_masked}
            </div>
            <div style={{ marginTop: '0.25rem' }}>
              {isVerified ? (
                <span className="badge badge-verified">
                  <BadgeCheck size={13} /> Cuenta verificada
                </span>
              ) : (
                <span className="badge badge-warn">
                  <ShieldCheck size={13} /> {currentUser.verification_status}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="form-grid-2">
          <label className="field">
            <span>Nombre completo</span>
            <input
              type="text"
              required
              minLength={3}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </label>

          <label className="field">
            <span>WhatsApp de contacto (+51)</span>
            <PhoneInputPE required value={whatsapp} onChange={setWhatsapp} />
          </label>

          <label className="field">
            <span>Distrito</span>
            <select value={districtId} onChange={(e) => setDistrictId(Number(e.target.value))}>
              {districts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.province})
                </option>
              ))}
            </select>
          </label>

          <div className="field">
            <span>Foto de perfil (opcional)</span>
            <div className="row-gap-sm">
              <label className="btn btn-ghost btn-sm file-btn-label">
                <Upload size={15} /> {uploadingAvatar ? 'Subiendo...' : 'Cambiar foto'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleUploadAvatar(e.target.files?.[0])}
                />
              </label>
              {avatarUrl && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setAvatarUrl('')}
                >
                  Quitar
                </button>
              )}
            </div>
          </div>
        </div>

        <div>
          <button type="submit" className="btn btn-primary" disabled={saving || uploadingAvatar}>
            <CheckCircle2 size={17} /> {saving ? 'Guardando...' : 'Guardar cambios'}
          </button>
        </div>
      </form>
    </div>
  );
}
