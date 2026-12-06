from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.core.time_utils import now_lima
from app.models.entities import Category, District, User
from app.services.validators import normalize_dni, normalize_peru_whatsapp, slugify_category

MANTARO_DISTRICTS = [
    ("Huancayo", "Huancayo", -12.0651, -75.2049),
    ("El Tambo", "Huancayo", -12.0497, -75.2175),
    ("Chilca", "Huancayo", -12.0836, -75.2039),
    ("Sapallanga", "Huancayo", -12.1422, -75.1583),
    ("Sicaya", "Huancayo", -12.0189, -75.2808),
    ("San Agustín de Cajas", "Huancayo", -11.9881, -75.2492),
    ("Pilcomayo", "Huancayo", -12.0467, -75.2478),
    ("Huayucachi", "Huancayo", -12.1333, -75.2314),
    ("Pucará", "Huancayo", -12.1725, -75.1489),
    ("Chupaca", "Chupaca", -12.0608, -75.2881),
    ("Ahuac", "Chupaca", -12.0753, -75.3194),
    ("Chongos Bajo", "Chupaca", -12.1319, -75.2747),
    ("Concepción", "Concepción", -11.9186, -75.3128),
    ("Matahuasi", "Concepción", -11.8831, -75.3519),
    ("Mito", "Concepción", -11.9383, -75.3447),
    ("Jauja", "Jauja", -11.7758, -75.4964),
]

OFFICIAL_BASE_CATEGORIES = [
    ("Tubérculos y Raíces", "Papa nativa, papa blanca, oca, olluco, mashua, camote y maca.", "sprout"),
    ("Hortalizas y Verduras", "Zanahoria, alcachofa, lechuga, cebolla, brócoli, zapallo y coles.", "carrot"),
    ("Granos y Legumbres", "Quinua, maíz choclo, habas, arveja verde, tarwi, cebada y trigo.", "wheat"),
    ("Frutas", "Palta, lúcuma, tuna, fresa, aguaymanto, durazno y cítricos.", "apple"),
    ("Hierbas Aromáticas", "Muña, huacatay, culantro, perejil, manzanilla, cedrón y orégano.", "leaf"),
    ("Lácteos y Derivados", "Leche fresca de establo, queso andino, requesón, yogurt y mantequilla.", "milk"),
    ("Huevos, Miel y Otros", "Huevos de corral, miel multifloral, polen, trucha y derivados.", "egg"),
]


def seed_reference_data(db: Session) -> None:
    """
    Precarga únicamente catálogos de referencia (16 distritos y 7 categorías oficiales)
    y crea la cuenta de Moderador/Admin SOLO si ADMIN_EMAIL y ADMIN_PASSWORD están definidos en entorno.
    No inserta ningún usuario ni cosecha de prueba.
    """
    existing_districts = {d.name for d in db.scalars(select(District)).all()}
    for name, province, lat, lng in MANTARO_DISTRICTS:
        if name not in existing_districts:
            db.add(
                District(
                    name=name,
                    province=province,
                    department="Junín",
                    latitude=lat,
                    longitude=lng,
                )
            )

    existing_slugs = {c.slug for c in db.scalars(select(Category)).all()}
    for name, desc, icon in OFFICIAL_BASE_CATEGORIES:
        slug = slugify_category(name)
        if slug not in existing_slugs:
            db.add(
                Category(
                    name=name,
                    slug=slug,
                    description=desc,
                    icon_name=icon,
                    is_official=True,
                    is_active=True,
                )
            )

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
                default_district = db.scalar(select(District).where(District.name == "Huancayo"))
                db.add(
                    User(
                        full_name=(settings.ADMIN_FULL_NAME or "Administrador AgroMantaro").strip(),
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
