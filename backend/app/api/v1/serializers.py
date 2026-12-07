import json
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.entities import ContactInquiry, FraudReport, Harvest, ProducerProfile, Review, User
from app.schemas.auth import ProducerProfileOut, UserMeOut
from app.schemas.harvests import HarvestImageOut, HarvestOut, ProducerMiniOut
from app.schemas.inquiries import InquiryOut
from app.schemas.producers import ProducerSummaryOut, ReviewOut
from app.services.validators import build_tel_link, build_whatsapp_link


def split_csv(raw: str | None) -> list[str]:
    if not raw:
        return []
    return [part.strip() for part in raw.split(",") if part.strip()]


def parse_photos_json(raw: str | None) -> list[str]:
    if not raw:
        return []
    try:
        data = json.loads(raw)
        return [str(x) for x in data if isinstance(x, str) and x.strip()]
    except Exception:
        return []


def viewer_can_see_contact(viewer: User | None) -> bool:
    if viewer is None:
        return False
    return viewer.role == "ADMIN" or viewer.verification_status == "VERIFIED_BETA"


def serialize_producer_profile(profile: ProducerProfile) -> ProducerProfileOut:
    return ProducerProfileOut(
        id=profile.id,
        farm_name=profile.farm_name,
        community_name=profile.community_name,
        ruc=profile.ruc,
        bio=profile.bio,
        experience_years=profile.experience_years,
        hectares=profile.hectares,
        address_reference=profile.address_reference,
        latitude=profile.latitude,
        longitude=profile.longitude,
        delivery_modes=split_csv(profile.delivery_modes),
        payment_methods=split_csv(profile.payment_methods),
        farm_photos=parse_photos_json(profile.farm_photos_json),
        rating_avg=round(float(profile.rating_avg or 0.0), 2),
        rating_count=profile.rating_count,
        completed_deals_count=profile.completed_deals_count,
    )


def serialize_user_me(db: Session, user: User) -> UserMeOut:
    open_reports = 0
    if user.role == "ADMIN":
        open_reports = (
            db.scalar(select(func.count(FraudReport.id)).where(FraudReport.status == "OPEN")) or 0
        )
    dni_masked = f"••••{user.dni[-4:]}" if len(user.dni) >= 4 else "••••"
    return UserMeOut(
        id=user.id,
        full_name=user.full_name,
        email=user.email,
        role=user.role,
        dni_masked=dni_masked,
        whatsapp_phone=user.whatsapp_phone,
        district_id=user.district_id,
        district_name=user.district.name if user.district else None,
        avatar_url=user.avatar_url,
        verification_status=user.verification_status,
        verified_at=user.verified_at,
        suspension_reason=user.suspension_reason,
        created_at=user.created_at,
        producer_profile=serialize_producer_profile(user.producer_profile)
        if user.producer_profile
        else None,
        open_reports_count=open_reports,
    )


def serialize_harvest(harvest: Harvest, viewer: User | None) -> HarvestOut:
    can_contact = viewer_can_see_contact(viewer)
    producer = harvest.producer
    prof = producer.producer_profile
    return HarvestOut(
        id=harvest.id,
        producer_id=harvest.producer_id,
        category_id=harvest.category_id,
        category_name=harvest.category.name if harvest.category else "Sin categoría",
        district_id=harvest.district_id,
        district_name=harvest.district.name if harvest.district else "Valle del Mantaro",
        title=harvest.title,
        variety=harvest.variety,
        description=harvest.description,
        unit_type=harvest.unit_type,
        unit_weight_kg=harvest.unit_weight_kg,
        price_per_unit=float(harvest.price_per_unit),
        available_quantity=float(harvest.available_quantity),
        min_order_quantity=float(harvest.min_order_quantity),
        harvest_date=harvest.harvest_date,
        quality_grade=harvest.quality_grade,
        delivery_modes=split_csv(harvest.delivery_modes),
        payment_methods=split_csv(harvest.payment_methods),
        features=parse_photos_json(harvest.features_json),
        is_negotiable=harvest.is_negotiable,
        status=harvest.status,
        views_count=harvest.views_count,
        inquiries_count=harvest.inquiries_count,
        images=[
            HarvestImageOut(id=img.id, image_url=img.image_url, sort_order=img.sort_order)
            for img in harvest.images
        ],
        producer=ProducerMiniOut(
            id=producer.id,
            full_name=producer.full_name,
            avatar_url=producer.avatar_url,
            farm_name=prof.farm_name if prof else "",
            community_name=prof.community_name if prof else "",
            district_name=producer.district.name if producer.district else None,
            verification_status=producer.verification_status,
            rating_avg=round(float(prof.rating_avg or 0.0), 2) if prof else 0.0,
            rating_count=prof.rating_count if prof else 0,
            completed_deals_count=prof.completed_deals_count if prof else 0,
        ),
        contact_locked=not can_contact,
        whatsapp_phone=producer.whatsapp_phone if can_contact else None,
        created_at=harvest.created_at,
        updated_at=harvest.updated_at,
    )


def serialize_producer_summary(
    producer: User, active_harvests_count: int, viewer: User | None
) -> ProducerSummaryOut:
    can_contact = viewer_can_see_contact(viewer)
    prof = producer.producer_profile
    return ProducerSummaryOut(
        id=producer.id,
        full_name=producer.full_name,
        avatar_url=producer.avatar_url,
        verification_status=producer.verification_status,
        district_id=producer.district_id,
        district_name=producer.district.name if producer.district else None,
        farm_name=prof.farm_name if prof else "",
        community_name=prof.community_name if prof else "",
        ruc=prof.ruc if prof else None,
        bio=prof.bio if prof else "",
        experience_years=prof.experience_years if prof else 0,
        hectares=prof.hectares if prof else None,
        latitude=prof.latitude if prof else (producer.district.latitude if producer.district else None),
        longitude=prof.longitude if prof else (producer.district.longitude if producer.district else None),
        delivery_modes=split_csv(prof.delivery_modes) if prof else ["RECOJO_CHACRA"],
        payment_methods=split_csv(prof.payment_methods) if prof else ["EFECTIVO", "YAPE"],
        farm_photos=parse_photos_json(prof.farm_photos_json) if prof else [],
        rating_avg=round(float(prof.rating_avg or 0.0), 2) if prof else 0.0,
        rating_count=prof.rating_count if prof else 0,
        completed_deals_count=prof.completed_deals_count if prof else 0,
        active_harvests_count=active_harvests_count,
        contact_locked=not can_contact,
        whatsapp_phone=producer.whatsapp_phone if can_contact else None,
    )


def serialize_review(review: Review) -> ReviewOut:
    return ReviewOut(
        id=review.id,
        inquiry_id=review.inquiry_id,
        producer_id=review.producer_id,
        buyer_id=review.buyer_id,
        buyer_name=review.buyer.full_name if review.buyer else "Comprador verificado",
        rating=review.rating,
        comment=review.comment,
        created_at=review.created_at,
    )


def build_inquiry_whatsapp_text(inquiry: ContactInquiry) -> str:
    harvest = inquiry.harvest
    producer = inquiry.producer
    buyer = inquiry.buyer
    district = harvest.district.name if harvest and harvest.district else "Valle del Mantaro"
    price_text = f"S/ {float(inquiry.offered_unit_price or harvest.price_per_unit):.2f}"
    parts = [
        f"Hola {producer.full_name}, te contacto desde QhatuAgro (Comprador Verificado).",
        f"Me interesa tu cosecha: {harvest.title} ({float(inquiry.requested_quantity):g} {harvest.unit_type}) en {district}.",
        f"Referencia: {price_text}/{harvest.unit_type} | Entrega: {inquiry.preferred_delivery} | Pago: {inquiry.preferred_payment}.",
    ]
    if inquiry.message.strip():
        parts.append(f"Nota de {buyer.full_name}: {inquiry.message.strip()}")
    return " ".join(parts)


def serialize_inquiry(inquiry: ContactInquiry, include_buyer_phone: bool) -> InquiryOut:
    harvest = inquiry.harvest
    producer = inquiry.producer
    prof = producer.producer_profile
    wa_text = build_inquiry_whatsapp_text(inquiry)
    return InquiryOut(
        id=inquiry.id,
        harvest_id=inquiry.harvest_id,
        harvest_title=harvest.title,
        harvest_unit_type=harvest.unit_type,
        harvest_price_per_unit=float(harvest.price_per_unit),
        buyer_id=inquiry.buyer_id,
        buyer_name=inquiry.buyer.full_name,
        buyer_whatsapp=inquiry.buyer.whatsapp_phone if include_buyer_phone else None,
        producer_id=inquiry.producer_id,
        producer_name=producer.full_name,
        producer_farm_name=prof.farm_name if prof else "",
        producer_whatsapp=producer.whatsapp_phone,
        requested_quantity=float(inquiry.requested_quantity),
        offered_unit_price=float(inquiry.offered_unit_price)
        if inquiry.offered_unit_price is not None
        else None,
        estimated_total_pen=float(inquiry.estimated_total_pen),
        preferred_delivery=inquiry.preferred_delivery,
        preferred_payment=inquiry.preferred_payment,
        message=inquiry.message,
        channel=inquiry.channel,
        status=inquiry.status,
        whatsapp_url=build_whatsapp_link(producer.whatsapp_phone, wa_text),
        tel_url=build_tel_link(producer.whatsapp_phone),
        has_review=inquiry.review is not None,
        review=serialize_review(inquiry.review) if inquiry.review else None,
        created_at=inquiry.created_at,
        updated_at=inquiry.updated_at,
    )
