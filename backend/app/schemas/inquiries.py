from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field

from app.schemas.producers import ReviewOut


class InquiryCreateRequest(BaseModel):
    harvest_id: int
    requested_quantity: float = Field(..., gt=0, le=1000000)
    offered_unit_price: float | None = Field(default=None, gt=0, le=1000000)
    preferred_delivery: str = Field(default="RECOJO_CHACRA", max_length=60)
    preferred_payment: str = Field(default="YAPE", max_length=60)
    message: str = Field(default="", max_length=500)
    channel: Literal["WHATSAPP", "CALL"] = "WHATSAPP"


class InquiryStatusUpdateRequest(BaseModel):
    status: Literal["CONTACTED", "AGREED", "COMPLETED", "CANCELLED"]
    deduct_stock: bool = False


class InquiryOut(BaseModel):
    id: int
    harvest_id: int
    harvest_title: str
    harvest_unit_type: str
    harvest_price_per_unit: float
    buyer_id: int
    buyer_name: str
    buyer_whatsapp: str | None = None
    producer_id: int
    producer_name: str
    producer_farm_name: str
    producer_whatsapp: str
    requested_quantity: float
    offered_unit_price: float | None = None
    estimated_total_pen: float
    preferred_delivery: str
    preferred_payment: str
    message: str
    channel: str
    status: str
    whatsapp_url: str
    tel_url: str
    has_review: bool
    review: ReviewOut | None = None
    created_at: datetime
    updated_at: datetime


class MyInquiriesResponse(BaseModel):
    sent: list[InquiryOut]
    received: list[InquiryOut]


class ReviewCreateRequest(BaseModel):
    inquiry_id: int
    rating: int = Field(..., ge=1, le=5)
    comment: str = Field(default="", max_length=500)
