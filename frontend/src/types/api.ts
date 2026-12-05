export type UserRole = 'PRODUCTOR' | 'COMPRADOR' | 'ADMIN';
export type QualityGrade = 'EXTRA' | 'PRIMERA' | 'SEGUNDA' | 'ORGANICA';
export type VehicleType = 'CAMIONETA_RURAL' | 'CAMION_FURGON' | 'CAMION_MEDIANO' | 'TRAILER_CARGA';

export interface UserPublic {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  phone: string | null;
  organization_name: string | null;
  district_id: number | null;
  district_name: string | null;
  privacy_consent_accepted: boolean;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in_seconds: number;
  user: UserPublic;
}

export interface District {
  id: number;
  name: string;
  province: string;
  department: string;
  altitude_masl: number;
  is_producing_zone: boolean;
  latitude: string;
  longitude: string;
}

export interface Market {
  id: number;
  name: string;
  market_type: string;
  district_id: number;
  district_name: string;
  commission_pct: string;
  unloading_fee_per_kg: string;
  notes: string | null;
}

export interface Category {
  id: number;
  slug: string;
  name: string;
  default_merma_pct: string;
  storage_days_typical: number;
}

export interface RouteDistance {
  id: number;
  origin_district_id: number;
  origin_district_name: string;
  destination_market_id: number;
  destination_market_name: string;
  distance_km: string;
  estimated_hours: string;
  toll_cost_pen: string;
  road_difficulty_factor: string;
}

export interface LotSummary {
  id: number;
  lot_code: string;
  harvest_date: string;
  expiry_date: string | null;
  initial_kg: string;
  available_kg: string;
  reserved_kg: string;
  sold_kg: string;
  merma_kg: string;
  storage_location: string;
  status: string;
}

export interface Product {
  id: number;
  producer_id: number;
  producer_name: string;
  producer_organization: string | null;
  producer_phone: string | null;
  category_id: number;
  category_name: string;
  district_id: number;
  district_name: string;
  province_name: string;
  name: string;
  variety: string;
  quality_grade: QualityGrade;
  price_per_kg_pen: string;
  production_cost_per_kg_pen: string;
  min_order_kg: string;
  sack_weight_kg: string;
  reorder_point_kg: string;
  is_low_stock: boolean;
  available_sacks_50kg: number;
  description: string;
  image_url: string | null;
  is_active: boolean;
  total_available_kg: string;
  active_lots_count: number;
  lots: LotSummary[];
  created_at: string;
}

export interface InventoryLotDetail {
  id: number;
  product_id: number;
  product_name: string;
  variety: string;
  producer_id: number;
  producer_name: string;
  district_name: string;
  lot_code: string;
  harvest_date: string;
  expiry_date: string | null;
  initial_kg: string;
  available_kg: string;
  reserved_kg: string;
  sold_kg: string;
  merma_kg: string;
  storage_location: string;
  status: string;
  merma_rate_pct: string;
  created_at: string;
}

export interface InventoryMovement {
  id: number;
  lot_id: number;
  lot_code: string;
  product_name: string;
  movement_type: string;
  quantity_kg: string;
  reference_order_id: number | null;
  reason: string;
  performed_by_name: string;
  created_at: string;
}

export interface OrderItemOut {
  id: number;
  product_id: number;
  product_name: string;
  lot_id: number;
  lot_code: string;
  quantity_kg: string;
  unit_price_pen: string;
  line_total_pen: string;
}

export interface Order {
  id: number;
  order_code: string;
  buyer_id: number;
  buyer_name: string;
  producer_id: number;
  producer_name: string;
  destination_market_id: number | null;
  destination_market_name: string | null;
  delivery_address: string;
  status: 'PENDIENTE' | 'CONFIRMADO' | 'EN_PREPARACION' | 'EN_TRANSITO' | 'ENTREGADO' | 'CANCELADO';
  transporter_name: string | null;
  vehicle_plate: string | null;
  dispatch_guide_code: string | null;
  subtotal_pen: string;
  estimated_logistics_pen: string;
  total_pen: string;
  total_kg: string;
  notes: string | null;
  items: OrderItemOut[];
  created_at: string;
  updated_at: string;
}

export interface SensitivityPoint {
  price_variation_pct: number;
  sale_price_pen_kg: string;
  net_profit_pen: string;
  net_margin_pct: string;
  viability_label: string;
}

export interface LogisticsBreakdown {
  origin_district_name: string;
  destination_market_name: string;
  vehicle_type: VehicleType;
  vehicle_label: string;
  vehicle_capacity_kg: string;
  distance_km_one_way: string;
  effective_round_trip_km: string;
  road_difficulty_factor: string;
  estimated_hours_one_way: string;
  trips_required: number;
  capacity_utilization_pct: string;
  fuel_cost_pen: string;
  maintenance_cost_pen: string;
  driver_and_tolls_pen: string;
  packaging_and_handling_pen: string;
  direct_logistics_cost_pen: string;
  merma_kg: string;
  deliverable_net_kg: string;
  merma_economic_loss_pen: string;
  total_logistics_cost_pen: string;
  unit_direct_logistics_pen_kg: string;
  unit_effective_logistics_pen_kg: string;
}

export interface ProfitabilityBreakdown {
  gross_revenue_pen: string;
  production_cost_pen: string;
  market_commission_pct: string;
  market_commission_pen: string;
  total_commercial_cost_pen: string;
  net_profit_pen: string;
  gross_margin_pct: string;
  net_margin_pct: string;
  roi_pct: string;
  break_even_price_pen_kg: string;
  break_even_volume_kg: string | null;
  viability_label: 'ALTA' | 'MODERADA' | 'RIESGO' | 'PERDIDA';
  recommendation: string;
}

export interface LogisticsCalculationResponse {
  simulation_id: number | null;
  product_name: string;
  quantity_kg: string;
  sale_price_pen_kg: string;
  production_cost_pen_kg: string;
  logistics: LogisticsBreakdown;
  profitability: ProfitabilityBreakdown;
  sensitivity: SensitivityPoint[];
}

export interface ScenarioComparisonItem {
  rank: number;
  market_id: number;
  market_name: string;
  distance_km_one_way: string;
  expected_sale_price_pen_kg: string;
  direct_logistics_cost_pen: string;
  unit_direct_logistics_pen_kg: string;
  net_profit_pen: string;
  net_margin_pct: string;
  roi_pct: string;
  break_even_price_pen_kg: string;
  viability_label: string;
}

export interface ScenarioComparisonResponse {
  product_name: string;
  origin_district_name: string;
  quantity_kg: string;
  best_market_name: string;
  profit_advantage_vs_worst_pen: string;
  results: ScenarioComparisonItem[];
}

export interface SimulationHistory {
  id: number;
  product_name: string;
  origin_district_name: string;
  destination_market_name: string;
  quantity_kg: string;
  vehicle_type: string;
  sale_price_pen_kg: string;
  total_logistics_cost_pen: string;
  net_profit_pen: string;
  net_margin_pct: string;
  break_even_price_pen: string;
  viability_label: string;
  created_at: string;
}

export interface LowStockAlert {
  product_id: number;
  product_name: string;
  variety: string;
  district_name: string;
  available_kg: string;
  reorder_point_kg: string;
  deficit_kg: string;
  recommended_sacks_50kg: number;
}

export interface AnalyticsOverview {
  total_active_products: number;
  total_producers: number;
  total_buyers: number;
  total_available_stock_kg: string;
  total_reserved_stock_kg: string;
  total_sold_kg: string;
  total_merma_kg: string;
  global_merma_rate_pct: string;
  total_orders: number;
  delivered_orders: number;
  fulfillment_rate_pct: string;
  gross_merchandise_value_pen: string;
  avg_order_value_pen: string;
  avg_logistics_share_pct: string;
  low_stock_products_count: number;
  low_stock_alerts: LowStockAlert[];
  by_district: {
    district_name: string;
    province: string;
    active_products: number;
    available_kg: string;
    orders_volume_kg: string;
    gmv_pen: string;
  }[];
  by_category: {
    category_name: string;
    products_count: number;
    available_kg: string;
    avg_price_pen_kg: string;
    avg_merma_pct: string;
  }[];
  data_quality: {
    completeness_pct: string;
    lots_with_kardex_pct: string;
    products_with_valid_pricing_pct: string;
    total_audit_events: number;
    dataset_notice: string;
  };
}

export interface ForecastCropOption {
  crop_name: string;
  category_name: string;
  observations: number;
}

export interface DemandForecast {
  crop_name: string;
  category_name: string;
  district_scope: string;
  horizon_months: number;
  selected_model_code: string;
  selected_model_name: string;
  trend_direction: string;
  expected_next_month_kg: string;
  expected_horizon_total_kg: string;
  peak_season_months: string[];
  historical: {
    period: string;
    year: number;
    month: number;
    demand_kg: string;
    avg_price_pen_kg: string;
  }[];
  forecast: {
    period: string;
    year: number;
    month: number;
    predicted_kg: string;
    lower_bound_kg: string;
    upper_bound_kg: string;
  }[];
  model_comparison: {
    model_code: string;
    model_name: string;
    formula_summary: string;
    mae_kg: string;
    rmse_kg: string;
    mape_pct: string;
    is_selected: boolean;
  }[];
  data_source_label: string;
  is_reference_dataset: boolean;
}

export interface WeatherItem {
  district_id: number;
  district_name: string;
  province: string;
  altitude_masl: number;
  latitude: number;
  longitude: number;
  temperature_c: number;
  temp_min_c: number;
  temp_max_c: number;
  humidity_pct: number;
  precipitation_mm: number;
  wind_speed_kmh: number;
  agronomic_alert: 'ALERTA_HELADA' | 'LLUVIA_ALTA' | 'LLUVIA_MODERADA' | 'CONDICION_OPTIMA';
  agronomic_advice: string;
  provider: string;
  source_mode: 'LIVE_EXTERNAL_API' | 'FALLBACK_LOCAL';
  fetched_at_lima: string;
}

export interface ExternalRouteOut {
  origin_district_name: string;
  destination_market_name: string;
  distance_km: number;
  estimated_hours: number;
  geometry_latlng: [number, number][];
  provider: string;
  source_mode: 'LIVE_EXTERNAL_API' | 'FALLBACK_LOCAL';
}

export interface ReorderPointScenario {
  scenario_name: string;
  daily_demand_kg: string;
  lead_time_days: string;
  safety_stock_kg: string;
  reorder_point_kg: string;
  current_inventory_kg: string;
  decision: string;
  recommended_sacks_50kg: number;
}

export interface ReorderPointResponse {
  product_name: string;
  formula: string;
  reorder_point_kg: string;
  current_inventory_kg: string;
  days_of_stock_remaining: string;
  deficit_kg: string;
  recommended_order_kg: string;
  recommended_sacks_50kg: number;
  decision: 'REPONER' | 'STOCK_SUFICIENTE';
  explanation: string;
  scenarios: ReorderPointScenario[];
}

export interface LotTraceabilityOut {
  lot_code: string;
  product_name: string;
  variety: string;
  category_name: string;
  quality_grade: string;
  producer_name: string;
  producer_organization: string | null;
  origin_district: string;
  origin_province: string;
  origin_altitude_masl: number;
  harvest_date: string;
  expiry_date: string | null;
  storage_location: string;
  status: string;
  initial_kg: string;
  available_kg: string;
  reserved_kg: string;
  sold_kg: string;
  merma_kg: string;
  available_sacks_50kg: number;
  movements: InventoryMovement[];
  linked_orders: {
    order_code: string;
    status: string;
    quantity_kg: string;
    buyer_name: string;
    destination_market_name: string | null;
    transporter_name: string | null;
    vehicle_plate: string | null;
    dispatch_guide_code: string | null;
    created_at: string;
  }[];
}
