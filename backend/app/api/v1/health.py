from fastapi import APIRouter, Depends
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.time_utils import now_lima
from app.models.entities import District
from app.schemas.common import DistrictOut
from app.services.validators import DELIVERY_OPTIONS, PAYMENT_OPTIONS, UNIT_LABELS

router = APIRouter(tags=["Sistema y Referencias"])


@router.get("/health", summary="Estado de salud del servicio y base de datos")
def health_check(db: Session = Depends(get_db)):
    settings = get_settings()
    db.execute(text("SELECT 1"))
    return {
        "status": "ok",
        "service": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "environment": settings.ENVIRONMENT,
        "timezone": settings.TIMEZONE,
        "server_time_lima": now_lima().isoformat(),
        "currency": settings.CURRENCY,
        "database": "connected",
    }


@router.get("/meta/districts", response_model=list[DistrictOut], summary="Distritos del Valle del Mantaro")
def list_districts(db: Session = Depends(get_db)):
    rows = db.scalars(select(District).order_by(District.province, District.name)).all()
    return [
        DistrictOut(
            id=d.id,
            name=d.name,
            province=d.province,
            department=d.department,
            latitude=d.latitude,
            longitude=d.longitude,
        )
        for d in rows
    ]


@router.get("/meta/options", summary="Catálogos de unidades, entregas y pagos")
def list_options():
    return {
        "units": [{"code": k, "label": v} for k, v in UNIT_LABELS.items()],
        "delivery_modes": [{"code": k, "label": v} for k, v in DELIVERY_OPTIONS.items()],
        "payment_methods": [{"code": k, "label": v} for k, v in PAYMENT_OPTIONS.items()],
    }


@router.get("/meta/settings", summary="Configuración pública de verificación de identidad")
def get_public_settings(db: Session = Depends(get_db)):
    from app.services.settings_service import get_require_kyc_verification

    return {
        "require_kyc_verification": get_require_kyc_verification(db),
    }
