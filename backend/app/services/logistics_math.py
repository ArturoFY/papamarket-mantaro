"""
OE03 / CE01N2 — Modelos matemáticos de costos logísticos y rentabilidad agrícola
para productores del Valle del Mantaro (Junín, Perú).

Moneda: PEN (Soles peruanos). Unidad comercial: kilogramo (kg).
Aritmética exacta mediante Decimal para evitar errores de punto flotante.
"""

from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP
import math

from app.schemas.logistics import (
    LogisticsBreakdown,
    ProfitabilityBreakdown,
    SensitivityPoint,
)

Q2 = Decimal("0.01")
Q4 = Decimal("0.0001")
HUNDRED = Decimal("100")


def _r2(val: Decimal) -> Decimal:
    return val.quantize(Q2, rounding=ROUND_HALF_UP)


def _r4(val: Decimal) -> Decimal:
    return val.quantize(Q4, rounding=ROUND_HALF_UP)


@dataclass(frozen=True)
class VehicleSpec:
    code: str
    label: str
    capacity_kg: Decimal
    fuel_yield_km_per_gal: Decimal
    driver_cost_per_trip_pen: Decimal
    maintenance_per_km_pen: Decimal


VEHICLE_CATALOG: dict[str, VehicleSpec] = {
    "CAMIONETA_RURAL": VehicleSpec(
        code="CAMIONETA_RURAL",
        label="Camioneta rural (1,500 kg)",
        capacity_kg=Decimal("1500.00"),
        fuel_yield_km_per_gal=Decimal("28.00"),
        driver_cost_per_trip_pen=Decimal("65.00"),
        maintenance_per_km_pen=Decimal("0.45"),
    ),
    "CAMION_FURGON": VehicleSpec(
        code="CAMION_FURGON",
        label="Camión furgón mediano (4,000 kg)",
        capacity_kg=Decimal("4000.00"),
        fuel_yield_km_per_gal=Decimal("18.00"),
        driver_cost_per_trip_pen=Decimal("120.00"),
        maintenance_per_km_pen=Decimal("0.70"),
    ),
    "CAMION_MEDIANO": VehicleSpec(
        code="CAMION_MEDIANO",
        label="Camión de carga agrícola (8,000 kg)",
        capacity_kg=Decimal("8000.00"),
        fuel_yield_km_per_gal=Decimal("13.00"),
        driver_cost_per_trip_pen=Decimal("210.00"),
        maintenance_per_km_pen=Decimal("1.05"),
    ),
    "TRAILER_CARGA": VehicleSpec(
        code="TRAILER_CARGA",
        label="Tráiler interregional (18,000 kg)",
        capacity_kg=Decimal("18000.00"),
        fuel_yield_km_per_gal=Decimal("8.50"),
        driver_cost_per_trip_pen=Decimal("420.00"),
        maintenance_per_km_pen=Decimal("1.60"),
    ),
}


def classify_viability(net_margin_pct: Decimal, net_profit_pen: Decimal) -> tuple[str, str]:
    """Clasifica la viabilidad comercial y genera una recomendación técnica accionable."""
    if net_profit_pen <= 0:
        return (
            "PERDIDA",
            "Operación no rentable en las condiciones actuales. Evalúe consolidar carga, renegociar precio o elegir un mercado cercano con menor flete.",
        )
    if net_margin_pct < Decimal("10.00"):
        return (
            "RIESGO",
            "Margen neto ajustado (<10%). Una caída moderada del precio en plaza podría anular la utilidad; priorice mejorar ocupación del vehículo o reducir merma.",
        )
    if net_margin_pct < Decimal("22.00"):
        return (
            "MODERADA",
            "Rentabilidad positiva y manejable (10%–22%). Revise escenarios alternativos para maximizar el margen por kilogramo.",
        )
    return (
        "ALTA",
        "Escenario altamente viable (>=22% de margen neto). Estructura logística y precio de venta favorables para comercialización directa.",
    )


def calculate_logistics_and_profitability(
    *,
    origin_district_name: str,
    destination_market_name: str,
    distance_km_one_way: Decimal,
    estimated_hours_one_way: Decimal,
    toll_cost_one_way_pen: Decimal,
    road_difficulty_factor: Decimal,
    market_commission_pct: Decimal,
    unloading_fee_per_kg: Decimal,
    quantity_kg: Decimal,
    vehicle_type: str,
    sale_price_pen_kg: Decimal,
    production_cost_pen_kg: Decimal,
    fuel_price_pen_gal: Decimal,
    packaging_cost_per_kg: Decimal,
    handling_cost_per_kg: Decimal,
    merma_pct: Decimal,
) -> tuple[LogisticsBreakdown, ProfitabilityBreakdown, list[SensitivityPoint]]:
    """
    Ejecuta el modelo matemático integrado de logística agrícola y rentabilidad:
    - Costo de transporte (combustible ajustado por pendiente/vía, mantenimiento, chofer, peajes)
    - Empaque, estiba y descarga en mercado destino
    - Merma física y pérdida económica en tránsito
    - Utilidad neta, márgenes, ROI, precio y volumen de equilibrio
    - Análisis de sensibilidad ante variaciones de precio (-15% a +15%)
    """
    spec = VEHICLE_CATALOG[vehicle_type]

    trips_required = max(1, math.ceil(float(quantity_kg / spec.capacity_kg)))
    trips_dec = Decimal(trips_required)
    total_capacity = trips_dec * spec.capacity_kg
    utilization_pct = _r2((quantity_kg / total_capacity) * HUNDRED)

    # Distancia efectiva ida y vuelta multiplicada por factor de dificultad vial andina y número de viajes
    effective_round_trip_km = _r2(Decimal("2") * distance_km_one_way * road_difficulty_factor * trips_dec)

    fuel_cost = _r2((effective_round_trip_km / spec.fuel_yield_km_per_gal) * fuel_price_pen_gal)
    maintenance_cost = _r2(effective_round_trip_km * spec.maintenance_per_km_pen)
    driver_and_tolls = _r2(trips_dec * (spec.driver_cost_per_trip_pen + Decimal("2") * toll_cost_one_way_pen))

    unit_variable_handling = packaging_cost_per_kg + handling_cost_per_kg + unloading_fee_per_kg
    packaging_and_handling = _r2(quantity_kg * unit_variable_handling)

    direct_logistics_cost = _r2(fuel_cost + maintenance_cost + driver_and_tolls + packaging_and_handling)

    # Merma en tránsito (pérdida de peso vendible)
    merma_ratio = merma_pct / HUNDRED
    merma_kg = _r2(quantity_kg * merma_ratio)
    deliverable_net_kg = _r2(quantity_kg - merma_kg)
    merma_economic_loss = _r2(merma_kg * sale_price_pen_kg)

    total_logistics_cost = _r2(direct_logistics_cost + merma_economic_loss)
    unit_direct_logistics = _r4(direct_logistics_cost / quantity_kg)
    unit_effective_logistics = (
        _r4(total_logistics_cost / deliverable_net_kg) if deliverable_net_kg > 0 else Decimal("0.0000")
    )

    logistics = LogisticsBreakdown(
        origin_district_name=origin_district_name,
        destination_market_name=destination_market_name,
        vehicle_type=spec.code,
        vehicle_label=spec.label,
        vehicle_capacity_kg=spec.capacity_kg,
        distance_km_one_way=_r2(distance_km_one_way),
        effective_round_trip_km=effective_round_trip_km,
        road_difficulty_factor=_r2(road_difficulty_factor),
        estimated_hours_one_way=_r2(estimated_hours_one_way),
        trips_required=trips_required,
        capacity_utilization_pct=utilization_pct,
        fuel_cost_pen=fuel_cost,
        maintenance_cost_pen=maintenance_cost,
        driver_and_tolls_pen=driver_and_tolls,
        packaging_and_handling_pen=packaging_and_handling,
        direct_logistics_cost_pen=direct_logistics_cost,
        merma_kg=merma_kg,
        deliverable_net_kg=deliverable_net_kg,
        merma_economic_loss_pen=merma_economic_loss,
        total_logistics_cost_pen=total_logistics_cost,
        unit_direct_logistics_pen_kg=unit_direct_logistics,
        unit_effective_logistics_pen_kg=unit_effective_logistics,
    )

    # Rentabilidad comercial
    commission_ratio = market_commission_pct / HUNDRED
    gross_revenue = _r2(deliverable_net_kg * sale_price_pen_kg)
    production_cost = _r2(quantity_kg * production_cost_pen_kg)
    market_commission = _r2(gross_revenue * commission_ratio)
    total_commercial_cost = _r2(production_cost + direct_logistics_cost + market_commission)
    net_profit = _r2(gross_revenue - total_commercial_cost)

    gross_margin_pct = (
        _r2(((gross_revenue - production_cost) / gross_revenue) * HUNDRED) if gross_revenue > 0 else Decimal("0.00")
    )
    net_margin_pct = _r2((net_profit / gross_revenue) * HUNDRED) if gross_revenue > 0 else Decimal("0.00")
    roi_pct = _r2((net_profit / total_commercial_cost) * HUNDRED) if total_commercial_cost > 0 else Decimal("0.00")

    # Precio de equilibrio (P_eq donde Utilidad Neta = 0)
    denom_price = deliverable_net_kg * (Decimal("1") - commission_ratio)
    break_even_price = (
        _r2((production_cost + direct_logistics_cost) / denom_price) if denom_price > 0 else Decimal("0.00")
    )

    # Volumen de equilibrio (Q_eq para cubrir costos fijos de ruta de los viajes asignados)
    fixed_route_costs = fuel_cost + maintenance_cost + driver_and_tolls
    unit_contribution_margin = (
        sale_price_pen_kg * (Decimal("1") - merma_ratio) * (Decimal("1") - commission_ratio)
        - production_cost_pen_kg
        - unit_variable_handling
    )
    break_even_volume = _r2(fixed_route_costs / unit_contribution_margin) if unit_contribution_margin > 0 else None

    viability_label, recommendation = classify_viability(net_margin_pct, net_profit)

    profitability = ProfitabilityBreakdown(
        gross_revenue_pen=gross_revenue,
        production_cost_pen=production_cost,
        market_commission_pct=_r2(market_commission_pct),
        market_commission_pen=market_commission,
        total_commercial_cost_pen=total_commercial_cost,
        net_profit_pen=net_profit,
        gross_margin_pct=gross_margin_pct,
        net_margin_pct=net_margin_pct,
        roi_pct=roi_pct,
        break_even_price_pen_kg=break_even_price,
        break_even_volume_kg=break_even_volume,
        viability_label=viability_label,
        recommendation=recommendation,
    )

    # Análisis de sensibilidad ante choques de precio en mercado (-15% a +15%)
    sensitivity: list[SensitivityPoint] = []
    for delta in (-15, -10, -5, 0, 5, 10, 15):
        factor = Decimal("1") + (Decimal(delta) / HUNDRED)
        shocked_price = _r2(sale_price_pen_kg * factor)
        shocked_rev = _r2(deliverable_net_kg * shocked_price)
        shocked_comm = _r2(shocked_rev * commission_ratio)
        shocked_cost = _r2(production_cost + direct_logistics_cost + shocked_comm)
        shocked_profit = _r2(shocked_rev - shocked_cost)
        shocked_margin = _r2((shocked_profit / shocked_rev) * HUNDRED) if shocked_rev > 0 else Decimal("0.00")
        lbl, _ = classify_viability(shocked_margin, shocked_profit)
        sensitivity.append(
            SensitivityPoint(
                price_variation_pct=delta,
                sale_price_pen_kg=shocked_price,
                net_profit_pen=shocked_profit,
                net_margin_pct=shocked_margin,
                viability_label=lbl,
            )
        )

    return logistics, profitability, sensitivity
