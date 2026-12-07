from datetime import date, datetime
from decimal import Decimal
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.core.time_utils import now_lima


class District(Base):
    __tablename__ = "districts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(80), unique=True, nullable=False, index=True)
    province: Mapped[str] = mapped_column(String(80), nullable=False)
    department: Mapped[str] = mapped_column(String(80), nullable=False, default="Junín")
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)

    users: Mapped[list["User"]] = relationship("User", back_populates="district")
    harvests: Mapped[list["Harvest"]] = relationship("Harvest", back_populates="district")


class Category(Base):
    __tablename__ = "categories"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    slug: Mapped[str] = mapped_column(String(100), unique=True, nullable=False, index=True)
    description: Mapped[str] = mapped_column(String(240), nullable=False, default="")
    icon_name: Mapped[str] = mapped_column(String(40), nullable=False, default="sprout")
    is_official: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_by_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_lima, nullable=False)

    created_by: Mapped["User | None"] = relationship("User", foreign_keys=[created_by_user_id])
    harvests: Mapped[list["Harvest"]] = relationship("Harvest", back_populates="category")


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("role IN ('PRODUCER', 'CONSUMER', 'ADMIN')", name="ck_users_role"),
        CheckConstraint(
            "verification_status IN ('PENDING', 'VERIFIED_BETA', 'SUSPENDED', 'BANNED')",
            name="ck_users_verification_status",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(150), unique=True, nullable=False, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    dni: Mapped[str] = mapped_column(String(8), unique=True, nullable=False, index=True)
    whatsapp_phone: Mapped[str] = mapped_column(String(20), unique=True, nullable=False, index=True)
    district_id: Mapped[int | None] = mapped_column(ForeignKey("districts.id"), nullable=True, index=True)
    avatar_url: Mapped[str | None] = mapped_column(String(255), nullable=True)
    verification_status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="PENDING", index=True
    )
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    suspension_reason: Mapped[str | None] = mapped_column(String(300), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_lima, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=now_lima, onupdate=now_lima, nullable=False
    )

    district: Mapped["District | None"] = relationship("District", back_populates="users")
    verification_record: Mapped["VerificationRecord | None"] = relationship(
        "VerificationRecord", back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    producer_profile: Mapped["ProducerProfile | None"] = relationship(
        "ProducerProfile", back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    harvests: Mapped[list["Harvest"]] = relationship(
        "Harvest", back_populates="producer", foreign_keys="Harvest.producer_id"
    )


class VerificationRecord(Base):
    __tablename__ = "verification_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    dni_number: Mapped[str] = mapped_column(String(8), nullable=False)
    dni_photo_filename: Mapped[str] = mapped_column(String(120), nullable=False)
    selfie_photo_filename: Mapped[str] = mapped_column(String(120), nullable=False)
    liveness_challenge: Mapped[str] = mapped_column(String(120), nullable=False)
    liveness_passed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    face_score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    capture_mode: Mapped[str] = mapped_column(String(40), nullable=False, default="LIVE_WEBCAM_BETA")
    client_metadata: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    consent_accepted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    verified_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_lima, nullable=False)

    user: Mapped["User"] = relationship("User", back_populates="verification_record")


class ProducerProfile(Base):
    __tablename__ = "producer_profiles"
    __table_args__ = (
        CheckConstraint("experience_years >= 0", name="ck_producer_experience"),
        CheckConstraint("rating_avg >= 0 AND rating_avg <= 5", name="ck_producer_rating_avg"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    farm_name: Mapped[str] = mapped_column(String(140), nullable=False, default="")
    community_name: Mapped[str] = mapped_column(String(140), nullable=False, default="")
    ruc: Mapped[str | None] = mapped_column(String(11), nullable=True)
    bio: Mapped[str] = mapped_column(Text, nullable=False, default="")
    experience_years: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    hectares: Mapped[float | None] = mapped_column(Float, nullable=True)
    address_reference: Mapped[str] = mapped_column(String(220), nullable=False, default="")
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    delivery_modes: Mapped[str] = mapped_column(
        String(160), nullable=False, default="RECOJO_CHACRA,ENTREGA_MERCADO"
    )
    payment_methods: Mapped[str] = mapped_column(
        String(160), nullable=False, default="EFECTIVO,YAPE,PLIN"
    )
    farm_photos_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    rating_avg: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    rating_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    completed_deals_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=now_lima, onupdate=now_lima, nullable=False
    )

    user: Mapped["User"] = relationship("User", back_populates="producer_profile")


class Harvest(Base):
    __tablename__ = "harvests"
    __table_args__ = (
        CheckConstraint("price_per_unit > 0", name="ck_harvests_price_positive"),
        CheckConstraint("available_quantity >= 0", name="ck_harvests_qty_nonneg"),
        CheckConstraint("min_order_quantity > 0", name="ck_harvests_min_order_pos"),
        CheckConstraint("status IN ('ACTIVE', 'PAUSED', 'SOLD_OUT', 'REMOVED')", name="ck_harvests_status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    producer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id"), nullable=False, index=True)
    district_id: Mapped[int] = mapped_column(ForeignKey("districts.id"), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    variety: Mapped[str] = mapped_column(String(100), nullable=False, default="")
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    unit_type: Mapped[str] = mapped_column(String(30), nullable=False, default="kg")
    unit_weight_kg: Mapped[float | None] = mapped_column(Float, nullable=True)
    price_per_unit: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    available_quantity: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    min_order_quantity: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=Decimal("1"))
    harvest_date: Mapped[date] = mapped_column(Date, nullable=False)
    quality_grade: Mapped[str] = mapped_column(String(40), nullable=False, default="Primera")
    delivery_modes: Mapped[str] = mapped_column(
        String(160), nullable=False, default="RECOJO_CHACRA,ENTREGA_MERCADO"
    )
    payment_methods: Mapped[str] = mapped_column(
        String(160), nullable=False, default="EFECTIVO,YAPE,PLIN"
    )
    features_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    is_negotiable: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="ACTIVE", index=True)
    views_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    inquiries_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_lima, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=now_lima, onupdate=now_lima, nullable=False
    )

    producer: Mapped["User"] = relationship("User", back_populates="harvests", foreign_keys=[producer_id])
    category: Mapped["Category"] = relationship("Category", back_populates="harvests")
    district: Mapped["District"] = relationship("District", back_populates="harvests")
    images: Mapped[list["HarvestImage"]] = relationship(
        "HarvestImage",
        back_populates="harvest",
        cascade="all, delete-orphan",
        order_by="HarvestImage.sort_order",
    )
    inquiries: Mapped[list["ContactInquiry"]] = relationship("ContactInquiry", back_populates="harvest")


class HarvestImage(Base):
    __tablename__ = "harvest_images"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    harvest_id: Mapped[int] = mapped_column(ForeignKey("harvests.id", ondelete="CASCADE"), nullable=False, index=True)
    image_url: Mapped[str] = mapped_column(String(255), nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_lima, nullable=False)

    harvest: Mapped["Harvest"] = relationship("Harvest", back_populates="images")


class ContactInquiry(Base):
    __tablename__ = "contact_inquiries"
    __table_args__ = (
        CheckConstraint("requested_quantity > 0", name="ck_inquiry_qty_pos"),
        CheckConstraint("channel IN ('WHATSAPP', 'CALL')", name="ck_inquiry_channel"),
        CheckConstraint(
            "status IN ('CONTACTED', 'AGREED', 'COMPLETED', 'CANCELLED')",
            name="ck_inquiry_status",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    harvest_id: Mapped[int] = mapped_column(ForeignKey("harvests.id"), nullable=False, index=True)
    buyer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    producer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    requested_quantity: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    offered_unit_price: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    estimated_total_pen: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    preferred_delivery: Mapped[str] = mapped_column(String(60), nullable=False, default="RECOJO_CHACRA")
    preferred_payment: Mapped[str] = mapped_column(String(60), nullable=False, default="YAPE")
    message: Mapped[str] = mapped_column(String(500), nullable=False, default="")
    channel: Mapped[str] = mapped_column(String(20), nullable=False, default="WHATSAPP")
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="CONTACTED", index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_lima, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=now_lima, onupdate=now_lima, nullable=False
    )

    harvest: Mapped["Harvest"] = relationship("Harvest", back_populates="inquiries")
    buyer: Mapped["User"] = relationship("User", foreign_keys=[buyer_id])
    producer: Mapped["User"] = relationship("User", foreign_keys=[producer_id])
    review: Mapped["Review | None"] = relationship("Review", back_populates="inquiry", uselist=False)


class Review(Base):
    __tablename__ = "reviews"
    __table_args__ = (
        CheckConstraint("rating >= 1 AND rating <= 5", name="ck_review_rating_range"),
        UniqueConstraint("inquiry_id", name="uq_review_per_inquiry"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    inquiry_id: Mapped[int] = mapped_column(ForeignKey("contact_inquiries.id"), nullable=False)
    producer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    buyer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    rating: Mapped[int] = mapped_column(Integer, nullable=False)
    comment: Mapped[str] = mapped_column(String(500), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_lima, nullable=False)

    inquiry: Mapped["ContactInquiry"] = relationship("ContactInquiry", back_populates="review")
    producer: Mapped["User"] = relationship("User", foreign_keys=[producer_id])
    buyer: Mapped["User"] = relationship("User", foreign_keys=[buyer_id])


class FraudReport(Base):
    __tablename__ = "fraud_reports"
    __table_args__ = (
        CheckConstraint(
            "reason IN ('ESTAFADOR_PAGO', 'PRODUCTO_FALSO', 'SUPLANTACION_IDENTIDAD', 'NO_ENTREGO_PEDIDO', 'PRECIO_ENGANOSO', 'OTRO')",
            name="ck_fraud_report_reason",
        ),
        CheckConstraint(
            "status IN ('OPEN', 'REVIEWED_DISMISSED', 'ACTION_SUSPENDED', 'ACTION_BANNED')",
            name="ck_fraud_report_status",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    reporter_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    reported_user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    harvest_id: Mapped[int | None] = mapped_column(ForeignKey("harvests.id"), nullable=True)
    reason: Mapped[str] = mapped_column(String(40), nullable=False)
    details: Mapped[str] = mapped_column(Text, nullable=False)
    evidence_image_url: Mapped[str | None] = mapped_column(String(255), nullable=True)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="OPEN", index=True)
    admin_notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    resolved_by_admin_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_lima, nullable=False)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    reporter: Mapped["User"] = relationship("User", foreign_keys=[reporter_id])
    reported_user: Mapped["User"] = relationship("User", foreign_keys=[reported_user_id])
    harvest: Mapped["Harvest | None"] = relationship("Harvest", foreign_keys=[harvest_id])
    resolved_by_admin: Mapped["User | None"] = relationship("User", foreign_keys=[resolved_by_admin_id])


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    actor_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)
    action: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    entity_type: Mapped[str] = mapped_column(String(50), nullable=False)
    entity_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    details: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_lima, nullable=False)


class SystemSetting(Base):
    __tablename__ = "system_settings"

    key: Mapped[str] = mapped_column(String(80), primary_key=True)
    value: Mapped[str] = mapped_column(String(255), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=now_lima, onupdate=now_lima, nullable=False
    )
