from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.api.v1.serializers import serialize_review
from app.core.database import get_db
from app.core.security import require_verified_user
from app.models.entities import ContactInquiry, ProducerProfile, Review, User
from app.schemas.inquiries import ReviewCreateRequest
from app.schemas.producers import ReviewOut
from app.services.audit_service import record_audit_event

router = APIRouter(tags=["Reputación y Reseñas"])


@router.post(
    "/reviews",
    response_model=ReviewOut,
    status_code=status.HTTP_201_CREATED,
    summary="Calificar a un productor tras una negociación registrada",
)
def create_review(
    payload: ReviewCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_verified_user),
):
    inquiry = db.get(ContactInquiry, payload.inquiry_id)
    if inquiry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Negociación no encontrada.")
    if inquiry.buyer_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Solo el comprador que realizó la intención de compra puede calificar.",
        )
    if inquiry.status == "CANCELLED":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No se puede reseñar una solicitud cancelada.",
        )

    existing = db.scalar(select(Review).where(Review.inquiry_id == inquiry.id))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ya registraste una calificación para esta negociación.",
        )

    review = Review(
        inquiry_id=inquiry.id,
        producer_id=inquiry.producer_id,
        buyer_id=current_user.id,
        rating=payload.rating,
        comment=payload.comment.strip(),
    )
    db.add(review)
    db.flush()

    stats = db.execute(
        select(func.avg(Review.rating), func.count(Review.id)).where(
            Review.producer_id == inquiry.producer_id
        )
    ).one()
    avg_val = float(stats[0] or 0.0)
    cnt_val = int(stats[1] or 0)

    prof = db.scalar(select(ProducerProfile).where(ProducerProfile.user_id == inquiry.producer_id))
    if prof is not None:
        prof.rating_avg = round(avg_val, 2)
        prof.rating_count = cnt_val

    record_audit_event(
        db,
        action="REVIEW_CREATED",
        entity_type="Review",
        entity_id=review.id,
        actor_user_id=current_user.id,
        details={"producer_id": inquiry.producer_id, "rating": payload.rating},
    )
    db.commit()

    loaded = db.scalar(select(Review).options(selectinload(Review.buyer)).where(Review.id == review.id))
    return serialize_review(loaded)


@router.get("/producers/{producer_id}/reviews", response_model=list[ReviewOut], summary="Reseñas de un productor")
def list_producer_reviews(producer_id: int, db: Session = Depends(get_db)):
    rows = db.scalars(
        select(Review)
        .options(selectinload(Review.buyer))
        .where(Review.producer_id == producer_id)
        .order_by(Review.created_at.desc())
    ).all()
    return [serialize_review(r) for r in rows]
