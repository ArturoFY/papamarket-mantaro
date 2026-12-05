import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  ClipboardList,
  Lock,
  PackagePlus,
  Plus,
  QrCode,
  RefreshCw,
  Truck,
  X,
} from 'lucide-react';
import { LotTraceModal } from '../components/LotTraceModal';
import { api, ApiError, formatDateLima, formatKg, formatPen } from '../services/api';
import type {
  Category,
  District,
  InventoryLotDetail,
  InventoryMovement,
  LotTraceabilityOut,
  Order,
  Product,
  ReorderPointResponse,
  UserPublic,
} from '../types/api';

interface OperationsPageProps {
  user: UserPublic | null;
  token: string | null;
  districts: District[];
  categories: Category[];
  onRequireAuth: () => void;
  onDataChanged: () => void;
}

const ORDER_STATUS_BADGE: Record<string, string> = {
  PENDIENTE: 'badge-warn',
  CONFIRMADO: 'badge-info',
  EN_PREPARACION: 'badge-info',
  EN_TRANSITO: 'badge-info',
  ENTREGADO: 'badge-ok',
  CANCELADO: 'badge-danger',
};

const NEXT_PRODUCER_STEPS: Record<string, { label: string; status: string }[]> = {
  PENDIENTE: [
    { label: 'Confirmar pedido', status: 'CONFIRMADO' },
    { label: 'Cancelar', status: 'CANCELADO' },
  ],
  CONFIRMADO: [
    { label: 'Iniciar preparación', status: 'EN_PREPARACION' },
    { label: 'Enviar en tránsito', status: 'EN_TRANSITO' },
    { label: 'Cancelar', status: 'CANCELADO' },
  ],
  EN_PREPARACION: [
    { label: 'Despachar en tránsito', status: 'EN_TRANSITO' },
    { label: 'Cancelar', status: 'CANCELADO' },
  ],
  EN_TRANSITO: [
    { label: 'Marcar entregado', status: 'ENTREGADO' },
    { label: 'Cancelar', status: 'CANCELADO' },
  ],
};

export function OperationsPage({
  user,
  token,
  districts,
  categories,
  onRequireAuth,
  onDataChanged,
}: OperationsPageProps) {
  const [subtab, setSubtab] = useState<'orders' | 'inventory' | 'reorder'>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [lots, setLots] = useState<InventoryLotDetail[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'danger'; msg: string } | null>(null);
  const [activeTrace, setActiveTrace] = useState<LotTraceabilityOut | null>(null);

  // Punto de Reposición PR = (D × L) + SS (CE01N2 / CP09)
  const [prForm, setPrForm] = useState({
    product_name: 'Papa Nativa Peruanita',
    daily_demand_kg: '120',
    lead_time_days: '3',
    safety_stock_kg: '90',
    current_inventory_kg: '350',
  });
  const [prResult, setPrResult] = useState<ReorderPointResponse | null>(null);

  // Modales de productor
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [movementLot, setMovementLot] = useState<InventoryLotDetail | null>(null);
  const [mvType, setMvType] = useState<'MERMA' | 'INGRESO' | 'AJUSTE'>('MERMA');
  const [mvQty, setMvQty] = useState('25');
  const [mvReason, setMvReason] = useState('');

  // Formulario nuevo producto + lote
  const [newProd, setNewProd] = useState({
    category_id: categories[0]?.id ?? 1,
    district_id: districts.find((d) => d.is_producing_zone)?.id ?? 1,
    name: '',
    variety: '',
    quality_grade: 'PRIMERA',
    price_per_kg_pen: '2.10',
    production_cost_per_kg_pen: '1.05',
    min_order_kg: '50',
    description: '',
    initial_lot_kg: '1000',
    storage_location: 'Almacén Comunal del Valle',
  });

  const loadAll = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [ordList, lotList, mvList, prodList] = await Promise.all([
        api.getOrders(token),
        api.getLots(token, user?.role === 'PRODUCTOR'),
        api.getMovements(token, 40),
        api.getProducts(),
      ]);
      setOrders(ordList);
      setLots(lotList);
      setMovements(mvList);
      setProducts(prodList);
    } catch (err) {
      setFeedback({
        type: 'danger',
        msg: err instanceof ApiError ? err.message : 'Error cargando operaciones.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, user?.id]);

  if (!user || !token) {
    return (
      <div className="surface-card" style={{ maxWidth: '620px', margin: '2rem auto', textAlign: 'center', padding: '2.5rem' }}>
        <Lock size={34} color="var(--brand-primary)" />
        <h1 style={{ fontSize: '1.5rem', marginTop: '0.8rem' }}>Gestión de Inventarios y Pedidos (OE02)</h1>
        <p style={{ color: 'var(--ink-secondary)', marginTop: '0.5rem', marginBottom: '1.4rem' }}>
          Inicie sesión como <strong>Productor</strong>, <strong>Comprador</strong> o <strong>Administrador</strong> para
          controlar lotes de cosecha en kilogramos, registrar mermas en el Kardex y dar seguimiento transaccional a sus
          pedidos.
        </p>
        <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
          Iniciar sesión o usar cuenta demo
        </button>
      </div>
    );
  }

  const canManageInventory = user.role === 'PRODUCTOR' || user.role === 'ADMIN';

  const handleStatusChange = async (orderId: number, orderCode: string, status: string) => {
    setFeedback(null);
    try {
      const res = await api.updateOrderStatus(
        orderId,
        orderCode,
        status,
        token,
        status === 'CANCELADO' ? 'Cancelado desde panel operativo (liberación automática de stock)' : undefined
      );
      if (res.queuedOffline) {
        setFeedback({
          type: 'ok',
          msg: `Sin conexión: el cambio de ${orderCode} a ${status.replace('_', ' ')} quedó guardado en la cola local y se enviará al reconectar.`,
        });
      } else if (res.data) {
        setFeedback({
          type: 'ok',
          msg: `Pedido ${res.data.order_code} actualizado a ${res.data.status}.${
            status === 'CANCELADO' ? ' El inventario reservado fue restaurado automáticamente.' : ''
          }`,
        });
      }
      await loadAll();
      onDataChanged();
    } catch (err) {
      setFeedback({
        type: 'danger',
        msg: err instanceof ApiError ? err.message : 'No se pudo actualizar el estado del pedido.',
      });
    }
  };

  const handlePublishProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const res = await api.createProduct(
        {
          ...newProd,
          price_per_kg_pen: Number(newProd.price_per_kg_pen),
          production_cost_per_kg_pen: Number(newProd.production_cost_per_kg_pen),
          min_order_kg: Number(newProd.min_order_kg),
          initial_lot_kg: Number(newProd.initial_lot_kg),
        },
        token
      );
      setShowPublishModal(false);
      if (res.queuedOffline) {
        setFeedback({
          type: 'ok',
          msg: `Sin conexión: la publicación "${newProd.name}" (${newProd.initial_lot_kg} kg) se guardó en tu dispositivo y se sincronizará al volver a tener internet.`,
        });
      } else if (res.data) {
        setFeedback({
          type: 'ok',
          msg: `Producto "${res.data.name}" publicado con lote inicial de ${formatKg(res.data.total_available_kg)}.`,
        });
      }
      await loadAll();
      onDataChanged();
    } catch (err) {
      setFeedback({
        type: 'danger',
        msg: err instanceof ApiError ? err.message : 'No se pudo publicar el producto.',
      });
    }
  };

  const handleRecordMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movementLot) return;
    setFeedback(null);
    try {
      const res = await api.recordMovement(
        movementLot.id,
        movementLot.lot_code,
        { movement_type: mvType, quantity_kg: Number(mvQty), reason: mvReason },
        token
      );
      const lotCode = movementLot.lot_code;
      setMovementLot(null);
      setMvReason('');
      if (res.queuedOffline) {
        setFeedback({
          type: 'ok',
          msg: `Sin conexión: el movimiento ${mvType} (${mvQty} kg en ${lotCode}) se guardó localmente y se sincronizará automáticamente al reconectar.`,
        });
      } else if (res.data) {
        setFeedback({
          type: 'ok',
          msg: `Movimiento ${mvType} registrado en lote ${res.data.lot_code}. Stock disponible actual: ${formatKg(res.data.available_kg)}.`,
        });
      }
      await loadAll();
      onDataChanged();
    } catch (err) {
      setFeedback({
        type: 'danger',
        msg: err instanceof ApiError ? err.message : 'Error registrando el movimiento en el Kardex.',
      });
    }
  };

  const totalAvail = lots.reduce((a, l) => a + Number(l.available_kg), 0);
  const totalRes = lots.reduce((a, l) => a + Number(l.reserved_kg), 0);
  const totalSold = lots.reduce((a, l) => a + Number(l.sold_kg), 0);
  const totalMerma = lots.reduce((a, l) => a + Number(l.merma_kg), 0);

  return (
    <div>
      <div className="section-header">
        <div>
          <h1>Inventarios por lote y gestión de pedidos (OE02)</h1>
          <p className="section-lead">
            Control ACID en kilogramos con trazabilidad de Kardex. Cada pedido reserva stock atómicamente y cualquier
            cancelación devuelve el inventario sin intervención manual.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          {canManageInventory && (
            <button type="button" className="btn btn-primary" onClick={() => setShowPublishModal(true)}>
              <PackagePlus size={17} />
              Publicar cosecha + lote
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={loadAll} disabled={loading}>
            <RefreshCw size={16} />
            Actualizar
          </button>
        </div>
      </div>

      {feedback && (
        <div className={`notice-box ${feedback.type === 'ok' ? 'notice-ok' : 'notice-danger'}`} style={{ marginBottom: '1.25rem' }}>
          <span>{feedback.msg}</span>
        </div>
      )}

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Stock disponible</div>
          <div className="kpi-value" style={{ color: 'var(--brand-primary)' }}>{formatKg(totalAvail)}</div>
          <div className="kpi-sub">{lots.length} lotes registrados</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Reservado en pedidos</div>
          <div className="kpi-value" style={{ color: 'var(--status-info)' }}>{formatKg(totalRes)}</div>
          <div className="kpi-sub">Bloqueado por transacciones activas</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Volumen entregado</div>
          <div className="kpi-value">{formatKg(totalSold)}</div>
          <div className="kpi-sub">Ventas consolidadas</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Merma registrada</div>
          <div className="kpi-value" style={{ color: 'var(--status-danger)' }}>{formatKg(totalMerma)}</div>
          <div className="kpi-sub">Pérdida poscosecha auditada</div>
        </div>
      </div>

      <div className="subtabs">
        <button
          type="button"
          className={`subtab-btn ${subtab === 'orders' ? 'active' : ''}`}
          onClick={() => setSubtab('orders')}
        >
          Pedidos y transporte ({orders.length})
        </button>
        <button
          type="button"
          className={`subtab-btn ${subtab === 'inventory' ? 'active' : ''}`}
          onClick={() => setSubtab('inventory')}
        >
          Lotes y Kardex ({lots.length})
        </button>
        <button
          type="button"
          className={`subtab-btn ${subtab === 'reorder' ? 'active' : ''}`}
          onClick={async () => {
            setSubtab('reorder');
            if (!prResult) {
              const res = await api.calculateReorderPoint({
                product_name: prForm.product_name,
                daily_demand_kg: Number(prForm.daily_demand_kg),
                lead_time_days: Number(prForm.lead_time_days),
                safety_stock_kg: Number(prForm.safety_stock_kg),
                current_inventory_kg: Number(prForm.current_inventory_kg),
              });
              setPrResult(res);
            }
          }}
        >
          <Calculator size={14} style={{ marginRight: '0.3rem', verticalAlign: '-2px' }} />
          Punto de Reposición (PR)
        </button>
      </div>

      {subtab === 'reorder' ? (
        <div className="split-grid">
          <form
            className="surface-card form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await api.calculateReorderPoint({
                product_name: prForm.product_name,
                daily_demand_kg: Number(prForm.daily_demand_kg),
                lead_time_days: Number(prForm.lead_time_days),
                safety_stock_kg: Number(prForm.safety_stock_kg),
                current_inventory_kg: Number(prForm.current_inventory_kg),
              });
              setPrResult(res);
            }}
          >
            <h2 style={{ fontSize: '1.18rem' }}>Modelo de Punto de Reposición (CE01N2 · CP09)</h2>
            <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
              Fórmula: <strong className="mono">PR = (D × L) + SS</strong>. Si el inventario actual es menor o igual al
              PR, el sistema recomienda iniciar la reposición en sacos de 50 kg.
            </p>
            <div className="field-group">
              <label className="field-label">Variedad de papa</label>
              <input
                className="input"
                value={prForm.product_name}
                onChange={(e) => setPrForm({ ...prForm, product_name: e.target.value })}
                required
              />
            </div>
            <div className="two-col">
              <div className="field-group">
                <label className="field-label">Demanda diaria D (kg/día)</label>
                <input
                  type="number"
                  step="any"
                  min="1"
                  className="input mono"
                  value={prForm.daily_demand_kg}
                  onChange={(e) => setPrForm({ ...prForm, daily_demand_kg: e.target.value })}
                  required
                />
              </div>
              <div className="field-group">
                <label className="field-label">Tiempo reposición L (días)</label>
                <input
                  type="number"
                  step="any"
                  min="0.5"
                  className="input mono"
                  value={prForm.lead_time_days}
                  onChange={(e) => setPrForm({ ...prForm, lead_time_days: e.target.value })}
                  required
                />
              </div>
            </div>
            <div className="two-col">
              <div className="field-group">
                <label className="field-label">Stock de seguridad SS (kg)</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  className="input mono"
                  value={prForm.safety_stock_kg}
                  onChange={(e) => setPrForm({ ...prForm, safety_stock_kg: e.target.value })}
                  required
                />
              </div>
              <div className="field-group">
                <label className="field-label">Inventario actual (kg)</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  className="input mono"
                  value={prForm.current_inventory_kg}
                  onChange={(e) => setPrForm({ ...prForm, current_inventory_kg: e.target.value })}
                  required
                />
              </div>
            </div>
            <button type="submit" className="btn btn-primary">
              <Calculator size={16} />
              Calcular Punto de Reposición y Escenarios
            </button>
          </form>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
            {prResult && (
              <>
                <div className={`notice-box ${prResult.decision === 'REPONER' ? 'notice-danger' : 'notice-ok'}`}>
                  <div>
                    <strong>
                      Decisión técnica: {prResult.decision === 'REPONER' ? 'ACTIVAR REPOSICIÓN INMEDIATA' : 'STOCK SUFICIENTE'}
                    </strong>
                    <p style={{ marginTop: '0.25rem' }}>{prResult.explanation}</p>
                  </div>
                </div>

                <div className="two-col">
                  <div className="kpi-card">
                    <div className="kpi-label">Punto de Reposición (PR)</div>
                    <div className="kpi-value" style={{ color: 'var(--accent)' }}>{formatKg(prResult.reorder_point_kg)}</div>
                    <div className="kpi-sub">Fórmula: {prResult.formula}</div>
                  </div>
                  <div className="kpi-card">
                    <div className="kpi-label">Cobertura estimada</div>
                    <div className="kpi-value">{prResult.days_of_stock_remaining} días</div>
                    <div className="kpi-sub">
                      Pedido sugerido: {formatKg(prResult.recommended_order_kg)} ({prResult.recommended_sacks_50kg} sacos)
                    </div>
                  </div>
                </div>

                <div className="surface-card">
                  <h3 style={{ fontSize: '1.05rem', marginBottom: '0.7rem' }}>Comparación de 3 escenarios (CE01N2)</h3>
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Escenario</th>
                          <th>D (kg/día)</th>
                          <th>L (días)</th>
                          <th>SS (kg)</th>
                          <th>PR (kg)</th>
                          <th>Decisión</th>
                        </tr>
                      </thead>
                      <tbody>
                        {prResult.scenarios.map((sc) => (
                          <tr key={sc.scenario_name}>
                            <td><strong>{sc.scenario_name}</strong></td>
                            <td className="mono">{sc.daily_demand_kg}</td>
                            <td className="mono">{sc.lead_time_days}</td>
                            <td className="mono">{sc.safety_stock_kg}</td>
                            <td className="mono"><strong>{sc.reorder_point_kg} kg</strong></td>
                            <td>
                              <span className={`badge ${sc.decision === 'REPONER' ? 'badge-danger' : 'badge-ok'}`}>
                                {sc.decision}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      ) : subtab === 'orders' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {orders.length === 0 ? (
            <div className="surface-card" style={{ textAlign: 'center', padding: '2.2rem' }}>
              <Truck size={30} color="var(--ink-muted)" />
              <h3 style={{ marginTop: '0.6rem' }}>Aún no tiene pedidos registrados</h3>
              <p style={{ color: 'var(--ink-secondary)', marginTop: '0.25rem' }}>
                Explore el catálogo de papa en el módulo Mercado para generar su primer pedido.
              </p>
            </div>
          ) : (
            orders.map((ord) => {
              const canProducerAct = user.role === 'ADMIN' || ord.producer_id === user.id;
              const canBuyerCancel =
                ord.buyer_id === user.id && (ord.status === 'PENDIENTE' || ord.status === 'CONFIRMADO');
              const steps = NEXT_PRODUCER_STEPS[ord.status] || [];

              return (
                <article key={ord.id} className="surface-card">
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: '1rem',
                      flexWrap: 'wrap',
                      marginBottom: '0.9rem',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                        <span className="mono" style={{ fontWeight: 700, fontSize: '1.05rem' }}>
                          {ord.order_code}
                        </span>
                        <span className={`badge ${ORDER_STATUS_BADGE[ord.status] || 'badge-neutral'}`}>
                          {ord.status.replace('_', ' ')}
                        </span>
                        <span style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
                          {formatDateLima(ord.created_at)}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', marginTop: '0.3rem' }}>
                        <strong>Productor:</strong> {ord.producer_name} · <strong>Comprador:</strong> {ord.buyer_name}
                      </div>
                      <div style={{ fontSize: '0.84rem', color: 'var(--ink-muted)', marginTop: '0.15rem' }}>
                        Entrega: {ord.delivery_address}
                        {ord.destination_market_name ? ` (${ord.destination_market_name})` : ''}
                      </div>
                      {ord.transporter_name && (
                        <div style={{ fontSize: '0.81rem', color: 'var(--brand-primary)', marginTop: '0.2rem', fontWeight: 600 }}>
                          Transporte: {ord.transporter_name} {ord.vehicle_plate ? `· Placa ${ord.vehicle_plate}` : ''}{' '}
                          {ord.dispatch_guide_code ? `· Guía ${ord.dispatch_guide_code}` : ''}
                        </div>
                      )}
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <div className="mono" style={{ fontSize: '1.28rem', fontWeight: 700, color: 'var(--brand-primary)' }}>
                        {formatPen(ord.total_pen)}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
                        Subtotal {formatPen(ord.subtotal_pen)} + Flete est. {formatPen(ord.estimated_logistics_pen)} ·{' '}
                        <strong>{formatKg(ord.total_kg)}</strong>
                      </div>
                    </div>
                  </div>

                  <div className="table-wrap" style={{ marginBottom: '0.9rem' }}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Producto</th>
                          <th>Lote</th>
                          <th>Cantidad</th>
                          <th>Precio unit.</th>
                          <th>Importe</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ord.items.map((it) => (
                          <tr key={it.id}>
                            <td><strong>{it.product_name}</strong></td>
                            <td className="mono">{it.lot_code}</td>
                            <td className="mono">{formatKg(it.quantity_kg)}</td>
                            <td className="mono">{formatPen(it.unit_price_pen)}/kg</td>
                            <td className="mono"><strong>{formatPen(it.line_total_pen)}</strong></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {(canProducerAct || canBuyerCancel) && (
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                      {canProducerAct &&
                        steps.map((st) => (
                          <button
                            key={st.status}
                            type="button"
                            className={`btn btn-sm ${
                              st.status === 'CANCELADO' ? 'btn-danger-outline' : 'btn-primary'
                            }`}
                            onClick={() => handleStatusChange(ord.id, ord.order_code, st.status)}
                          >
                            {st.status !== 'CANCELADO' && <ArrowRight size={14} />}
                            {st.label}
                          </button>
                        ))}

                      {!canProducerAct && canBuyerCancel && (
                        <button
                          type="button"
                          className="btn btn-sm btn-danger-outline"
                          onClick={() => handleStatusChange(ord.id, ord.order_code, 'CANCELADO')}
                        >
                          Cancelar pedido y liberar stock
                        </button>
                      )}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Lote / Cultivo</th>
                  <th>Distrito / Almacén</th>
                  <th>Cosecha</th>
                  <th>Disponible</th>
                  <th>Reservado</th>
                  <th>Vendido / Merma</th>
                  <th>Composición</th>
                  {canManageInventory && <th>Acción</th>}
                </tr>
              </thead>
              <tbody>
                {lots.map((l) => {
                  const init = Math.max(1, Number(l.initial_kg));
                  const pAvail = (Number(l.available_kg) / init) * 100;
                  const pRes = (Number(l.reserved_kg) / init) * 100;
                  const pSold = (Number(l.sold_kg) / init) * 100;
                  const pMerma = (Number(l.merma_kg) / init) * 100;

                  return (
                    <tr key={l.id}>
                      <td>
                        <div className="mono" style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--brand-primary)' }}>
                          {l.lot_code}
                        </div>
                        <div><strong>{l.product_name}</strong> ({l.variety})</div>
                      </td>
                      <td>
                        <div>{l.district_name}</div>
                        <div style={{ fontSize: '0.77rem', color: 'var(--ink-muted)' }}>{l.storage_location}</div>
                      </td>
                      <td className="mono" style={{ fontSize: '0.82rem' }}>{l.harvest_date}</td>
                      <td className="mono"><strong>{formatKg(l.available_kg)}</strong></td>
                      <td className="mono" style={{ color: 'var(--status-info)' }}>{formatKg(l.reserved_kg)}</td>
                      <td className="mono" style={{ fontSize: '0.82rem' }}>
                        <div>{formatKg(l.sold_kg)} vend.</div>
                        <div style={{ color: Number(l.merma_kg) > 0 ? 'var(--status-danger)' : 'var(--ink-muted)' }}>
                          {formatKg(l.merma_kg)} merma ({l.merma_rate_pct}%)
                        </div>
                      </td>
                      <td>
                        <div className="stock-bar" title="Verde: disponible · Azul: reservado · Gris: vendido · Rojo: merma">
                          <div className="stock-bar-avail" style={{ width: `${pAvail}%` }} />
                          <div className="stock-bar-res" style={{ width: `${pRes}%` }} />
                          <div className="stock-bar-sold" style={{ width: `${pSold}%` }} />
                          <div className="stock-bar-merma" style={{ width: `${pMerma}%` }} />
                        </div>
                      </td>
                      {canManageInventory && (
                        <td>
                          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                setMovementLot(l);
                                setMvType('MERMA');
                                setMvQty('25');
                                setMvReason('');
                              }}
                            >
                              <Plus size={14} />
                              Kardex
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={async () => {
                                const tr = await api.traceLot(l.lot_code);
                                setActiveTrace(tr);
                              }}
                              title="Ver trazabilidad completa del lote"
                            >
                              <QrCode size={14} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <section>
            <h2 style={{ fontSize: '1.25rem', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <ClipboardList size={20} color="var(--brand-primary)" />
              Kardex inmutable de movimientos (CG05N2)
            </h2>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Fecha (Lima)</th>
                    <th>Lote</th>
                    <th>Cultivo</th>
                    <th>Tipo</th>
                    <th>Cantidad</th>
                    <th>Motivo</th>
                    <th>Responsable</th>
                  </tr>
                </thead>
                <tbody>
                  {movements.map((mv) => (
                    <tr key={mv.id}>
                      <td className="mono" style={{ fontSize: '0.8rem' }}>{formatDateLima(mv.created_at)}</td>
                      <td className="mono" style={{ fontSize: '0.8rem' }}>{mv.lot_code}</td>
                      <td>{mv.product_name}</td>
                      <td>
                        <span
                          className={`badge ${
                            mv.movement_type === 'INGRESO' || mv.movement_type === 'LIBERACION'
                              ? 'badge-ok'
                              : mv.movement_type === 'MERMA'
                              ? 'badge-danger'
                              : 'badge-info'
                          }`}
                        >
                          {mv.movement_type}
                        </span>
                      </td>
                      <td className="mono"><strong>{formatKg(mv.quantity_kg)}</strong></td>
                      <td style={{ fontSize: '0.83rem', color: 'var(--ink-secondary)' }}>{mv.reason}</td>
                      <td style={{ fontSize: '0.82rem' }}>{mv.performed_by_name}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Modal: Publicar nuevo producto + lote inicial */}
      {showPublishModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="pub-modal-title">
          <div className="modal-card">
            <div className="modal-header">
              <h2 id="pub-modal-title" style={{ fontSize: '1.3rem' }}>Publicar cosecha agrícola y lote inicial</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowPublishModal(false)}>
                <X size={18} />
              </button>
            </div>
            <form className="form-stack" onSubmit={handlePublishProduct}>
              <div className="two-col">
                <div className="field-group">
                  <label className="field-label">Nombre del cultivo</label>
                  <input
                    className="input"
                    required
                    minLength={3}
                    value={newProd.name}
                    onChange={(e) => setNewProd({ ...newProd, name: e.target.value })}
                    placeholder="Ej. Papa Peruanita Seleccionada"
                  />
                </div>
                <div className="field-group">
                  <label className="field-label">Variedad</label>
                  <input
                    className="input"
                    required
                    minLength={2}
                    value={newProd.variety}
                    onChange={(e) => setNewProd({ ...newProd, variety: e.target.value })}
                    placeholder="Ej. Peruanita Nativa"
                  />
                </div>
              </div>

              <div className="three-col">
                <div className="field-group">
                  <label className="field-label">Categoría</label>
                  <select
                    className="select"
                    value={newProd.category_id}
                    onChange={(e) => setNewProd({ ...newProd, category_id: Number(e.target.value) })}
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div className="field-group">
                  <label className="field-label">Distrito origen</label>
                  <select
                    className="select"
                    value={newProd.district_id}
                    onChange={(e) => setNewProd({ ...newProd, district_id: Number(e.target.value) })}
                  >
                    {districts.filter((d) => d.is_producing_zone).map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
                <div className="field-group">
                  <label className="field-label">Calidad</label>
                  <select
                    className="select"
                    value={newProd.quality_grade}
                    onChange={(e) => setNewProd({ ...newProd, quality_grade: e.target.value })}
                  >
                    <option value="EXTRA">Extra</option>
                    <option value="PRIMERA">Primera</option>
                    <option value="ORGANICA">Orgánica</option>
                    <option value="SEGUNDA">Segunda</option>
                  </select>
                </div>
              </div>

              <div className="three-col">
                <div className="field-group">
                  <label className="field-label">Precio venta (S//kg)</label>
                  <input
                    type="number"
                    step="0.05"
                    min="0.10"
                    className="input mono"
                    required
                    value={newProd.price_per_kg_pen}
                    onChange={(e) => setNewProd({ ...newProd, price_per_kg_pen: e.target.value })}
                  />
                </div>
                <div className="field-group">
                  <label className="field-label">Costo prod. (S//kg)</label>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    className="input mono"
                    required
                    value={newProd.production_cost_per_kg_pen}
                    onChange={(e) => setNewProd({ ...newProd, production_cost_per_kg_pen: e.target.value })}
                  />
                </div>
                <div className="field-group">
                  <label className="field-label">Lote inicial (kg)</label>
                  <input
                    type="number"
                    step="10"
                    min="10"
                    className="input mono"
                    required
                    value={newProd.initial_lot_kg}
                    onChange={(e) => setNewProd({ ...newProd, initial_lot_kg: e.target.value })}
                  />
                </div>
              </div>

              <div className="two-col">
                <div className="field-group">
                  <label className="field-label">Pedido mínimo (kg)</label>
                  <input
                    type="number"
                    step="5"
                    min="1"
                    className="input mono"
                    required
                    value={newProd.min_order_kg}
                    onChange={(e) => setNewProd({ ...newProd, min_order_kg: e.target.value })}
                  />
                </div>
                <div className="field-group">
                  <label className="field-label">Ubicación de almacén</label>
                  <input
                    className="input"
                    required
                    value={newProd.storage_location}
                    onChange={(e) => setNewProd({ ...newProd, storage_location: e.target.value })}
                  />
                </div>
              </div>

              <div className="field-group">
                <label className="field-label">Descripción comercial y empaque</label>
                <textarea
                  className="textarea"
                  rows={3}
                  required
                  minLength={10}
                  value={newProd.description}
                  onChange={(e) => setNewProd({ ...newProd, description: e.target.value })}
                  placeholder="Detalla calibre, tipo de empaque (sacos 50 kg / jabas), fecha de disponibilidad..."
                />
              </div>

              <button type="submit" className="btn btn-primary">
                <PackagePlus size={17} />
                Publicar en catálogo ({products.length + 1})
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Registrar movimiento manual en Kardex (MERMA / INGRESO / AJUSTE) */}
      {movementLot && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="mv-modal-title">
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <h2 id="mv-modal-title" style={{ fontSize: '1.25rem' }}>
                  Registrar movimiento Kardex — {movementLot.lot_code}
                </h2>
                <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
                  {movementLot.product_name} · Disponible actual: {formatKg(movementLot.available_kg)}
                </p>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMovementLot(null)}>
                <X size={18} />
              </button>
            </div>

            <form className="form-stack" onSubmit={handleRecordMovement}>
              <div className="two-col">
                <div className="field-group">
                  <label className="field-label">Tipo de movimiento</label>
                  <select
                    className="select"
                    value={mvType}
                    onChange={(e) => setMvType(e.target.value as 'MERMA' | 'INGRESO' | 'AJUSTE')}
                  >
                    <option value="MERMA">MERMA (pérdida poscosecha)</option>
                    <option value="INGRESO">INGRESO (reposición de cosecha)</option>
                    <option value="AJUSTE">AJUSTE (salida operativa)</option>
                  </select>
                </div>
                <div className="field-group">
                  <label className="field-label">Cantidad (kg)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    className="input mono"
                    required
                    value={mvQty}
                    onChange={(e) => setMvQty(e.target.value)}
                  />
                </div>
              </div>

              <div className="field-group">
                <label className="field-label">Justificación auditable</label>
                <input
                  className="input"
                  required
                  minLength={5}
                  value={mvReason}
                  onChange={(e) => setMvReason(e.target.value)}
                  placeholder="Ej. Descarte por humedad o daño mecánico durante selección"
                />
              </div>

              {mvType === 'MERMA' && (
                <div className="notice-box notice-warn">
                  <AlertTriangle size={18} style={{ flexShrink: 0 }} />
                  <span>
                    La merma reducirá el stock disponible y quedará registrada permanentemente en los indicadores de
                    calidad y rentabilidad.
                  </span>
                </div>
              )}

              <button type="submit" className="btn btn-primary">
                Registrar en Kardex
              </button>
            </form>
          </div>
        </div>
      )}
      {activeTrace && <LotTraceModal trace={activeTrace} onClose={() => setActiveTrace(null)} />}
    </div>
  );
}
