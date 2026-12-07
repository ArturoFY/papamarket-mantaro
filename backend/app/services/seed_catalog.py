"""
Semilla idempotente de productores y cosechas reales por distrito (17 distritos del Valle del Mantaro,
incluyendo Viques). Permite crear cuentas editables por los productores desde su panel Mi Chacra.

Ejecución manual en VPS:
    docker compose exec -T backend python -m app.services.seed_catalog
"""

import json
from datetime import date, timedelta
from decimal import Decimal
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import Base, SessionLocal, engine
from app.core.security import hash_password
from app.core.time_utils import now_lima
from app.models.entities import Category, District, Harvest, HarvestImage, ProducerProfile, User
from app.services.reference_seed import ensure_schema_migrations, seed_reference_data

# (distrito, email, clave, nombre, dni, whatsapp, chacra, comunidad, experiencia, hectareas, productos)
# producto: (titulo, variedad, cat_slug, unidad, precio, stock, min_order, calidad, img_url, caracteristicas)
DISTRICT_PRODUCERS_CATALOG = [
    (
        "Ahuac",
        "productor.ahuac@qhatuagro.pe",
        "QhatuAhuac2026!",
        "Teodoro Quispe Córdova",
        "41200101",
        "+51964100101",
        "Chacra San Juan de Áhuac",
        "Barrio Centro Áhuac",
        12,
        3.2,
        [
            ("Zanahoria Fresca de Áhuac", "Chantenay", "hortalizas-y-verduras", "saco_50kg", 85.0, 40, 2, "Primera", "/images/crops/zanahoria.jpg", ["Recién cosechada", "Lavada en campo", "Selección manual"]),
            ("Cebolla Roja de Áhuac", "Arequipeña", "hortalizas-y-verduras", "saco_50kg", 110.0, 28, 2, "Extra", "/images/crops/cebolla.jpg", ["Bulbo firme", "Secado natural", "Empaque en malla"]),
        ],
    ),
    (
        "Chongos Bajo",
        "productor.chongos@qhatuagro.pe",
        "QhatuChongos2026!",
        "Eusebio Huamán Pariona",
        "41200102",
        "+51964100102",
        "Parcela Los Andes de Chongos",
        "Comunidad Chongos Bajo",
        15,
        4.5,
        [
            ("Maíz Blanco Urubamba PMV 560", "Blanco Urubamba", "granos-y-legumbres", "saco_50kg", 195.0, 35, 1, "Extra", "/images/crops/maiz-blanco-urubamba.jpg", ["Grano grande", "Semilla certificada INIA", "Secado al sol"]),
            ("Arveja Verde de Chongos Bajo", "Usui", "granos-y-legumbres", "kg", 4.5, 450, 20, "Primera", "/images/crops/arveja.jpg", ["Vaina tierna", "Cosecha del día", "Precio por mayor"]),
        ],
    ),
    (
        "Chupaca",
        "productor.chupaca@qhatuagro.pe",
        "QhatuChupaca2026!",
        "Marisol Arroyo Vilchez",
        "41200103",
        "+51964100103",
        "Fundo La Perla de Chupaca",
        "Anexo Yauyo",
        10,
        3.8,
        [
            ("Zanahoria Seleccionada de Chupaca", "Nantesa", "hortalizas-y-verduras", "saco_50kg", 90.0, 55, 2, "Extra", "/images/crops/zanahoria.jpg", ["Calibre uniforme", "Riego tecnificado", "Entrega inmediata"]),
            ("Papa Blanca Yungay de Chupaca", "Yungay", "tuberculos-y-raices", "saco_50kg", 95.0, 60, 3, "Primera", "/images/crops/papa.jpg", ["Piel limpia", "Sin daños mecánicos", "Ideal para cocina"]),
        ],
    ),
    (
        "Concepción",
        "productor.concepcion@qhatuagro.pe",
        "QhatuConcepcion2026!",
        "Rogelio Cárdenas Meza",
        "41200104",
        "+51964100104",
        "Parcela Santa Rosa de Concepción",
        "Sector Alayo",
        14,
        4.0,
        [
            ("Haba Verde Fresca de Concepción", "Gigante", "granos-y-legumbres", "saco_50kg", 105.0, 30, 1, "Primera", "/images/crops/haba.jpg", ["Grano grande", "Cosecha temprana", "Cultivo familiar"]),
            ("Maíz Choclo Dulce", "San Jerónimo", "granos-y-legumbres", "saco_50kg", 115.0, 42, 2, "Extra", "/images/crops/choclo.jpg", ["Mazorca llena", "Tierno", "Selección por tamaño"]),
        ],
    ),
    (
        "Matahuasi",
        "productor.matahuasi@qhatuagro.pe",
        "QhatuMatahuasi2026!",
        "Nelly Aquino Morales",
        "41200105",
        "+51964100105",
        "Huerta Tradicional de Matahuasi",
        "Barrio Maravilca",
        18,
        2.6,
        [
            ("Níspero Fresco de Matahuasi", "Criollo Andino", "frutas", "caja", 48.0, 45, 2, "Orgánica", "/images/crops/nispero-arbol.jpg", ["Fruta dulce madura", "Sin preservantes", "Cosecha artesanal"]),
            ("Maíz Amiláceo Carhuay", "Carhuay", "granos-y-legumbres", "saco_50kg", 180.0, 25, 1, "Primera", "/images/crops/maiz.jpg", ["Grano seco limpio", "Apto para mote/cancha", "Origen Matahuasi"]),
        ],
    ),
    (
        "Mito",
        "productor.mito@qhatuagro.pe",
        "QhatuMito2026!",
        "Saturnino Romero Lazo",
        "41200106",
        "+51964100106",
        "Chacra El Mirador de Mito",
        "Comunidad de Mito",
        16,
        3.5,
        [
            ("Cebada Andina Seleccionada", "Grano Pelado", "granos-y-legumbres", "saco_50kg", 130.0, 32, 1, "Primera", "/images/crops/cebada.jpg", ["Secado natural", "Libre de impurezas", "Cultivo de secano"]),
            ("Papa Rosada Canchan de Mito", "Canchan", "tuberculos-y-raices", "saco_50kg", 102.0, 48, 2, "Extra", "/images/crops/papa.jpg", ["Alta materia seca", "Ideal para fritura", "Selección primera"]),
        ],
    ),
    (
        "Chilca",
        "productor.chilca@qhatuagro.pe",
        "QhatuChilca2026!",
        "Félix Ramos Baldeón",
        "41200107",
        "+51964100107",
        "Parcela Azapampa Verde",
        "Sector Azapampa",
        9,
        2.2,
        [
            ("Maíz Seco de Azapampa", "Amiláceo", "granos-y-legumbres", "saco_50kg", 165.0, 22, 1, "Primera", "/images/crops/maiz.jpg", ["Cosecha local", "Desgranado limpio", "Entrega en Huancayo"]),
            ("Cebada en Grano de Chilca", "Criolla", "granos-y-legumbres", "saco_50kg", 122.0, 26, 1, "Primera", "/images/crops/cebada.jpg", ["Grano parejo", "Empaque en saco 50 kg", "Trato directo"]),
        ],
    ),
    (
        "El Tambo",
        "productor.eltambo@qhatuagro.pe",
        "QhatuTambo2026!",
        "Rosaura Poma Salazar",
        "41200108",
        "+51964100108",
        "Chacra La Esperanza",
        "Anexo Incho",
        11,
        2.8,
        [
            ("Papa Amarilla Tumbay de Incho", "Amarilla Tumbay", "tuberculos-y-raices", "saco_50kg", 135.0, 34, 1, "Extra", "/images/crops/papa.jpg", ["Pulpa arenosa", "Recién escarbada", "Selección manual"]),
            ("Arveja Verde Tierna", "Criolla", "granos-y-legumbres", "kg", 4.8, 300, 15, "Primera", "/images/crops/arveja.jpg", ["Fresca del día", "Dulce", "Recojo o entrega en mercado"]),
        ],
    ),
    (
        "Huancayo",
        "productor.huancayo@qhatuagro.pe",
        "QhatuHuancayo2026!",
        "Humberto Castro Palacios",
        "41200109",
        "+51964100109",
        "Fundo Los Robles del Mantaro",
        "Sector Palián",
        13,
        3.0,
        [
            ("Maíz Choclo Fresco de Huancayo", "Blanco Mantaro", "granos-y-legumbres", "saco_50kg", 118.0, 50, 2, "Extra", "/images/crops/choclo.jpg", ["Choclo tierno", "Corte de madrugada", "Entrega en feria"]),
            ("Cebolla Roja Fresca", "Roja Andina", "hortalizas-y-verduras", "saco_50kg", 108.0, 36, 2, "Primera", "/images/crops/cebolla.jpg", ["Bulbo sano", "Buen aroma", "Precio negociable"]),
        ],
    ),
    (
        "Huayucachi",
        "productor.huayucachi@qhatuagro.pe",
        "QhatuHuayucachi2026!",
        "Dionisio Matos Contreras",
        "41200110",
        "+51964100110",
        "Chacra San Pedro de Huayucachi",
        "Barrio Mantaro",
        17,
        4.1,
        [
            ("Maíz Amiláceo Carhuay Seleccionado", "Carhuay", "granos-y-legumbres", "saco_50kg", 185.0, 40, 1, "Extra", "/images/crops/maiz.jpg", ["Cosecha seca", "Grano harinoso", "Venta por saco"]),
            ("Maíz Choclo de Huayucachi", "San Jerónimo", "granos-y-legumbres", "saco_50kg", 112.0, 38, 2, "Primera", "/images/crops/choclo.jpg", ["Mazorca grande", "Recién cosechado", "Recojo en chacra"]),
        ],
    ),
    (
        "Pilcomayo",
        "productor.pilcomayo@qhatuagro.pe",
        "QhatuPilcomayo2026!",
        "Carmen Lino Paredes",
        "41200111",
        "+51964100111",
        "Huerta Río Cunas",
        "Sector Pilcomayo Sur",
        8,
        2.5,
        [
            ("Zanahoria Dulce de Pilcomayo", "Chantenay", "hortalizas-y-verduras", "saco_50kg", 88.0, 45, 2, "Primera", "/images/crops/zanahoria.jpg", ["Color intenso", "Lavada", "Disponible toda la semana"]),
            ("Haba Verde de Pilcomayo", "Verde Criolla", "granos-y-legumbres", "saco_50kg", 98.0, 28, 1, "Primera", "/images/crops/haba.jpg", ["Vaina fresca", "Cosecha manual", "Pago Yape/Plin"]),
        ],
    ),
    (
        "Pucará",
        "productor.pucara@qhatuagro.pe",
        "QhatuPucara2026!",
        "Juana Morales Quispe",
        "41200112",
        "+51964100112",
        "Chacra Marcavalle Nativa",
        "Comunidad de Marcavalle",
        20,
        5.0,
        [
            ("Papa Nativa Huayro de Pucará", "Huayro Rojo", "tuberculos-y-raices", "saco_50kg", 142.0, 50, 1, "Orgánica", "/images/crops/papa.jpg", ["Papa nativa de altura", "Abono orgánico", "Sabor tradicional"]),
            ("Haba y Arveja de Altura", "Serrana", "granos-y-legumbres", "kg", 4.6, 380, 20, "Orgánica", "/images/crops/haba.jpg", ["Sin agroquímicos", "Cosecha fresca", "Directo de Marcavalle"]),
        ],
    ),
    (
        "San Agustín de Cajas",
        "productor.cajas@qhatuagro.pe",
        "QhatuCajas2026!",
        "Víctor Chamorro Oré",
        "41200113",
        "+51964100113",
        "Parcela San Agustín",
        "Barrio Porvenir",
        12,
        3.1,
        [
            ("Papa Blanca de Cajas", "Yungay", "tuberculos-y-raices", "saco_50kg", 96.0, 44, 2, "Primera", "/images/crops/papa.jpg", ["Calibre primera", "Limpia de tierra", "Carga rápida en camión"]),
            ("Maíz Seco de Cajas", "Amiláceo", "granos-y-legumbres", "saco_50kg", 172.0, 26, 1, "Primera", "/images/crops/maiz.jpg", ["Grano seleccionado", "Secado uniforme", "Trato directo"]),
        ],
    ),
    (
        "Sapallanga",
        "productor.sapallanga@qhatuagro.pe",
        "QhatuSapallanga2026!",
        "Lidia Párraga Soto",
        "41200114",
        "+51964100114",
        "Fundo Cocharcas Agraria",
        "Anexo La Punta",
        14,
        3.6,
        [
            ("Maíz Choclo de Sapallanga", "Blanco", "granos-y-legumbres", "saco_50kg", 114.0, 46, 2, "Extra", "/images/crops/choclo.jpg", ["Grano lechoso", "Cosecha del amanecer", "Empaque en saco"]),
            ("Papa Perricholi de Sapallanga", "Perricholi", "tuberculos-y-raices", "saco_50kg", 92.0, 52, 2, "Primera", "/images/crops/papa.jpg", ["Alto rendimiento", "Ideal pollerías/restaurantes", "Precio mayorista"]),
        ],
    ),
    (
        "Sicaya",
        "productor.sicaya@qhatuagro.pe",
        "QhatuSicaya2026!",
        "Wilfredo Gutarra Aliaga",
        "41200115",
        "+51964100115",
        "Pampas Verdes de Sicaya",
        "Comunidad Campesina de Sicaya",
        19,
        6.0,
        [
            ("Quinua Blanca Orgánica de Sicaya", "Blanca Junín", "granos-y-legumbres", "kg", 9.8, 600, 10, "Orgánica", "/images/crops/quinua.jpg", ["Lavada y escarificada", "Cultivo agroecológico", "Certificable para exportación"]),
            ("Alcachofa Verde de Sicaya", "Criolla Sin Espinas", "hortalizas-y-verduras", "caja", 55.0, 40, 2, "Extra", "/images/crops/alcachofa.jpg", ["Cabeza compacta", "Corte fresco", "Ideal industria y restaurantes"]),
        ],
    ),
    (
        "Jauja",
        "productor.jauja@qhatuagro.pe",
        "QhatuJauja2026!",
        "Esteban Orihuela Espinoza",
        "41200116",
        "+51964100116",
        "Chacra Valle de Xauxa",
        "Sector Yauyos - Jauja",
        16,
        4.4,
        [
            ("Papa Peruanita de Jauja", "Peruanita", "tuberculos-y-raices", "saco_50kg", 148.0, 38, 1, "Extra", "/images/crops/papa.jpg", ["Piel bicolor", "Textura cremosa", "Cosecha de temporada"]),
            ("Arveja Verde de Jauja", "Verde Temprana", "granos-y-legumbres", "kg", 4.7, 420, 20, "Primera", "/images/crops/arveja.jpg", ["Vaina llena", "Recolección manual", "Envío coordinado a Huancayo"]),
        ],
    ),
    (
        "Viques",
        "productor.viques@qhatuagro.pe",
        "QhatuViques2026!",
        "Elías Porras Clemente",
        "41200117",
        "+51964100117",
        "Chacra San Isidro de Viques",
        "Comunidad Campesina de Viques",
        15,
        3.9,
        [
            ("Papa Blanca y Nativa de Viques", "Yungay / Huayro", "tuberculos-y-raices", "saco_50kg", 104.0, 48, 2, "Primera", "/images/crops/papa.jpg", ["Cosecha directa de Viques", "Selección por calibre", "Recojo en chacra o Huancayo"]),
            ("Maíz Choclo y Haba Verde de Viques", "Blanco Mantaro", "granos-y-legumbres", "saco_50kg", 112.0, 36, 2, "Extra", "/images/crops/choclo.jpg", ["Producto fresco del día", "Cultivo familiar", "Acepta Yape, Plin y efectivo"]),
        ],
    ),
]


def seed_district_catalog(db: Session) -> dict[str, int]:
    """Crea de forma idempotente los 17 productores (uno por distrito) y sus cosechas iniciales."""
    districts_by_name = {d.name: d for d in db.scalars(select(District)).all()}
    categories_by_slug = {c.slug: c for c in db.scalars(select(Category)).all()}
    fallback_cat = next(iter(categories_by_slug.values()), None)
    now = now_lima()
    created_users = 0
    created_harvests = 0

    for (
        dist_name,
        email,
        plain_pwd,
        full_name,
        dni,
        whatsapp,
        farm_name,
        community,
        exp_years,
        hectares,
        products,
    ) in DISTRICT_PRODUCERS_CATALOG:
        district = districts_by_name.get(dist_name)
        if district is None:
            continue

        user = db.scalar(select(User).where(User.email == email))
        if user is None:
            user = User(
                full_name=full_name,
                email=email,
                password_hash=hash_password(plain_pwd),
                role="PRODUCER",
                dni=dni,
                whatsapp_phone=whatsapp,
                district_id=district.id,
                verification_status="VERIFIED_BETA",
                verified_at=now,
                is_active=True,
            )
            db.add(user)
            db.flush()
            created_users += 1

            farm_photos = [p[8] for p in products[:2]]
            db.add(
                ProducerProfile(
                    user_id=user.id,
                    farm_name=farm_name,
                    community_name=community,
                    bio=f"Productor agrícola del distrito de {dist_name} ({district.province}, Junín). Venta directa desde chacra.",
                    experience_years=exp_years,
                    hectares=hectares,
                    address_reference=f"{community}, distrito de {dist_name}",
                    latitude=district.latitude,
                    longitude=district.longitude,
                    delivery_modes="RECOJO_CHACRA,ENTREGA_MERCADO,ENVIO_COORDINADO",
                    payment_methods="EFECTIVO,YAPE,PLIN",
                    farm_photos_json=json.dumps(farm_photos, ensure_ascii=False),
                )
            )
            db.flush()

        existing_titles = {
            h.title
            for h in db.scalars(select(Harvest).where(Harvest.producer_id == user.id)).all()
        }
        for (
            title,
            variety,
            cat_slug,
            unit_type,
            price,
            stock,
            min_order,
            quality,
            img_url,
            features,
        ) in products:
            if title in existing_titles:
                continue
            category = categories_by_slug.get(cat_slug) or fallback_cat
            if category is None:
                continue
            harvest = Harvest(
                producer_id=user.id,
                category_id=category.id,
                district_id=district.id,
                title=title,
                variety=variety,
                description=f"{title} cultivado en {community} ({dist_name}). Trato directo con el productor.",
                unit_type=unit_type,
                unit_weight_kg=50.0 if unit_type == "saco_50kg" else None,
                price_per_unit=Decimal(str(price)),
                available_quantity=Decimal(str(stock)),
                min_order_quantity=Decimal(str(min_order)),
                harvest_date=date.today() + timedelta(days=1),
                quality_grade=quality,
                delivery_modes="RECOJO_CHACRA,ENTREGA_MERCADO,ENVIO_COORDINADO",
                payment_methods="EFECTIVO,YAPE,PLIN",
                features_json=json.dumps(features, ensure_ascii=False),
                is_negotiable=True,
                status="ACTIVE",
            )
            db.add(harvest)
            db.flush()
            db.add(HarvestImage(harvest_id=harvest.id, image_url=img_url, sort_order=0))
            created_harvests += 1

    db.commit()
    return {"created_users": created_users, "created_harvests": created_harvests}


if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)
    ensure_schema_migrations(engine)
    session = SessionLocal()
    try:
        seed_reference_data(session)
        summary = seed_district_catalog(session)
        print(f"[OK] Semilla territorial QhatuAgro lista: {summary}")
    finally:
        session.close()
