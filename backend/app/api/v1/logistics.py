from decimal import Decimal, ROUND_HALF_UP
import json

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.security import get_optional_user
from app.models.entities import District, LogisticsSimulation, Market, RouteDistance, User
from app.schemas.logistics import (
    LogisticsCalculationRequest,
    LogisticsCalculationResponse,
    ScenarioComparisonItem,
    ScenarioComparisonRequest,
    ScenarioComparisonResponse,
    SimulationHistoryOut,
)
from app.services.logistics_math import calculate_logistics_and_profitability

router = APIRouter(prefix="/logistics", tags=["Modelos Matemáticos y Logística (OE03)"])


def _resolve_route_params(db: Session, origin_id: int, market: Market, custom_distance: Decimal | None):
    route = db.scalar(
        select(RouteDistance).where(
            RouteDistance.origin_district_id == origin_id,
            RouteDistance.destination_market_id == market.id,
        )
    )
    if route:
        dist = custom_distance if custom_distance is not None else route.distance_km
        # Ajustar horas proporcionalmente si el usuario sobrescribe la distancia
        hours = (
            (route.estimated_hours * (dist / route.distance_km)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            if custom_distance is not None and route.distance_km > 0
            else route.estimated_hours
        )
        return dist, hours, route.toll_cost_pen, route.road_difficulty_factor

    dist = custom_distance if custom_distance is not None else Decimal("30.00")
    hours = (dist / Decimal("42.00")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return dist, hours, Decimal("0.00"), Decimal("1.05")


@router.post("/calculate", response_model=LogisticsCalculationResponse)
def calculate_logistics(
    payload: LogisticsCalculationRequest,
    current_user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    origin = db.get(District, payload.origin_district_id)
    if origin is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Distrito de origen no encontrado.")
    market = db.get(Market, payload.destination_market_id)
    if market is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mercado destino no encontrado.")

    dist_km, est_hours, toll_pen, difficulty = _resolve_route_params(db, origin.id, market, payload.custom_distance_km)
    comm_pct = payload.custom_commission_pct if payload.custom_commission_pct is not None else market.commission_pct

    logistics_res, prof_res, sensitivity = calculate_logistics_and_profitability(
        origin_district_name=origin.name,
        destination_market_name=market.name,
        distance_km_one_way=dist_km,
        estimated_hours_one_way=est_hours,
        toll_cost_one_way_pen=toll_pen,
        road_difficulty_factor=difficulty,
        market_commission_pct=comm_pct,
        unloading_fee_per_kg=market.unloading_fee_per_kg,
        quantity_kg=payload.quantity_kg,
        vehicle_type=payload.vehicle_type,
        sale_price_pen_kg=payload.sale_price_pen_kg,
        production_cost_pen_kg=payload.production_cost_pen_kg,
        fuel_price_pen_gal=payload.fuel_price_pen_gal,
        packaging_cost_per_kg=payload.packaging_cost_per_kg,
        handling_cost_per_kg=payload.handling_cost_per_kg,
        merma_pct=payload.merma_pct,
    )

    sim_id: int | None = None
    if payload.save_simulation:
        sim = LogisticsSimulation(
            user_id=current_user.id if current_user else None,
            product_name=payload.product_name.strip(),
            origin_district_id=origin.id,
            destination_market_id=market.id,
            quantity_kg=payload.quantity_kg,
            vehicle_type=payload.vehicle_type,
            sale_price_pen_kg=payload.sale_price_pen_kg,
            production_cost_pen_kg=payload.production_cost_pen_kg,
            total_logistics_cost_pen=logistics_res.total_logistics_cost_pen,
            unit_logistics_cost_pen=logistics_res.unit_direct_logistics_pen_kg,
            net_profit_pen=prof_res.net_profit_pen,
            net_margin_pct=prof_res.net_margin_pct,
            break_even_price_pen=prof_res.break_even_price_pen_kg,
            viability_label=prof_res.viability_label,
            payload_json=json.dumps(payload.model_dump(mode="json"), ensure_ascii=False),
        )
        db.add(sim)
        db.commit()
        db.refresh(sim)
        sim_id = sim.id

    return LogisticsCalculationResponse(
        simulation_id=sim_id,
        product_name=payload.product_name.strip(),
        quantity_kg=payload.quantity_kg,
        sale_price_pen_kg=payload.sale_price_pen_kg,
        production_cost_pen_kg=payload.production_cost_pen_kg,
        logistics=logistics_res,
        profitability=prof_res,
        sensitivity=sensitivity,
    )


@router.post("/compare-scenarios", response_model=ScenarioComparisonResponse)
def compare_market_scenarios(payload: ScenarioComparisonRequest, db: Session = Depends(get_db)):
    origin = db.get(District, payload.origin_district_id)
    if origin is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Distrito de origen no encontrado.")

    evaluated: list[dict] = []
    for sc in payload.scenarios:
        market = db.get(Market, sc.market_id)
        if market is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail=f"Mercado #{sc.market_id} no encontrado."
            )
        dist_km, est_hours, toll_pen, difficulty = _resolve_route_params(db, origin.id, market, None)
        merma = sc.merma_pct if sc.merma_pct is not None else payload.default_merma_pct
        # Ajuste automático conservador de merma en viajes largos (>150 km) si no se especificó merma por mercado
        if sc.merma_pct is None and dist_km > Decimal("150.00"):
            merma = min(Decimal("45.00"), merma + Decimal("1.50"))

        log_b, prof_b, _ = calculate_logistics_and_profitability(
            origin_district_name=origin.name,
            destination_market_name=market.name,
            distance_km_one_way=dist_km,
            estimated_hours_one_way=est_hours,
            toll_cost_one_way_pen=toll_pen,
            road_difficulty_factor=difficulty,
            market_commission_pct=market.commission_pct,
            unloading_fee_per_kg=market.unloading_fee_per_kg,
            quantity_kg=payload.quantity_kg,
            vehicle_type=payload.vehicle_type,
            sale_price_pen_kg=sc.expected_sale_price_pen_kg,
            production_cost_pen_kg=payload.production_cost_pen_kg,
            fuel_price_pen_gal=payload.fuel_price_pen_gal,
            packaging_cost_per_kg=payload.packaging_cost_per_kg,
            handling_cost_per_kg=payload.handling_cost_per_kg,
            merma_pct=merma,
        )
        evaluated.append(
            {
                "market_id": market.id,
                "market_name": market.name,
                "distance_km_one_way": log_b.distance_km_one_way,
                "expected_sale_price_pen_kg": sc.expected_sale_price_pen_kg,
                "direct_logistics_cost_pen": log_b.direct_logistics_cost_pen,
                "unit_direct_logistics_pen_kg": log_b.unit_direct_logistics_pen_kg,
                "net_profit_pen": prof_b.net_profit_pen,
                "net_margin_pct": prof_b.net_margin_pct,
                "roi_pct": prof_b.roi_pct,
                "break_even_price_pen_kg": prof_b.break_even_price_pen_kg,
                "viability_label": prof_b.viability_label,
            }
        )

    evaluated.sort(key=lambda item: item["net_profit_pen"], reverse=True)
    ranked = [ScenarioComparisonItem(rank=idx, **row) for idx, row in enumerate(evaluated, start=1)]
    advantage = (ranked[0].net_profit_pen - ranked[-1].net_profit_pen).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )

    return ScenarioComparisonResponse(
        product_name=payload.product_name.strip(),
        origin_district_name=origin.name,
        quantity_kg=payload.quantity_kg,
        best_market_name=ranked[0].market_name,
        profit_advantage_vs_worst_pen=advantage,
        results=ranked,
    )


@router.get("/simulations", response_model=list[SimulationHistoryOut])
def list_simulations(limit: int = 20, db: Session = Depends(get_db)):
    stmt = (
        select(LogisticsSimulation)
        .options(
            joinedload(LogisticsSimulation.origin_district),
            joinedload(LogisticsSimulation.destination_market),
        )
        .order_by(LogisticsSimulation.created_at.desc())
        .limit(min(limit, 100))
    )
    sims = db.scalars(stmt).unique().all()
    return [
        SimulationHistoryOut(
            id=s.id,
            product_name=s.product_name,
            origin_district_name=s.origin_district.name,
            destination_market_name=s.destination_market.name,
            quantity_kg=s.quantity_kg,
            vehicle_type=s.vehicle_type,
            sale_price_pen_kg=s.sale_price_pen_kg,
            total_logistics_cost_pen=s.total_logistics_cost_pen,
            net_profit_pen=s.net_profit_pen,
            net_margin_pct=s.net_margin_pct,
            break_even_price_pen=s.break_even_price_pen,
            viability_label=s.viability_label,
            created_at=s.created_at,
        )
        for s in sims
    ]
