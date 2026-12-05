"""
Integración de Servicios Externos Reales (Entregable #14 Track 2 · Caso de Prueba CP12):
1. Open-Meteo API (https://api.open-meteo.com): Clima agrícola en tiempo real y alerta de heladas/lluvias
   para los distritos paperos del Valle del Mantaro (sin necesidad de API key, licencia abierta).
2. OSRM / OpenStreetMap Routing (https://router.project-osrm.org): Cálculo de ruta vial y distancia real
   entre coordenadas de distritos productores y mercados mayoristas, con respaldo automático a BD local.
"""

from decimal import Decimal
import time

from fastapi import APIRouter, Depends, HTTPException, Query, status
import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.time_utils import now_lima
from app.models.entities import District, Market, RouteDistance

router = APIRouter(prefix="/external", tags=["Servicios Externos e Integración (CP12)"])

# Caché en memoria con TTL de 15 minutos para evitar saturar APIs públicas
_WEATHER_CACHE: dict[int, tuple[float, dict]] = {}
_ROUTE_CACHE: dict[tuple[int, int], tuple[float, dict]] = {}
CACHE_TTL_SECONDS = 900.0


def _classify_potato_weather_alert(temp_c: float, min_temp_c: float, rain_mm: float) -> tuple[str, str]:
    if min_temp_c <= 2.0:
        return (
            "ALERTA_HELADA",
            "Riesgo de helada nocturna (<= 2 °C): proteger cosecha de papa en almacén cubierto y evitar exposición nocturna.",
        )
    if rain_mm >= 8.0:
        return (
            "LLUVIA_ALTA",
            "Precipitación alta (>= 8 mm): riesgo de exceso de humedad en tubérculo y barro en trochas; priorizar sacos ventilados.",
        )
    if rain_mm >= 2.0:
        return (
            "LLUVIA_MODERADA",
            "Lluvia moderada en el valle: cubrir la carga con toldo impermeable durante el traslado.",
        )
    return (
        "CONDICION_OPTIMA",
        "Condiciones climáticas favorables para cosecha, selección por calibre y despacho de papa.",
    )


def _fetch_open_meteo_for_district(d: District) -> dict:
    now_mono = time.monotonic()
    cached = _WEATHER_CACHE.get(d.id)
    if cached and (now_mono - cached[0]) < CACHE_TTL_SECONDS:
        return cached[1]

    url = (
        "https://api.open-meteo.com/v1/forecast"
        f"?latitude={d.latitude}&longitude={d.longitude}"
        "&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m"
        "&daily=temperature_2m_min,temperature_2m_max,precipitation_sum"
        "&timezone=America%2FLima&forecast_days=2"
    )
    try:
        with httpx.Client(timeout=5.0) as client:
            resp = client.get(url)
            resp.raise_for_status()
            body = resp.json()

        cur = body.get("current", {})
        daily = body.get("daily", {})
        temp_c = float(cur.get("temperature_2m", 14.0))
        humidity_pct = float(cur.get("relative_humidity_2m", 62.0))
        precip_now = float(cur.get("precipitation", 0.0))
        wind_kmh = float(cur.get("wind_speed_10m", 10.0))
        min_today = float((daily.get("temperature_2m_min") or [5.0])[0])
        max_today = float((daily.get("temperature_2m_max") or [19.0])[0])
        rain_today = float((daily.get("precipitation_sum") or [precip_now])[0])
        alert_code, advice = _classify_potato_weather_alert(temp_c, min_today, rain_today)

        result = {
            "district_id": d.id,
            "district_name": d.name,
            "province": d.province,
            "altitude_masl": d.altitude_masl,
            "latitude": float(d.latitude),
            "longitude": float(d.longitude),
            "temperature_c": round(temp_c, 1),
            "temp_min_c": round(min_today, 1),
            "temp_max_c": round(max_today, 1),
            "humidity_pct": round(humidity_pct, 0),
            "precipitation_mm": round(rain_today, 1),
            "wind_speed_kmh": round(wind_kmh, 1),
            "agronomic_alert": alert_code,
            "agronomic_advice": advice,
            "provider": "Open-Meteo API (api.open-meteo.com)",
            "source_mode": "LIVE_EXTERNAL_API",
            "fetched_at_lima": now_lima().isoformat(),
        }
        _WEATHER_CACHE[d.id] = (now_mono, result)
        return result
    except Exception:
        # Respaldo climatológico referencial si el entorno no tiene salida externa a Open-Meteo
        alt_offset = max(0.0, (d.altitude_masl - 3250) * 0.006)
        temp_est = round(14.5 - alt_offset, 1)
        min_est = round(4.8 - alt_offset, 1)
        max_est = round(19.2 - alt_offset, 1)
        alert_code, advice = _classify_potato_weather_alert(temp_est, min_est, 1.2)
        return {
            "district_id": d.id,
            "district_name": d.name,
            "province": d.province,
            "altitude_masl": d.altitude_masl,
            "latitude": float(d.latitude),
            "longitude": float(d.longitude),
            "temperature_c": temp_est,
            "temp_min_c": min_est,
            "temp_max_c": max_est,
            "humidity_pct": 64.0,
            "precipitation_mm": 1.2,
            "wind_speed_kmh": 11.0,
            "agronomic_alert": alert_code,
            "agronomic_advice": advice,
            "provider": "Open-Meteo API (respaldo local por red restringida)",
            "source_mode": "FALLBACK_LOCAL",
            "fetched_at_lima": now_lima().isoformat(),
        }


@router.get("/weather", summary="Clima agrícola en tiempo real por distrito papero (Open-Meteo)")
def get_mantaro_weather(
    district_id: int | None = Query(default=None),
    db: Session = Depends(get_db),
):
    if district_id is not None:
        d = db.get(District, district_id)
        if d is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Distrito no encontrado.")
        return {"items": [_fetch_open_meteo_for_district(d)]}

    districts = db.scalars(
        select(District).where(District.is_producing_zone.is_(True)).order_by(District.name.asc())
    ).all()
    return {"items": [_fetch_open_meteo_for_district(d) for d in districts]}


@router.get("/route", summary="Consulta de ruta vial real OpenStreetMap/OSRM con respaldo local")
def get_external_route(
    origin_district_id: int,
    destination_market_id: int,
    db: Session = Depends(get_db),
):
    origin = db.get(District, origin_district_id)
    if origin is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Distrito de origen no encontrado.")

    market = db.scalars(
        select(Market).options(joinedload(Market.district)).where(Market.id == destination_market_id)
    ).first()
    if market is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mercado destino no encontrado.")

    key = (origin.id, market.id)
    now_mono = time.monotonic()
    cached = _ROUTE_CACHE.get(key)
    if cached and (now_mono - cached[0]) < CACHE_TTL_SECONDS:
        return cached[1]

    dest_d = market.district
    osrm_url = (
        f"https://router.project-osrm.org/route/v1/driving/"
        f"{origin.longitude},{origin.latitude};{dest_d.longitude},{dest_d.latitude}"
        "?overview=simplified&geometries=geojson"
    )
    try:
        with httpx.Client(timeout=5.0) as client:
            resp = client.get(osrm_url)
            resp.raise_for_status()
            data = resp.json()
        route = data["routes"][0]
        dist_km = round(route["distance"] / 1000.0, 2)
        est_hours = round(route["duration"] / 3600.0, 2)
        # GeoJSON [lon, lat] -> Leaflet [lat, lon]
        coords = [[pt[1], pt[0]] for pt in route["geometry"]["coordinates"]]
        payload = {
            "origin_district_name": origin.name,
            "destination_market_name": market.name,
            "distance_km": dist_km,
            "estimated_hours": est_hours,
            "geometry_latlng": coords,
            "provider": "OSRM / OpenStreetMap (router.project-osrm.org)",
            "source_mode": "LIVE_EXTERNAL_API",
        }
        _ROUTE_CACHE[key] = (now_mono, payload)
        return payload
    except Exception:
        local_route = db.scalar(
            select(RouteDistance).where(
                RouteDistance.origin_district_id == origin.id,
                RouteDistance.destination_market_id == market.id,
            )
        )
        dist_km = float(local_route.distance_km) if local_route else 25.0
        est_hours = float(local_route.estimated_hours) if local_route else 0.6
        return {
            "origin_district_name": origin.name,
            "destination_market_name": market.name,
            "distance_km": dist_km,
            "estimated_hours": est_hours,
            "geometry_latlng": [
                [float(origin.latitude), float(origin.longitude)],
                [float(dest_d.latitude), float(dest_d.longitude)],
            ],
            "provider": "Matriz vial local PapaMarket (respaldo offline)",
            "source_mode": "FALLBACK_LOCAL",
        }
