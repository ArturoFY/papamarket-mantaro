from datetime import date, datetime
from pydantic import BaseModel, Field


class HarvestImageOut(BaseModel):
    id: int
    image_url: str
    sort_order: int


class ProducerMiniOut(BaseModel):
    id: int
    full_name: str
    avatar_url: str | None = None
    farm_name: str
    community_name: str
    district_name: str | None = None
    verification_status: str
    rating_avg: float
    rating_count: int
    completed_deals_count: int


class HarvestOut(BaseModel):
    id: int
    producer_id: int
    category_id: int
    category_name: str
    district_id: int
    district_name: str
    title: str
    variety: str
    description: str
    unit_type: str
    unit_weight_kg: float | None = None
    price_per_unit: float
    available_quantity: float
    min_order_quantity: float
    harvest_date: date
    quality_grade: str
    delivery_modes: list[str]
    payment_methods: list[str]
    features: list[str] = []
    is_negotiable: bool
    status: str
    views_count: int
    inquiries_count: int
    images: list[HarvestImageOut]
    producer: ProducerMiniOut
    contact_locked: bool
    whatsapp_phone: str | None = None
    created_at: datetime
    updated_at: datetime


class HarvestCreateRequest(BaseModel):
    category_id: int
    district_id: int | None = None
    title: str = Field(..., min_length=3, max_length=160)
    variety: str = Field(default="", max_length=100)
    description: str = Field(default="", max_length=2000)
    unit_type: str = Field(default="kg", max_length=30)
    unit_weight_kg: float | None = Field(default=None, gt=0, le=5000)
    price_per_unit: float = Field(..., gt=0, le=1000000)
    available_quantity: float = Field(..., ge=0, le=1000000)
    min_order_quantity: float = Field(default=1.0, gt=0, le=1000000)
    harvest_date: date
    quality_grade: str = Field(default="Primera", max_length=40)
    delivery_modes: list[str] = Field(default_factory=lambda: ["RECOJO_CHACRA", "ENTREGA_MERCADO"])
    payment_methods: list[str] = Field(default_factory=lambda: ["EFECTIVO", "YAPE", "PLIN"])
    features: list[str] = Field(default_factory=list, max_length=12)
    is_negotiable: bool = True
    image_urls: list[str] = Field(default_factory=list, max_length=5)


class HarvestUpdateRequest(BaseModel):
    category_id: int | None = None
    district_id: int | None = None
    title: str | None = Field(default=None, min_length=3, max_length=160)
    variety: str | None = Field(default=None, max_length=100)
    description: str | None = Field(default=None, max_length=2000)
    unit_type: str | None = Field(default=None, max_length=30)
    unit_weight_kg: float | None = Field(default=None, gt=0, le=5000)
    price_per_unit: float | None = Field(default=None, gt=0, le=1000000)
    available_quantity: float | None = Field(default=None, ge=0, le=1000000)
    min_order_quantity: float | None = Field(default=None, gt=0, le=1000000)
    harvest_date: date | None = None
    quality_grade: str | None = Field(default=None, max_length=40)
    delivery_modes: list[str] | None = None
    payment_methods: list[str] | None = None
    features: list[str] | None = Field(default=None, max_length=12)
    is_negotiable: bool | None = None
    status: str | None = Field(default=None, pattern="^(ACTIVE|PAUSED|SOLD_OUT)$")
    image_urls: list[str] | None = Field(default=None, max_length=5)
