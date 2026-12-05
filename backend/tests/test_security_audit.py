"""Pruebas de ciberseguridad, privacidad (Ley 29733), RBAC y bitácora de auditoría (CG04N2 / OE05)."""


def _login(client, email: str, password: str) -> str:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200
    return res.json()["access_token"]


def test_security_headers_present(client):
    res = client.get("/api/v1/health")
    assert res.headers.get("X-Content-Type-Options") == "nosniff"
    assert res.headers.get("X-Frame-Options") == "DENY"
    assert res.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"


def test_privacy_consent_required_on_register(client):
    res = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Usuario Sin Consentimiento",
            "email": "sinconsent@test.pe",
            "password": "PasswordSegura123!",
            "role": "COMPRADOR",
            "privacy_consent_accepted": False,
        },
    )
    assert res.status_code == 400
    assert "29733" in res.json()["detail"]


def test_rbac_blocks_buyer_from_creating_products_and_reading_audit_logs(client):
    buyer_token = _login(client, "comprador@papamarket.pe", "Mantaro2026!")

    # Comprador no puede publicar productos
    prod_res = client.post(
        "/api/v1/products",
        headers={"Authorization": f"Bearer {buyer_token}"},
        json={
            "category_id": 1,
            "district_id": 1,
            "name": "Intento No Autorizado",
            "variety": "Test",
            "quality_grade": "PRIMERA",
            "price_per_kg_pen": "2.00",
            "production_cost_per_kg_pen": "1.00",
            "description": "Un comprador no debe poder publicar cosechas en el catálogo.",
        },
    )
    assert prod_res.status_code == 403

    # Comprador no puede leer bitácora de auditoría administrativa
    audit_res = client.get(
        "/api/v1/analytics/audit-logs",
        headers={"Authorization": f"Bearer {buyer_token}"},
    )
    assert audit_res.status_code == 403

    # Admin sí puede leer auditoría
    admin_token = _login(client, "admin@papamarket.pe", "AdminMantaro2026!")
    audit_ok = client.get(
        "/api/v1/analytics/audit-logs",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert audit_ok.status_code == 200
    assert len(audit_ok.json()) >= 1
