"""Pruebas de integración funcional end-to-end para OE01, OE02, OE03, OE04 y OE05."""

from decimal import Decimal


def _login(client, email: str, password: str) -> str:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def test_health_and_metadata(client):
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["currency"] == "PEN"
    assert body["primary_unit"] == "kg"
    assert body["timezone"] == "America/Lima"

    meta = client.get("/api/v1/metadata")
    assert meta.status_code == 200
    assert len(meta.json()["vehicles"]) == 4


def test_full_commercial_inventory_and_order_acid_lifecycle(client):
    """Valida OE01 + OE02: publicación de producto, lote, compra, reserva ACID y cancelación con devolución."""
    prod_token = _login(client, "productor@papamarket.pe", "Mantaro2026!")
    buyer_token = _login(client, "comprador@papamarket.pe", "Mantaro2026!")

    cats = client.get("/api/v1/reference/categories").json()
    dists = client.get("/api/v1/reference/districts?producing_only=true").json()
    markets = client.get("/api/v1/reference/markets").json()

    # 1. Productor publica producto con lote inicial de 500 kg
    create_res = client.post(
        "/api/v1/products",
        headers={"Authorization": f"Bearer {prod_token}"},
        json={
            "category_id": cats[0]["id"],
            "district_id": dists[0]["id"],
            "name": "Papa Yungay Seleccionada Test",
            "variety": "Yungay Blanca",
            "quality_grade": "EXTRA",
            "price_per_kg_pen": "2.20",
            "production_cost_per_kg_pen": "1.10",
            "min_order_kg": "50.00",
            "description": "Cosecha fresca de prueba para validación ACID en el Valle del Mantaro.",
            "initial_lot_kg": "500.00",
            "storage_location": "Almacén Central Prueba",
        },
    )
    assert create_res.status_code == 201, create_res.text
    prod_data = create_res.json()
    assert Decimal(prod_data["total_available_kg"]) == Decimal("500.00")
    lot_id = prod_data["lots"][0]["id"]

    # 2. Intento de sobreventa (> 500 kg) debe ser rechazado con 409 CONFLICT
    oversell_res = client.post(
        "/api/v1/orders",
        headers={"Authorization": f"Bearer {buyer_token}"},
        json={
            "items": [{"lot_id": lot_id, "quantity_kg": "650.00"}],
            "destination_market_id": markets[0]["id"],
            "delivery_address": "Mercado Mayorista Huancayo Puesto 12",
        },
    )
    assert oversell_res.status_code == 409

    # 3. Pedido válido de 200 kg reserva stock exactamente (500 -> 300 disponibles, 200 reservados)
    order_res = client.post(
        "/api/v1/orders",
        headers={"Authorization": f"Bearer {buyer_token}"},
        json={
            "items": [{"lot_id": lot_id, "quantity_kg": "200.00"}],
            "destination_market_id": markets[0]["id"],
            "delivery_address": "Mercado Mayorista Huancayo Puesto 12",
        },
    )
    assert order_res.status_code == 201, order_res.text
    order = order_res.json()
    assert Decimal(order["subtotal_pen"]) == Decimal("440.00")
    assert Decimal(order["estimated_logistics_pen"]) > Decimal("0.00")

    prod_after = client.get(f"/api/v1/products/{prod_data['id']}").json()
    assert Decimal(prod_after["total_available_kg"]) == Decimal("300.00")
    assert Decimal(prod_after["lots"][0]["reserved_kg"]) == Decimal("200.00")

    # 4. Cancelar el pedido debe restaurar automáticamente los 200 kg a disponible (300 -> 500)
    cancel_res = client.patch(
        f"/api/v1/orders/{order['id']}/status",
        headers={"Authorization": f"Bearer {buyer_token}"},
        json={"status": "CANCELADO", "reason": "Cambio de programación de transporte"},
    )
    assert cancel_res.status_code == 200
    assert cancel_res.json()["status"] == "CANCELADO"

    prod_restored = client.get(f"/api/v1/products/{prod_data['id']}").json()
    assert Decimal(prod_restored["total_available_kg"]) == Decimal("500.00")
    assert Decimal(prod_restored["lots"][0]["reserved_kg"]) == Decimal("0.00")

    # 5. Nuevo pedido de 150 kg completado hasta ENTREGADO pasa a sold_kg = 150
    order2 = client.post(
        "/api/v1/orders",
        headers={"Authorization": f"Bearer {buyer_token}"},
        json={
            "items": [{"lot_id": lot_id, "quantity_kg": "150.00"}],
            "destination_market_id": markets[0]["id"],
            "delivery_address": "Mercado Modelo Chupaca",
        },
    ).json()

    for next_st in ("CONFIRMADO", "EN_TRANSITO", "ENTREGADO"):
        st_res = client.patch(
            f"/api/v1/orders/{order2['id']}/status",
            headers={"Authorization": f"Bearer {prod_token}"},
            json={"status": next_st},
        )
        assert st_res.status_code == 200, st_res.text

    prod_final = client.get(f"/api/v1/products/{prod_data['id']}").json()
    assert Decimal(prod_final["total_available_kg"]) == Decimal("350.00")
    assert Decimal(prod_final["lots"][0]["sold_kg"]) == Decimal("150.00")


def test_logistics_endpoints_and_scenario_comparison(client):
    """Valida OE03 vía API: cálculo individual, persistencia y comparador multi-mercado."""
    dists = client.get("/api/v1/reference/districts?producing_only=true").json()
    markets = client.get("/api/v1/reference/markets").json()
    concepcion = next(d for d in dists if d["name"] == "Concepción")

    calc_res = client.post(
        "/api/v1/logistics/calculate",
        json={
            "product_name": "Alcachofa Verde",
            "origin_district_id": concepcion["id"],
            "destination_market_id": markets[0]["id"],
            "quantity_kg": "2500.00",
            "vehicle_type": "CAMION_FURGON",
            "sale_price_pen_kg": "3.60",
            "production_cost_pen_kg": "1.95",
            "save_simulation": True,
        },
    )
    assert calc_res.status_code == 200, calc_res.text
    calc_data = calc_res.json()
    assert calc_data["simulation_id"] is not None
    assert Decimal(calc_data["profitability"]["net_profit_pen"]) > Decimal("0.00")

    comp_res = client.post(
        "/api/v1/logistics/compare-scenarios",
        json={
            "product_name": "Papa Nativa Huayro",
            "origin_district_id": concepcion["id"],
            "quantity_kg": "3500.00",
            "vehicle_type": "CAMION_FURGON",
            "production_cost_pen_kg": "1.45",
            "scenarios": [
                {"market_id": markets[0]["id"], "expected_sale_price_pen_kg": "2.80"},
                {"market_id": markets[-1]["id"], "expected_sale_price_pen_kg": "3.60"},
            ],
        },
    )
    assert comp_res.status_code == 200, comp_res.text
    comp_data = comp_res.json()
    assert len(comp_data["results"]) == 2
    assert comp_data["results"][0]["rank"] == 1
    assert Decimal(comp_data["results"][0]["net_profit_pen"]) >= Decimal(comp_data["results"][1]["net_profit_pen"])


def test_analytics_overview_and_demand_forecast_api(client):
    """Valida OE04 vía API: KPIs agregados, calidad de datos y pronóstico de demanda."""
    ov = client.get("/api/v1/analytics/overview")
    assert ov.status_code == 200, ov.text
    data = ov.json()
    assert data["total_active_products"] >= 6
    assert Decimal(data["data_quality"]["completeness_pct"]) >= Decimal("95.00")

    crops = client.get("/api/v1/analytics/crops").json()
    assert len(crops) >= 5

    fc = client.get("/api/v1/analytics/demand-forecast?crop_name=Papa%20Blanca%20Yungay&horizon_months=4")
    assert fc.status_code == 200, fc.text
    fc_data = fc.json()
    assert len(fc_data["historical"]) == 24
    assert len(fc_data["forecast"]) == 4
    assert fc_data["is_reference_dataset"] is True
