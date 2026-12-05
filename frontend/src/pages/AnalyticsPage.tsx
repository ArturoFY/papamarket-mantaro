import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Database,
  Download,
  Info,
  TrendingUp,
} from 'lucide-react';
import { DemandForecastChart } from '../components/Charts';
import { api, ApiError, formatKg, formatPen } from '../services/api';
import type { AnalyticsOverview, DemandForecast, ForecastCropOption, UserPublic } from '../types/api';

interface AnalyticsPageProps {
  user: UserPublic | null;
  token: string | null;
}

export function AnalyticsPage({ user, token }: AnalyticsPageProps) {
  const [overview, setOverview] = useState<AnalyticsOverview | null>(null);
  const [crops, setCrops] = useState<ForecastCropOption[]>([]);
  const [selectedCrop, setSelectedCrop] = useState('Papa Blanca Yungay');
  const [horizon, setHorizon] = useState(4);
  const [forecast, setForecast] = useState<DemandForecast | null>(null);
  const [loading, setLoading] = useState(true);
  const [exportMsg, setExportMsg] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const [ov, cropList] = await Promise.all([
          api.getAnalyticsOverview(),
          api.getForecastCrops(),
        ]);
        setOverview(ov);
        setCrops(cropList);
        const firstCrop = cropList[0]?.crop_name || 'Papa Blanca Yungay';
        setSelectedCrop(firstCrop);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (!selectedCrop) return;
    api.getDemandForecast(selectedCrop, horizon).then(setForecast).catch(() => {});
  }, [selectedCrop, horizon]);

  const handleExport = async () => {
    if (!token) return;
    setExportMsg(null);
    try {
      await api.exportOrdersCsv(token);
      setExportMsg('Archivo papamarket_mantaro_pedidos.csv descargado correctamente.');
    } catch (err) {
      setExportMsg(err instanceof ApiError ? err.message : 'Error al exportar.');
    }
  };

  if (loading || !overview) {
    return (
      <div className="surface-card" style={{ padding: '2.5rem', textAlign: 'center' }}>
        Calculando indicadores de papa y modelos de estimación de demanda...
      </div>
    );
  }

  const maxDistrictStock = Math.max(1, ...overview.by_district.map((d) => Number(d.available_kg)));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div className="section-header" style={{ marginBottom: 0 }}>
        <div>
          <h1>Analítica papera y estimación de demanda (OE04 / CG05N2)</h1>
          <p className="section-lead">
            Indicadores transaccionales en vivo, alertas automáticas de stock bajo, calidad de datos auditable y
            pronósticos de demanda de papa validados mediante backtesting (MAE, RMSE, MAPE).
          </p>
        </div>

        {token && (user?.role === 'ADMIN' || user?.role === 'PRODUCTOR') && (
          <button type="button" className="btn btn-secondary" onClick={handleExport}>
            <Download size={16} />
            Exportar pedidos CSV
          </button>
        )}
      </div>

      {exportMsg && (
        <div className="notice-box notice-info">
          <span>{exportMsg}</span>
        </div>
      )}

      {/* KPIs ejecutivos */}
      <div className="kpi-grid" style={{ marginBottom: 0 }}>
        <div className="kpi-card">
          <div className="kpi-label">Volumen comercial (GMV)</div>
          <div className="kpi-value" style={{ color: 'var(--brand-primary)' }}>
            {formatPen(overview.gross_merchandise_value_pen)}
          </div>
          <div className="kpi-sub">
            Ticket promedio: <span className="mono">{formatPen(overview.avg_order_value_pen)}</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Stock disponible de papa</div>
          <div className="kpi-value">{formatKg(overview.total_available_stock_kg)}</div>
          <div className="kpi-sub">
            {Math.floor(Number(overview.total_available_stock_kg) / 50)} sacos · Reservado: {formatKg(overview.total_reserved_stock_kg)}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Variedades con stock bajo</div>
          <div
            className="kpi-value"
            style={{ color: overview.low_stock_products_count > 0 ? 'var(--status-danger)' : 'var(--status-ok)' }}
          >
            {overview.low_stock_products_count} alerta(s)
          </div>
          <div className="kpi-sub">Por debajo de su Punto de Reposición (PR)</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Merma poscosecha global</div>
          <div className="kpi-value" style={{ color: Number(overview.global_merma_rate_pct) > 5 ? 'var(--status-danger)' : 'var(--ink-primary)' }}>
            {overview.global_merma_rate_pct}%
          </div>
          <div className="kpi-sub">{formatKg(overview.total_merma_kg)} registrados en Kardex</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Calidad de datos (CG05N2)</div>
          <div className="kpi-value" style={{ color: 'var(--status-ok)' }}>
            {overview.data_quality.completeness_pct}%
          </div>
          <div className="kpi-sub">
            {overview.data_quality.total_audit_events} eventos auditados · 100% Kardex
          </div>
        </div>
      </div>

      {/* Panel de Alertas de Reposición Automáticas (CG05N2 / CE01N2) */}
      {overview.low_stock_alerts.length > 0 && (
        <section className="notice-box notice-danger" style={{ flexDirection: 'column', gap: '0.65rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700 }}>
            <AlertTriangle size={19} />
            Alertas de reposición inmediata (Stock disponible &le; Punto de Reposición PR)
          </div>
          <div style={{ width: '100%', display: 'grid', gap: '0.5rem' }}>
            {overview.low_stock_alerts.map((al) => (
              <div
                key={al.product_id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.5rem',
                  background: '#fff',
                  padding: '0.65rem 0.85rem',
                  borderRadius: 'var(--radius-sm)',
                  color: 'var(--ink-primary)',
                }}
              >
                <div>
                  <strong>{al.product_name}</strong> ({al.district_name}) — Disponible:{' '}
                  <span className="mono" style={{ color: 'var(--status-danger)', fontWeight: 700 }}>
                    {formatKg(al.available_kg)}
                  </span>{' '}
                  vs. PR <span className="mono">{formatKg(al.reorder_point_kg)}</span>
                </div>
                <span className="badge badge-danger">
                  Reponer ~{al.recommended_sacks_50kg} sacos (50 kg)
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Módulo de Pronóstico de Demanda (OE04) */}
      <section className="surface-card" style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            gap: '1rem',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <h2 style={{ fontSize: '1.35rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <TrendingUp size={21} color="var(--accent)" />
              Estimación de demanda agrícola por cultivo
            </h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', marginTop: '0.25rem' }}>
              Compara Promedio Móvil Ponderado, Holt Doble Exponencial y Regresión Estacional OLS, seleccionando el
              modelo con menor RMSE.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <div className="field-group">
              <label className="field-label" htmlFor="fc-crop">Cultivo del Valle del Mantaro</label>
              <select
                id="fc-crop"
                className="select"
                value={selectedCrop}
                onChange={(e) => setSelectedCrop(e.target.value)}
              >
                {crops.map((c) => (
                  <option key={c.crop_name} value={c.crop_name}>
                    {c.crop_name} ({c.category_name})
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="fc-hor">Horizonte</label>
              <select
                id="fc-hor"
                className="select"
                value={horizon}
                onChange={(e) => setHorizon(Number(e.target.value))}
              >
                <option value={2}>2 meses</option>
                <option value={3}>3 meses</option>
                <option value={4}>4 meses</option>
                <option value={6}>6 meses</option>
              </select>
            </div>
          </div>
        </div>

        {forecast && (
          <>
            <div className="three-col">
              <div className="kpi-card" style={{ background: 'var(--bg-elevated)' }}>
                <div className="kpi-label">Próximo mes estimado</div>
                <div className="kpi-value" style={{ color: 'var(--accent)' }}>
                  {formatKg(forecast.expected_next_month_kg)}
                </div>
                <div className="kpi-sub">Tendencia detectada: <strong>{forecast.trend_direction}</strong></div>
              </div>
              <div className="kpi-card" style={{ background: 'var(--bg-elevated)' }}>
                <div className="kpi-label">Demanda acumulada ({forecast.horizon_months} meses)</div>
                <div className="kpi-value">{formatKg(forecast.expected_horizon_total_kg)}</div>
                <div className="kpi-sub">Modelo ganador: <strong>{forecast.selected_model_name}</strong></div>
              </div>
              <div className="kpi-card" style={{ background: 'var(--bg-elevated)' }}>
                <div className="kpi-label">Meses pico de campaña</div>
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.45rem' }}>
                  {forecast.peak_season_months.map((m) => (
                    <span key={m} className="badge badge-ok">{m}</span>
                  ))}
                </div>
                <div className="kpi-sub">Basado en 24 meses de estacionalidad</div>
              </div>
            </div>

            <DemandForecastChart data={forecast} />

            {/* Tabla de comparación de los 3 modelos matemáticos */}
            <div>
              <h3 style={{ fontSize: '1.05rem', marginBottom: '0.6rem' }}>
                Validación retrospectiva (Backtesting) y selección cuantitativa
              </h3>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Modelo matemático</th>
                      <th>Formulación</th>
                      <th>MAE (kg)</th>
                      <th>RMSE (kg)</th>
                      <th>MAPE (%)</th>
                      <th>Selección</th>
                    </tr>
                  </thead>
                  <tbody>
                    {forecast.model_comparison.map((m) => (
                      <tr key={m.model_code} style={m.is_selected ? { background: 'var(--brand-soft)' } : undefined}>
                        <td><strong>{m.model_name}</strong></td>
                        <td className="mono" style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
                          {m.formula_summary}
                        </td>
                        <td className="mono">{formatKg(m.mae_kg)}</td>
                        <td className="mono"><strong>{formatKg(m.rmse_kg)}</strong></td>
                        <td className="mono">{m.mape_pct}%</td>
                        <td>
                          {m.is_selected ? (
                            <span className="badge badge-ok">
                              <CheckCircle2 size={13} /> Seleccionado
                            </span>
                          ) : (
                            <span className="badge badge-neutral">Evaluado</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="notice-box notice-info">
              <Info size={18} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
              <span>
                <strong>Transparencia metodológica (CG02N2):</strong> {forecast.data_source_label}
              </span>
            </div>
          </>
        )}
      </section>

      {/* Distribución por distrito y por categoría */}
      <div className="two-col">
        <section className="surface-card">
          <h2 style={{ fontSize: '1.18rem', marginBottom: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <BarChart3 size={19} color="var(--brand-primary)" />
            Disponibilidad agrícola por distrito del Valle
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {overview.by_district.map((d) => {
              const pct = Math.min(100, (Number(d.available_kg) / maxDistrictStock) * 100);
              return (
                <div key={d.district_name}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem', marginBottom: '0.22rem' }}>
                    <span>
                      <strong>{d.district_name}</strong>{' '}
                      <span style={{ color: 'var(--ink-muted)' }}>({d.province})</span>
                    </span>
                    <span className="mono">{formatKg(d.available_kg)}</span>
                  </div>
                  <div style={{ height: '8px', background: 'var(--bg-subtle)', borderRadius: '999px', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${pct}%`,
                        height: '100%',
                        background: pct > 0 ? 'var(--brand-primary)' : 'transparent',
                        borderRadius: '999px',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="surface-card">
          <h2 style={{ fontSize: '1.18rem', marginBottom: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Database size={19} color="var(--brand-primary)" />
            Resumen por categoría y precio promedio
          </h2>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Categoría</th>
                  <th>Ofertas</th>
                  <th>Stock</th>
                  <th>Precio prom.</th>
                  <th>Merma</th>
                </tr>
              </thead>
              <tbody>
                {overview.by_category.map((c) => (
                  <tr key={c.category_name}>
                    <td><strong>{c.category_name}</strong></td>
                    <td className="mono">{c.products_count}</td>
                    <td className="mono">{formatKg(c.available_kg)}</td>
                    <td className="mono">{formatPen(c.avg_price_pen_kg)}/kg</td>
                    <td className="mono">{c.avg_merma_pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
