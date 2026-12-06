from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.api.v1.serializers import serialize_inquiry
from app.core.database import get_db
from app.core.security import get_current_user, require_verified_user
from app.models.entities import ContactInquiry, Harvest, ProducerProfile, User
from app.schemas.inquiries import (
    InquiryCreateRequest,
    InquiryOut,
    InquiryStatusUpdateRequest,
    MyInquiriesResponse,
)
from app.services.audit_service import record_audit_event

router = APIRouter(prefix="/inquiries", tags=["Negociación y WhatsApp"])


def _load_inquiry(db: Session, inquiry_id: int) -> ContactInquiry | None:
    stmt = (
        select(ContactInquiry)
        .options(
            selectinload(ContactInquiry.harvest).selectinload(Harvest.district),
            selectinload(ContactInquiry.buyer),
            selectinload(ContactInquiry.producer).selectinload(User.producer_profile),
            selectinload(ContactInquiry.review),
        )
        .where(ContactInquiry.id == inquiry_id)
    )
    return db.scalar(stmt)


@router.post(
    "",
    response_model=InquiryOut,
    status_code=status.HTTP_201_CREATED,
    summary="Registrar intención de compra y desbloquear WhatsApp/llamada",
)
def create_inquiry(
    payload: InquiryCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_verified_user),
):
    harvest = db.scalar(
        select(Harvest)
        .options(selectinload(Harvest.producer).selectinload(User.producer_profile), selectinload(Harvest.district))
        .where(Harvest.id == payload.harvest_id)
    )
    if harvest is None or harvest.status != "ACTIVE":
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="La cosecha no está disponible para negociación.",
        )
    if harvest.producer.verification_status != "VERIFIED_BETA" or not harvest.producer.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El productor no se encuentra habilitado actualmente.",
        )
    if harvest.producer_id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No puedes registrar una intención de compra sobre tu propia cosecha.",
        )

    unit_price = (
        Decimal(str(payload.offered_unit_price))
        if payload.offered_unit_price is not None
        else Decimal(str(harvest.price_per_unit))
    )
    qty = Decimal(str(payload.requested_quantity))
    estimated_total = (qty * unit_price).quantize(Decimal("0.01"))

    inquiry = ContactInquiry(
        harvest_id=harvest.id,
        buyer_id=current_user.id,
        producer_id=harvest.producer_id,
        requested_quantity=qty,
        offered_unit_price=Decimal(str(payload.offered_unit_price))
        if payload.offered_unit_price is not None
        else None,
        estimated_total_pen=estimated_total,
        preferred_delivery=payload.preferred_delivery.strip().upper(),
        preferred_payment=payload.preferred_payment.strip().upper(),
        message=payload.message.strip(),
        channel=payload.channel,
        status="CONTACTED",
    )
    db.add(inquiry)
    harvest.inquiries_count += 1
    db.flush()

    record_audit_event(
        db,
        action="INQUIRY_CREATED",
        entity_type="ContactInquiry",
        entity_id=inquiry.id,
        actor_user_id=current_user.id,
        details={"harvest_id": harvest.id, "producer_id": harvest.producer_id, "channel": payload.channel},
    )
    db.commit()

    loaded = _load_inquiry(db, inquiry.id)
    return serialize_inquiry(loaded, include_buyer_phone=False)


@router.get("/mine", response_model=MyInquiriesResponse, summary="Historial de negociaciones enviadas y recibidas")
def list_my_inquiries(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    common_opts = (
        selectinload(ContactInquiry.harvest).selectinload(Harvest.district),
        selectinload(ContactInquiry.buyer),
        selectinload(ContactInquiry.producer).selectinload(User.producer_profile),
        selectinload(ContactInquiry.review),
    )

    sent_rows = db.scalars(
        select(ContactInquiry)
        .options(*common_opts)
        .where(ContactInquiry.buyer_id == current_user.id)
        .order_by(ContactInquiry.created_at.desc())
    ).all()

    received_rows = db.scalars(
        select(ContactInquiry)
        .options(*common_opts)
        .where(ContactInquiry.producer_id == current_user.id)
        .order_by(ContactInquiry.created_at.desc())
    ).all()

    return MyInquiriesResponse(
        sent=[serialize_inquiry(row, include_buyer_phone=False) for row in sent_rows],
        received=[serialize_inquiry(row, include_buyer_phone=True) for row in received_rows],
    )


@router.patch("/{inquiry_id}/status", response_model=InquiryOut, summary="Actualizar estado de negociación")
def update_inquiry_status(
    inquiry_id: int,
    payload: InquiryStatusUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    inquiry = _load_inquiry(db, inquiry_id)
    if inquiry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Negociación no encontrada.")

    is_producer = current_user.id == inquiry.producer_id
    is_buyer = current_user.id == inquiry.buyer_id
    if not is_producer and not is_buyer and current_user.role != "ADMIN":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Sin permiso sobre esta negociación.")

    if is_buyer and not is_producer and payload.status != "CANCELLED":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Como comprador solo puedes cancelar tu solicitud.",
        )

    previous_status = inquiry.status
    inquiry.status = payload.status

    if payload.status == "COMPLETED" and previous_status != "COMPLETED":
        prof = db.scalar(select(ProducerProfile).where(ProducerProfile.user_id == inquiry.producer_id))
        if prof is not None:
            prof.completed_deals_count += 1
        if payload.deduct_stock and inquiry.harvest is not None:
            remaining = Decimal(str(inquiry.harvest.available_quantity)) - Decimal(str(inquiry.requested_quantity))
            if remaining <= 0:
                inquiry.harvest.available_quantity = Decimal("0")
                inquiry.harvest.status = "SOLD_OUT"
            else:
                inquiry.harvest.available_quantity = remaining

    record_audit_event(
        db,
        action="INQUIRY_STATUS_UPDATED",
        entity_type="ContactInquiry",
        entity_id=inquiry.id,
        actor_user_id=current_user.id,
        details={"from": previous_status, "to": payload.status, "deduct_stock": payload.deduct_stock},
    )
    db.commit()

    refreshed = _load_inquiry(db, inquiry.id)
    return serialize_inquiry(refreshed, include_buyer_phone=is_producer)
