from datetime import datetime
from pydantic import BaseModel, Field

from app.schemas.harvests import HarvestOut


class ReviewOut(BaseModel):
    id: int
    inquiry_id: int
    producer_id: int
    buyer_id: int
    buyer_name: str
    rating: int
    comment: str
    created_at: datetime


class ProducerSummaryOut(BaseModel):
    id: int
    full_name: str
    avatar_url: str | None = None
    verification_status: str
    district_id: int | None = None
    district_name: str | None = None
    farm_name: str
    community_name: str
    ruc: str | None = None
    bio: str
    experience_years: int
    hectares: float | None = None
    latitude: float | None = None
    longitude: float | None = None
    delivery_modes: list[str]
    payment_methods: list[str]
    farm_photos: list[str]
    rating_avg: float
    rating_count: int
    completed_deals_count: int
    active_harvests_count: int
    contact_locked: bool
    whatsapp_phone: str | None = None


class ProducerPublicDetailOut(ProducerSummaryOut):
    address_reference: str
    verified_at: datetime | None = None
    harvests: list[HarvestOut]
    reviews: list[ReviewOut]


class ProducerProfileUpdateRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=3, max_length=120)
    whatsapp_phone: str | None = Field(default=None, min_length=9, max_length=20)
    district_id: int | None = None
    avatar_url: str | None = Field(default=None, max_length=255)
    farm_name: str | None = Field(default=None, max_length=140)
    community_name: str | None = Field(default=None, max_length=140)
    ruc: str | None = Field(default=None, max_length=15)
    bio: str | None = Field(default=None, max_length=1500)
    experience_years: int | None = Field(default=None, ge=0, le=90)
    hectares: float | None = Field(default=None, ge=0, le=10000)
    address_reference: str | None = Field(default=None, max_length=220)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    delivery_modes: list[str] | None = None
    payment_methods: list[str] | None = None
    farm_photos: list[str] | None = Field(default=None, max_length=5)
