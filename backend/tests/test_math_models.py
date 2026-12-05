"""Pruebas unitarias de rigor matemático para OE03 (Logística y Rentabilidad) y OE04 (Demanda)."""

from decimal import Decimal

from app.services.demand_analytics import SeriesPoint, run_demand_forecast
from app.services.logistics_math import calculate_logistics_and_profitability


def test_logistics_and_profitability_exact_equations():
    """Verifica manualmente las ecuaciones de costo logístico, merma, utilidad y precio de equilibrio."""
    logistics, prof, sensitivity = calculate_logistics_and_profitability(
        origin_district_name="Concepción",
        destination_market_name="Mercado Mayorista de Huancayo (Ex-Maltería)",
        distance_km_one_way=Decimal("20.00"),
        estimated_hours_one_way=Decimal("0.50"),
        toll_cost_one_way_pen=Decimal("0.00"),
        road_difficulty_factor=Decimal("1.00"),
        market_commission_pct=Decimal("2.00"),
        unloading_fee_per_kg=Decimal("0.04"),
        quantity_kg=Decimal("2000.00"),
        vehicle_type="CAMION_FURGON",  # cap 4000kg, 18 km/gal, chofer 120, mant 0.70/km
        sale_price_pen_kg=Decimal("3.00"),
        production_cost_pen_kg=Decimal("1.50"),
        fuel_price_pen_gal=Decimal("18.00"),
        packaging_cost_per_kg=Decimal("0.06"),
        handling_cost_per_kg=Decimal("0.05"),
        merma_pct=Decimal("5.00"),
    )

    # 1 viaje (2000 / 4000 = 50% ocupación), distancia ida y vuelta = 40 km
    assert logistics.trips_required == 1
    assert logistics.capacity_utilization_pct == Decimal("50.00")
    assert logistics.effective_round_trip_km == Decimal("40.00")

    # Combustible: (40 / 18) * 18 = S/ 40.00
    assert logistics.fuel_cost_pen == Decimal("40.00")
    # Mantenimiento: 40 * 0.70 = S/ 28.00
    assert logistics.maintenance_cost_pen == Decimal("28.00")
    # Chofer + peajes: 120 + 0 = S/ 120.00
    assert logistics.driver_and_tolls_pen == Decimal("120.00")
    # Empaque + estiba + descarga: 2000 * (0.06 + 0.05 + 0.04) = 2000 * 0.15 = S/ 300.00
    assert logistics.packaging_and_handling_pen == Decimal("300.00")
    # Logística directa: 40 + 28 + 120 + 300 = S/ 488.00
    assert logistics.direct_logistics_cost_pen == Decimal("488.00")

    # Merma 5%: 100 kg perdidos, 1900 kg vendibles, pérdida económica = S/ 300.00
    assert logistics.merma_kg == Decimal("100.00")
    assert logistics.deliverable_net_kg == Decimal("1900.00")
    assert logistics.merma_economic_loss_pen == Decimal("300.00")
    assert logistics.total_logistics_cost_pen == Decimal("788.00")

    # Ingreso bruto: 1900 * 3.00 = S/ 5700.00
    assert prof.gross_revenue_pen == Decimal("5700.00")
    # Producción: 2000 * 1.50 = S/ 3000.00
    assert prof.production_cost_pen == Decimal("3000.00")
    # Comisión 2% sobre 5700 = S/ 114.00
    assert prof.market_commission_pen == Decimal("114.00")
    # Costo total comercial: 3000 + 488 + 114 = S/ 3602.00
    assert prof.total_commercial_cost_pen == Decimal("3602.00")
    # Utilidad neta: 5700 - 3602 = S/ 2098.00
    assert prof.net_profit_pen == Decimal("2098.00")
    assert prof.viability_label == "ALTA"

    # Precio de equilibrio: (3000 + 488) / (1900 * 0.98) = 3488 / 1862 = 1.8732 -> 1.87
    assert prof.break_even_price_pen_kg == Decimal("1.87")

    # Sensibilidad incluye 7 puntos (-15% a +15%) y el punto 0% coincide con utilidad neta
    assert len(sensitivity) == 7
    zero_pt = next(s for s in sensitivity if s.price_variation_pct == 0)
    assert zero_pt.net_profit_pen == prof.net_profit_pen


def test_demand_forecast_selects_seasonal_model_on_seasonal_series():
    """Verifica que el motor OE04 capture estacionalidad agrícola y calcule MAE/RMSE/MAPE válidos."""
    seasonal = [0.8, 0.9, 1.2, 1.35, 1.4, 1.2, 1.0, 0.9, 0.85, 0.8, 0.8, 0.8]
    points: list[SeriesPoint] = []
    for idx in range(24):
        yr = 2024 + (idx // 12)
        mo = (idx % 12) + 1
        demand = (10000.0 + 150.0 * idx) * seasonal[mo - 1]
        points.append(SeriesPoint(year=yr, month=mo, demand_kg=demand, avg_price_pen_kg=2.50))

    out = run_demand_forecast(points, horizon_months=4)
    assert out["selected_model_code"] == "SEASONAL_OLS"
    assert out["trend_direction"] == "CRECIENTE"
    assert len(out["forecast"]) == 4
    assert len(out["model_comparison"]) == 3

    selected_metrics = next(m for m in out["model_comparison"] if m["is_selected"])
    assert selected_metrics["mape_pct"] < Decimal("2.00")
    for fp in out["forecast"]:
        assert fp["lower_bound_kg"] <= fp["predicted_kg"] <= fp["upper_bound_kg"]
