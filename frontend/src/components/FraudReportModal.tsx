import { useState, type FormEvent } from 'react';
import { AlertTriangle, Upload, X } from 'lucide-react';
import { api, ApiError } from '../services/api';
import type { FraudReason } from '../types/api';
import { compressImageFile } from '../utils/imageCompress';
import { FRAUD_REASON_LABELS } from '../utils/labels';

interface FraudReportModalProps {
  isOpen: boolean;
  token: string;
  reportedUserId: number;
  reportedUserName: string;
  harvestId?: number | null;
  harvestTitle?: string | null;
  onClose: () => void;
  onSubmitted: (autoSuspended: boolean) => void;
}

export function FraudReportModal({
  isOpen,
  token,
  reportedUserId,
  reportedUserName,
  harvestId = null,
  harvestTitle = null,
  onClose,
  onSubmitted,
}: FraudReportModalProps) {
  const [reason, setReason] = useState<FraudReason>('ESTAFADOR_PAGO');
  const [details, setDetails] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleEvidenceUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const compressed = await compressImageFile(file, 1280, 0.82);
      const uploaded = await api.uploadImage(compressed, token);
      setEvidenceUrl(uploaded.url);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo subir la imagen de evidencia.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const report = await api.createReport(
        {
          reported_user_id: reportedUserId,
          harvest_id: harvestId,
          reason,
          details: details.trim(),
          evidence_image_url: evidenceUrl,
        },
        token
      );
      onSubmitted(report.reported_user_status === 'SUSPENDED');
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo enviar el reporte.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="report-modal-title">
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <h2 id="report-modal-title">Reportar sospecha de fraude o estafa</h2>
            <p className="muted-sm">
              Cuenta reportada: <strong>{reportedUserName}</strong>
              {harvestTitle ? ` (${harvestTitle})` : ''}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        <div className="alert-warn">
          <AlertTriangle size={18} />
          <span>
            Tu denuncia llega al equipo de Moderación. Si 3 usuarios verificados reportan la misma cuenta,
            se suspende preventivamente de forma automática.
          </span>
        </div>

        {error && <div className="alert-danger">{error}</div>}

        <form onSubmit={handleSubmit} className="stack-form">
          <label className="field">
            <span>Motivo principal del reporte</span>
            <select value={reason} onChange={(e) => setReason(e.target.value as FraudReason)}>
              {Object.entries(FRAUD_REASON_LABELS).map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Describe lo ocurrido (mínimo 10 caracteres)</span>
            <textarea
              required
              minLength={10}
              rows={4}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Indica qué ocurrió, montos o acuerdos incumplidos para que Moderación actúe rápido..."
            />
          </label>

          <label className="field">
            <span>Captura de pantalla o evidencia (opcional)</span>
            <label className="btn btn-ghost btn-sm file-btn-label" style={{ width: 'fit-content' }}>
              <Upload size={15} /> {uploading ? 'Subiendo captura...' : evidenceUrl ? 'Cambiar evidencia' : 'Adjuntar foto'}
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleEvidenceUpload(e.target.files?.[0])}
              />
            </label>
            {evidenceUrl && (
              <img src={evidenceUrl} alt="Evidencia cargada" className="evidence-thumb" />
            )}
          </label>

          <div className="modal-footer-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-danger" disabled={submitting || uploading}>
              {submitting ? 'Enviando...' : 'Enviar denuncia a Moderación'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
