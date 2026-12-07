import io
from datetime import date, timedelta

from PIL import Image, ImageDraw

from app.core.config import get_settings
from app.services.reference_seed import seed_reference_data


def _make_textured_jpeg(width: int = 320, height: int = 240, color: tuple[int, int, int] = (72, 130, 86)) -> bytes:
    """Genera una imagen JPEG real con patrón visual y exif sintético para validar Pillow + limpieza EXIF."""
    img = Image.new("RGB", (width, height), color=color)
    draw = ImageDraw.Draw(img)
    draw.rectangle([30, 30, width - 30, height - 30], fill=(210, 175, 135), outline=(25, 45, 30), width=4)
    draw.ellipse([90, 50, width - 90, height - 50], fill=(180, 125, 95))
    buf = io.BytesIO()
    exif = Image.Exif()
    exif[0x010F] = "TestDeviceEXIF"
    img.save(buf, format="JPEG", quality=88, exif=exif)
    return buf.getvalue()


def _register_and_verify_user(
    client,
    *,
    role: str,
    full_name: str,
    email: str,
    dni: str,
    whatsapp: str,
    district_id: int,
    farm_name: str = "Fundo San Isidro",
    ruc: str | None = None,
) -> tuple[str, int]:
    payload = {
        "full_name": full_name,
        "email": email,
        "password": "ClaveSegura2026!",
        "role": role,
        "dni": dni,
        "whatsapp_phone": whatsapp,
        "district_id": district_id,
    }
    if role == "PRODUCER":
        payload.update(
            {
                "farm_name": farm_name,
                "community_name": "Comunidad Campesina de Sicaya",
                "ruc": ruc,
                "bio": "Productor agroecológico de hortalizas y granos del Valle del Mantaro.",
                "experience_years": 9,
                "hectares": 4.5,
                "delivery_modes": ["RECOJO_CHACRA", "ENTREGA_MERCADO"],
                "payment_methods": ["EFECTIVO", "YAPE", "PLIN"],
            }
        )

    reg_res = client.post("/api/v1/auth/register", json=payload)
    assert reg_res.status_code == 201, reg_res.text
    reg_data = reg_res.json()
    assert reg_data["user"]["verification_status"] == "PENDING"
    token = reg_data["access_token"]
    user_id = reg_data["user"]["id"]

    dni_bytes = _make_textured_jpeg(360, 240, (60, 110, 80))
    selfie_bytes = _make_textured_jpeg(320, 320, (90, 120, 110))
    ver_res = client.post(
        "/api/v1/auth/verify-identity",
        headers={"Authorization": f"Bearer {token}"},
        files={
            "dni_photo": ("dni.jpg", dni_bytes, "image/jpeg"),
            "selfie_photo": ("selfie.jpg", selfie_bytes, "image/jpeg"),
        },
        data={
            "liveness_challenge": "Gira suavemente el rostro",
            "liveness_passed": "true",
            "face_score": "0.86",
            "capture_mode": "LIVE_WEBCAM_BETA",
            "consent_accepted": "true",
            "client_metadata": '{"faceDetectorSupported":false}',
        },
    )
    assert ver_res.status_code == 200, ver_res.text
    ver_data = ver_res.json()
    assert ver_data["verification_status"] == "VERIFIED_BETA"
    return token, user_id


def _create_admin_and_login(client, monkeypatch) -> str:
    monkeypatch.setenv("ADMIN_EMAIL", "moderador@agromantaro.pe")
    monkeypatch.setenv("ADMIN_PASSWORD", "AdminClaveFuerte2026!")
    monkeypatch.setenv("ADMIN_DNI", "00000001")
    monkeypatch.setenv("ADMIN_WHATSAPP", "+51999000111")
    get_settings.cache_clear()

    db = client._testing_session_local()
    try:
        seed_reference_data(db)
    finally:
        db.close()

    login_res = client.post(
        "/api/v1/auth/login",
        json={"identifier": "moderador@agromantaro.pe", "password": "AdminClaveFuerte2026!"},
    )
    assert login_res.status_code == 200, login_res.text
    assert login_res.json()["user"]["role"] == "ADMIN"
    return login_res.json()["access_token"]


def test_clean_startup_zero_demo_users_and_harvests(client):
    districts = client.get("/api/v1/meta/districts").json()
    categories = client.get("/api/v1/categories").json()
    harvests = client.get("/api/v1/harvests").json()
    producers = client.get("/api/v1/producers").json()

    assert len(districts) == 14
    district_names = {d["name"] for d in districts}
    assert "Viques" in district_names
    assert not ({"Huancayo", "El Tambo", "Chilca"} & district_names)
    assert len(categories) == 4
    assert all(c["is_official"] is True for c in categories)
    assert harvests == []
    assert producers == []


def test_registration_validation_and_kyc_privacy(client, monkeypatch):
    districts = client.get("/api/v1/meta/districts").json()
    dist_id = districts[0]["id"]

    # DNI inválido (no 8 dígitos)
    bad_dni = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Juan Quispe",
            "email": "juan@example.com",
            "password": "ClaveSegura2026!",
            "role": "CONSUMER",
            "dni": "123",
            "whatsapp_phone": "+51987654321",
            "district_id": dist_id,
        },
    )
    assert bad_dni.status_code in (400, 422)

    bad_dni_alpha = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Juan Quispe",
            "email": "juan@example.com",
            "password": "ClaveSegura2026!",
            "role": "CONSUMER",
            "dni": "1234abcd",
            "whatsapp_phone": "+51987654321",
            "district_id": dist_id,
        },
    )
    assert bad_dni_alpha.status_code == 400

    # WhatsApp peruano inválido
    bad_phone = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Juan Quispe",
            "email": "juan@example.com",
            "password": "ClaveSegura2026!",
            "role": "CONSUMER",
            "dni": "70112233",
            "whatsapp_phone": "+51123456789",
            "district_id": dist_id,
        },
    )
    assert bad_phone.status_code == 400

    # RUC inválido en productor
    bad_ruc = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "María Huamán",
            "email": "maria@example.com",
            "password": "ClaveSegura2026!",
            "role": "PRODUCER",
            "dni": "70112234",
            "whatsapp_phone": "987654322",
            "district_id": dist_id,
            "ruc": "99999999999",
        },
    )
    assert bad_ruc.status_code == 400

    # Registro y verificación exitosa de productor
    prod_token, prod_id = _register_and_verify_user(
        client,
        role="PRODUCER",
        full_name="María Huamán",
        email="maria@example.com",
        dni="70112234",
        whatsapp="987654322",
        district_id=dist_id,
        ruc="10701122345",
    )

    # DNI duplicado rechazado
    dup_dni = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Clon DNI",
            "email": "clon@example.com",
            "password": "ClaveSegura2026!",
            "role": "CONSUMER",
            "dni": "70112234",
            "whatsapp_phone": "987654999",
            "district_id": dist_id,
        },
    )
    assert dup_dni.status_code == 409

    # Archivo KYC privado no se expone en /api/v1/media/ ni a usuarios no-admin
    admin_token = _create_admin_and_login(client, monkeypatch)
    users_admin = client.get(
        "/api/v1/moderation/users",
        headers={"Authorization": f"Bearer {admin_token}"},
    ).json()
    maria_admin = next(u for u in users_admin if u["id"] == prod_id)
    dni_file = maria_admin["dni_photo_filename"]
    assert dni_file

    # Público recibe 404 al intentar leer archivo privado vía /media
    assert client.get(f"/api/v1/media/{dni_file}").status_code == 404
    # Productor normal recibe 403 al intentar acceder a /moderation/kyc-file
    assert (
        client.get(
            f"/api/v1/moderation/kyc-file/{dni_file}",
            headers={"Authorization": f"Bearer {prod_token}"},
        ).status_code
        == 403
    )
    # Admin sí puede auditarlo (200) y el JPEG guardado no tiene bloques EXIF
    kyc_resp = client.get(
        f"/api/v1/moderation/kyc-file/{dni_file}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert kyc_resp.status_code == 200
    saved_img = Image.open(io.BytesIO(kyc_resp.content))
    assert len(saved_img.getexif()) == 0


def test_categories_harvests_antifraud_whatsapp_and_reviews(client, monkeypatch):
    districts = client.get("/api/v1/meta/districts").json()
    sicaya = next(d for d in districts if d["name"] == "Sicaya")

    prod_token, prod_id = _register_and_verify_user(
        client,
        role="PRODUCER",
        full_name="Carlos Mendoza",
        email="carlos@example.com",
        dni="71223344",
        whatsapp="964111222",
        district_id=sicaya["id"],
        farm_name="Chacra El Mantaro Vivo",
    )

    # Productor crea nueva categoría personalizada y se deduplica por slug
    cat_res = client.post(
        "/api/v1/categories",
        headers={"Authorization": f"Bearer {prod_token}"},
        json={"name": "Flores y Ornamentales", "description": "Claveles y rosas del valle", "icon_name": "leaf"},
    )
    assert cat_res.status_code == 201
    custom_cat = cat_res.json()
    assert custom_cat["is_official"] is False

    dup_cat = client.post(
        "/api/v1/categories",
        headers={"Authorization": f"Bearer {prod_token}"},
        json={"name": "FLORES Y ORNAMENTALES", "description": "Duplicado"},
    )
    assert dup_cat.status_code == 409

    # Sube foto real de cosecha y actualiza fotos de chacra
    up_res = client.post(
        "/api/v1/media/upload",
        headers={"Authorization": f"Bearer {prod_token}"},
        files={"file": ("cosecha.jpg", _make_textured_jpeg(400, 300, (120, 160, 70)), "image/jpeg")},
    )
    assert up_res.status_code == 201 or up_res.status_code == 200
    photo_url = up_res.json()["url"]

    prof_upd = client.patch(
        "/api/v1/producers/me/profile",
        headers={"Authorization": f"Bearer {prod_token}"},
        json={"farm_photos": [photo_url], "hectares": 6.2},
    )
    assert prof_upd.status_code == 200
    assert prof_upd.json()["producer_profile"]["farm_photos"] == [photo_url]

    # Publica cosecha variada (Quinua / Flores)
    categories = client.get("/api/v1/categories").json()
    granos = next(c for c in categories if "Granos" in c["name"])
    harvest_res = client.post(
        "/api/v1/harvests",
        headers={"Authorization": f"Bearer {prod_token}"},
        json={
            "category_id": granos["id"],
            "district_id": sicaya["id"],
            "title": "Quinua Blanca Orgánica Cosecha Fresca",
            "variety": "Blanca Junín",
            "description": "Quinua limpia y seleccionada directa de parcela en Sicaya.",
            "unit_type": "saco_50kg",
            "unit_weight_kg": 50,
            "price_per_unit": 320.0,
            "available_quantity": 20,
            "min_order_quantity": 1,
            "harvest_date": (date.today() + timedelta(days=1)).isoformat(),
            "quality_grade": "Orgánica",
            "delivery_modes": ["RECOJO_CHACRA", "ENVIO_COORDINADO"],
            "payment_methods": ["YAPE", "PLIN", "EFECTIVO"],
            "is_negotiable": True,
            "image_urls": [photo_url],
        },
    )
    assert harvest_res.status_code == 201, harvest_res.text
    harvest_id = harvest_res.json()["id"]

    # Visitante anónimo ve el catálogo pero WhatsApp está BLOQUEADO
    anon_catalog = client.get("/api/v1/harvests").json()
    assert len(anon_catalog) == 1
    assert anon_catalog[0]["contact_locked"] is True
    assert anon_catalog[0]["whatsapp_phone"] is None

    anon_profile = client.get(f"/api/v1/producers/{prod_id}").json()
    assert anon_profile["contact_locked"] is True
    assert anon_profile["whatsapp_phone"] is None

    # Consumidor aún PENDING no puede abrir WhatsApp ni crear intención
    pending_res = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Lucía Quispe",
            "email": "lucia@example.com",
            "password": "ClaveSegura2026!",
            "role": "CONSUMER",
            "dni": "72334455",
            "whatsapp_phone": "954333444",
            "district_id": sicaya["id"],
        },
    )
    assert pending_res.status_code == 201
    pending_token = pending_res.json()["access_token"]
    blocked_inq = client.post(
        "/api/v1/inquiries",
        headers={"Authorization": f"Bearer {pending_token}"},
        json={"harvest_id": harvest_id, "requested_quantity": 2},
    )
    assert blocked_inq.status_code == 403

    # Verificamos otro consumidor y verificamos flujo WhatsApp + stock + reseña
    buyer_token, _buyer_id = _register_and_verify_user(
        client,
        role="CONSUMER",
        full_name="Rosa Paredes",
        email="rosa@example.com",
        dni="73445566",
        whatsapp="954888999",
        district_id=sicaya["id"],
    )

    verified_catalog = client.get(
        "/api/v1/harvests",
        headers={"Authorization": f"Bearer {buyer_token}"},
    ).json()
    assert verified_catalog[0]["contact_locked"] is False
    assert verified_catalog[0]["whatsapp_phone"] == "+51964111222"

    inq_res = client.post(
        "/api/v1/inquiries",
        headers={"Authorization": f"Bearer {buyer_token}"},
        json={
            "harvest_id": harvest_id,
            "requested_quantity": 3,
            "offered_unit_price": 310.0,
            "preferred_delivery": "RECOJO_CHACRA",
            "preferred_payment": "YAPE",
            "message": "Puedo recoger el sábado temprano.",
            "channel": "WHATSAPP",
        },
    )
    assert inq_res.status_code == 201, inq_res.text
    inq_data = inq_res.json()
    assert inq_data["whatsapp_url"].startswith("https://wa.me/51964111222?text=")
    assert inq_data["tel_url"] == "tel:+51964111222"
    assert inq_data["estimated_total_pen"] == 960.0

    # Productor completa el trato descontando stock (20 - 3 = 17)
    comp_res = client.patch(
        f"/api/v1/inquiries/{inq_data['id']}/status",
        headers={"Authorization": f"Bearer {prod_token}"},
        json={"status": "COMPLETED", "deduct_stock": True},
    )
    assert comp_res.status_code == 200
    assert comp_res.json()["status"] == "COMPLETED"

    updated_harvest = client.get(f"/api/v1/harvests/{harvest_id}").json()
    assert updated_harvest["available_quantity"] == 17.0

    # Comprador deja reseña 5 estrellas y no puede duplicarla
    rev_res = client.post(
        "/api/v1/reviews",
        headers={"Authorization": f"Bearer {buyer_token}"},
        json={
            "inquiry_id": inq_data["id"],
            "rating": 5,
            "comment": "Excelente calidad y puntualidad en la entrega.",
        },
    )
    assert rev_res.status_code == 201

    dup_rev = client.post(
        "/api/v1/reviews",
        headers={"Authorization": f"Bearer {buyer_token}"},
        json={"inquiry_id": inq_data["id"], "rating": 4, "comment": "Otro intento"},
    )
    assert dup_rev.status_code == 409

    prod_detail = client.get(
        f"/api/v1/producers/{prod_id}",
        headers={"Authorization": f"Bearer {buyer_token}"},
    ).json()
    assert prod_detail["rating_avg"] == 5.0
    assert prod_detail["rating_count"] == 1
    assert prod_detail["completed_deals_count"] == 1

    # Admin puede gestionar categorías personalizadas
    admin_token = _create_admin_and_login(client, monkeypatch)
    promote = client.patch(
        f"/api/v1/categories/{custom_cat['id']}",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"is_official": True},
    )
    assert promote.status_code == 200
    assert promote.json()["is_official"] is True


def test_fraud_reports_auto_suspension_and_admin_moderation(client, monkeypatch):
    districts = client.get("/api/v1/meta/districts").json()
    huancayo = districts[0]
    categories = client.get("/api/v1/categories").json()

    prod_token, prod_id = _register_and_verify_user(
        client,
        role="PRODUCER",
        full_name="Vendedor Sospechoso",
        email="sospechoso@example.com",
        dni="74556677",
        whatsapp="964222333",
        district_id=huancayo["id"],
    )

    h_res = client.post(
        "/api/v1/harvests",
        headers={"Authorization": f"Bearer {prod_token}"},
        json={
            "category_id": categories[1]["id"],
            "district_id": huancayo["id"],
            "title": "Zanahoria Jumbo",
            "variety": "Chantenay",
            "unit_type": "kg",
            "price_per_unit": 2.2,
            "available_quantity": 300,
            "min_order_quantity": 10,
            "harvest_date": date.today().isoformat(),
        },
    )
    assert h_res.status_code == 201
    harvest_id = h_res.json()["id"]

    # 3 compradores verificados reportan al productor -> auto-suspensión al 3er reporte
    for idx in range(3):
        rep_token, _ = _register_and_verify_user(
            client,
            role="CONSUMER",
            full_name=f"Comprador Denunciante {idx}",
            email=f"denunciante{idx}@example.com",
            dni=f"7500000{idx}",
            whatsapp=f"95510000{idx}",
            district_id=huancayo["id"],
        )
        rep = client.post(
            "/api/v1/reports",
            headers={"Authorization": f"Bearer {rep_token}"},
            json={
                "reported_user_id": prod_id,
                "harvest_id": harvest_id,
                "reason": "ESTAFADOR_PAGO",
                "details": f"Solicitó adelanto por Yape y dejó de responder ({idx}).",
            },
        )
        assert rep.status_code == 201

    # Sus cosechas desaparecen automáticamente del catálogo público
    assert client.get("/api/v1/harvests").json() == []
    # Ya no puede publicar nuevas cosechas mientras esté SUSPENDIDO
    blocked_post = client.post(
        "/api/v1/harvests",
        headers={"Authorization": f"Bearer {prod_token}"},
        json={
            "category_id": categories[1]["id"],
            "district_id": huancayo["id"],
            "title": "Intento bloqueado",
            "unit_type": "kg",
            "price_per_unit": 3.0,
            "available_quantity": 50,
            "min_order_quantity": 5,
            "harvest_date": date.today().isoformat(),
        },
    )
    assert blocked_post.status_code == 403

    # Admin inspecciona dashboard y resuelve denuncia reactivando o baneando
    admin_token = _create_admin_and_login(client, monkeypatch)
    dash = client.get(
        "/api/v1/moderation/dashboard",
        headers={"Authorization": f"Bearer {admin_token}"},
    ).json()
    assert dash["suspended_users"] == 1
    assert dash["open_reports"] == 3

    reports = client.get(
        "/api/v1/moderation/reports?status=OPEN",
        headers={"Authorization": f"Bearer {admin_token}"},
    ).json()
    assert len(reports) == 3

    # Admin decide BAN_USER en el primer reporte
    ban_res = client.patch(
        f"/api/v1/moderation/reports/{reports[0]['id']}",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"action": "BAN_USER", "admin_notes": "Evidencia confirmada de fraude por Yape."},
    )
    assert ban_res.status_code == 200
    assert ban_res.json()["reported_user_status"] == "BANNED"

    # El usuario baneado ya no puede iniciar sesión
    login_banned = client.post(
        "/api/v1/auth/login",
        json={"identifier": "sospechoso@example.com", "password": "ClaveSegura2026!"},
    )
    assert login_banned.status_code == 403


def test_admin_reset_user_password_and_remember_me(client, monkeypatch):
    districts = client.get("/api/v1/meta/districts").json()
    dist_id = districts[0]["id"]

    user_token, user_id = _register_and_verify_user(
        client,
        role="CONSUMER",
        full_name="Usuario Clave",
        email="usuario.clave@example.com",
        dni="76112233",
        whatsapp="964555666",
        district_id=dist_id,
    )

    # Usuario normal no puede cambiar contraseña de nadie vía moderación
    forbidden = client.patch(
        f"/api/v1/moderation/users/{user_id}/password",
        headers={"Authorization": f"Bearer {user_token}"},
        json={"new_password": "NuevaClave2026!"},
    )
    assert forbidden.status_code == 403

    # Admin cambia la contraseña del usuario
    admin_token = _create_admin_and_login(client, monkeypatch)
    reset_res = client.patch(
        f"/api/v1/moderation/users/{user_id}/password",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"new_password": "NuevaClaveSegura2026!"},
    )
    assert reset_res.status_code == 200

    # La contraseña anterior falla y la nueva funciona con remember_me=True (30 días) y False (8 horas)
    old_login = client.post(
        "/api/v1/auth/login",
        json={"identifier": "usuario.clave@example.com", "password": "ClaveSegura2026!"},
    )
    assert old_login.status_code == 401

    remember_login = client.post(
        "/api/v1/auth/login",
        json={
            "identifier": "usuario.clave@example.com",
            "password": "NuevaClaveSegura2026!",
            "remember_me": True,
        },
    )
    assert remember_login.status_code == 200
    assert remember_login.json()["expires_in"] == 43200 * 60

    session_login = client.post(
        "/api/v1/auth/login",
        json={
            "identifier": "usuario.clave@example.com",
            "password": "NuevaClaveSegura2026!",
            "remember_me": False,
        },
    )
    assert session_login.status_code == 200
    assert session_login.json()["expires_in"] == 480 * 60
