import { useEffect, useState } from 'react';
import {
  Award,
  Calculator,
  CloudSun,
  Map as MapIcon,
  Scale,
  TrendingUp,
  Truck,
} from 'lucide-react';
import { SensitivityChart } from '../components/Charts';
import { MantaroMap } from '../components/MantaroMap';
import { api, ApiError, formatDateLima, formatKg, formatPen } from '../services/api';
import type {
  District,
  ExternalRouteOut,
  LogisticsCalculationResponse,
  Market,
  Product,
  ScenarioComparisonResponse,
  SimulationHistory,
  VehicleType,
  WeatherItem,
} from '../types/api';

interface LogisticsPageProps {
  districts: District[];
  markets: Market[];
  token: string | null;
  preselectedProduct: Product | null;
}

const VIABILITY_CLASS: Record<string, string> = {
  ALTA: 'notice-ok',
  MODERADA: 'notice-info',
  RIESGO: 'notice-warn',
  PERDIDA: 'notice-danger',
};

const VIABILITY_BADGE: Record<string, string> = {
  ALTA: 'badge-ok',
  MODERADA: 'badge-info',
  RIESGO: 'badge-warn',
  PERDIDA: 'badge-danger',
};

export function LogisticsPage({ districts, markets, token, preselectedProduct }: LogisticsPageProps) {
  const producingDistricts = districts.filter((d) => d.is_producing_zone);
  const [mode, setMode] = useState<'single' | 'compare' | 'map'>('single');

  const [form, setForm] = useState({
    product_name: preselectedProduct?.name || 'Papa Blanca Yungay',
    origin_district_id: preselectedProduct?.district_id || producingDistricts[0]?.id || 1,
    destination_market_id: markets[0]?.id || 1,
    quantity_kg: '2500',
    vehicle_type: 'CAMION_FURGON' as VehicleType,
    sale_price_pen_kg: preselectedProduct?.price_per_kg_pen || '1.75',
    production_cost_pen_kg: preselectedProduct?.production_cost_per_kg_pen || '0.92',
    fuel_price_pen_gal: '16.50',
    packaging_cost_per_kg: '0.08',
    handling_cost_per_kg: '0.06',
    merma_pct: '3.00',
  });

  const [result, setResult] = useState<LogisticsCalculationResponse | null>(null);
  const [history, setHistory] = useState<SimulationHistory[]>([]);
  const [scenarioResult, setScenarioResult] = useState<ScenarioComparisonResponse | null>(null);
  const [marketPrices, setMarketPrices] = useState<Record<number, string>>({});
  const [weatherList, setWeatherList] = useState<WeatherItem[]>([]);
  const [activeRoute, setActiveRoute] = useState<ExternalRouteOut | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Cargar clima Open-Meteo de los distritos paperos del Valle
  useEffect(() => {
    api.getWeather().then(setWeatherList).catch(() => {});
  }, []);

  // Cargar trazado vial OSRM al cambiar origen o destino
  useEffect(() => {
    if (!form.origin_district_id || !form.destination_market_id) return;
    api
      .getExternalRoute(Number(form.origin_district_id), Number(form.destination_market_id))
      .then(setActiveRoute)
      .catch(() => {});
  }, [form.origin_district_id, form.destination_market_id]);

  // Sincronizar si viene desde una tarjeta del catálogo
  useEffect(() => {
    if (preselectedProduct) {
      setForm((prev) => ({
        ...prev,
        product_name: preselectedProduct.name,
        origin_district_id: preselectedProduct.district_id,
        sale_price_pen_kg: preselectedProduct.price_per_kg_pen,
        production_cost_per_kg_pen: preselectedProduct.production_cost_per_kg_pen,
      }));
    }
  }, [preselectedProduct]);

  // Inicializar precios referenciales por plaza para el comparador multi-mercado
  useEffect(() => {
    if (markets.length && Object.keys(marketPrices).length === 0) {
      const base = Number(form.sale_price_pen_kg) || 1.75;
      const initial: Record<number, string> = {};
      markets.forEach((m) => {
        const mult =
          m.district_name === 'Santa Anita'
            ? 1.32
            : m.district_name === 'Tarma'
            ? 1.12
            : m.market_type === 'MAYORISTA'
            ? 1.0
            : 0.96;
        initial[m.id] = (base * mult).toFixed(2);
      });
      setMarketPrices(initial);
    }
  }, [markets, form.sale_price_pen_kg, marketPrices]);

  const [offlineNote, setOfflineNote] = useState<string | null>(null);

  const runSingleCalculation = async (save = false) => {
    if (!form.origin_district_id || !form.destination_market_id) return;
    setLoading(true);
    setError(null);
    setOfflineNote(null);
    try {
      const res = await api.calculateLogistics(
        {
          product_name: form.product_name,
          origin_district_id: Number(form.origin_district_id),
          destination_market_id: Number(form.destination_market_id),
          quantity_kg: Number(form.quantity_kg),
          vehicle_type: form.vehicle_type,
          sale_price_pen_kg: Number(form.sale_price_pen_kg),
          production_cost_pen_kg: Number(form.production_cost_pen_kg),
          fuel_price_pen_gal: Number(form.fuel_price_pen_gal),
          packaging_cost_per_kg: Number(form.packaging_cost_per_kg),
          handling_cost_per_kg: Number(form.handling_cost_per_kg),
          merma_pct: Number(form.merma_pct),
          save_simulation: save,
        },
        token
      );
      setResult(res.data);
      if (res.computedOffline) {
        setOfflineNote(
          res.queuedSave
            ? 'Modo sin conexión: cálculo realizado en tu dispositivo y guardado en cola para sincronizar con el servidor.'
            : 'Modo sin conexión: cálculo realizado en tiempo real usando las rutas cacheadas del Valle del Mantaro.'
        );
      }
      try {
        const sims = await api.getSimulations(12);
        setHistory(sims);
      } catch {
        // ignore if no history cached yet
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error al ejecutar el cálculo matemático.');
    } finally {
      setLoading(false);
    }
  };

  const runScenarioComparison = async () => {
    if (!markets.length) return;
    setLoading(true);
    setError(null);
    setOfflineNote(null);
    try {
      const scenarios = markets.map((m) => ({
        market_id: m.id,
        expected_sale_price_pen_kg: Number(marketPrices[m.id] || form.sale_price_pen_kg),
      }));
      const res = await api.compareScenarios({
        product_name: form.product_name,
        origin_district_id: Number(form.origin_district_id),
        quantity_kg: Number(form.quantity_kg),
        vehicle_type: form.vehicle_type,
        production_cost_pen_kg: Number(form.production_cost_pen_kg),
        fuel_price_pen_gal: Number(form.fuel_price_pen_gal),
        packaging_cost_per_kg: Number(form.packaging_cost_per_kg),
        handling_cost_per_kg: Number(form.handling_cost_per_kg),
        default_merma_pct: Number(form.merma_pct),
        scenarios,
      });
      setScenarioResult(res.data);
      if (res.computedOffline) {
        setOfflineNote('Modo sin conexión: comparador multi-mercado ejecutado localmente con las rutas cacheadas.');
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error al comparar mercados.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (producingDistricts.length && markets.length && !result) {
      runSingleCalculation(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [producingDistricts.length, markets.length]);

  const currentWeather = weatherList.find((w) => w.district_id === Number(form.origin_district_id)) || weatherList[0];

  return (
    <div>
      <div className="section-header">
        <div>
          <h1>Logística de papa, rentabilidad y mapa climático (OE03 / CP12)</h1>
          <p className="section-lead">
            Estime el costo real de flete por saco y por kilogramo, compare plazas mayoristas e integre clima agrícola
            en vivo (Open-Meteo) y rutas viales reales (OpenStreetMap / OSRM).
          </p>
        </div>
      </div>

      {/* Franja de Clima Agrícola Externo en Vivo (Open-Meteo — CP12) */}
      {currentWeather && (
        <div
          className={`notice-box ${
            currentWeather.agronomic_alert === 'ALERTA_HELADA' || currentWeather.agronomic_alert === 'LLUVIA_ALTA'
              ? 'notice-warn'
              : 'notice-info'
          }`}
          style={{ marginBottom: '1rem' }}
        >
          <CloudSun size={22} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
              <strong>
                Clima agrícola en {currentWeather.district_name} ({currentWeather.altitude_masl} m):{' '}
                {currentWeather.temperature_c}°C (mín {currentWeather.temp_min_c}°C / máx {currentWeather.temp_max_c}°C)
                · Lluvia: {currentWeather.precipitation_mm} mm
              </strong>
              <span className="badge badge-neutral">{currentWeather.provider}</span>
            </div>
            <div style={{ fontSize: '0.83rem', marginTop: '0.2rem' }}>{currentWeather.agronomic_advice}</div>
          </div>
        </div>
      )}

      <div className="subtabs">
        <button
          type="button"
          className={`subtab-btn ${mode === 'single' ? 'active' : ''}`}
          onClick={() => setMode('single')}
        >
          Calculadora y sensibilidad
        </button>
        <button
          type="button"
          className={`subtab-btn ${mode === 'compare' ? 'active' : ''}`}
          onClick={() => {
            setMode('compare');
            if (!scenarioResult) runScenarioComparison();
          }}
        >
          Comparador multi-mercado
        </button>
        <button
          type="button"
          className={`subtab-btn ${mode === 'map' ? 'active' : ''}`}
          onClick={() => setMode('map')}
        >
          <MapIcon size={14} style={{ marginRight: '0.3rem', verticalAlign: '-2px' }} />
          Mapa y Clima (OSM + Open-Meteo)
        </button>
      </div>

      {error && (
        <div className="notice-box notice-danger" style={{ marginBottom: '1rem' }} role="alert">
          <span>{error}</span>
        </div>
      )}

      {offlineNote && (
        <div className="notice-box notice-warn" style={{ marginBottom: '1rem' }}>
          <span>{offlineNote}</span>
        </div>
      )}

      {mode === 'map' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="surface-card form-stack">
            <div className="two-col">
              <div className="field-group">
                <label className="field-label">Distrito papero (Origen)</label>
                <select
                  className="select"
                  value={form.origin_district_id}
                  onChange={(e) => setForm({ ...form, origin_district_id: Number(e.target.value) })}
                >
                  {producingDistricts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.province}, {d.altitude_masl} m)
                    </option>
                  ))}
                </select>
              </div>
              <div className="field-group">
                <label className="field-label">Mercado mayorista (Destino)</label>
                <select
                  className="select"
                  value={form.destination_market_id}
                  onChange={(e) => setForm({ ...form, destination_market_id: Number(e.target.value) })}
                >
                  {markets.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {activeRoute && (
              <div className="notice-box notice-ok">
                <span>
                  <strong>Ruta trazada:</strong> {activeRoute.origin_district_name} →{' '}
                  {activeRoute.destination_market_name} · Distancia vial:{' '}
                  <strong className="mono">{activeRoute.distance_km} km</strong> · Tiempo estimado:{' '}
                  <strong className="mono">{activeRoute.estimated_hours} h</strong> ({activeRoute.provider})
                </span>
              </div>
            )}

            <MantaroMap
              districts={districts}
              markets={markets}
              weather={weatherList}
              activeRoute={activeRoute}
              selectedOriginId={Number(form.origin_district_id)}
              selectedMarketId={Number(form.destination_market_id)}
            />
          </div>

          {weatherList.length > 0 && (
            <div className="surface-card">
              <h2 style={{ fontSize: '1.15rem', marginBottom: '0.75rem' }}>
                Monitor climático en distritos paperos (Servicio externo Open-Meteo — CP12)
              </h2>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Distrito</th>
                      <th>Altitud</th>
                      <th>Temp. actual</th>
                      <th>Mín / Máx</th>
                      <th>Lluvia</th>
                      <th>Alerta para papa</th>
                    </tr>
                  </thead>
                  <tbody>
                    {weatherList.map((w) => (
                      <tr key={w.district_id}>
                        <td><strong>{w.district_name}</strong></td>
                        <td className="mono">{w.altitude_masl} m</td>
                        <td className="mono">{w.temperature_c} °C</td>
                        <td className="mono">{w.temp_min_c}° / {w.temp_max_c}°</td>
                        <td className="mono">{w.precipitation_mm} mm</td>
                        <td>
                          <span
                            className={`badge ${
                              w.agronomic_alert === 'CONDICION_OPTIMA'
                                ? 'badge-ok'
                                : w.agronomic_alert === 'ALERTA_HELADA'
                                ? 'badge-danger'
                                : 'badge-warn'
                            }`}
                          >
                            {w.agronomic_alert.replace('_', ' ')}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : mode === 'single' ? (
        <div className="split-grid">
          {/* Panel de parámetros del modelo */}
          <form
            className="surface-card form-stack"
            onSubmit={(e) => {
              e.preventDefault();
              runSingleCalculation(true);
            }}
          >
            <h2 style={{ fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Calculator size={19} color="var(--brand-primary)" />
              Parámetros del lote y ruta
            </h2>

            <div className="field-group">
              <label className="field-label" htmlFor="log-prod">Cultivo evaluado</label>
              <input
                id="log-prod"
                className="input"
                value={form.product_name}
                onChange={(e) => setForm({ ...form, product_name: e.target.value })}
                required
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="log-orig">Distrito productor (Origen)</label>
              <select
                id="log-orig"
                className="select"
                value={form.origin_district_id}
                onChange={(e) => setForm({ ...form, origin_district_id: Number(e.target.value) })}
              >
                {producingDistricts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.province}, {d.altitude_masl} m)
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="log-dest">Mercado destino</label>
              <select
                id="log-dest"
                className="select"
                value={form.destination_market_id}
                onChange={(e) => setForm({ ...form, destination_market_id: Number(e.target.value) })}
              >
                {markets.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} (Comisión {m.commission_pct}%)
                  </option>
                ))}
              </select>
            </div>

            <div className="two-col">
              <div className="field-group">
                <label className="field-label" htmlFor="log-qty">Volumen a enviar (kg)</label>
                <input
                  id="log-qty"
                  type="number"
                  step="any"
                  min="1"
                  max="100000"
                  className="input mono"
                  value={form.quantity_kg}
                  onChange={(e) => setForm({ ...form, quantity_kg: e.target.value })}
                  required
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="log-veh">Vehículo</label>
                <select
                  id="log-veh"
                  className="select"
                  value={form.vehicle_type}
                  onChange={(e) => setForm({ ...form, vehicle_type: e.target.value as VehicleType })}
                >
                  <option value="CAMIONETA_RURAL">Camioneta (1,500 kg)</option>
                  <option value="CAMION_FURGON">Furgón (4,000 kg)</option>
                  <option value="CAMION_MEDIANO">Camión (8,000 kg)</option>
                  <option value="TRAILER_CARGA">Tráiler (18,000 kg)</option>
                </select>
              </div>
            </div>

            <div className="two-col">
              <div className="field-group">
                <label className="field-label" htmlFor="log-price">Precio venta (S//kg)</label>
                <input
                  id="log-price"
                  type="number"
                  step="any"
                  min="0.01"
                  className="input mono"
                  value={form.sale_price_pen_kg}
                  onChange={(e) => setForm({ ...form, sale_price_pen_kg: e.target.value })}
                  required
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="log-cost">Costo prod. (S//kg)</label>
                <input
                  id="log-cost"
                  type="number"
                  step="any"
                  min="0"
                  className="input mono"
                  value={form.production_cost_pen_kg}
                  onChange={(e) => setForm({ ...form, production_cost_pen_kg: e.target.value })}
                  required
                />
              </div>
            </div>

            <div className="three-col">
              <div className="field-group">
                <label className="field-label" htmlFor="log-fuel">Diésel (S//gal)</label>
                <input
                  id="log-fuel"
                  type="number"
                  step="any"
                  min="0.1"
                  className="input mono"
                  value={form.fuel_price_pen_gal}
                  onChange={(e) => setForm({ ...form, fuel_price_pen_gal: e.target.value })}
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="log-merma">Merma (%)</label>
                <input
                  id="log-merma"
                  type="number"
                  step="any"
                  min="0"
                  max="45"
                  className="input mono"
                  value={form.merma_pct}
                  onChange={(e) => setForm({ ...form, merma_pct: e.target.value })}
                />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="log-pack">Empaque (S//kg)</label>
                <input
                  id="log-pack"
                  type="number"
                  step="any"
                  min="0"
                  className="input mono"
                  value={form.packaging_cost_per_kg}
                  onChange={(e) => setForm({ ...form, packaging_cost_per_kg: e.target.value })}
                />
              </div>
            </div>

            <button type="submit" className="btn btn-primary" disabled={loading}>
              <Calculator size={17} />
              {loading ? 'Calculando modelo...' : 'Calcular y guardar simulación'}
            </button>
          </form>

          {/* Resultados cuantitativos */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {result && (
              <>
                <div className={`notice-box ${VIABILITY_CLASS[result.profitability.viability_label]}`}>
                  <div style={{ width: '100%' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <strong>
                        Diagnóstico comercial: VIABILIDAD {result.profitability.viability_label}
                      </strong>
                      <span className="mono" style={{ fontWeight: 700 }}>
                        {result.logistics.origin_district_name} → {result.logistics.destination_market_name} (
                        {result.logistics.distance_km_one_way} km · {result.logistics.estimated_hours_one_way} h)
                      </span>
                    </div>
                    <p style={{ marginTop: '0.35rem' }}>{result.profitability.recommendation}</p>
                  </div>
                </div>

                <div className="two-col">
                  <div className="kpi-card">
                    <div className="kpi-label">Utilidad neta estimada</div>
                    <div
                      className="kpi-value"
                      style={{
                        color:
                          Number(result.profitability.net_profit_pen) > 0
                            ? 'var(--status-ok)'
                            : 'var(--status-danger)',
                      }}
                    >
                      {formatPen(result.profitability.net_profit_pen)}
                    </div>
                    <div className="kpi-sub">
                      Margen neto: <strong className="mono">{result.profitability.net_margin_pct}%</strong> · ROI:{' '}
                      <strong className="mono">{result.profitability.roi_pct}%</strong>
                    </div>
                  </div>

                  <div className="kpi-card">
                    <div className="kpi-label">Costo logístico directo</div>
                    <div className="kpi-value">{formatPen(result.logistics.direct_logistics_cost_pen)}</div>
                    <div className="kpi-sub">
                      Unitario: <strong className="mono">{formatPen(result.logistics.unit_direct_logistics_pen_kg)}/kg</strong> ·{' '}
                      {result.logistics.trips_required} viaje(s) ({result.logistics.capacity_utilization_pct}% carga)
                    </div>
                  </div>

                  <div className="kpi-card">
                    <div className="kpi-label">Precio de equilibrio (P_eq)</div>
                    <div className="kpi-value" style={{ color: 'var(--accent)' }}>
                      {formatPen(result.profitability.break_even_price_pen_kg)}
                    </div>
                    <div className="kpi-sub">
                      Precio mínimo por kg sin pérdida (actual: {formatPen(result.sale_price_pen_kg)})
                    </div>
                  </div>

                  <div className="kpi-card">
                    <div className="kpi-label">Volumen equilibrio (Q_eq)</div>
                    <div className="kpi-value">
                      {result.profitability.break_even_volume_kg
                        ? formatKg(result.profitability.break_even_volume_kg)
                        : 'No viable'}
                    </div>
                    <div className="kpi-sub">
                      Merma: {formatKg(result.logistics.merma_kg)} ({formatPen(result.logistics.merma_economic_loss_pen)})
                    </div>
                  </div>
                </div>

                {/* Desglose financiero y logístico */}
                <div className="two-col">
                  <div className="surface-card">
                    <h3 style={{ fontSize: '1.08rem', marginBottom: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <Truck size={18} color="var(--brand-primary)" />
                      Desglose de costos logísticos
                    </h3>
                    <table className="data-table">
                      <tbody>
                        <tr>
                          <td>Combustible ({result.logistics.effective_round_trip_km} km efect. ida/vuelta)</td>
                          <td className="mono" style={{ textAlign: 'right' }}>{formatPen(result.logistics.fuel_cost_pen)}</td>
                        </tr>
                        <tr>
                          <td>Mantenimiento vehicular (factor vía {result.logistics.road_difficulty_factor}x)</td>
                          <td className="mono" style={{ textAlign: 'right' }}>{formatPen(result.logistics.maintenance_cost_pen)}</td>
                        </tr>
                        <tr>
                          <td>Chofer y peajes (ida y retorno)</td>
                          <td className="mono" style={{ textAlign: 'right' }}>{formatPen(result.logistics.driver_and_tolls_pen)}</td>
                        </tr>
                        <tr>
                          <td>Empaque, estiba y descarga en plaza</td>
                          <td className="mono" style={{ textAlign: 'right' }}>{formatPen(result.logistics.packaging_and_handling_pen)}</td>
                        </tr>
                        <tr>
                          <td><strong>Costo logístico directo</strong></td>
                          <td className="mono" style={{ textAlign: 'right' }}><strong>{formatPen(result.logistics.direct_logistics_cost_pen)}</strong></td>
                        </tr>
                        <tr>
                          <td>Pérdida económica por merma ({formatKg(result.logistics.merma_kg)})</td>
                          <td className="mono" style={{ textAlign: 'right', color: 'var(--status-danger)' }}>
                            {formatPen(result.logistics.merma_economic_loss_pen)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div className="surface-card">
                    <h3 style={{ fontSize: '1.08rem', marginBottom: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <Scale size={18} color="var(--brand-primary)" />
                      Estado de resultados del lote
                    </h3>
                    <table className="data-table">
                      <tbody>
                        <tr>
                          <td>Ingreso bruto ({formatKg(result.logistics.deliverable_net_kg)} netos)</td>
                          <td className="mono" style={{ textAlign: 'right' }}><strong>{formatPen(result.profitability.gross_revenue_pen)}</strong></td>
                        </tr>
                        <tr>
                          <td>(-) Costo de producción ({formatKg(result.quantity_kg)})</td>
                          <td className="mono" style={{ textAlign: 'right' }}>{formatPen(result.profitability.production_cost_pen)}</td>
                        </tr>
                        <tr>
                          <td>(-) Costo logístico directo</td>
                          <td className="mono" style={{ textAlign: 'right' }}>{formatPen(result.logistics.direct_logistics_cost_pen)}</td>
                        </tr>
                        <tr>
                          <td>(-) Comisión de plaza ({result.profitability.market_commission_pct}%)</td>
                          <td className="mono" style={{ textAlign: 'right' }}>{formatPen(result.profitability.market_commission_pen)}</td>
                        </tr>
                        <tr>
                          <td><strong>Costo total comercial</strong></td>
                          <td className="mono" style={{ textAlign: 'right' }}><strong>{formatPen(result.profitability.total_commercial_cost_pen)}</strong></td>
                        </tr>
                        <tr>
                          <td><strong>(=) Utilidad neta del productor</strong></td>
                          <td
                            className="mono"
                            style={{
                              textAlign: 'right',
                              fontWeight: 700,
                              color:
                                Number(result.profitability.net_profit_pen) > 0
                                  ? 'var(--status-ok)'
                                  : 'var(--status-danger)',
                            }}
                          >
                            {formatPen(result.profitability.net_profit_pen)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Gráfico de sensibilidad */}
                <div className="surface-card">
                  <h3 style={{ fontSize: '1.1rem', marginBottom: '0.35rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    <TrendingUp size={18} color="var(--accent)" />
                    Análisis de sensibilidad ante fluctuaciones de precio (-15% a +15%)
                  </h3>
                  <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)', marginBottom: '0.85rem' }}>
                    Evalúa la resiliencia financiera del productor si el precio mayorista en plaza cae o sube el día del
                    despacho.
                  </p>
                  <SensitivityChart points={result.sensitivity} />
                </div>
              </>
            )}

            {history.length > 0 && (
              <div className="surface-card">
                <h3 style={{ fontSize: '1.08rem', marginBottom: '0.75rem' }}>
                  Simulaciones guardadas recientemente
                </h3>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Fecha</th>
                        <th>Cultivo / Ruta</th>
                        <th>Volumen</th>
                        <th>Logística</th>
                        <th>Utilidad neta</th>
                        <th>Viabilidad</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.map((s) => (
                        <tr key={s.id}>
                          <td className="mono" style={{ fontSize: '0.79rem' }}>{formatDateLima(s.created_at)}</td>
                          <td>
                            <strong>{s.product_name}</strong>
                            <div style={{ fontSize: '0.77rem', color: 'var(--ink-muted)' }}>
                              {s.origin_district_name} → {s.destination_market_name}
                            </div>
                          </td>
                          <td className="mono">{formatKg(s.quantity_kg)}</td>
                          <td className="mono">{formatPen(s.total_logistics_cost_pen)}</td>
                          <td className="mono"><strong>{formatPen(s.net_profit_pen)}</strong> ({s.net_margin_pct}%)</td>
                          <td>
                            <span className={`badge ${VIABILITY_BADGE[s.viability_label] || 'badge-neutral'}`}>
                              {s.viability_label}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Modo Comparador Multi-Mercado */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
          <form
            className="surface-card form-stack"
            onSubmit={(e) => {
              e.preventDefault();
              runScenarioComparison();
            }}
          >
            <div className="three-col">
              <div className="field-group">
                <label className="field-label">Distrito productor (Origen)</label>
                <select
                  className="select"
                  value={form.origin_district_id}
                  onChange={(e) => setForm({ ...form, origin_district_id: Number(e.target.value) })}
                >
                  {producingDistricts.map((d) => (
                    <option key={d.id} value={d.id}>{d.name} ({d.province})</option>
                  ))}
                </select>
              </div>
              <div className="field-group">
                <label className="field-label">Volumen del lote (kg)</label>
                <input
                  type="number"
                  className="input mono"
                  value={form.quantity_kg}
                  onChange={(e) => setForm({ ...form, quantity_kg: e.target.value })}
                />
              </div>
              <div className="field-group">
                <label className="field-label">Costo de producción (S//kg)</label>
                <input
                  type="number"
                  step="0.05"
                  className="input mono"
                  value={form.production_cost_pen_kg}
                  onChange={(e) => setForm({ ...form, production_cost_pen_kg: e.target.value })}
                />
              </div>
            </div>

            <div>
              <div className="field-label" style={{ marginBottom: '0.55rem' }}>
                Precio mayorista esperado por plaza destino (S//kg) — ajuste libremente para simular escenarios reales:
              </div>
              <div className="three-col">
                {markets.map((m) => (
                  <div key={m.id} className="field-group">
                    <label className="field-label" style={{ fontWeight: 600, fontSize: '0.78rem' }}>
                      {m.name}
                    </label>
                    <input
                      type="number"
                      step="0.05"
                      min="0.10"
                      className="input mono"
                      value={marketPrices[m.id] || ''}
                      onChange={(e) => setMarketPrices({ ...marketPrices, [m.id]: e.target.value })}
                    />
                  </div>
                ))}
              </div>
            </div>

            <div>
              <button type="submit" className="btn btn-primary" disabled={loading}>
                <Award size={17} />
                {loading ? 'Optimizando canales...' : 'Comparar rentabilidad en todas las plazas'}
              </button>
            </div>
          </form>

          {scenarioResult && (
            <>
              <div className="notice-box notice-ok">
                <Award size={22} style={{ flexShrink: 0 }} />
                <div>
                  <strong>Mejor canal comercial desde {scenarioResult.origin_district_name}: </strong>
                  {scenarioResult.best_market_name}. Genera una ventaja de{' '}
                  <strong className="mono">{formatPen(scenarioResult.profit_advantage_vs_worst_pen)}</strong> en utilidad
                  neta frente a la alternativa menos rentable para un lote de {formatKg(scenarioResult.quantity_kg)}.
                </div>
              </div>

              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Ranking</th>
                      <th>Mercado destino</th>
                      <th>Distancia</th>
                      <th>Precio esperado</th>
                      <th>Logística directa</th>
                      <th>Flete / kg</th>
                      <th>P. Equilibrio</th>
                      <th>Utilidad neta</th>
                      <th>Margen / ROI</th>
                      <th>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scenarioResult.results.map((r) => (
                      <tr key={r.market_id} style={r.rank === 1 ? { background: 'var(--brand-soft)' } : undefined}>
                        <td className="mono"><strong>#{r.rank}</strong></td>
                        <td><strong>{r.market_name}</strong></td>
                        <td className="mono">{r.distance_km_one_way} km</td>
                        <td className="mono">{formatPen(r.expected_sale_price_pen_kg)}/kg</td>
                        <td className="mono">{formatPen(r.direct_logistics_cost_pen)}</td>
                        <td className="mono">{formatPen(r.unit_direct_logistics_pen_kg)}</td>
                        <td className="mono">{formatPen(r.break_even_price_pen_kg)}</td>
                        <td
                          className="mono"
                          style={{
                            fontWeight: 700,
                            color: Number(r.net_profit_pen) > 0 ? 'var(--status-ok)' : 'var(--status-danger)',
                          }}
                        >
                          {formatPen(r.net_profit_pen)}
                        </td>
                        <td className="mono">{r.net_margin_pct}% / {r.roi_pct}%</td>
                        <td>
                          <span className={`badge ${VIABILITY_BADGE[r.viability_label] || 'badge-neutral'}`}>
                            {r.viability_label}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
