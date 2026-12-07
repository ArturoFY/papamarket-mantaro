from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field


class FraudReportCreateRequest(BaseModel):
    reported_user_id: int
    harvest_id: int | None = None
    reason: Literal[
        "ESTAFADOR_PAGO",
        "PRODUCTO_FALSO",
        "SUPLANTACION_IDENTIDAD",
        "NO_ENTREGO_PEDIDO",
        "PRECIO_ENGANOSO",
        "OTRO",
    ]
    details: str = Field(..., min_length=10, max_length=2000)
    evidence_image_url: str | None = Field(default=None, max_length=255)


class FraudReportResolveRequest(BaseModel):
    action: Literal["DISMISS", "SUSPEND_USER", "BAN_USER", "REACTIVATE_USER"]
    admin_notes: str = Field(default="", max_length=1000)


class UserModerationStatusRequest(BaseModel):
    verification_status: Literal["VERIFIED_BETA", "SUSPENDED", "BANNED"]
    reason: str = Field(default="", max_length=300)


class AdminResetPasswordRequest(BaseModel):
    new_password: str = Field(..., min_length=8, max_length=100)


class SystemSettingsUpdateRequest(BaseModel):
    require_kyc_verification: bool
    apply_to_existing_users: bool = True


class FraudReportOut(BaseModel):
    id: int
    reporter_id: int
    reporter_name: str
    reported_user_id: int
    reported_user_name: str
    reported_user_role: str
    reported_user_dni: str
    reported_user_whatsapp: str
    reported_user_status: str
    harvest_id: int | None = None
    harvest_title: str | None = None
    reason: str
    details: str
    evidence_image_url: str | None = None
    status: str
    admin_notes: str
    resolved_by_admin_name: str | None = None
    dni_photo_filename: str | None = None
    selfie_photo_filename: str | None = None
    face_score: float | None = None
    capture_mode: str | None = None
    created_at: datetime
    resolved_at: datetime | None = None


class UserModerationOut(BaseModel):
    id: int
    full_name: str
    email: str
    role: str
    dni: str
    whatsapp_phone: str
    district_name: str | None = None
    verification_status: str
    suspension_reason: str | None = None
    open_reports_count: int
    dni_photo_filename: str | None = None
    selfie_photo_filename: str | None = None
    face_score: float | None = None
    capture_mode: str | None = None
    created_at: datetime


class ModerationDashboardOut(BaseModel):
    total_users: int
    verified_producers: int
    verified_consumers: int
    suspended_users: int
    banned_users: int
    active_harvests: int
    total_inquiries: int
    open_reports: int
    custom_categories_count: int
