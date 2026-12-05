import type {
  AnalyticsOverview,
  Category,
  DemandForecast,
  District,
  ExternalRouteOut,
  ForecastCropOption,
  InventoryLotDetail,
  InventoryMovement,
  LogisticsCalculationResponse,
  LotTraceabilityOut,
  Market,
  Order,
  Product,
  ReorderPointResponse,
  RouteDistance,
  ScenarioComparisonResponse,
  SimulationHistory,
  TokenResponse,
  UserPublic,
  VehicleType,
  WeatherItem,
} from '../types/api';
import { calculateLogisticsOffline, compareScenariosOffline } from './offlineLogistics';
import {
  enqueueOfflineAction,
  getCachedData,
  setCachedData,
  type OfflineActionType,
  type SyncQueueItem,
} from './offlineStore';
import { setLastSyncTimestamp } from './syncEngine';

const API_BASE = import.meta.env.VITE_API_BASE || '/api/v1';

export class ApiError extends Error {
  status: number;
  isNetworkError: boolean;
  constructor(message: string, status: number, isNetworkError = false) {
    super(message);
    this.status = status;
    this.isNetworkError = isNetworkError;
  }
}

export interface OfflineMutationResult<T> {
  data: T | null;
  queuedOffline: boolean;
  queueItem?: SyncQueueItem;
}

function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

async function rawRequest<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError('Sin conexión a internet. Trabajando con datos locales.', 0, true);
  }

  if (!res.ok) {
    let message = `Error ${res.status} al comunicarse con el servidor.`;
    try {
      const errBody = await res.json();
      if (typeof errBody.detail === 'string') {
        message = errBody.detail;
      } else if (Array.isArray(errBody.detail) && errBody.detail[0]?.msg) {
        message = errBody.detail.map((d: { msg: string }) => d.msg).join(' · ');
      }
    } catch {
      // ignore non-json error body
    }
    throw new ApiError(message, res.status, false);
  }

  return res.json() as Promise<T>;
}

/** GET con caché automático en IndexedDB: red primero, respaldo offline transparente. */
async function cachedGet<T>(
  path: string,
  cacheKey: string,
  token?: string | null
): Promise<T> {
  if (!isBrowserOffline()) {
    try {
      const fresh = await rawRequest<T>(path, {}, token);
      await setCachedData(cacheKey, fresh);
      return fresh;
    } catch (err) {
      if (err instanceof ApiError && !err.isNetworkError) {
        throw err;
      }
    }
  }

  const cached = await getCachedData<T>(cacheKey);
  if (cached) {
    return cached.data;
  }
  throw new ApiError(
    'Sin conexión a internet y aún no hay datos guardados localmente para esta sección.',
    0,
    true
  );
}

/** Mutación con cola offline automática si no hay red. */
async function offlineSafeMutate<T>(params: {
  path: string;
  method: 'POST' | 'PATCH';
  payload: Record<string, unknown>;
  token?: string | null;
  offlineType: OfflineActionType;
  offlineLabel: string;
}): Promise<OfflineMutationResult<T>> {
  if (!isBrowserOffline()) {
    try {
      const data = await rawRequest<T>(
        params.path,
        { method: params.method, body: JSON.stringify(params.payload) },
        params.token
      );
      setLastSyncTimestamp();
      return { data, queuedOffline: false };
    } catch (err) {
      if (err instanceof ApiError && !err.isNetworkError) {
        throw err;
      }
    }
  }

  const queueItem = await enqueueOfflineAction({
    type: params.offlineType,
    label: params.offlineLabel,
    endpoint: params.path,
    method: params.method,
    payload: params.payload,
  });
  return { data: null, queuedOffline: true, queueItem };
}

export const api = {
  // Autenticación
  login: (email: string, password: string) =>
    rawRequest<TokenResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  register: (payload: {
    full_name: string;
    email: string;
    password: string;
    role: 'PRODUCTOR' | 'COMPRADOR';
    phone?: string;
    organization_name?: string;
    district_id?: number;
    privacy_consent_accepted: boolean;
  }) =>
    rawRequest<TokenResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  me: (token: string) => rawRequest<UserPublic>('/auth/me', {}, token),

  // Referencias Valle del Mantaro (cacheadas offline)
  getDistricts: (producingOnly = false) =>
    cachedGet<District[]>(
      `/reference/districts?producing_only=${producingOnly}`,
      `districts:${producingOnly}`
    ),
  getMarkets: () => cachedGet<Market[]>('/reference/markets', 'markets'),
  getCategories: () => cachedGet<Category[]>('/reference/categories', 'categories'),
  getRoutes: () => cachedGet<RouteDistance[]>('/reference/routes', 'routes'),

  // OE01 Productos (con filtrado local offline)
  getProducts: async (params?: {
    search?: string;
    category_id?: number;
    district_id?: number;
    quality_grade?: string;
    only_available?: boolean;
  }): Promise<Product[]> => {
    const sp = new URLSearchParams();
    if (params?.search) sp.set('search', params.search);
    if (params?.category_id) sp.set('category_id', String(params.category_id));
    if (params?.district_id) sp.set('district_id', String(params.district_id));
    if (params?.quality_grade) sp.set('quality_grade', params.quality_grade);
    if (params?.only_available) sp.set('only_available', 'true');
    const qs = sp.toString();

    if (!isBrowserOffline()) {
      try {
        const list = await rawRequest<Product[]>(`/products${qs ? `?${qs}` : ''}`);
        if (!qs) {
          await setCachedData('products:all', list);
        }
        return list;
      } catch (err) {
        if (err instanceof ApiError && !err.isNetworkError) throw err;
      }
    }

    const cached = await getCachedData<Product[]>('products:all');
    if (!cached) return [];

    let filtered = cached.data;
    if (params?.category_id) filtered = filtered.filter((p) => p.category_id === params.category_id);
    if (params?.district_id) filtered = filtered.filter((p) => p.district_id === params.district_id);
    if (params?.quality_grade) filtered = filtered.filter((p) => p.quality_grade === params.quality_grade);
    if (params?.only_available) filtered = filtered.filter((p) => Number(p.total_available_kg) > 0);
    if (params?.search) {
      const q = params.search.toLowerCase().trim();
      filtered = filtered.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.variety.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.district_name.toLowerCase().includes(q)
      );
    }
    return filtered;
  },

  createProduct: (payload: Record<string, unknown>, token: string) =>
    offlineSafeMutate<Product>({
      path: '/products',
      method: 'POST',
      payload,
      token,
      offlineType: 'CREATE_PRODUCT',
      offlineLabel: `Publicar cosecha: ${String(payload.name || 'Producto')} (${String(payload.initial_lot_kg || 0)} kg)`,
    }),

  // OE02 Inventario y Pedidos
  getLots: (token: string, mineOnly = false) =>
    cachedGet<InventoryLotDetail[]>(
      `/inventory/lots?mine_only=${mineOnly}`,
      `lots:${mineOnly}`,
      token
    ),

  recordMovement: (
    lotId: number,
    lotCode: string,
    payload: { movement_type: 'INGRESO' | 'MERMA' | 'AJUSTE'; quantity_kg: number; reason: string },
    token: string
  ) =>
    offlineSafeMutate<InventoryLotDetail>({
      path: `/inventory/lots/${lotId}/movements`,
      method: 'POST',
      payload,
      token,
      offlineType: 'RECORD_MOVEMENT',
      offlineLabel: `Kardex ${payload.movement_type}: ${payload.quantity_kg} kg en ${lotCode}`,
    }),

  getMovements: (token: string, limit = 40) =>
    cachedGet<InventoryMovement[]>(
      `/inventory/movements?limit=${limit}`,
      `movements:${limit}`,
      token
    ),

  getOrders: (token: string) => cachedGet<Order[]>('/orders', 'orders', token),

  createOrder: (
    payload: {
      items: { lot_id: number; quantity_kg: number }[];
      destination_market_id?: number;
      delivery_address: string;
      notes?: string;
    },
    productLabel: string,
    token: string
  ) => {
    const qty = payload.items.reduce((acc, it) => acc + Number(it.quantity_kg), 0);
    return offlineSafeMutate<Order>({
      path: '/orders',
      method: 'POST',
      payload,
      token,
      offlineType: 'CREATE_ORDER',
      offlineLabel: `Pedido: ${qty} kg de ${productLabel}`,
    });
  },

  updateOrderStatus: (
    orderId: number,
    orderCode: string,
    status: string,
    token: string,
    reason?: string
  ) =>
    offlineSafeMutate<Order>({
      path: `/orders/${orderId}/status`,
      method: 'PATCH',
      payload: { status, reason },
      token,
      offlineType: 'UPDATE_ORDER_STATUS',
      offlineLabel: `Pedido ${orderCode} → ${status.replace('_', ' ')}`,
    }),

  // OE03 Logística y Rentabilidad (con motor local offline + cola de guardado)
  calculateLogistics: async (
    payload: {
      product_name: string;
      origin_district_id: number;
      destination_market_id: number;
      quantity_kg: number;
      vehicle_type: VehicleType;
      sale_price_pen_kg: number;
      production_cost_pen_kg: number;
      fuel_price_pen_gal: number;
      packaging_cost_per_kg: number;
      handling_cost_per_kg: number;
      merma_pct: number;
      save_simulation: boolean;
    },
    token?: string | null
  ): Promise<{ data: LogisticsCalculationResponse; computedOffline: boolean; queuedSave: boolean }> => {
    if (!isBrowserOffline()) {
      try {
        const data = await rawRequest<LogisticsCalculationResponse>(
          '/logistics/calculate',
          { method: 'POST', body: JSON.stringify(payload) },
          token
        );
        return { data, computedOffline: false, queuedSave: false };
      } catch (err) {
        if (err instanceof ApiError && !err.isNetworkError) throw err;
      }
    }

    // Cálculo matemático exacto en local sin internet
    const [distsCache, mktsCache, routesCache] = await Promise.all([
      getCachedData<District[]>('districts:false'),
      getCachedData<Market[]>('markets'),
      getCachedData<RouteDistance[]>('routes'),
    ]);

    const origin = distsCache?.data.find((d) => d.id === payload.origin_district_id);
    const market = mktsCache?.data.find((m) => m.id === payload.destination_market_id);
    if (!origin || !market) {
      throw new ApiError(
        'Sin conexión y sin datos geográficos locales aún. Conéctese una vez para descargar rutas del Mantaro.',
        0,
        true
      );
    }
    const route = routesCache?.data.find(
      (r) =>
        r.origin_district_id === payload.origin_district_id &&
        r.destination_market_id === payload.destination_market_id
    );

    const localData = calculateLogisticsOffline({
      productName: payload.product_name,
      origin,
      market,
      route,
      quantityKg: payload.quantity_kg,
      vehicleType: payload.vehicle_type,
      salePricePenKg: payload.sale_price_pen_kg,
      productionCostPenKg: payload.production_cost_pen_kg,
      fuelPricePenGal: payload.fuel_price_pen_gal,
      packagingCostPerKg: payload.packaging_cost_per_kg,
      handlingCostPerKg: payload.handling_cost_per_kg,
      mermaPct: payload.merma_pct,
    });

    let queuedSave = false;
    if (payload.save_simulation) {
      await enqueueOfflineAction({
        type: 'SAVE_SIMULATION',
        label: `Simulación flete: ${payload.product_name} (${payload.quantity_kg} kg → ${market.name})`,
        endpoint: '/logistics/calculate',
        method: 'POST',
        payload,
      });
      queuedSave = true;
    }

    return { data: localData, computedOffline: true, queuedSave };
  },

  compareScenarios: async (payload: {
    product_name: string;
    origin_district_id: number;
    quantity_kg: number;
    vehicle_type: VehicleType;
    production_cost_pen_kg: number;
    fuel_price_pen_gal: number;
    packaging_cost_per_kg: number;
    handling_cost_per_kg: number;
    default_merma_pct: number;
    scenarios: { market_id: number; expected_sale_price_pen_kg: number }[];
  }): Promise<{ data: ScenarioComparisonResponse; computedOffline: boolean }> => {
    if (!isBrowserOffline()) {
      try {
        const data = await rawRequest<ScenarioComparisonResponse>('/logistics/compare-scenarios', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        return { data, computedOffline: false };
      } catch (err) {
        if (err instanceof ApiError && !err.isNetworkError) throw err;
      }
    }

    const [distsCache, mktsCache, routesCache] = await Promise.all([
      getCachedData<District[]>('districts:false'),
      getCachedData<Market[]>('markets'),
      getCachedData<RouteDistance[]>('routes'),
    ]);
    const origin = distsCache?.data.find((d) => d.id === payload.origin_district_id);
    if (!origin || !mktsCache) {
      throw new ApiError('Sin conexión y sin rutas locales descargadas todavía.', 0, true);
    }

    const localData = compareScenariosOffline({
      productName: payload.product_name,
      origin,
      markets: mktsCache.data,
      routes: routesCache?.data || [],
      quantityKg: payload.quantity_kg,
      vehicleType: payload.vehicle_type,
      productionCostPenKg: payload.production_cost_pen_kg,
      fuelPricePenGal: payload.fuel_price_pen_gal,
      packagingCostPerKg: payload.packaging_cost_per_kg,
      handlingCostPerKg: payload.handling_cost_per_kg,
      defaultMermaPct: payload.default_merma_pct,
      scenarios: payload.scenarios,
    });
    return { data: localData, computedOffline: true };
  },

  getSimulations: (limit = 15) =>
    cachedGet<SimulationHistory[]>(`/logistics/simulations?limit=${limit}`, `simulations:${limit}`),

  // OE04 Analítica y Demanda (cacheadas offline)
  getAnalyticsOverview: () => cachedGet<AnalyticsOverview>('/analytics/overview', 'analytics:overview'),
  getForecastCrops: () => cachedGet<ForecastCropOption[]>('/analytics/crops', 'analytics:crops'),
  getDemandForecast: (cropName: string, horizonMonths = 4) =>
    cachedGet<DemandForecast>(
      `/analytics/demand-forecast?crop_name=${encodeURIComponent(cropName)}&horizon_months=${horizonMonths}`,
      `analytics:forecast:${cropName}:${horizonMonths}`
    ),

  // Servicios Externos Reales (Open-Meteo + OSRM / OpenStreetMap — CP12)
  getWeather: async (districtId?: number): Promise<WeatherItem[]> => {
    const path = districtId ? `/external/weather?district_id=${districtId}` : '/external/weather';
    const key = districtId ? `weather:${districtId}` : 'weather:all';
    const res = await cachedGet<{ items: WeatherItem[] }>(path, key);
    return res.items;
  },

  getExternalRoute: (originDistrictId: number, destinationMarketId: number) =>
    cachedGet<ExternalRouteOut>(
      `/external/route?origin_district_id=${originDistrictId}&destination_market_id=${destinationMarketId}`,
      `ext-route:${originDistrictId}:${destinationMarketId}`
    ),

  // Punto de Reposición PR = (D × L) + SS (CE01N2 / CP09) con respaldo matemático offline
  calculateReorderPoint: async (payload: {
    product_name: string;
    daily_demand_kg: number;
    lead_time_days: number;
    safety_stock_kg: number;
    current_inventory_kg: number;
  }): Promise<ReorderPointResponse> => {
    if (!isBrowserOffline()) {
      try {
        return await rawRequest<ReorderPointResponse>('/inventory/reorder-point', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      } catch (err) {
        if (err instanceof ApiError && !err.isNetworkError) throw err;
      }
    }
    const evalSc = (name: string, d: number, l: number, ss: number) => {
      const pr = Math.round((d * l + ss) * 100) / 100;
      const needs = payload.current_inventory_kg <= pr;
      const rec = needs ? Math.max(0, pr - payload.current_inventory_kg + d * 2) : 0;
      return {
        scenario_name: name,
        daily_demand_kg: d.toFixed(2),
        lead_time_days: l.toFixed(2),
        safety_stock_kg: ss.toFixed(2),
        reorder_point_kg: pr.toFixed(2),
        current_inventory_kg: payload.current_inventory_kg.toFixed(2),
        decision: needs ? 'REPONER' : 'NO ACTIVAR REPOSICION',
        recommended_sacks_50kg: rec > 0 ? Math.ceil(rec / 50) : 0,
      };
    };
    const pr = Math.round((payload.daily_demand_kg * payload.lead_time_days + payload.safety_stock_kg) * 100) / 100;
    const needs = payload.current_inventory_kg <= pr;
    const days = payload.daily_demand_kg > 0 ? payload.current_inventory_kg / payload.daily_demand_kg : 0;
    const deficit = Math.max(0, pr - payload.current_inventory_kg);
    const recKg = needs ? deficit + payload.daily_demand_kg * 3 : 0;
    const sacks = recKg > 0 ? Math.ceil(recKg / 50) : 0;
    return {
      product_name: payload.product_name,
      formula: 'PR = (D × L) + SS',
      reorder_point_kg: pr.toFixed(2),
      current_inventory_kg: payload.current_inventory_kg.toFixed(2),
      days_of_stock_remaining: days.toFixed(2),
      deficit_kg: deficit.toFixed(2),
      recommended_order_kg: recKg.toFixed(2),
      recommended_sacks_50kg: sacks,
      decision: needs ? 'REPONER' : 'STOCK_SUFICIENTE',
      explanation: needs
        ? `Inventario (${payload.current_inventory_kg} kg) <= PR (${pr} kg). Reponer ~${sacks} sacos de 50 kg (modo offline).`
        : `Inventario (${payload.current_inventory_kg} kg) > PR (${pr} kg). Stock suficiente (modo offline).`,
      scenarios: [
        evalSc('Escenario Base', payload.daily_demand_kg, payload.lead_time_days, payload.safety_stock_kg),
        evalSc('Menor demanda (-30%)', payload.daily_demand_kg * 0.7, payload.lead_time_days, payload.safety_stock_kg),
        evalSc('Retraso logístico (+2 días)', payload.daily_demand_kg, payload.lead_time_days + 2, payload.safety_stock_kg),
      ],
    };
  },

  traceLot: (lotCode: string) =>
    cachedGet<LotTraceabilityOut>(`/inventory/trace/${encodeURIComponent(lotCode)}`, `trace:${lotCode}`),

  /** Pre-descarga silenciosa para que los 4 módulos funcionen de inmediato al perder señal. */
  warmOfflineCache: async (token?: string | null) => {
    if (isBrowserOffline()) return;
    await Promise.allSettled([
      api.getDistricts(false),
      api.getMarkets(),
      api.getCategories(),
      api.getRoutes(),
      api.getWeather(),
      api.getProducts(),
      api.getSimulations(12),
      api.getAnalyticsOverview(),
      api.getForecastCrops().then((crops) => {
        if (crops[0]) {
          return api.getDemandForecast(crops[0].crop_name, 4);
        }
        return undefined;
      }),
      ...(token ? [api.getOrders(token), api.getLots(token, false), api.getMovements(token, 40)] : []),
    ]);
    setLastSyncTimestamp();
  },

  exportOrdersCsv: async (token: string) => {
    const res = await fetch(`${API_BASE}/analytics/export/orders.csv`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new ApiError('No tiene permisos para exportar el CSV.', res.status);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'papamarket_mantaro_pedidos.csv';
    a.click();
    URL.revokeObjectURL(url);
  },
};

export function formatPen(value: string | number): string {
  const num = typeof value === 'string' ? Number(value) : value;
  return new Intl.NumberFormat('es-PE', {
    style: 'currency',
    currency: 'PEN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(num) ? num : 0);
}

export function formatKg(value: string | number): string {
  const num = typeof value === 'string' ? Number(value) : value;
  return `${new Intl.NumberFormat('es-PE', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(num) ? num : 0)} kg`;
}

export function formatDateLima(iso: string): string {
  try {
    return new Intl.DateTimeFormat('es-PE', {
      timeZone: 'America/Lima',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatDateTimeLima(iso: string): string {
  try {
    return new Intl.DateTimeFormat('es-PE', {
      timeZone: 'America/Lima',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}
