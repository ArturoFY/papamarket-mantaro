import json
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.api.v1.serializers import (
    serialize_harvest,
    serialize_producer_summary,
    serialize_review,
    serialize_user_me,
)
from app.core.database import get_db
from app.core.security import get_current_user, get_optional_user, require_roles
from app.models.entities import District, Harvest, ProducerProfile, Review, User
from app.schemas.auth import UserMeOut
from app.schemas.producers import (
    ProducerProfileUpdateRequest,
    ProducerPublicDetailOut,
    ProducerSummaryOut,
)
from app.services.audit_service import record_audit_event
from app.services.validators import (
    DELIVERY_OPTIONS,
    PAYMENT_OPTIONS,
    normalize_csv_codes,
    normalize_peru_whatsapp,
    normalize_ruc,
)

router = APIRouter(prefix="/producers", tags=["Productores"])


@router.get("", response_model=list[ProducerSummaryOut], summary="Directorio de productores verificados")
def list_producers(
    district_id: int | None = Query(default=None),
    search: str | None = Query(default=None),
    delivery_mode: str | None = Query(default=None),
    payment_method: str | None = Query(default=None),
    db: Session = Depends(get_db),
    viewer: User | None = Depends(get_optional_user),
):
    stmt = (
        select(User)
        .join(ProducerProfile, ProducerProfile.user_id == User.id)
        .options(selectinload(User.district), selectinload(User.producer_profile))
        .where(
            User.role == "PRODUCER",
            User.is_active.is_(True),
            User.verification_status == "VERIFIED_BETA",
        )
    )
    if district_id is not None:
        stmt = stmt.where(User.district_id == district_id)
    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                User.full_name.ilike(term),
                ProducerProfile.farm_name.ilike(term),
                ProducerProfile.community_name.ilike(term),
                ProducerProfile.bio.ilike(term),
            )
        )
    if delivery_mode:
        stmt = stmt.where(ProducerProfile.delivery_modes.ilike(f"%{delivery_mode.strip().upper()}%"))
    if payment_method:
        stmt = stmt.where(ProducerProfile.payment_methods.ilike(f"%{payment_method.strip().upper()}%"))

    stmt = stmt.order_by(ProducerProfile.rating_avg.desc(), ProducerProfile.completed_deals_count.desc())
    producers = db.scalars(stmt).all()

    counts_rows = db.execute(
        select(Harvest.producer_id, func.count(Harvest.id))
        .where(Harvest.status == "ACTIVE")
        .group_by(Harvest.producer_id)
    ).all()
    active_map = {pid: cnt for pid, cnt in counts_rows}

    return [
        serialize_producer_summary(p, active_map.get(p.id, 0), viewer)
        for p in producers
    ]


@router.get(
    "/{producer_id}",
    response_model=ProducerPublicDetailOut,
    summary="Perfil público completo de un productor",
)
def get_producer_detail(
    producer_id: int,
    db: Session = Depends(get_db),
    viewer: User | None = Depends(get_optional_user),
):
    producer = db.scalar(
        select(User)
        .options(selectinload(User.district), selectinload(User.producer_profile))
        .where(
            User.id == producer_id,
            User.role == "PRODUCER",
            User.is_active.is_(True),
        )
    )
    if producer is None or producer.producer_profile is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Productor no encontrado.")

    is_self_or_admin = viewer is not None and (viewer.id == producer.id or viewer.role == "ADMIN")
    if producer.verification_status != "VERIFIED_BETA" and not is_self_or_admin:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Este perfil de productor no está disponible públicamente.",
        )

    harvests = db.scalars(
        select(Harvest)
        .options(
            selectinload(Harvest.category),
            selectinload(Harvest.district),
            selectinload(Harvest.images),
            selectinload(Harvest.producer).selectinload(User.producer_profile),
            selectinload(Harvest.producer).selectinload(User.district),
        )
        .where(Harvest.producer_id == producer.id, Harvest.status == "ACTIVE")
        .order_by(Harvest.created_at.desc())
    ).all()

    reviews = db.scalars(
        select(Review)
        .options(selectinload(Review.buyer))
        .where(Review.producer_id == producer.id)
        .order_by(Review.created_at.desc())
    ).all()

    summary = serialize_producer_summary(producer, len(harvests), viewer)
    return ProducerPublicDetailOut(
        **summary.model_dump(),
        address_reference=producer.producer_profile.address_reference,
        verified_at=producer.verified_at,
        harvests=[serialize_harvest(h, viewer) for h in harvests],
        reviews=[serialize_review(r) for r in reviews],
    )


@router.patch("/me/profile", response_model=UserMeOut, summary="Actualizar perfil de chacra y datos del productor")
def update_my_producer_profile(
    payload: ProducerProfileUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("PRODUCER")),
):
    profile = db.scalar(select(ProducerProfile).where(ProducerProfile.user_id == current_user.id))
    if profile is None:
        profile = ProducerProfile(user_id=current_user.id, farm_name=f"Chacra de {current_user.full_name}")
        db.add(profile)
        db.flush()

    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()

    if payload.whatsapp_phone is not None:
        try:
            normalized_wa = normalize_peru_whatsapp(payload.whatsapp_phone)
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
        conflict = db.scalar(
            select(User).where(User.whatsapp_phone == normalized_wa, User.id != current_user.id)
        )
        if conflict is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Este número de WhatsApp ya está registrado por otro usuario.",
            )
        current_user.whatsapp_phone = normalized_wa

    if payload.district_id is not None:
        district = db.get(District, payload.district_id)
        if district is None:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Distrito inválido.")
        current_user.district_id = district.id
        if payload.latitude is None and profile.latitude is None:
            profile.latitude = district.latitude
        if payload.longitude is None and profile.longitude is None:
            profile.longitude = district.longitude

    if payload.avatar_url is not None:
        current_user.avatar_url = payload.avatar_url.strip() or None
    if payload.farm_name is not None:
        profile.farm_name = payload.farm_name.strip()
    if payload.community_name is not None:
        profile.community_name = payload.community_name.strip()
    if payload.ruc is not None:
        try:
            profile.ruc = normalize_ruc(payload.ruc)
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    if payload.bio is not None:
        profile.bio = payload.bio.strip()
    if payload.experience_years is not None:
        profile.experience_years = payload.experience_years
    if payload.hectares is not None:
        profile.hectares = payload.hectares
    if payload.address_reference is not None:
        profile.address_reference = payload.address_reference.strip()
    if payload.latitude is not None:
        profile.latitude = payload.latitude
    if payload.longitude is not None:
        profile.longitude = payload.longitude
    if payload.delivery_modes is not None:
        try:
            profile.delivery_modes = normalize_csv_codes(
                payload.delivery_modes, DELIVERY_OPTIONS, profile.delivery_modes
            )
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    if payload.payment_methods is not None:
        try:
            profile.payment_methods = normalize_csv_codes(
                payload.payment_methods, PAYMENT_OPTIONS, profile.payment_methods
            )
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    if payload.farm_photos is not None:
        clean_photos = [p.strip() for p in payload.farm_photos if p.strip()][:5]
        profile.farm_photos_json = json.dumps(clean_photos, ensure_ascii=False)

    record_audit_event(
        db,
        action="PRODUCER_PROFILE_UPDATED",
        entity_type="ProducerProfile",
        entity_id=profile.id,
        actor_user_id=current_user.id,
    )
    db.commit()

    refreshed = db.scalar(
        select(User)
        .options(selectinload(User.district), selectinload(User.producer_profile))
        .where(User.id == current_user.id)
    )
    return serialize_user_me(db, refreshed)
