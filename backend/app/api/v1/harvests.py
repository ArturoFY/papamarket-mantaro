import json
from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from app.api.v1.serializers import serialize_harvest
from app.core.database import get_db
from app.core.security import get_current_user, get_optional_user, require_roles, require_verified_roles
from app.models.entities import Category, District, Harvest, HarvestImage, ProducerProfile, User
from app.schemas.harvests import HarvestCreateRequest, HarvestOut, HarvestUpdateRequest
from app.services.audit_service import record_audit_event
from app.services.validators import (
    DELIVERY_OPTIONS,
    PAYMENT_OPTIONS,
    UNIT_LABELS,
    normalize_csv_codes,
)

router = APIRouter(prefix="/harvests", tags=["Cosechas y Catálogo"])


def _load_harvest(db: Session, harvest_id: int) -> Harvest | None:
    stmt = (
        select(Harvest)
        .options(
            selectinload(Harvest.category),
            selectinload(Harvest.district),
            selectinload(Harvest.images),
            selectinload(Harvest.producer).selectinload(User.producer_profile),
            selectinload(Harvest.producer).selectinload(User.district),
        )
        .where(Harvest.id == harvest_id)
    )
    return db.scalar(stmt)


@router.get("", response_model=list[HarvestOut], summary="Catálogo público de cosechas activas verificadas")
def list_harvests(
    category_id: int | None = Query(default=None),
    district_id: int | None = Query(default=None),
    search: str | None = Query(default=None),
    min_price: float | None = Query(default=None, ge=0),
    max_price: float | None = Query(default=None, ge=0),
    delivery_mode: str | None = Query(default=None),
    payment_method: str | None = Query(default=None),
    unit_type: str | None = Query(default=None),
    sort: str = Query(default="newest"),
    db: Session = Depends(get_db),
    viewer: User | None = Depends(get_optional_user),
):
    stmt = (
        select(Harvest)
        .join(User, User.id == Harvest.producer_id)
        .join(Category, Category.id == Harvest.category_id)
        .outerjoin(ProducerProfile, ProducerProfile.user_id == User.id)
        .options(
            selectinload(Harvest.category),
            selectinload(Harvest.district),
            selectinload(Harvest.images),
            selectinload(Harvest.producer).selectinload(User.producer_profile),
            selectinload(Harvest.producer).selectinload(User.district),
        )
        .where(
            Harvest.status == "ACTIVE",
            Harvest.available_quantity > 0,
            User.is_active.is_(True),
            User.verification_status == "VERIFIED_BETA",
            Category.is_active.is_(True),
        )
    )

    if category_id is not None:
        stmt = stmt.where(Harvest.category_id == category_id)
    if district_id is not None:
        stmt = stmt.where(Harvest.district_id == district_id)
    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Harvest.title.ilike(term),
                Harvest.variety.ilike(term),
                Harvest.description.ilike(term),
                Category.name.ilike(term),
                User.full_name.ilike(term),
                ProducerProfile.farm_name.ilike(term),
            )
        )
    if min_price is not None:
        stmt = stmt.where(Harvest.price_per_unit >= Decimal(str(min_price)))
    if max_price is not None:
        stmt = stmt.where(Harvest.price_per_unit <= Decimal(str(max_price)))
    if delivery_mode:
        stmt = stmt.where(Harvest.delivery_modes.ilike(f"%{delivery_mode.strip().upper()}%"))
    if payment_method:
        stmt = stmt.where(Harvest.payment_methods.ilike(f"%{payment_method.strip().upper()}%"))
    if unit_type:
        stmt = stmt.where(Harvest.unit_type == unit_type.strip())

    if sort == "price_asc":
        stmt = stmt.order_by(Harvest.price_per_unit.asc(), Harvest.created_at.desc())
    elif sort == "price_desc":
        stmt = stmt.order_by(Harvest.price_per_unit.desc(), Harvest.created_at.desc())
    elif sort == "top_rated":
        stmt = stmt.order_by(ProducerProfile.rating_avg.desc(), Harvest.created_at.desc())
    else:
        stmt = stmt.order_by(Harvest.created_at.desc())

    rows = db.scalars(stmt).all()
    return [serialize_harvest(h, viewer) for h in rows]


@router.get("/mine", response_model=list[HarvestOut], summary="Mis cosechas publicadas (Productor)")
def list_my_harvests(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("PRODUCER", "ADMIN")),
):
    stmt = (
        select(Harvest)
        .options(
            selectinload(Harvest.category),
            selectinload(Harvest.district),
            selectinload(Harvest.images),
            selectinload(Harvest.producer).selectinload(User.producer_profile),
            selectinload(Harvest.producer).selectinload(User.district),
        )
        .where(Harvest.producer_id == current_user.id, Harvest.status != "REMOVED")
        .order_by(Harvest.created_at.desc())
    )
    rows = db.scalars(stmt).all()
    return [serialize_harvest(h, current_user) for h in rows]


@router.get("/{harvest_id}", response_model=HarvestOut, summary="Detalle de una cosecha")
def get_harvest_detail(
    harvest_id: int,
    db: Session = Depends(get_db),
    viewer: User | None = Depends(get_optional_user),
):
    harvest = _load_harvest(db, harvest_id)
    if harvest is None or harvest.status == "REMOVED":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cosecha no encontrada.")

    is_owner_or_admin = viewer is not None and (viewer.id == harvest.producer_id or viewer.role == "ADMIN")
    if (
        harvest.producer.verification_status != "VERIFIED_BETA"
        or not harvest.producer.is_active
    ) and not is_owner_or_admin:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Esta publicación no está disponible actualmente.",
        )

    if not is_owner_or_admin:
        harvest.views_count += 1
        db.commit()
        harvest = _load_harvest(db, harvest_id)

    return serialize_harvest(harvest, viewer)


@router.post(
    "",
    response_model=HarvestOut,
    status_code=status.HTTP_201_CREATED,
    summary="Publicar nueva cosecha (Productor verificado)",
)
def create_harvest(
    payload: HarvestCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_verified_roles("PRODUCER")),
):
    category = db.get(Category, payload.category_id)
    if category is None or not category.is_active:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Categoría inválida o inactiva.")

    district_id = payload.district_id or current_user.district_id
    district = db.get(District, district_id) if district_id else None
    if district is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Distrito inválido.")

    unit = payload.unit_type.strip()
    if unit not in UNIT_LABELS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unidad inválida. Opciones: {', '.join(UNIT_LABELS.keys())}.",
        )

    try:
        delivery_csv = normalize_csv_codes(
            payload.delivery_modes, DELIVERY_OPTIONS, "RECOJO_CHACRA,ENTREGA_MERCADO"
        )
        payment_csv = normalize_csv_codes(
            payload.payment_methods, PAYMENT_OPTIONS, "EFECTIVO,YAPE,PLIN"
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    clean_features = [f.strip()[:60] for f in payload.features if f.strip()][:12]
    status_val = "ACTIVE" if payload.available_quantity > 0 else "SOLD_OUT"
    harvest = Harvest(
        producer_id=current_user.id,
        category_id=category.id,
        district_id=district.id,
        title=payload.title.strip(),
        variety=payload.variety.strip(),
        description=payload.description.strip(),
        unit_type=unit,
        unit_weight_kg=payload.unit_weight_kg,
        price_per_unit=Decimal(str(payload.price_per_unit)),
        available_quantity=Decimal(str(payload.available_quantity)),
        min_order_quantity=Decimal(str(payload.min_order_quantity)),
        harvest_date=payload.harvest_date,
        quality_grade=payload.quality_grade.strip(),
        delivery_modes=delivery_csv,
        payment_methods=payment_csv,
        features_json=json.dumps(clean_features, ensure_ascii=False),
        is_negotiable=payload.is_negotiable,
        status=status_val,
    )
    db.add(harvest)
    db.flush()

    clean_urls = [u.strip() for u in payload.image_urls if u.strip()][:5]
    for idx, url in enumerate(clean_urls):
        db.add(HarvestImage(harvest_id=harvest.id, image_url=url, sort_order=idx))

    record_audit_event(
        db,
        action="HARVEST_CREATED",
        entity_type="Harvest",
        entity_id=harvest.id,
        actor_user_id=current_user.id,
        details={"title": harvest.title, "category_id": category.id},
    )
    db.commit()

    created = _load_harvest(db, harvest.id)
    return serialize_harvest(created, current_user)


@router.patch("/{harvest_id}", response_model=HarvestOut, summary="Actualizar cosecha propia")
def update_harvest(
    harvest_id: int,
    payload: HarvestUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    harvest = _load_harvest(db, harvest_id)
    if harvest is None or harvest.status == "REMOVED":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cosecha no encontrada.")

    if harvest.producer_id != current_user.id and current_user.role != "ADMIN":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="No puedes editar cosechas de otro productor.")

    if payload.category_id is not None:
        cat = db.get(Category, payload.category_id)
        if cat is None or not cat.is_active:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Categoría inválida.")
        harvest.category_id = cat.id
    if payload.district_id is not None:
        dist = db.get(District, payload.district_id)
        if dist is None:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Distrito inválido.")
        harvest.district_id = dist.id
    if payload.title is not None:
        harvest.title = payload.title.strip()
    if payload.variety is not None:
        harvest.variety = payload.variety.strip()
    if payload.description is not None:
        harvest.description = payload.description.strip()
    if payload.unit_type is not None:
        unit = payload.unit_type.strip()
        if unit not in UNIT_LABELS:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unidad inválida.")
        harvest.unit_type = unit
    if payload.unit_weight_kg is not None:
        harvest.unit_weight_kg = payload.unit_weight_kg
    if payload.price_per_unit is not None:
        harvest.price_per_unit = Decimal(str(payload.price_per_unit))
    if payload.available_quantity is not None:
        harvest.available_quantity = Decimal(str(payload.available_quantity))
        if harvest.available_quantity <= 0:
            harvest.status = "SOLD_OUT"
    if payload.min_order_quantity is not None:
        harvest.min_order_quantity = Decimal(str(payload.min_order_quantity))
    if payload.harvest_date is not None:
        harvest.harvest_date = payload.harvest_date
    if payload.quality_grade is not None:
        harvest.quality_grade = payload.quality_grade.strip()
    if payload.delivery_modes is not None:
        try:
            harvest.delivery_modes = normalize_csv_codes(
                payload.delivery_modes, DELIVERY_OPTIONS, harvest.delivery_modes
            )
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    if payload.payment_methods is not None:
        try:
            harvest.payment_methods = normalize_csv_codes(
                payload.payment_methods, PAYMENT_OPTIONS, harvest.payment_methods
            )
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    if payload.features is not None:
        clean_features = [f.strip()[:60] for f in payload.features if f.strip()][:12]
        harvest.features_json = json.dumps(clean_features, ensure_ascii=False)
    if payload.is_negotiable is not None:
        harvest.is_negotiable = payload.is_negotiable
    if payload.status is not None:
        harvest.status = payload.status
    if payload.image_urls is not None:
        harvest.images.clear()
        db.flush()
        for idx, url in enumerate([u.strip() for u in payload.image_urls if u.strip()][:5]):
            harvest.images.append(HarvestImage(image_url=url, sort_order=idx))

    db.commit()
    refreshed = _load_harvest(db, harvest.id)
    return serialize_harvest(refreshed, current_user)


@router.delete("/{harvest_id}", summary="Retirar publicación de cosecha")
def delete_harvest(
    harvest_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    harvest = db.get(Harvest, harvest_id)
    if harvest is None or harvest.status == "REMOVED":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cosecha no encontrada.")

    if harvest.producer_id != current_user.id and current_user.role != "ADMIN":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Sin permiso para eliminar esta cosecha.")

    harvest.status = "REMOVED"
    record_audit_event(
        db,
        action="HARVEST_REMOVED",
        entity_type="Harvest",
        entity_id=harvest.id,
        actor_user_id=current_user.id,
    )
    db.commit()
    return {"message": "Publicación retirada.", "harvest_id": harvest_id}
