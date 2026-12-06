import { useEffect, useState } from 'react';
import {
  BadgeCheck,
  Flag,
  Lock,
  MapPin,
  MessageCircle,
  Phone,
  Star,
  User as UserIcon,
  X,
} from 'lucide-react';
import { api, ApiError } from '../services/api';
import type { HarvestItem, ProducerPublicDetail, UserMe } from '../types/api';
import { DELIVERY_LABELS, formatPen, PAYMENT_LABELS, UNIT_SHORT } from '../utils/labels';
import { LocationMap } from './LocationMap';

interface ProducerProfileModalProps {
  producerId: number | null;
  currentUser: UserMe | null;
  token: string | null;
  onClose: () => void;
  onSelectHarvest: (harvest: HarvestItem) => void;
  onRequireAuth: (mode: 'login' | 'register' | 'verify') => void;
  onOpenReport: (producerId: number, producerName: string) => void;
}

export function ProducerProfileModal({
  producerId,
  currentUser,
  token,
  onClose,
  onSelectHarvest,
  onRequireAuth,
  onOpenReport,
}: ProducerProfileModalProps) {
  const [detail, setDetail] = useState<ProducerPublicDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!producerId) {
      setDetail(null);
      return;
    }
    setLoading(true);
    setError(null);
    api
      .getProducerDetail(producerId, token)
      .then((res) => setDetail(res))
      .catch((err) => setError(err instanceof ApiError ? err.message : 'No se pudo cargar el perfil.'))
      .finally(() => setLoading(false));
  }, [producerId, token]);

  if (!producerId) return null;

  const isVerifiedViewer =
    currentUser !== null &&
    (currentUser.verification_status === 'VERIFIED_BETA' || currentUser.role === 'ADMIN');

  const directWaUrl =
    detail?.whatsapp_phone
      ? `https://wa.me/${detail.whatsapp_phone.replace(/\D/g, '')}?text=${encodeURIComponent(
          `Hola ${detail.full_name}, vi tu perfil verificado en AgroMantaro y quiero consultar por tus cosechas.`
        )}`
      : null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="producer-modal-title">
      <div className="modal-card modal-xl">
        <div className="modal-header">
          <div>
            <h2 id="producer-modal-title">{detail ? detail.farm_name || detail.full_name : 'Perfil del Productor'}</h2>
            <p className="muted-sm">Productor directo del Valle del Mantaro</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        {loading && <p className="muted-sm">Cargando perfil verificado...</p>}
        {error && <div className="alert-danger">{error}</div>}

        {detail && (
          <div className="producer-profile-body">
            <div className="producer-hero-card">
              <div className="avatar-lg">
                {detail.avatar_url ? (
                  <img src={detail.avatar_url} alt={detail.full_name} />
                ) : (
                  <UserIcon size={30} />
                )}
              </div>
              <div className="producer-hero-info">
                <div className="verified-row">
                  <h3>{detail.full_name}</h3>
                  <span className="badge badge-verified">
                    <BadgeCheck size={15} /> Identidad Verificada (DNI + Face Scan Beta)
                  </span>
                </div>
                <p className="muted-sm">
                  <MapPin size={14} style={{ verticalAlign: 'text-bottom' }} />{' '}
                  {detail.district_name || 'Valle del Mantaro'}
                  {detail.community_name ? ` • Comunidad / Anexo: ${detail.community_name}` : ''}
                  {detail.address_reference ? ` • ${detail.address_reference}` : ''}
                </p>
                <div className="producer-stats-row">
                  <span>
                    <Star size={15} className="star-icon" />{' '}
                    <strong>{detail.rating_count > 0 ? detail.rating_avg.toFixed(1) : 'Nuevo'}</strong> (
                    {detail.rating_count} reseñas)
                  </span>
                  <span>• {detail.completed_deals_count} tratos concretados</span>
                  <span>• {detail.experience_years} años de experiencia</span>
                  {detail.hectares ? <span>• {detail.hectares} ha</span> : null}
                  {detail.ruc ? <span>• RUC {detail.ruc}</span> : null}
                </div>
                {detail.bio && <p className="producer-bio">{detail.bio}</p>}

                <div className="chips-wrap" style={{ marginTop: '0.5rem' }}>
                  {detail.delivery_modes.map((m) => (
                    <span key={m} className="tag-chip">
                      {DELIVERY_LABELS[m] || m}
                    </span>
                  ))}
                  {detail.payment_methods.map((p) => (
                    <span key={p} className="tag-chip">
                      Pago: {PAYMENT_LABELS[p] || p}
                    </span>
                  ))}
                </div>
              </div>

              <div className="producer-hero-cta">
                {detail.contact_locked || !directWaUrl ? (
                  <div className="locked-inline-cta">
                    <Lock size={16} />
                    <span>WhatsApp solo para verificados</span>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() =>
                        onRequireAuth(currentUser?.verification_status === 'PENDING' ? 'verify' : 'register')
                      }
                    >
                      Verificarme
                    </button>
                  </div>
                ) : (
                  <>
                    <a
                      href={directWaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-whatsapp btn-sm"
                    >
                      <MessageCircle size={16} /> WhatsApp directo
                    </a>
                    <a href={`tel:${detail.whatsapp_phone}`} className="btn btn-secondary btn-sm">
                      <Phone size={15} /> {detail.whatsapp_phone}
                    </a>
                  </>
                )}

                {isVerifiedViewer && currentUser?.id !== detail.id && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm danger-text"
                    onClick={() => onOpenReport(detail.id, detail.full_name)}
                  >
                    <Flag size={14} /> Reportar perfil
                  </button>
                )}
              </div>
            </div>

            <div className="profile-two-col">
              <div>
                <h4>Ubicación aproximada en el Valle del Mantaro</h4>
                <LocationMap
                  centerLat={detail.latitude || -12.0651}
                  centerLng={detail.longitude || -75.2049}
                  zoom={13}
                  height={230}
                  markers={[
                    {
                      id: detail.id,
                      lat: detail.latitude || -12.0651,
                      lng: detail.longitude || -75.2049,
                      title: detail.farm_name || detail.full_name,
                      subtitle: detail.district_name || 'Valle del Mantaro',
                    },
                  ]}
                />
              </div>

              <div>
                <h4>Fotos de su chacra y parcela ({detail.farm_photos.length})</h4>
                {detail.farm_photos.length === 0 ? (
                  <div className="empty-inline">Este productor aún no ha cargado fotos adicionales de su parcela.</div>
                ) : (
                  <div className="farm-gallery-grid">
                    {detail.farm_photos.map((url, idx) => (
                      <img key={url + idx} src={url} alt={`Chacra ${idx + 1}`} className="farm-gallery-img" />
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div>
              <h4>Cosechas activas de este productor ({detail.harvests.length})</h4>
              {detail.harvests.length === 0 ? (
                <div className="empty-inline">Sin cosechas activas publicadas hoy.</div>
              ) : (
                <div className="mini-harvests-grid">
                  {detail.harvests.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      className="mini-harvest-card"
                      onClick={() => onSelectHarvest(h)}
                    >
                      <img
                        src={h.images[0]?.image_url || '/images/mantaro-hero.jpg'}
                        alt={h.title}
                      />
                      <div>
                        <strong>{h.title}</strong>
                        <span className="muted-sm">{h.category_name}</span>
                        <span className="price-inline tabular">
                          {formatPen(h.price_per_unit)} / {UNIT_SHORT[h.unit_type] || h.unit_type}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4>Reseñas de compradores verificados ({detail.reviews.length})</h4>
              {detail.reviews.length === 0 ? (
                <div className="empty-inline">Aún no tiene calificaciones registradas.</div>
              ) : (
                <div className="reviews-list">
                  {detail.reviews.map((rev) => (
                    <div key={rev.id} className="review-card">
                      <div className="review-top">
                        <strong>{rev.buyer_name}</strong>
                        <span className="review-stars">
                          {'★'.repeat(rev.rating)}
                          {'☆'.repeat(5 - rev.rating)}
                        </span>
                      </div>
                      {rev.comment && <p>{rev.comment}</p>}
                      <span className="muted-sm">
                        {new Date(rev.created_at).toLocaleDateString('es-PE')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
