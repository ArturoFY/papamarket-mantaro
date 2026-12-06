import { useState } from 'react';
import { Flag, MessageCircle, Phone, Star } from 'lucide-react';
import { api, ApiError } from '../services/api';
import type { ContactInquiry } from '../types/api';
import {
  DELIVERY_LABELS,
  formatPen,
  INQUIRY_STATUS_LABELS,
  PAYMENT_LABELS,
  UNIT_SHORT,
} from '../utils/labels';

interface DealsPageProps {
  sentInquiries: ContactInquiry[];
  token: string;
  onRefresh: () => void;
  onOpenReport: (producerId: number, producerName: string, harvestId: number, harvestTitle: string) => void;
  onSelectProducer: (producerId: number) => void;
}

export function DealsPage({
  sentInquiries,
  token,
  onRefresh,
  onOpenReport,
  onSelectProducer,
}: DealsPageProps) {
  const [reviewingId, setReviewingId] = useState<number | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmitReview = async (inquiryId: number) => {
    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      await api.createReview({ inquiry_id: inquiryId, rating, comment: comment.trim() }, token);
      setReviewingId(null);
      setComment('');
      setRating(5);
      setMessage('¡Gracias! Tu reseña verificada ya suma a la reputación del productor.');
      onRefresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo enviar tu reseña.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (inquiryId: number) => {
    try {
      await api.updateInquiryStatus(inquiryId, { status: 'CANCELLED' }, token);
      onRefresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo cancelar la solicitud.');
    }
  };

  return (
    <div className="page-container">
      <div className="section-head-row">
        <div>
          <h2>Mis Negociaciones por WhatsApp</h2>
          <p className="muted-sm">
            Retoma tus chats, califica al productor tras recibir tu cosecha o reporta cualquier irregularidad.
          </p>
        </div>
      </div>

      {message && <div className="alert-info">{message}</div>}
      {error && <div className="alert-danger">{error}</div>}

      {sentInquiries.length === 0 ? (
        <div className="empty-state-card">
          <MessageCircle size={32} />
          <h3>Todavía no has contactado a ningún productor</h3>
          <p className="muted-sm">
            Explora el catálogo de cosechas, elige un producto y presiona “Registrar pedido y abrir WhatsApp”.
          </p>
        </div>
      ) : (
        <div className="inquiries-list">
          {sentInquiries.map((inq) => (
            <div key={inq.id} className="inquiry-card">
              <div className="inquiry-top">
                <div>
                  <strong>{inq.harvest_title}</strong>
                  <p className="muted-sm">
                    Productor:{' '}
                    <button
                      type="button"
                      className="text-link-btn"
                      onClick={() => onSelectProducer(inq.producer_id)}
                    >
                      {inq.producer_farm_name || inq.producer_name}
                    </button>{' '}
                    • WhatsApp: <strong>{inq.producer_whatsapp}</strong>
                  </p>
                  <p className="muted-sm">
                    Cantidad:{' '}
                    <strong className="tabular">
                      {inq.requested_quantity} {UNIT_SHORT[inq.harvest_unit_type] || inq.harvest_unit_type}
                    </strong>{' '}
                    • Total referencial:{' '}
                    <strong className="tabular">{formatPen(inq.estimated_total_pen)}</strong>
                  </p>
                  <p className="muted-sm">
                    Entrega: {DELIVERY_LABELS[inq.preferred_delivery] || inq.preferred_delivery} • Pago:{' '}
                    {PAYMENT_LABELS[inq.preferred_payment] || inq.preferred_payment}
                  </p>
                </div>
                <span
                  className={`badge ${
                    inq.status === 'COMPLETED'
                      ? 'badge-ok'
                      : inq.status === 'CANCELLED'
                        ? 'badge-danger'
                        : 'badge-info'
                  }`}
                >
                  {INQUIRY_STATUS_LABELS[inq.status] || inq.status}
                </span>
              </div>

              <div className="inquiry-actions">
                <a
                  href={inq.whatsapp_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-whatsapp btn-sm"
                >
                  <MessageCircle size={15} /> Abrir WhatsApp
                </a>
                <a href={inq.tel_url} className="btn btn-secondary btn-sm">
                  <Phone size={14} /> Llamar
                </a>
                {!inq.has_review && inq.status !== 'CANCELLED' && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => setReviewingId(reviewingId === inq.id ? null : inq.id)}
                  >
                    <Star size={14} /> Calificar productor
                  </button>
                )}
                {inq.status === 'CONTACTED' && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => handleCancel(inq.id)}
                  >
                    Cancelar solicitud
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-ghost btn-sm danger-text"
                  onClick={() =>
                    onOpenReport(inq.producer_id, inq.producer_name, inq.harvest_id, inq.harvest_title)
                  }
                >
                  <Flag size={14} /> Reportar fraude
                </button>
              </div>

              {inq.has_review && inq.review && (
                <div className="review-saved-pill">
                  Tu reseña: {'★'.repeat(inq.review.rating)}
                  {'☆'.repeat(5 - inq.review.rating)}{' '}
                  {inq.review.comment ? `— “${inq.review.comment}”` : ''}
                </div>
              )}

              {reviewingId === inq.id && (
                <div className="review-inline-box">
                  <div className="stars-picker">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        className={`star-btn ${rating >= star ? 'lit' : ''}`}
                        onClick={() => setRating(star)}
                      >
                        ★
                      </button>
                    ))}
                    <span className="muted-sm">{rating} de 5 estrellas</span>
                  </div>
                  <textarea
                    rows={2}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="¿Cómo te fue con la calidad y cumplimiento?"
                  />
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={submitting}
                    onClick={() => handleSubmitReview(inq.id)}
                  >
                    {submitting ? 'Enviando...' : 'Publicar calificación'}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
