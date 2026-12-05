from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.time_utils import now_lima
from app.services.logistics_math import VEHICLE_CATALOG

router = APIRouter(tags=["Sistema"])


@router.get("/health", summary="Estado de salud del sistema y base de datos")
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
        "primary_unit": settings.PRIMARY_UNIT,
        "database": "connected",
    }


@router.get("/metadata", summary="Parámetros operativos y catálogo de vehículos")
def system_metadata():
    settings = get_settings()
    return {
        "app_name": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "region": "Valle del Mantaro, Junín, Perú",
        "language": "es-PE",
        "currency": "PEN",
        "currency_symbol": "S/",
        "primary_unit": "kg",
        "timezone": settings.TIMEZONE,
        "vehicles": [
            {
                "code": v.code,
                "label": v.label,
                "capacity_kg": str(v.capacity_kg),
                "fuel_yield_km_per_gal": str(v.fuel_yield_km_per_gal),
                "driver_cost_per_trip_pen": str(v.driver_cost_per_trip_pen),
                "maintenance_per_km_pen": str(v.maintenance_per_km_pen),
            }
            for v in VEHICLE_CATALOG.values()
        ],
    }
