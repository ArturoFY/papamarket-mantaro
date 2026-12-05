from datetime import datetime
from typing import Literal

from pydantic import BaseModel, EmailStr, Field


class UserRegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=3, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=72)
    role: Literal["PRODUCTOR", "COMPRADOR"] = "COMPRADOR"
    phone: str | None = Field(default=None, max_length=25)
    organization_name: str | None = Field(default=None, max_length=140)
    district_id: int | None = None
    privacy_consent_accepted: bool = Field(
        ...,
        description="Aceptación informada conforme a la Ley N° 29733 de Protección de Datos Personales.",
    )


class UserLoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=72)


class UserPublic(BaseModel):
    id: int
    full_name: str
    email: str
    role: str
    phone: str | None
    organization_name: str | None
    district_id: int | None
    district_name: str | None = None
    privacy_consent_accepted: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in_seconds: int
    user: UserPublic
