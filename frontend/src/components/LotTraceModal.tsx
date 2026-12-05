import { MapPin, PackageCheck, Truck, X } from 'lucide-react';
import { formatDateLima, formatKg } from '../services/api';
import type { LotTraceabilityOut } from '../types/api';

interface LotTraceModalProps {
  trace: LotTraceabilityOut;
  onClose: () => void;
}

export function LotTraceModal({ trace, onClose }: LotTraceModalProps) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="trace-modal-title">
      <div className="modal-card" style={{ maxWidth: '640px' }}>
        <div className="modal-header">
          <div>
            <div className="mono" style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--brand-primary)' }}>
              TRAZABILIDAD DE LOTE · {trace.lot_code}
            </div>
            <h2 id="trace-modal-title" style={{ fontSize: '1.3rem', marginTop: '0.15rem' }}>
              {trace.product_name} ({trace.variety})
            </h2>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Cerrar trazabilidad">
            <X size={18} />
          </button>
        </div>

        <div className="form-stack">
          <div className="two-col">
            <div className="kpi-card" style={{ background: 'var(--bg-elevated)' }}>
              <div className="kpi-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <MapPin size={13} /> Origen en el Valle
              </div>
              <div style={{ fontWeight: 700, marginTop: '0.3rem' }}>
                {trace.origin_district}, {trace.origin_province}
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                Altitud: {trace.origin_altitude_masl} m s. n. m. · Calidad {trace.quality_grade}
              </div>
              <div style={{ fontSize: '0.79rem', color: 'var(--ink-muted)', marginTop: '0.2rem' }}>
                {trace.producer_organization || trace.producer_name}
              </div>
            </div>

            <div className="kpi-card" style={{ background: 'var(--bg-elevated)' }}>
              <div className="kpi-label" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <PackageCheck size={13} /> Estado del Lote
              </div>
              <div className="mono" style={{ fontWeight: 700, fontSize: '1.15rem', marginTop: '0.3rem', color: 'var(--brand-primary)' }}>
                {formatKg(trace.available_kg)} ({trace.available_sacks_50kg} sacos)
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                Cosecha: {trace.harvest_date} · Inicial: {formatKg(trace.initial_kg)}
              </div>
              <div style={{ fontSize: '0.79rem', color: 'var(--ink-muted)', marginTop: '0.2rem' }}>
                Almacén: {trace.storage_location}
              </div>
            </div>
          </div>

          {trace.linked_orders.length > 0 && (
            <div>
              <h3 style={{ fontSize: '1rem', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Truck size={17} color="var(--brand-primary)" />
                Despachos y transporte vinculados ({trace.linked_orders.length})
              </h3>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Pedido</th>
                      <th>Estado</th>
                      <th>Volumen</th>
                      <th>Transporte / Placa</th>
                    </tr>
                  </thead>
                  <tbody>
                    {trace.linked_orders.map((o) => (
                      <tr key={o.order_code}>
                        <td className="mono"><strong>{o.order_code}</strong></td>
                        <td><span className="badge badge-info">{o.status.replace('_', ' ')}</span></td>
                        <td className="mono">{formatKg(o.quantity_kg)}</td>
                        <td style={{ fontSize: '0.8rem' }}>
                          {o.transporter_name ? `${o.transporter_name} (${o.vehicle_plate || 'S/P'})` : 'Por asignar'}
                          {o.dispatch_guide_code ? ` · Guía ${o.dispatch_guide_code}` : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div>
            <h3 style={{ fontSize: '1rem', marginBottom: '0.5rem' }}>
              Historial Kardex del lote ({trace.movements.length})
            </h3>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Tipo</th>
                    <th>Cantidad</th>
                    <th>Motivo</th>
                  </tr>
                </thead>
                <tbody>
                  {trace.movements.map((m) => (
                    <tr key={m.id}>
                      <td className="mono" style={{ fontSize: '0.78rem' }}>{formatDateLima(m.created_at)}</td>
                      <td><span className="badge badge-neutral">{m.movement_type}</span></td>
                      <td className="mono"><strong>{formatKg(m.quantity_kg)}</strong></td>
                      <td style={{ fontSize: '0.81rem' }}>{m.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
