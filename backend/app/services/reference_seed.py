from decimal import Decimal
from sqlalchemy import inspect, select, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.core.time_utils import now_lima
from app.models.entities import Category, ContactInquiry, District, Harvest, SystemSetting, User
from app.services.settings_service import KYC_SETTING_KEY
from app.services.validators import normalize_dni, normalize_peru_whatsapp, slugify_category

# Exactamente los 14 distritos del documento QhatuAgro_Productos_Agricolas_por_Distrito.docx
MANTARO_DISTRICTS = [
    ("Ahuac", "Chupaca", -12.0753, -75.3194),
    ("Chongos Bajo", "Chupaca", -12.1319, -75.2747),
    ("Chupaca", "Chupaca", -12.0608, -75.2881),
    ("Concepción", "Concepción", -11.9186, -75.3128),
    ("Matahuasi", "Concepción", -11.8831, -75.3519),
    ("Mito", "Concepción", -11.9383, -75.3447),
    ("Huayucachi", "Huancayo", -12.1333, -75.2314),
    ("Pilcomayo", "Huancayo", -12.0467, -75.2478),
    ("Pucará", "Huancayo", -12.1725, -75.1489),
    ("San Agustín de Cajas", "Huancayo", -11.9881, -75.2492),
    ("Sapallanga", "Huancayo", -12.1422, -75.1583),
    ("Sicaya", "Huancayo", -12.0189, -75.2808),
    ("Jauja", "Jauja", -11.7758, -75.4964),
    ("Viques", "Huancayo", -12.1642, -75.2353),
]

# Exclusivamente las 4 categorías agrícolas presentes en el documento
OFFICIAL_BASE_CATEGORIES = [
    (
        "Tubérculos y Raíces",
        "Papa, papa nativa, olluco, oca y mashua.",
        "sprout",
    ),
    (
        "Hortalizas y Verduras",
        "Zanahoria, cebolla, cebollita china, ajo, beterraga, alcachofa, calabaza, lechuga y apio.",
        "carrot",
    ),
    (
        "Granos y Legumbres",
        "Maíz choclo, maíz amiláceo Carhuay, maíz Blanco Urubamba, haba, arveja, quinua, trigo y cebada.",
        "wheat",
    ),
    (
        "Frutas",
        "Níspero de Matahuasi y derivados artesanales.",
        "apple",
    ),
]

OBSOLETE_SEED_EMAILS = {
    "productor.chilca@qhatuagro.pe",
    "productor.eltambo@qhatuagro.pe",
    "productor.huancayo@qhatuagro.pe",
}

OBSOLETE_CATEGORY_SLUGS = {
    "hierbas-aromaticas",
    "lacteos-y-derivados",
    "huevos-miel-y-otros",
}


def ensure_schema_migrations(engine: Engine) -> None:
    """Agrega columnas nuevas de forma segura en BDs existentes sin perder datos."""
    inspector = inspect(engine)
    if "harvests" in inspector.get_table_names():
        cols = {c["name"] for c in inspector.get_columns("harvests")}
        if "features_json" not in cols:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE harvests ADD COLUMN features_json TEXT NOT NULL DEFAULT '[]'"))


def seed_reference_data(db: Session) -> None:
    """
    Sincroniza catálogos de referencia exclusivamente con los 14 distritos y
    4 categorías agrícolas del documento oficial, limpiando distritos/categorías
    obsoletos de forma segura para todos los usuarios existentes.
    """
    allowed_district_names = {name for name, _, _, _ in MANTARO_DISTRICTS}
    existing_districts = {d.name: d for d in db.scalars(select(District)).all()}
    for name, province, lat, lng in MANTARO_DISTRICTS:
        if name not in existing_districts:
            d = District(
                name=name,
                province=province,
                department="Junín",
                latitude=lat,
                longitude=lng,
            )
            db.add(d)
            existing_districts[name] = d

    db.flush()

    # 1. Eliminar productores semilla de distritos retirados (Chilca, El Tambo, Huancayo)
    obsolete_seed_users = db.scalars(
        select(User).where(User.email.in_(OBSOLETE_SEED_EMAILS))
    ).all()
    if obsolete_seed_users:
        obsolete_user_ids = [u.id for u in obsolete_seed_users]
        for h in db.scalars(select(Harvest).where(Harvest.producer_id.in_(obsolete_user_ids))).all():
            db.delete(h)
        db.flush()
        for u in obsolete_seed_users:
            if u.producer_profile is not None:
                db.delete(u.producer_profile)
            db.delete(u)
        db.flush()

    # 2. Reasignar cualquier usuario/cosecha real de distritos obsoletos a Pilcomayo y eliminar esos distritos
    fallback_district = db.scalar(select(District).where(District.name == "Pilcomayo"))
    obsolete_districts = [
        d for name, d in existing_districts.items() if name not in allowed_district_names
    ]
    if obsolete_districts and fallback_district is not None:
        obsolete_ids = [d.id for d in obsolete_districts]
        for u in db.scalars(select(User).where(User.district_id.in_(obsolete_ids))).all():
            u.district_id = fallback_district.id
        for h in db.scalars(select(Harvest).where(Harvest.district_id.in_(obsolete_ids))).all():
            h.district_id = fallback_district.id
        db.flush()
        for d in obsolete_districts:
            db.delete(d)
        db.flush()

    # 3. Asegurar exclusivamente las 4 categorías agrícolas oficiales y actualizar su descripción
    existing_cats = {c.slug: c for c in db.scalars(select(Category)).all()}
    for name, desc, icon in OFFICIAL_BASE_CATEGORIES:
        slug = slugify_category(name)
        if slug not in existing_cats:
            cat = Category(
                name=name,
                slug=slug,
                description=desc,
                icon_name=icon,
                is_official=True,
                is_active=True,
            )
            db.add(cat)
            existing_cats[slug] = cat
        else:
            existing_cats[slug].description = desc
            existing_cats[slug].is_official = True
            existing_cats[slug].is_active = True

    db.flush()

    # 4. Limpiar las 3 categorías irrelevantes (Hierbas, Lácteos, Huevos/Miel)
    fallback_cat = db.scalar(select(Category).where(Category.slug == "tuberculos-y-raices"))
    obsolete_cats = db.scalars(
        select(Category).where(Category.slug.in_(OBSOLETE_CATEGORY_SLUGS))
    ).all()
    if obsolete_cats and fallback_cat is not None:
        obsolete_cat_ids = [c.id for c in obsolete_cats]
        for h in db.scalars(select(Harvest).where(Harvest.category_id.in_(obsolete_cat_ids))).all():
            h.category_id = fallback_cat.id
        db.flush()
        for c in obsolete_cats:
            db.delete(c)
        db.flush()

    if db.get(SystemSetting, KYC_SETTING_KEY) is None:
        db.add(SystemSetting(key=KYC_SETTING_KEY, value="true"))

    # 5. Consistencia de precios en solicitudes existentes: adecuarlas al precio del productor
    for inq in db.scalars(select(ContactInquiry)).all():
        harv = db.get(Harvest, inq.harvest_id)
        if harv is not None:
            producer_price = Decimal(str(harv.price_per_unit))
            qty = Decimal(str(inq.requested_quantity))
            expected_total = (qty * producer_price).quantize(Decimal("0.01"))
            if inq.offered_unit_price != producer_price or inq.estimated_total_pen != expected_total:
                inq.offered_unit_price = producer_price
                inq.estimated_total_pen = expected_total

    db.flush()

    settings = get_settings()
    admin_email = (settings.ADMIN_EMAIL or "").strip().lower()
    admin_password = (settings.ADMIN_PASSWORD or "").strip()
    if admin_email and admin_password:
        existing_admin = db.scalar(select(User).where(User.email == admin_email))
        if existing_admin is None:
            try:
                dni = normalize_dni(settings.ADMIN_DNI)
            except ValueError:
                dni = "00000000"
            try:
                whatsapp = normalize_peru_whatsapp(settings.ADMIN_WHATSAPP)
            except ValueError:
                whatsapp = "+51900000000"

            dni_conflict = db.scalar(select(User).where(User.dni == dni))
            phone_conflict = db.scalar(select(User).where(User.whatsapp_phone == whatsapp))
            if dni_conflict is None and phone_conflict is None:
                default_district = db.scalar(select(District).where(District.name == "Pilcomayo"))
                db.add(
                    User(
                        full_name=(settings.ADMIN_FULL_NAME or "Administrador QhatuAgro").strip(),
                        email=admin_email,
                        password_hash=hash_password(admin_password),
                        role="ADMIN",
                        dni=dni,
                        whatsapp_phone=whatsapp,
                        district_id=default_district.id if default_district else None,
                        verification_status="VERIFIED_BETA",
                        verified_at=now_lima(),
                        is_active=True,
                    )
                )

    db.commit()
