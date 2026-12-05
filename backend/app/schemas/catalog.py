from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field


class DistrictOut(BaseModel):
    id: int
    name: str
    province: str
    department: str
    altitude_masl: int
    is_producing_zone: bool
    latitude: Decimal
    longitude: Decimal

    model_config = {"from_attributes": True}


class MarketOut(BaseModel):
    id: int
    name: str
    market_type: str
    district_id: int
    district_name: str
    commission_pct: Decimal
    unloading_fee_per_kg: Decimal
    notes: str | None


class CategoryOut(BaseModel):
    id: int
    slug: str
    name: str
    default_merma_pct: Decimal
    storage_days_typical: int

    model_config = {"from_attributes": True}


class LotSummaryOut(BaseModel):
    id: int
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

    model_config = {"from_attributes": True}


class ProductCreateRequest(BaseModel):
    category_id: int
    district_id: int
    name: str = Field(..., min_length=3, max_length=140)
    variety: str = Field(..., min_length=2, max_length=100)
    quality_grade: Literal["EXTRA", "PRIMERA", "SEGUNDA", "ORGANICA"] = "PRIMERA"
    price_per_kg_pen: Decimal = Field(..., gt=0, max_digits=10, decimal_places=2)
    production_cost_per_kg_pen: Decimal = Field(..., ge=0, max_digits=10, decimal_places=2)
    min_order_kg: Decimal = Field(default=Decimal("50.00"), gt=0, max_digits=10, decimal_places=2)
    reorder_point_kg: Decimal = Field(default=Decimal("400.00"), ge=0, max_digits=10, decimal_places=2)
    description: str = Field(..., min_length=10, max_length=1500)
    image_url: str | None = Field(default=None, max_length=255)
    # Lote inicial opcional al publicar
    initial_lot_kg: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=2)
    harvest_date: date | None = None
    storage_location: str | None = Field(default=None, max_length=160)


class ProductUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=3, max_length=140)
    variety: str | None = Field(default=None, min_length=2, max_length=100)
    quality_grade: Literal["EXTRA", "PRIMERA", "SEGUNDA", "ORGANICA"] | None = None
    price_per_kg_pen: Decimal | None = Field(default=None, gt=0, max_digits=10, decimal_places=2)
    production_cost_per_kg_pen: Decimal | None = Field(default=None, ge=0, max_digits=10, decimal_places=2)
    min_order_kg: Decimal | None = Field(default=None, gt=0, max_digits=10, decimal_places=2)
    reorder_point_kg: Decimal | None = Field(default=None, ge=0, max_digits=10, decimal_places=2)
    description: str | None = Field(default=None, min_length=10, max_length=1500)
    is_active: bool | None = None


class ProductOut(BaseModel):
    id: int
    producer_id: int
    producer_name: str
    producer_organization: str | None
    producer_phone: str | None
    category_id: int
    category_name: str
    district_id: int
    district_name: str
    province_name: str
    name: str
    variety: str
    quality_grade: str
    price_per_kg_pen: Decimal
    production_cost_per_kg_pen: Decimal
    min_order_kg: Decimal
    sack_weight_kg: Decimal
    reorder_point_kg: Decimal
    is_low_stock: bool
    available_sacks_50kg: int
    description: str
    image_url: str | None
    is_active: bool
    total_available_kg: Decimal
    active_lots_count: int
    lots: list[LotSummaryOut] = []
    created_at: datetime
