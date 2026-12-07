import { useState, type FormEvent } from 'react';
import {
  BadgeCheck,
  Calendar,
  Flag,
  Lock,
  MapPin,
  MessageCircle,
  Phone,
  ShieldAlert,
  Star,
  User as UserIcon,
  X,
} from 'lucide-react';
import { api, ApiError } from '../services/api';
import type { ContactInquiry, HarvestItem, UserMe } from '../types/api';
import { DELIVERY_LABELS, formatPen, PAYMENT_LABELS, UNIT_SHORT } from '../utils/labels';

interface HarvestDetailModalProps {
  harvest: HarvestItem | null;
  currentUser: UserMe | null;
  token: string | null;
  onClose: () => void;
  onOpenProducer: (producerId: number) => void;
  onRequireAuth: (mode: 'login' | 'register' | 'verify') => void;
  onOpenReport: (producerId: number, producerName: string, harvestId: number, harvestTitle: string) => void;
  onInquiryCreated: (inquiry: ContactInquiry) => void;
}

export function HarvestDetailModal({
  harvest,
  currentUser,
  token,
  onClose,
  onOpenProducer,
  onRequireAuth,
  onOpenReport,
  onInquiryCreated,
}: HarvestDetailModalProps) {
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [qty, setQty] = useState('1');
  const [delivery, setDelivery] = useState('RECOJO_CHACRA');
  const [payment, setPayment] = useState('YAPE');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdInquiry, setCreatedInquiry] = useState<ContactInquiry | null>(null);

  if (!harvest) return null;

  const isVerified =
    currentUser !== null &&
    (currentUser.verification_status === 'VERIFIED_BETA' || currentUser.role === 'ADMIN');
  const isOwner = currentUser?.id === harvest.producer_id;

  const photos = harvest.images.map((img) => img.image_url);
  const activePhoto = photos[activePhotoIdx] || '/images/mantaro-hero.jpg';
  const unitLabel = UNIT_SHORT[harvest.unit_type] || harvest.unit_type;
  const parsedQty = Math.max(Number(qty) || harvest.min_order_quantity || 1, 0);
  const estimatedTotal = parsedQty * harvest.price_per_unit;

  const handleSubmitInquiry = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSubmitting(true);
    setError(null);
    try {
      const inquiry = await api.createInquiry(
        {
          harvest_id: harvest.id,
          requested_quantity: Number(qty) || harvest.min_order_quantity,
          preferred_delivery: delivery,
          preferred_payment: payment,
          message: message.trim(),
          channel: 'WHATSAPP',
        },
        token
      );
      setCreatedInquiry(inquiry);
      onInquiryCreated(inquiry);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo registrar la intención de compra.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="harvest-modal-title">
      <div className="modal-card modal-xl">
        <div className="modal-header">
          <div>
            <span className="pill-category">{harvest.category_name}</span>
            <h2 id="harvest-modal-title">{harvest.title}</h2>
            <p className="muted-sm">
              <MapPin size={14} style={{ verticalAlign: 'text-bottom' }} /> {harvest.district_name},
              Valle del Mantaro {harvest.variety ? `• Variedad: ${harvest.variety}` : ''}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <div className="harvest-detail-layout">
          <div className="harvest-media-col">
            <img src={activePhoto} alt={harvest.title} className="harvest-hero-img" />
            {photos.length > 1 && (
              <div className="thumb-strip">
                {photos.map((url, idx) => (
                  <button
                    key={url + idx}
                    type="button"
                    className={`thumb-btn ${idx === activePhotoIdx ? 'active' : ''}`}
                    onClick={() => setActivePhotoIdx(idx)}
                  >
                    <img src={url} alt={`Foto ${idx + 1}`} />
                  </button>
                ))}
              </div>
            )}

            <div className="producer-mini-card">
              <div className="producer-mini-top">
                <div className="avatar-circle">
                  {harvest.producer.avatar_url ? (
                    <img src={harvest.producer.avatar_url} alt={harvest.producer.full_name} />
                  ) : (
                    <UserIcon size={20} />
                  )}
                </div>
                <div style={{ flex: 1 }}>
                  <div className="verified-row">
                    <strong>{harvest.producer.full_name}</strong>
                    <span className="badge badge-verified">
                      <BadgeCheck size={14} /> Verificado
                    </span>
                  </div>
                  <p className="muted-sm">
                    {harvest.producer.farm_name || 'Productor directo'}
                    {harvest.producer.community_name ? ` — ${harvest.producer.community_name}` : ''}
                  </p>
                  <p className="muted-sm">
                    <Star size={14} className="star-icon" />{' '}
                    {harvest.producer.rating_count > 0
                      ? `${harvest.producer.rating_avg.toFixed(1)} (${harvest.producer.rating_count} reseñas)`
                      : 'Sin reseñas aún'}{' '}
                    • {harvest.producer.completed_deals_count} tratos concretados
                  </p>
                </div>
              </div>
              <div className="producer-mini-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onOpenProducer(harvest.producer_id)}
                >
                  Ver perfil y mapa de la chacra
                </button>
                {isVerified && !isOwner && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm danger-text"
                    onClick={() =>
                      onOpenReport(
                        harvest.producer_id,
                        harvest.producer.full_name,
                        harvest.id,
                        harvest.title
                      )
                    }
                  >
                    <Flag size={14} /> Reportar
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="harvest-info-col">
            <div className="price-callout">
              <div>
                <span className="muted-sm">Precio referencial</span>
                <div className="price-big tabular">
                  {formatPen(harvest.price_per_unit)} <span>/ {unitLabel}</span>
                </div>
              </div>
              {harvest.is_negotiable && <span className="badge badge-ok">Precio negociable</span>}
            </div>

            <div className="specs-grid">
              <div>
                <span className="spec-label">Disponible</span>
                <strong className="tabular">
                  {harvest.available_quantity} {unitLabel}
                </strong>
              </div>
              <div>
                <span className="spec-label">Pedido mínimo</span>
                <strong className="tabular">
                  {harvest.min_order_quantity} {unitLabel}
                </strong>
              </div>
              <div>
                <span className="spec-label">Calidad</span>
                <strong>{harvest.quality_grade}</strong>
              </div>
              <div>
                <span className="spec-label">Fecha de cosecha</span>
                <strong>
                  <Calendar size={13} style={{ verticalAlign: 'text-bottom' }} /> {harvest.harvest_date}
                </strong>
              </div>
            </div>

            {harvest.description && <p className="harvest-desc">{harvest.description}</p>}

            {harvest.features && harvest.features.length > 0 && (
              <div className="tags-block">
                <div>
                  <span className="spec-label">Características de la cosecha</span>
                  <div className="chips-wrap">
                    {harvest.features.map((feat) => (
                      <span key={feat} className="feature-mini-chip">
                        {feat}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="tags-block">
              <div>
                <span className="spec-label">Entregas disponibles</span>
                <div className="chips-wrap">
                  {harvest.delivery_modes.map((m) => (
                    <span key={m} className="tag-chip">
                      {DELIVERY_LABELS[m] || m}
                    </span>
                  ))}
                </div>
              </div>
              <div>
                <span className="spec-label">Medios de pago aceptados</span>
                <div className="chips-wrap">
                  {harvest.payment_methods.map((p) => (
                    <span key={p} className="tag-chip">
                      {PAYMENT_LABELS[p] || p}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="negotiation-box">
              {!isVerified ? (
                <div className="contact-locked-box">
                  <Lock size={22} />
                  <div>
                    <strong>WhatsApp y teléfono protegidos</strong>
                    <p className="muted-sm">
                      {currentUser?.verification_status === 'PENDING'
                        ? 'Completa la verificación de tu cuenta para contactar al productor.'
                        : currentUser?.verification_status === 'SUSPENDED'
                          ? 'Tu cuenta está suspendida temporalmente por revisión de seguridad.'
                          : 'Inicia sesión o regístrate para ver el WhatsApp y negociar directamente.'}
                    </p>
                    {currentUser?.verification_status === 'PENDING' ? (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => onRequireAuth('verify')}
                      >
                        Completar verificación
                      </button>
                    ) : !currentUser ? (
                      <div className="row-gap-sm">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => onRequireAuth('register')}
                        >
                          Verificarme para negociar
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => onRequireAuth('login')}
                        >
                          Ya tengo cuenta
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : isOwner ? (
                <div className="alert-info">
                  Esta es tu propia publicación. Edita stock o precio desde la pestaña <strong>Mi Chacra</strong>.
                </div>
              ) : createdInquiry ? (
                <div className="whatsapp-unlocked-card">
                  <div className="verified-row">
                    <BadgeCheck size={20} />
                    <strong>Intención registrada — Contacto desbloqueado</strong>
                  </div>
                  <p className="muted-sm">
                    WhatsApp del productor: <strong>{createdInquiry.producer_whatsapp}</strong> (Total
                    estimado: <strong className="tabular">{formatPen(createdInquiry.estimated_total_pen)}</strong>)
                  </p>
                  <div className="whatsapp-cta-row">
                    <a
                      href={createdInquiry.whatsapp_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-whatsapp"
                    >
                      <MessageCircle size={18} /> Abrir WhatsApp con mensaje listo
                    </a>
                    <a href={createdInquiry.tel_url} className="btn btn-secondary">
                      <Phone size={17} /> Llamar
                    </a>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmitInquiry} className="stack-form">
                  <div className="negotiation-head">
                    <strong>Negociar directo por WhatsApp</strong>
                    <span className="muted-sm">
                      Registra tu pedido para llevar historial y poder calificar al productor.
                    </span>
                  </div>
                  {error && <div className="alert-danger">{error}</div>}
                  <div className="form-grid-2">
                    <label className="field">
                      <span>Cantidad ({unitLabel})</span>
                      <input
                        type="number"
                        step="any"
                        min={harvest.min_order_quantity}
                        max={harvest.available_quantity}
                        required
                        value={qty}
                        onChange={(e) => setQty(e.target.value)}
                      />
                    </label>
                    <div className="field">
                      <span>Precio del productor / Total estimado</span>
                      <div
                        className="panel-card tabular"
                        style={{ padding: '0.5rem 0.7rem', background: 'var(--bg-canvas)' }}
                      >
                        <strong>{formatPen(harvest.price_per_unit)}</strong> / {unitLabel}
                        <div className="muted-sm">
                          Total estimado: <strong>{formatPen(estimatedTotal)}</strong>
                        </div>
                      </div>
                    </div>
                    <label className="field">
                      <span>Entrega preferida</span>
                      <select value={delivery} onChange={(e) => setDelivery(e.target.value)}>
                        {(harvest.delivery_modes.length > 0
                          ? harvest.delivery_modes
                          : Object.keys(DELIVERY_LABELS)
                        ).map((code) => (
                          <option key={code} value={code}>
                            {DELIVERY_LABELS[code] || code}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      <span>Forma de pago</span>
                      <select value={payment} onChange={(e) => setPayment(e.target.value)}>
                        {(harvest.payment_methods.length > 0
                          ? harvest.payment_methods
                          : Object.keys(PAYMENT_LABELS)
                        ).map((code) => (
                          <option key={code} value={code}>
                            {PAYMENT_LABELS[code] || code}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <label className="field">
                    <span>Mensaje rápido para el productor</span>
                    <input
                      type="text"
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Ej. Hola, ¿tienes disponibilidad para recoger mañana?"
                    />
                  </label>
                  <button type="submit" className="btn btn-whatsapp" disabled={submitting}>
                    <MessageCircle size={18} />
                    {submitting ? 'Generando enlace...' : 'Registrar pedido y abrir WhatsApp'}
                  </button>
                  <p className="safety-tip">
                    <ShieldAlert size={14} /> Consejo: acuerda pago contra entrega o verifica el producto antes de transferir.
                  </p>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
