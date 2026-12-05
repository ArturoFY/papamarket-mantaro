from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field


class InventoryLotCreateRequest(BaseModel):
    product_id: int
    harvest_date: date
    expiry_date: date | None = None
    initial_kg: Decimal = Field(..., gt=0, max_digits=12, decimal_places=2)
    storage_location: str = Field(..., min_length=3, max_length=160)


class InventoryAdjustmentRequest(BaseModel):
    movement_type: Literal["INGRESO", "MERMA", "AJUSTE"]
    quantity_kg: Decimal = Field(..., gt=0, max_digits=12, decimal_places=2)
    reason: str = Field(..., min_length=5, max_length=240)


class InventoryMovementOut(BaseModel):
    id: int
    lot_id: int
    lot_code: str
    product_name: str
    movement_type: str
    quantity_kg: Decimal
    reference_order_id: int | None
    reason: str
    performed_by_name: str
    created_at: datetime


class InventoryLotDetailOut(BaseModel):
    id: int
    product_id: int
    product_name: str
    variety: str
    producer_id: int
    producer_name: str
    district_name: str
    lot_code: str
    harvest_date: date
    expiry_date: date | None
    initial_kg: Decimal
    available_kg: Decimal
    reserved_kg: Decimal
    sold_kg: Decimal
    merma_kg: Decimal
    storage_location: str
    status: str
    merma_rate_pct: Decimal
    created_at: datetime


class ReorderPointRequest(BaseModel):
    """Modelo matemático oficial CE01N2 / CP09: PR = (D × L) + SS."""

    product_name: str = Field(default="Papa Nativa Peruanita", min_length=2, max_length=140)
    daily_demand_kg: Decimal = Field(..., gt=0, max_digits=10, decimal_places=2)
    lead_time_days: Decimal = Field(..., gt=0, max_digits=6, decimal_places=2)
    safety_stock_kg: Decimal = Field(..., ge=0, max_digits=10, decimal_places=2)
    current_inventory_kg: Decimal = Field(..., ge=0, max_digits=12, decimal_places=2)


class ReorderPointScenarioOut(BaseModel):
    scenario_name: str
    daily_demand_kg: Decimal
    lead_time_days: Decimal
    safety_stock_kg: Decimal
    reorder_point_kg: Decimal
    current_inventory_kg: Decimal
    decision: str
    recommended_sacks_50kg: int


class ReorderPointResponse(BaseModel):
    product_name: str
    formula: str
    reorder_point_kg: Decimal
    current_inventory_kg: Decimal
    days_of_stock_remaining: Decimal
    deficit_kg: Decimal
    recommended_order_kg: Decimal
    recommended_sacks_50kg: int
    decision: str  # REPONER | STOCK_SUFICIENTE
    explanation: str
    scenarios: list[ReorderPointScenarioOut]


class LotTraceabilityOrderOut(BaseModel):
    order_code: str
    status: str
    quantity_kg: Decimal
    buyer_name: str
    destination_market_name: str | None
    transporter_name: str | None
    vehicle_plate: str | None
    dispatch_guide_code: str | None
    created_at: datetime


class LotTraceabilityOut(BaseModel):
    lot_code: str
    product_name: str
    variety: str
    category_name: str
    quality_grade: str
    producer_name: str
    producer_organization: str | None
    origin_district: str
    origin_province: str
    origin_altitude_masl: int
    harvest_date: date
    expiry_date: date | None
    storage_location: str
    status: str
    initial_kg: Decimal
    available_kg: Decimal
    reserved_kg: Decimal
    sold_kg: Decimal
    merma_kg: Decimal
    available_sacks_50kg: int
    movements: list[InventoryMovementOut]
    linked_orders: list[LotTraceabilityOrderOut]
