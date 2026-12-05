from decimal import Decimal

from pydantic import BaseModel


class DistrictVolumeKPI(BaseModel):
    district_name: str
    province: str
    active_products: int
    available_kg: Decimal
    orders_volume_kg: Decimal
    gmv_pen: Decimal


class CategoryKPI(BaseModel):
    category_name: str
    products_count: int
    available_kg: Decimal
    avg_price_pen_kg: Decimal
    avg_merma_pct: Decimal


class DataQualityMetrics(BaseModel):
    completeness_pct: Decimal
    lots_with_kardex_pct: Decimal
    products_with_valid_pricing_pct: Decimal
    total_audit_events: int
    dataset_notice: str


class LowStockAlertOut(BaseModel):
    product_id: int
    product_name: str
    variety: str
    district_name: str
    available_kg: Decimal
    reorder_point_kg: Decimal
    deficit_kg: Decimal
    recommended_sacks_50kg: int


class AnalyticsOverviewOut(BaseModel):
    total_active_products: int
    total_producers: int
    total_buyers: int
    total_available_stock_kg: Decimal
    total_reserved_stock_kg: Decimal
    total_sold_kg: Decimal
    total_merma_kg: Decimal
    global_merma_rate_pct: Decimal
    total_orders: int
    delivered_orders: int
    fulfillment_rate_pct: Decimal
    gross_merchandise_value_pen: Decimal
    avg_order_value_pen: Decimal
    avg_logistics_share_pct: Decimal
    low_stock_products_count: int
    low_stock_alerts: list[LowStockAlertOut]
    by_district: list[DistrictVolumeKPI]
    by_category: list[CategoryKPI]
    data_quality: DataQualityMetrics


class HistoricalPointOut(BaseModel):
    period: str  # YYYY-MM
    year: int
    month: int
    demand_kg: Decimal
    avg_price_pen_kg: Decimal


class ForecastPointOut(BaseModel):
    period: str  # YYYY-MM
    year: int
    month: int
    predicted_kg: Decimal
    lower_bound_kg: Decimal
    upper_bound_kg: Decimal


class ModelEvaluationOut(BaseModel):
    model_code: str
    model_name: str
    formula_summary: str
    mae_kg: Decimal
    rmse_kg: Decimal
    mape_pct: Decimal
    is_selected: bool


class DemandForecastOut(BaseModel):
    crop_name: str
    category_name: str
    district_scope: str
    horizon_months: int
    selected_model_code: str
    selected_model_name: str
    trend_direction: str
    expected_next_month_kg: Decimal
    expected_horizon_total_kg: Decimal
    peak_season_months: list[str]
    historical: list[HistoricalPointOut]
    forecast: list[ForecastPointOut]
    model_comparison: list[ModelEvaluationOut]
    data_source_label: str
    is_reference_dataset: bool
