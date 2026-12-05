from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field


VehicleType = Literal["CAMIONETA_RURAL", "CAMION_FURGON", "CAMION_MEDIANO", "TRAILER_CARGA"]


class LogisticsCalculationRequest(BaseModel):
    product_name: str = Field(default="Papa Yungay", min_length=2, max_length=140)
    origin_district_id: int
    destination_market_id: int
    quantity_kg: Decimal = Field(..., gt=0, le=100000, max_digits=12, decimal_places=2)
    vehicle_type: VehicleType = "CAMION_FURGON"
    sale_price_pen_kg: Decimal = Field(..., gt=0, max_digits=10, decimal_places=2)
    production_cost_pen_kg: Decimal = Field(..., ge=0, max_digits=10, decimal_places=2)
    fuel_price_pen_gal: Decimal = Field(default=Decimal("16.50"), gt=0, max_digits=8, decimal_places=2)
    packaging_cost_per_kg: Decimal = Field(default=Decimal("0.08"), ge=0, max_digits=8, decimal_places=4)
    handling_cost_per_kg: Decimal = Field(default=Decimal("0.06"), ge=0, max_digits=8, decimal_places=4)
    merma_pct: Decimal = Field(default=Decimal("3.50"), ge=0, le=45, max_digits=5, decimal_places=2)
    custom_distance_km: Decimal | None = Field(default=None, gt=0, max_digits=8, decimal_places=2)
    custom_commission_pct: Decimal | None = Field(default=None, ge=0, le=35, max_digits=5, decimal_places=2)
    save_simulation: bool = True


class SensitivityPoint(BaseModel):
    price_variation_pct: int
    sale_price_pen_kg: Decimal
    net_profit_pen: Decimal
    net_margin_pct: Decimal
    viability_label: str


class LogisticsBreakdown(BaseModel):
    origin_district_name: str
    destination_market_name: str
    vehicle_type: str
    vehicle_label: str
    vehicle_capacity_kg: Decimal
    distance_km_one_way: Decimal
    effective_round_trip_km: Decimal
    road_difficulty_factor: Decimal
    estimated_hours_one_way: Decimal
    trips_required: int
    capacity_utilization_pct: Decimal
    fuel_cost_pen: Decimal
    maintenance_cost_pen: Decimal
    driver_and_tolls_pen: Decimal
    packaging_and_handling_pen: Decimal
    direct_logistics_cost_pen: Decimal
    merma_kg: Decimal
    deliverable_net_kg: Decimal
    merma_economic_loss_pen: Decimal
    total_logistics_cost_pen: Decimal
    unit_direct_logistics_pen_kg: Decimal
    unit_effective_logistics_pen_kg: Decimal


class ProfitabilityBreakdown(BaseModel):
    gross_revenue_pen: Decimal
    production_cost_pen: Decimal
    market_commission_pct: Decimal
    market_commission_pen: Decimal
    total_commercial_cost_pen: Decimal
    net_profit_pen: Decimal
    gross_margin_pct: Decimal
    net_margin_pct: Decimal
    roi_pct: Decimal
    break_even_price_pen_kg: Decimal
    break_even_volume_kg: Decimal | None
    viability_label: str
    recommendation: str


class LogisticsCalculationResponse(BaseModel):
    simulation_id: int | None
    product_name: str
    quantity_kg: Decimal
    sale_price_pen_kg: Decimal
    production_cost_pen_kg: Decimal
    logistics: LogisticsBreakdown
    profitability: ProfitabilityBreakdown
    sensitivity: list[SensitivityPoint]


class MarketScenarioInput(BaseModel):
    market_id: int
    expected_sale_price_pen_kg: Decimal = Field(..., gt=0, max_digits=10, decimal_places=2)
    merma_pct: Decimal | None = Field(default=None, ge=0, le=45, max_digits=5, decimal_places=2)


class ScenarioComparisonRequest(BaseModel):
    product_name: str = Field(default="Papa Yungay", min_length=2, max_length=140)
    origin_district_id: int
    quantity_kg: Decimal = Field(..., gt=0, le=100000, max_digits=12, decimal_places=2)
    vehicle_type: VehicleType = "CAMION_FURGON"
    production_cost_pen_kg: Decimal = Field(..., ge=0, max_digits=10, decimal_places=2)
    fuel_price_pen_gal: Decimal = Field(default=Decimal("16.50"), gt=0, max_digits=8, decimal_places=2)
    packaging_cost_per_kg: Decimal = Field(default=Decimal("0.08"), ge=0, max_digits=8, decimal_places=4)
    handling_cost_per_kg: Decimal = Field(default=Decimal("0.06"), ge=0, max_digits=8, decimal_places=4)
    default_merma_pct: Decimal = Field(default=Decimal("3.50"), ge=0, le=45, max_digits=5, decimal_places=2)
    scenarios: list[MarketScenarioInput] = Field(..., min_length=2, max_length=8)


class ScenarioComparisonItem(BaseModel):
    rank: int
    market_id: int
    market_name: str
    distance_km_one_way: Decimal
    expected_sale_price_pen_kg: Decimal
    direct_logistics_cost_pen: Decimal
    unit_direct_logistics_pen_kg: Decimal
    net_profit_pen: Decimal
    net_margin_pct: Decimal
    roi_pct: Decimal
    break_even_price_pen_kg: Decimal
    viability_label: str


class ScenarioComparisonResponse(BaseModel):
    product_name: str
    origin_district_name: str
    quantity_kg: Decimal
    best_market_name: str
    profit_advantage_vs_worst_pen: Decimal
    results: list[ScenarioComparisonItem]


class SimulationHistoryOut(BaseModel):
    id: int
    product_name: str
    origin_district_name: str
    destination_market_name: str
    quantity_kg: Decimal
    vehicle_type: str
    sale_price_pen_kg: Decimal
    total_logistics_cost_pen: Decimal
    net_profit_pen: Decimal
    net_margin_pct: Decimal
    break_even_price_pen: Decimal
    viability_label: str
    created_at: datetime
