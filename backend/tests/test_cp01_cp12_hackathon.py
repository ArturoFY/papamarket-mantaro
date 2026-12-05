"""
Suite Oficial de Pruebas Funcionales CP01–CP12 — PapaMarket Mantaro
Alineada exactamente a la Sección 8 de la Guía del III Hackathon UPLA 2026 (Track 2).
"""

from decimal import Decimal


def _login(client, email: str, password: str) -> str:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def test_cp01_inicio_sesion_valido(client):
    """CP01: Inicio de sesión válido -> Acceso al sistema con JWT y perfil de usuario."""
    res = client.post(
        "/api/v1/auth/login",
        json={"email": "productor@papamarket.pe", "password": "Mantaro2026!"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["token_type"] == "bearer"
    assert body["user"]["role"] == "PRODUCTOR"
    assert len(body["access_token"]) > 30


def test_cp02_contrasena_incorrecta(client):
    """CP02: Contraseña incorrecta -> Acceso rechazado (HTTP 401)."""
    res = client.post(
        "/api/v1/auth/login",
        json={"email": "productor@papamarket.pe", "password": "ClaveIncorrecta999"},
    )
    assert res.status_code == 401


def test_cp03_registrar_productor(client):
    """CP03: Registrar un productor con consentimiento Ley 29733 -> Registro almacenado (HTTP 201)."""
    dists = client.get("/api/v1/reference/districts?producing_only=true").json()
    res = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Eusebio Ramos Quispe",
            "email": "eusebio.papa@papamarket.pe",
            "password": "PapaMantaro2026!",
            "role": "PRODUCTOR",
            "phone": "+51 964 111 222",
            "organization_name": "Productores de Papa Sapallanga",
            "district_id": dists[0]["id"],
            "privacy_consent_accepted": True,
        },
    )
    assert res.status_code == 201, res.text
    assert res.json()["user"]["role"] == "PRODUCTOR"
    assert res.json()["user"]["privacy_consent_accepted"] is True


def test_cp04_agregar_producto_papa(client):
    """CP04: Agregar variedad de papa con lote inicial -> Producto visible en catálogo."""
    token = _login(client, "productor@papamarket.pe", "Mantaro2026!")
    cats = client.get("/api/v1/reference/categories").json()
    dists = client.get("/api/v1/reference/districts?producing_only=true").json()

    create_res = client.post(
        "/api/v1/products",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "category_id": cats[0]["id"],
            "district_id": dists[0]["id"],
            "name": "Papa Blanca Única de Sicaya",
            "variety": "Única Comercial",
            "quality_grade": "PRIMERA",
            "price_per_kg_pen": "1.80",
            "production_cost_per_kg_pen": "0.95",
            "min_order_kg": "50.00",
            "reorder_point_kg": "400.00",
            "description": "Papa blanca Única recién cosechada en Sicaya, empacada en sacos de 50 kg.",
            "initial_lot_kg": "1500.00",
            "storage_location": "Almacén Sicaya CP04",
        },
    )
    assert create_res.status_code == 201, create_res.text
    created = create_res.json()
    assert created["available_sacks_50kg"] == 30

    catalog = client.get("/api/v1/products?search=Única").json()
    assert any(p["id"] == created["id"] for p in catalog)


def test_cp05_registrar_stock_negativo_rechazado(client):
    """CP05: Registrar stock negativo -> Operación rechazada por validación Pydantic (HTTP 422)."""
    token = _login(client, "productor@papamarket.pe", "Mantaro2026!")
    products = client.get("/api/v1/products").json()
    prod_id = products[0]["id"]

    res = client.post(
        "/api/v1/inventory/lots",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "product_id": prod_id,
            "harvest_date": "2026-12-01",
            "initial_kg": "-250.00",
            "storage_location": "Almacén Prueba Negativo",
        },
    )
    assert res.status_code == 422


def test_cp06_y_cp07_realizar_y_confirmar_pedido_actualiza_inventario(client):
    """CP06 & CP07: Realizar pedido y confirmar/entregar -> Actualización atómica de inventario + transporte."""
    buyer_token = _login(client, "comprador@papamarket.pe", "Mantaro2026!")
    prod_token = _login(client, "productor@papamarket.pe", "Mantaro2026!")

    yungay = next(p for p in client.get("/api/v1/products").json() if "Yungay" in p["name"])
    lot = yungay["lots"][0]
    before_avail = Decimal(lot["available_kg"])
    markets = client.get("/api/v1/reference/markets").json()

    # CP06: Realizar pedido (300 kg = 6 sacos)
    ord_res = client.post(
        "/api/v1/orders",
        headers={"Authorization": f"Bearer {buyer_token}"},
        json={
            "items": [{"lot_id": lot["id"], "quantity_kg": "300.00"}],
            "destination_market_id": markets[0]["id"],
            "delivery_address": "Mercado Mayorista Huancayo Puesto C-04",
        },
    )
    assert ord_res.status_code == 201, ord_res.text
    order = ord_res.json()
    assert Decimal(order["total_kg"]) == Decimal("300.00")

    after_reserve = client.get(f"/api/v1/products/{yungay['id']}").json()["lots"][0]
    assert Decimal(after_reserve["available_kg"]) == before_avail - Decimal("300.00")
    assert Decimal(after_reserve["reserved_kg"]) == Decimal("300.00")

    # CP07: Confirmar -> En tránsito (con placa/transportista) -> Entregado
    for st, extra in [
        ("CONFIRMADO", {}),
        ("EN_TRANSITO", {"transporter_name": "Transportes Mantaro", "vehicle_plate": "W5P-310", "dispatch_guide_code": "GR-2026-901"}),
        ("ENTREGADO", {}),
    ]:
        upd = client.patch(
            f"/api/v1/orders/{order['id']}/status",
            headers={"Authorization": f"Bearer {prod_token}"},
            json={"status": st, **extra},
        )
        assert upd.status_code == 200, upd.text

    final_lot = client.get(f"/api/v1/products/{yungay['id']}").json()["lots"][0]
    assert Decimal(final_lot["reserved_kg"]) == Decimal("0.00")
    assert Decimal(final_lot["sold_kg"]) >= Decimal("300.00")

    # Verificar trazabilidad del lote
    trace = client.get(f"/api/v1/inventory/trace/{lot['lot_code']}")
    assert trace.status_code == 200
    assert any(o["vehicle_plate"] == "W5P-310" for o in trace.json()["linked_orders"])


def test_cp08_solicitar_mas_del_stock_disponible_rechazado(client):
    """CP08: Solicitar más del stock disponible -> Operación rechazada (HTTP 409 Conflict)."""
    buyer_token = _login(client, "comprador@papamarket.pe", "Mantaro2026!")
    peruanita = next(p for p in client.get("/api/v1/products").json() if "Peruanita" in p["name"])
    lot = peruanita["lots"][0]

    res = client.post(
        "/api/v1/orders",
        headers={"Authorization": f"Bearer {buyer_token}"},
        json={
            "items": [{"lot_id": lot["id"], "quantity_kg": "99999.00"}],
            "delivery_address": "Mercado Mayorista Huancayo",
        },
    )
    assert res.status_code == 409


def test_cp09_calcular_punto_de_reposicion(client):
    """CP09: Calcular punto de reposición PR = (D × L) + SS con caso exacto de la Guía (30×3+20 = 110 kg)."""
    res = client.post(
        "/api/v1/inventory/reorder-point",
        json={
            "product_name": "Papa Nativa Peruanita",
            "daily_demand_kg": "30.00",
            "lead_time_days": "3.00",
            "safety_stock_kg": "20.00",
            "current_inventory_kg": "90.00",
        },
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert Decimal(body["reorder_point_kg"]) == Decimal("110.00")
    assert body["decision"] == "REPONER"
    assert len(body["scenarios"]) == 3
    # Escenario de retraso (+2 días): 30 * 5 + 20 = 170 kg
    delay_sc = next(s for s in body["scenarios"] if "Retraso" in s["scenario_name"])
    assert Decimal(delay_sc["reorder_point_kg"]) == Decimal("170.00")


def test_cp10_consultar_dashboard_indicadores_y_stock_bajo(client):
    """CP10: Consultar dashboard -> Indicadores actualizados incluyendo alertas de stock bajo."""
    res = client.get("/api/v1/analytics/overview")
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["total_active_products"] == 6
    assert data["low_stock_products_count"] >= 1
    assert any("Peruanita" in a["product_name"] for a in data["low_stock_alerts"])


def test_cp11_acceder_sin_permisos_restringido(client):
    """CP11: Acceder sin permisos -> Acceso restringido (HTTP 401 sin token, HTTP 403 con rol insuficiente)."""
    # Sin token
    no_auth = client.get("/api/v1/orders")
    assert no_auth.status_code == 401

    # Comprador intentando publicar papa o leer auditoría administrativa
    buyer_token = _login(client, "comprador@papamarket.pe", "Mantaro2026!")
    forbidden_audit = client.get(
        "/api/v1/analytics/audit-logs",
        headers={"Authorization": f"Bearer {buyer_token}"},
    )
    assert forbidden_audit.status_code == 403


def test_cp12_consumir_servicio_externo_clima_y_ruta(client):
    """CP12: Consumir servicio externo (Open-Meteo clima + OSRM ruta) -> Integración funcional verificable."""
    dists = client.get("/api/v1/reference/districts?producing_only=true").json()
    markets = client.get("/api/v1/reference/markets").json()

    weather_res = client.get(f"/api/v1/external/weather?district_id={dists[0]['id']}")
    assert weather_res.status_code == 200, weather_res.text
    w_item = weather_res.json()["items"][0]
    assert "temperature_c" in w_item
    assert w_item["agronomic_alert"] in ("ALERTA_HELADA", "LLUVIA_ALTA", "LLUVIA_MODERADA", "CONDICION_OPTIMA")
    assert "Open-Meteo" in w_item["provider"]

    route_res = client.get(
        f"/api/v1/external/route?origin_district_id={dists[0]['id']}&destination_market_id={markets[0]['id']}"
    )
    assert route_res.status_code == 200, route_res.text
    r_data = route_res.json()
    assert r_data["distance_km"] > 0
    assert len(r_data["geometry_latlng"]) >= 2
