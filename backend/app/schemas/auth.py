from datetime import datetime
from typing import Literal
from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=3, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=100)
    role: Literal["PRODUCER", "CONSUMER"]
    dni: str = Field(..., min_length=8, max_length=12)
    whatsapp_phone: str = Field(..., min_length=9, max_length=20)
    district_id: int | None = None
    # Campos opcionales de productor al registrarse
    farm_name: str | None = Field(default="", max_length=140)
    community_name: str | None = Field(default="", max_length=140)
    ruc: str | None = Field(default=None, max_length=15)
    bio: str | None = Field(default="", max_length=1500)
    experience_years: int = Field(default=0, ge=0, le=90)
    hectares: float | None = Field(default=None, ge=0, le=10000)
    address_reference: str | None = Field(default="", max_length=220)
    delivery_modes: list[str] | None = None
    payment_methods: list[str] | None = None


class LoginRequest(BaseModel):
    identifier: str = Field(..., min_length=3, max_length=150, description="Correo o DNI de 8 dígitos")
    password: str = Field(..., min_length=4, max_length=100)
    remember_me: bool = True


class ProducerProfileOut(BaseModel):
    id: int
    farm_name: str
    community_name: str
    ruc: str | None = None
    bio: str
    experience_years: int
    hectares: float | None = None
    address_reference: str
    latitude: float | None = None
    longitude: float | None = None
    delivery_modes: list[str]
    payment_methods: list[str]
    farm_photos: list[str]
    rating_avg: float
    rating_count: int
    completed_deals_count: int


class UserMeOut(BaseModel):
    id: int
    full_name: str
    email: str
    role: str
    dni_masked: str
    whatsapp_phone: str
    district_id: int | None = None
    district_name: str | None = None
    avatar_url: str | None = None
    verification_status: str
    verified_at: datetime | None = None
    suspension_reason: str | None = None
    created_at: datetime
    producer_profile: ProducerProfileOut | None = None
    open_reports_count: int = 0


class AuthTokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserMeOut


class UserProfileUpdateRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=3, max_length=120)
    whatsapp_phone: str | None = Field(default=None, min_length=9, max_length=20)
    district_id: int | None = None
    avatar_url: str | None = Field(default=None, max_length=300)

