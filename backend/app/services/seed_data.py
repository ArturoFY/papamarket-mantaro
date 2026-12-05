"""
Semilla técnica especializada en PAPA del Valle del Mantaro (Junín, Perú) para PapaMarket.

NOTA DE INTEGRIDAD ACADÉMICA (CG02N2 — III Hackathon UPLA 2026):
- Distritos, altitudes, mercados mayoristas y corredores viales corresponden a la geografía real del Valle del Mantaro.
- Las cuentas demo, lotes iniciales y serie histórica mensual de variedades de papa son datos técnicos de demostración
  para validar el prototipo funcional (OE01–OE05). No sustituyen entrevistas reales ni estadísticas oficiales de SIEA-MIDAGRI.
"""

from datetime import timedelta
from decimal import Decimal
import math

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.core.time_utils import now_lima
from app.models.entities import (
    CropCategory,
    District,
    HistoricalDemand,
    InventoryLot,
    InventoryMovement,
    Market,
    Order,
    OrderItem,
    Product,
    RouteDistance,
    User,
)
from app.services.audit_service import record_audit_event


def seed_database_if_empty(db: Session) -> None:
    """Carga datos geográficos del Valle del Mantaro y catálogo especializado de papa si la BD está vacía."""
    existing = db.scalar(select(District.id).limit(1))
    if existing is not None:
        return

    # 1. Distritos paperos del Valle del Mantaro + plazas destino
    districts_data = [
        ("Huancayo", "Huancayo", "Junín", 3259, True, Decimal("-12.065130"), Decimal("-75.204860")),
        ("Chupaca", "Chupaca", "Junín", 3263, True, Decimal("-12.061670"), Decimal("-75.287780")),
        ("Concepción", "Concepción", "Junín", 3283, True, Decimal("-11.918330"), Decimal("-75.312780")),
        ("Jauja", "Jauja", "Junín", 3373, True, Decimal("-11.775830"), Decimal("-75.496670")),
        ("Sicaya", "Huancayo", "Junín", 3282, True, Decimal("-12.011940"), Decimal("-75.276110")),
        ("Sapallanga", "Huancayo", "Junín", 3285, True, Decimal("-12.142220"), Decimal("-75.158610")),
        ("Matahuasi", "Concepción", "Junín", 3262, True, Decimal("-11.889170"), Decimal("-75.344720")),
        ("Ahuac", "Chupaca", "Junín", 3315, True, Decimal("-12.083610"), Decimal("-75.324720")),
        ("Tarma", "Tarma", "Junín", 3053, False, Decimal("-11.418890"), Decimal("-75.689720")),
        ("Santa Anita", "Lima", "Lima", 195, False, Decimal("-12.043610"), Decimal("-76.970830")),
    ]
    districts: dict[str, District] = {}
    for name, prov, dept, alt, prod_zone, lat, lng in districts_data:
        d = District(
            name=name,
            province=prov,
            department=dept,
            altitude_masl=alt,
            is_producing_zone=prod_zone,
            latitude=lat,
            longitude=lng,
        )
        db.add(d)
        districts[name] = d
    db.flush()

    # 2. Mercados mayoristas y centros de acopio de papa
    markets_data = [
        (
            "Mercado Mayorista de Huancayo (Ex-Maltería)",
            "MAYORISTA",
            "Huancayo",
            Decimal("2.00"),
            Decimal("0.0400"),
            "Principal centro de comercialización mayorista de papa blanca, color y nativa del Valle del Mantaro.",
        ),
        (
            "Mercado Modelo de Chupaca",
            "LOCAL",
            "Chupaca",
            Decimal("1.50"),
            Decimal("0.0300"),
            "Plaza ferial y acopio de papa de la margen derecha (Chupaca y Ahuac).",
        ),
        (
            "Centro de Acopio Papero de Concepción",
            "ACOPIO",
            "Concepción",
            Decimal("1.20"),
            Decimal("0.0250"),
            "Centro de selección por calibre, lavado y ensacado de papa Canchan y amarilla.",
        ),
        (
            "Mercado Mayorista de Jauja",
            "LOCAL",
            "Jauja",
            Decimal("1.50"),
            Decimal("0.0300"),
            "Abastecimiento provincial y salida de papa nativa hacia Tarma y Selva Central.",
        ),
        (
            "Mercado Mayorista de Tarma",
            "REGIONAL",
            "Tarma",
            Decimal("2.20"),
            Decimal("0.0450"),
            "Corredor comercial regional hacia Chanchamayo y Satipo.",
        ),
        (
            "Gran Mercado Mayorista de Lima (Santa Anita)",
            "MAYORISTA",
            "Santa Anita",
            Decimal("3.50"),
            Decimal("0.0600"),
            "Principal mercado mayorista nacional de papa vía Carretera Central (cruce Ticlio).",
        ),
    ]
    markets: dict[str, Market] = {}
    for name, mtype, dist_name, comm, unload, notes in markets_data:
        m = Market(
            name=name,
            market_type=mtype,
            district_id=districts[dist_name].id,
            commission_pct=comm,
            unloading_fee_per_kg=unload,
            notes=notes,
        )
        db.add(m)
        markets[name] = m
    db.flush()

    # 3. Matriz de rutas viales (km, horas, peaje PEN ida, factor dificultad vial andina)
    m_hyo = markets["Mercado Mayorista de Huancayo (Ex-Maltería)"].id
    m_chu = markets["Mercado Modelo de Chupaca"].id
    m_con = markets["Centro de Acopio Papero de Concepción"].id
    m_jau = markets["Mercado Mayorista de Jauja"].id
    m_tar = markets["Mercado Mayorista de Tarma"].id
    m_lim = markets["Gran Mercado Mayorista de Lima (Santa Anita)"].id

    routes_matrix: dict[str, list[tuple[int, float, float, float, float]]] = {
        "Huancayo": [
            (m_hyo, 5.5, 0.25, 0.00, 1.00),
            (m_chu, 11.0, 0.35, 0.00, 1.02),
            (m_con, 22.0, 0.50, 0.00, 1.03),
            (m_jau, 46.0, 1.00, 0.00, 1.05),
            (m_tar, 108.0, 2.40, 11.40, 1.15),
            (m_lim, 305.0, 7.50, 34.20, 1.25),
        ],
        "Chupaca": [
            (m_hyo, 11.5, 0.35, 0.00, 1.02),
            (m_chu, 3.0, 0.15, 0.00, 1.00),
            (m_con, 24.0, 0.55, 0.00, 1.04),
            (m_jau, 45.0, 1.00, 0.00, 1.05),
            (m_tar, 106.0, 2.35, 11.40, 1.15),
            (m_lim, 302.0, 7.40, 34.20, 1.25),
        ],
        "Concepción": [
            (m_hyo, 22.5, 0.50, 0.00, 1.03),
            (m_chu, 24.0, 0.55, 0.00, 1.04),
            (m_con, 3.5, 0.15, 0.00, 1.00),
            (m_jau, 24.0, 0.55, 0.00, 1.03),
            (m_tar, 86.0, 1.95, 11.40, 1.14),
            (m_lim, 283.0, 7.00, 34.20, 1.24),
        ],
        "Jauja": [
            (m_hyo, 46.0, 1.00, 0.00, 1.04),
            (m_chu, 45.0, 1.00, 0.00, 1.05),
            (m_con, 24.0, 0.55, 0.00, 1.03),
            (m_jau, 3.0, 0.15, 0.00, 1.00),
            (m_tar, 62.0, 1.45, 11.40, 1.12),
            (m_lim, 260.0, 6.40, 34.20, 1.23),
        ],
        "Sicaya": [
            (m_hyo, 12.0, 0.35, 0.00, 1.02),
            (m_chu, 9.0, 0.28, 0.00, 1.02),
            (m_con, 16.0, 0.40, 0.00, 1.03),
            (m_jau, 38.0, 0.85, 0.00, 1.04),
            (m_tar, 98.0, 2.20, 11.40, 1.15),
            (m_lim, 294.0, 7.20, 34.20, 1.25),
        ],
        "Sapallanga": [
            (m_hyo, 10.5, 0.35, 0.00, 1.03),
            (m_chu, 19.0, 0.50, 0.00, 1.04),
            (m_con, 31.0, 0.70, 0.00, 1.05),
            (m_jau, 55.0, 1.20, 0.00, 1.06),
            (m_tar, 118.0, 2.60, 11.40, 1.16),
            (m_lim, 315.0, 7.80, 34.20, 1.26),
        ],
        "Matahuasi": [
            (m_hyo, 27.0, 0.60, 0.00, 1.03),
            (m_chu, 28.0, 0.65, 0.00, 1.04),
            (m_con, 6.0, 0.20, 0.00, 1.01),
            (m_jau, 19.0, 0.45, 0.00, 1.03),
            (m_tar, 80.0, 1.80, 11.40, 1.13),
            (m_lim, 278.0, 6.85, 34.20, 1.24),
        ],
        "Ahuac": [
            (m_hyo, 18.0, 0.48, 0.00, 1.06),
            (m_chu, 8.5, 0.28, 0.00, 1.05),
            (m_con, 29.0, 0.68, 0.00, 1.06),
            (m_jau, 51.0, 1.15, 0.00, 1.07),
            (m_tar, 112.0, 2.50, 11.40, 1.16),
            (m_lim, 309.0, 7.60, 34.20, 1.26),
        ],
    }

    for dist_name, rows in routes_matrix.items():
        orig_id = districts[dist_name].id
        for market_id, km, hrs, toll, diff in rows:
            db.add(
                RouteDistance(
                    origin_district_id=orig_id,
                    destination_market_id=market_id,
                    distance_km=Decimal(str(km)),
                    estimated_hours=Decimal(str(hrs)),
                    toll_cost_pen=Decimal(str(toll)),
                    road_difficulty_factor=Decimal(str(diff)),
                )
            )

    # 4. Categorías especializadas de papa del Valle del Mantaro
    categories_data = [
        ("papa-blanca", "Papa Blanca Comercial", Decimal("2.80"), 45),
        ("papa-color", "Papa de Color / Rosada", Decimal("3.00"), 35),
        ("papa-amarilla", "Papa Amarilla", Decimal("4.20"), 20),
        ("papa-nativa", "Papa Nativa Andina", Decimal("3.50"), 30),
    ]
    categories: dict[str, CropCategory] = {}
    for slug, name, merma, days in categories_data:
        c = CropCategory(slug=slug, name=name, default_merma_pct=merma, storage_days_typical=days)
        db.add(c)
        categories[slug] = c
    db.flush()

    # 5. Usuarios demo (cuentas de prueba QA / evaluación Hackathon UPLA Track 2)
    now = now_lima()
    prod_1 = User(
        full_name="Mateo Quispe Huamán (Demo Productor Papero)",
        email="productor@papamarket.pe",
        password_hash=hash_password("Mantaro2026!"),
        role="PRODUCTOR",
        phone="+51 964 210 340",
        organization_name="Asociación de Productores de Papa — Sapallanga y Concepción",
        district_id=districts["Sapallanga"].id,
        privacy_consent_accepted=True,
        privacy_consent_at=now,
    )
    prod_2 = User(
        full_name="Rosaura Cerrón Taipe (Demo Productora Papera)",
        email="productora.chupaca@papamarket.pe",
        password_hash=hash_password("Mantaro2026!"),
        role="PRODUCTOR",
        phone="+51 964 512 890",
        organization_name="Cooperativa Papera Margen Derecha — Chupaca y Jauja",
        district_id=districts["Chupaca"].id,
        privacy_consent_accepted=True,
        privacy_consent_at=now,
    )
    buyer_1 = User(
        full_name="Carlos Mendoza Paredes (Demo Comprador Mayorista)",
        email="comprador@papamarket.pe",
        password_hash=hash_password("Mantaro2026!"),
        role="COMPRADOR",
        phone="+51 954 880 120",
        organization_name="Comercializadora Papera Andina Mayorista SAC",
        district_id=districts["Huancayo"].id,
        privacy_consent_accepted=True,
        privacy_consent_at=now,
    )
    admin_1 = User(
        full_name="Administración PapaMarket Mantaro",
        email="admin@papamarket.pe",
        password_hash=hash_password("AdminMantaro2026!"),
        role="ADMIN",
        phone="+51 964 000 100",
        organization_name="Equipo PapaMarket — III Hackathon UPLA Track 2",
        district_id=districts["Huancayo"].id,
        privacy_consent_accepted=True,
        privacy_consent_at=now,
    )
    db.add_all([prod_1, prod_2, buyer_1, admin_1])
    db.flush()

    # 6. Catálogo especializado 100% en variedades de PAPA del Valle del Mantaro
    # (Cada producto incluye punto de reposición PR para alertas automáticas CG05N2 / CE01N2)
    today = now.date()
    products_spec = [
        (
            prod_1,
            "papa-blanca",
            "Sapallanga",
            "Papa Blanca Yungay",
            "Yungay Seleccionada",
            "PRIMERA",
            Decimal("1.75"),
            Decimal("0.92"),
            Decimal("100.00"),
            Decimal("1200.00"),  # reorder_point_kg
            "Papa blanca Yungay de piel clara y pulpa firme, alta tolerancia al transporte interregional hacia Huancayo y Lima. Ensacada en mallas de 50 kg.",
            "/images/papa-yungay.jpg",
            Decimal("5500.00"),
            "Almacén Comunal Sapallanga — Nave A",
            45,
        ),
        (
            prod_1,
            "papa-color",
            "Concepción",
            "Papa Rosada Canchan",
            "Canchan INIA",
            "EXTRA",
            Decimal("2.15"),
            Decimal("1.10"),
            Decimal("100.00"),
            Decimal("900.00"),
            "Papa Canchan de piel rosada uniforme, muy demandada por pollerías y mercados mayoristas por su rendimiento en fritura. Presentación en sacos de 50 kg.",
            "/images/papa-canchan.jpg",
            Decimal("4200.00"),
            "Centro de Acopio Concepción — Módulo 1",
            35,
        ),
        (
            prod_1,
            "papa-amarilla",
            "Matahuasi",
            "Papa Amarilla Tumbay",
            "Amarilla Tumbay",
            "EXTRA",
            Decimal("3.45"),
            Decimal("1.85"),
            Decimal("50.00"),
            Decimal("600.00"),
            "Papa amarilla harinosa de intenso color dorado, ideal para gastronomía peruana y supermercados. Cosecha fresca clasificada en jabas y sacos de 50 kg.",
            "/images/papa-amarilla.jpg",
            Decimal("2400.00"),
            "Acopio Ventilado Matahuasi — Zona Seca",
            20,
        ),
        (
            prod_2,
            "papa-nativa",
            "Ahuac",
            "Papa Nativa Huayro Rojo",
            "Huayro Andino",
            "ORGANICA",
            Decimal("2.85"),
            Decimal("1.48"),
            Decimal("50.00"),
            Decimal("700.00"),
            "Papa nativa de zonas altas de Ahuac (>3,315 m s. n. m.), cultivo tradicional con baja merma y excelente textura harinosa. Sacos de 50 kg.",
            "/images/papa-nativa.jpg",
            Decimal("3100.00"),
            "Almacén Rural Ahuac — Sector Alto",
            30,
        ),
        (
            prod_2,
            "papa-nativa",
            "Jauja",
            "Papa Nativa Peruanita",
            "Peruanita Bicolor",
            "ORGANICA",
            Decimal("3.60"),
            Decimal("1.95"),
            Decimal("50.00"),
            Decimal("450.00"),  # Stock inicial 350 kg -> dispara alerta real de REPONER (350 <= 450)
            "Papa nativa bicolor roja y amarilla de Jauja, cáscara fina apta para consumo con piel en restaurantes y ferias orgánicas. Sacos ventilados de 50 kg.",
            "/images/papa-peruanita.jpg",
            Decimal("350.00"),
            "Centro de Selección Cooperativa Jauja",
            25,
        ),
        (
            prod_2,
            "papa-blanca",
            "Chupaca",
            "Papa Blanca Perricholi",
            "Perricholi Comercial",
            "PRIMERA",
            Decimal("1.65"),
            Decimal("0.88"),
            Decimal("150.00"),
            Decimal("1000.00"),
            "Papa blanca Perricholi de gran calibre y alto rendimiento por hectárea en Chupaca. Ideal para abastecimiento mayorista de alto volumen en sacos de 50 kg.",
            "/images/papa-perricholi.jpg",
            Decimal("6000.00"),
            "Lavadero y Acopio Chupaca — Módulo 2",
            40,
        ),
    ]

    created_products: list[Product] = []
    created_lots: list[InventoryLot] = []

    for idx, (
        producer,
        cat_slug,
        dist_name,
        name,
        variety,
        grade,
        price,
        prod_cost,
        min_kg,
        reorder_kg,
        desc,
        img,
        lot_kg,
        storage,
        shelf_days,
    ) in enumerate(products_spec, start=1):
        p = Product(
            producer_id=producer.id,
            category_id=categories[cat_slug].id,
            district_id=districts[dist_name].id,
            name=name,
            variety=variety,
            quality_grade=grade,
            price_per_kg_pen=price,
            production_cost_per_kg_pen=prod_cost,
            min_order_kg=min_kg,
            sack_weight_kg=Decimal("50.00"),
            reorder_point_kg=reorder_kg,
            description=desc,
            image_url=img,
            is_active=True,
        )
        db.add(p)
        db.flush()
        created_products.append(p)

        harvest_dt = today - timedelta(days=idx % 3 + 1)
        lot = InventoryLot(
            product_id=p.id,
            lot_code=f"PAPA-{dist_name[:3].upper()}-{today.year}-00{idx}",
            harvest_date=harvest_dt,
            expiry_date=harvest_dt + timedelta(days=shelf_days),
            initial_kg=lot_kg,
            available_kg=lot_kg,
            reserved_kg=Decimal("0.00"),
            sold_kg=Decimal("0.00"),
            merma_kg=Decimal("0.00"),
            storage_location=storage,
            status="DISPONIBLE",
        )
        db.add(lot)
        db.flush()
        created_lots.append(lot)

        db.add(
            InventoryMovement(
                lot_id=lot.id,
                movement_type="INGRESO",
                quantity_kg=lot_kg,
                reason=f"Ingreso inicial de lote de papa ({int(lot_kg // 50)} sacos de 50 kg) en {storage}",
                performed_by_id=producer.id,
            )
        )

    # Historial demo de mermas poscosecha (selección/daño mecánico)
    created_lots[1].available_kg -= Decimal("75.00")
    created_lots[1].merma_kg += Decimal("75.00")
    db.add(
        InventoryMovement(
            lot_id=created_lots[1].id,
            movement_type="MERMA",
            quantity_kg=Decimal("75.00"),
            reason="Descarte por tubérculo dañado durante clasificación por calibre (demo)",
            performed_by_id=prod_1.id,
        )
    )
    created_lots[5].available_kg -= Decimal("110.00")
    created_lots[5].merma_kg += Decimal("110.00")
    db.add(
        InventoryMovement(
            lot_id=created_lots[5].id,
            movement_type="MERMA",
            quantity_kg=Decimal("110.00"),
            reason="Merma por humedad y descarte de segunda en acopio Chupaca (demo)",
            performed_by_id=prod_2.id,
        )
    )

    # Pedido 1: ENTREGADO (Papa Blanca Yungay — 500 kg = 10 sacos)
    order1 = Order(
        order_code=f"PED-{today.year}-0001",
        buyer_id=buyer_1.id,
        producer_id=prod_1.id,
        destination_market_id=m_hyo,
        delivery_address="Mercado Mayorista de Huancayo (Ex-Maltería) — Puesto B-18",
        status="ENTREGADO",
        transporter_name="Transportes Mantaro Carga EIRL",
        vehicle_plate="W4B-821",
        dispatch_guide_code="GR-MNT-2026-0142",
        subtotal_pen=Decimal("875.00"),
        estimated_logistics_pen=Decimal("162.40"),
        total_pen=Decimal("1037.40"),
        total_kg=Decimal("500.00"),
        notes="10 sacos de 50 kg de Papa Blanca Yungay entregados conforme (demo).",
    )
    db.add(order1)
    db.flush()
    db.add(
        OrderItem(
            order_id=order1.id,
            product_id=created_products[0].id,
            lot_id=created_lots[0].id,
            quantity_kg=Decimal("500.00"),
            unit_price_pen=Decimal("1.75"),
            line_total_pen=Decimal("875.00"),
        )
    )
    created_lots[0].available_kg -= Decimal("500.00")
    created_lots[0].sold_kg += Decimal("500.00")
    db.add(
        InventoryMovement(
            lot_id=created_lots[0].id,
            movement_type="VENTA",
            quantity_kg=Decimal("500.00"),
            reference_order_id=order1.id,
            reason=f"Entrega confirmada del pedido {order1.order_code} (Placa W4B-821)",
            performed_by_id=prod_1.id,
        )
    )

    # Pedido 2: EN_TRANSITO (Papa Blanca Perricholi — 800 kg = 16 sacos)
    order2 = Order(
        order_code=f"PED-{today.year}-0002",
        buyer_id=buyer_1.id,
        producer_id=prod_2.id,
        destination_market_id=m_hyo,
        delivery_address="Mercado Mayorista de Huancayo — Pabellón Tubérculos",
        status="EN_TRANSITO",
        transporter_name="Flota Agrícola Chupaca SRL",
        vehicle_plate="W2K-490",
        dispatch_guide_code="GR-MNT-2026-0189",
        subtotal_pen=Decimal("1320.00"),
        estimated_logistics_pen=Decimal("205.80"),
        total_pen=Decimal("1525.80"),
        total_kg=Decimal("800.00"),
        notes="16 sacos de 50 kg saliendo desde Chupaca hacia Huancayo (demo).",
    )
    db.add(order2)
    db.flush()
    db.add(
        OrderItem(
            order_id=order2.id,
            product_id=created_products[5].id,
            lot_id=created_lots[5].id,
            quantity_kg=Decimal("800.00"),
            unit_price_pen=Decimal("1.65"),
            line_total_pen=Decimal("1320.00"),
        )
    )
    created_lots[5].available_kg -= Decimal("800.00")
    created_lots[5].reserved_kg += Decimal("800.00")
    db.add(
        InventoryMovement(
            lot_id=created_lots[5].id,
            movement_type="RESERVA",
            quantity_kg=Decimal("800.00"),
            reference_order_id=order2.id,
            reason=f"Reserva por despacho en tránsito {order2.order_code} (Placa W2K-490)",
            performed_by_id=buyer_1.id,
        )
    )

    # 7. Series históricas mensuales de referencia (24 meses) para las 6 variedades de PAPA
    crops_series_cfg = [
        ("Papa Blanca Yungay", "papa-blanca", 22500.0, 290.0, 1.75, [0.86, 0.92, 1.16, 1.34, 1.40, 1.24, 1.04, 0.90, 0.84, 0.78, 0.76, 0.80]),
        ("Papa Rosada Canchan", "papa-color", 18400.0, 240.0, 2.15, [0.90, 0.96, 1.14, 1.28, 1.32, 1.20, 1.04, 0.92, 0.86, 0.82, 0.78, 0.78]),
        ("Papa Amarilla Tumbay", "papa-amarilla", 9800.0, 160.0, 3.45, [0.84, 0.88, 1.08, 1.26, 1.36, 1.28, 1.10, 0.94, 0.86, 0.82, 0.78, 0.80]),
        ("Papa Nativa Huayro Rojo", "papa-nativa", 14200.0, 210.0, 2.85, [0.85, 0.90, 1.15, 1.32, 1.38, 1.25, 1.05, 0.92, 0.84, 0.80, 0.76, 0.78]),
        ("Papa Nativa Peruanita", "papa-nativa", 6400.0, 125.0, 3.60, [0.82, 0.86, 1.06, 1.24, 1.35, 1.30, 1.12, 0.96, 0.88, 0.84, 0.78, 0.79]),
        ("Papa Blanca Perricholi", "papa-blanca", 20100.0, 250.0, 1.65, [0.92, 0.96, 1.12, 1.24, 1.28, 1.16, 1.02, 0.94, 0.88, 0.84, 0.82, 0.82]),
    ]

    end_year = today.year
    end_month = today.month - 1
    if end_month == 0:
        end_month = 12
        end_year -= 1

    start_total = (end_year * 12 + (end_month - 1)) - 23
    ref_label = (
        "Dataset técnico de referencia de variedades de papa del Valle del Mantaro para validación del prototipo OE04 "
        "(complementar con registros oficiales SIEA-MIDAGRI y trabajo de campo)."
    )

    for crop_name, cat_slug, base_kg, monthly_growth, base_price, season_factors in crops_series_cfg:
        cat_id = categories[cat_slug].id
        for t in range(24):
            ym = start_total + t
            yr = ym // 12
            mo = (ym % 12) + 1
            noise = 1.0 + 0.022 * math.sin((t + 1) * 1.7 + len(crop_name))
            demand = round((base_kg + monthly_growth * t) * season_factors[mo - 1] * noise, 2)
            price_mod = round(base_price * (1.0 + (1.0 - season_factors[mo - 1]) * 0.35), 2)
            db.add(
                HistoricalDemand(
                    crop_name=crop_name,
                    category_id=cat_id,
                    district_name="Valle del Mantaro",
                    year=yr,
                    month=mo,
                    demand_kg=Decimal(f"{demand:.2f}"),
                    avg_price_pen_kg=Decimal(f"{price_mod:.2f}"),
                    data_source_label=ref_label,
                    is_reference_dataset=True,
                )
            )

    record_audit_event(
        db,
        action="SYSTEM_SEED_INITIALIZED",
        entity_type="SYSTEM",
        user_id=admin_1.id,
        detail={
            "platform": "PapaMarket Mantaro",
            "districts": len(districts),
            "markets": len(markets),
            "potato_varieties": len(created_products),
        },
    )
    db.commit()
