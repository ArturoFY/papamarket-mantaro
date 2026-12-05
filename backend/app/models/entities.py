from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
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
    """Distritos productores y destinos del Valle del Mantaro y corredores comerciales (3FN)."""

    __tablename__ = "districts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    province: Mapped[str] = mapped_column(String(100), nullable=False)
    department: Mapped[str] = mapped_column(String(80), nullable=False, default="Junín")
    altitude_masl: Mapped[int] = mapped_column(Integer, nullable=False, default=3250)
    is_producing_zone: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    latitude: Mapped[Decimal] = mapped_column(Numeric(9, 6), nullable=False)
    longitude: Mapped[Decimal] = mapped_column(Numeric(9, 6), nullable=False)

    __table_args__ = (
        UniqueConstraint("name", "province", name="uq_district_name_province"),
        Index("ix_districts_producing", "is_producing_zone", "province"),
    )


class Market(Base):
    """Mercados mayoristas y centros de acopio destino para comercialización y logística."""

    __tablename__ = "markets"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(140), nullable=False, unique=True)
    market_type: Mapped[str] = mapped_column(String(40), nullable=False)  # MAYORISTA | LOCAL | ACOPIO | REGIONAL
    district_id: Mapped[int] = mapped_column(ForeignKey("districts.id"), nullable=False)
    commission_pct: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False, default=Decimal("2.00"))
    unloading_fee_per_kg: Mapped[Decimal] = mapped_column(Numeric(8, 4), nullable=False, default=Decimal("0.0400"))
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    district: Mapped["District"] = relationship()


class RouteDistance(Base):
    """Matriz de rutas entre distritos productores y mercados destino."""

    __tablename__ = "route_distances"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    origin_district_id: Mapped[int] = mapped_column(ForeignKey("districts.id"), nullable=False)
    destination_market_id: Mapped[int] = mapped_column(ForeignKey("markets.id"), nullable=False)
    distance_km: Mapped[Decimal] = mapped_column(Numeric(8, 2), nullable=False)
    estimated_hours: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    toll_cost_pen: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=Decimal("0.00"))
    road_difficulty_factor: Mapped[Decimal] = mapped_column(Numeric(4, 2), nullable=False, default=Decimal("1.00"))

    origin_district: Mapped["District"] = relationship()
    destination_market: Mapped["Market"] = relationship()

    __table_args__ = (
        UniqueConstraint("origin_district_id", "destination_market_id", name="uq_route_origin_dest"),
        CheckConstraint("distance_km > 0", name="ck_route_distance_positive"),
        CheckConstraint("toll_cost_pen >= 0", name="ck_route_toll_nonneg"),
    )


class User(Base):
    """Usuarios del sistema con control de roles RBAC y consentimiento de privacidad (Ley 29733)."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(160), nullable=False, unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(20), nullable=False)
    phone: Mapped[str | None] = mapped_column(String(25), nullable=True)
    organization_name: Mapped[str | None] = mapped_column(String(140), nullable=True)
    district_id: Mapped[int | None] = mapped_column(ForeignKey("districts.id"), nullable=True)
    privacy_consent_accepted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    privacy_consent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=now_lima)

    district: Mapped["District | None"] = relationship()

    __table_args__ = (
        CheckConstraint("role IN ('PRODUCTOR', 'COMPRADOR', 'ADMIN')", name="ck_user_role"),
    )


class CropCategory(Base):
    """Categorías agrícolas normalizadas con parámetros de perecibilidad referencial."""

    __tablename__ = "crop_categories"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    slug: Mapped[str] = mapped_column(String(60), nullable=False, unique=True)
    name: Mapped[str] = mapped_column(String(80), nullable=False, unique=True)
    default_merma_pct: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False, default=Decimal("3.50"))
    storage_days_typical: Mapped[int] = mapped_column(Integer, nullable=False, default=15)


class Product(Base):
    """Oferta agrícola publicada por productores del Valle del Mantaro (precios en PEN por kg)."""

    __tablename__ = "products"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    producer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    category_id: Mapped[int] = mapped_column(ForeignKey("crop_categories.id"), nullable=False)
    district_id: Mapped[int] = mapped_column(ForeignKey("districts.id"), nullable=False)
    name: Mapped[str] = mapped_column(String(140), nullable=False)
    variety: Mapped[str] = mapped_column(String(100), nullable=False)
    quality_grade: Mapped[str] = mapped_column(String(20), nullable=False, default="PRIMERA")
    price_per_kg_pen: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    production_cost_per_kg_pen: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=Decimal("0.90"))
    min_order_kg: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=Decimal("50.00"))
    sack_weight_kg: Mapped[Decimal] = mapped_column(Numeric(6, 2), nullable=False, default=Decimal("50.00"))
    reorder_point_kg: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=Decimal("400.00"))
    description: Mapped[str] = mapped_column(Text, nullable=False)
    image_url: Mapped[str | None] = mapped_column(String(255), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=now_lima)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=now_lima, onupdate=now_lima
    )

    producer: Mapped["User"] = relationship()
    category: Mapped["CropCategory"] = relationship()
    district: Mapped["District"] = relationship()
    lots: Mapped[list["InventoryLot"]] = relationship(
        back_populates="product", cascade="all, delete-orphan", order_by="InventoryLot.harvest_date.desc()"
    )

    __table_args__ = (
        CheckConstraint("quality_grade IN ('EXTRA', 'PRIMERA', 'SEGUNDA', 'ORGANICA')", name="ck_product_grade"),
        CheckConstraint("price_per_kg_pen > 0", name="ck_product_price_pos"),
        CheckConstraint("production_cost_per_kg_pen >= 0", name="ck_product_cost_nonneg"),
        CheckConstraint("min_order_kg > 0", name="ck_product_min_order_pos"),
        CheckConstraint("reorder_point_kg >= 0", name="ck_product_reorder_nonneg"),
        Index("ix_products_filter", "is_active", "category_id", "district_id"),
        Index("ix_products_producer", "producer_id", "is_active"),
    )


class InventoryLot(Base):
    """Control de inventarios por lote físico de cosecha de papa expresado en kilogramos (OE02)."""

    __tablename__ = "inventory_lots"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), nullable=False)
    lot_code: Mapped[str] = mapped_column(String(50), nullable=False, unique=True)
    harvest_date: Mapped[date] = mapped_column(Date, nullable=False)
    expiry_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    initial_kg: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    available_kg: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    reserved_kg: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal("0.00"))
    sold_kg: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal("0.00"))
    merma_kg: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal("0.00"))
    storage_location: Mapped[str] = mapped_column(String(160), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="DISPONIBLE")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=now_lima)

    product: Mapped["Product"] = relationship(back_populates="lots")
    movements: Mapped[list["InventoryMovement"]] = relationship(
        back_populates="lot", cascade="all, delete-orphan", order_by="InventoryMovement.created_at.desc()"
    )

    __table_args__ = (
        CheckConstraint("initial_kg > 0", name="ck_lot_initial_pos"),
        CheckConstraint("available_kg >= 0", name="ck_lot_avail_nonneg"),
        CheckConstraint("reserved_kg >= 0", name="ck_lot_reserved_nonneg"),
        CheckConstraint("sold_kg >= 0", name="ck_lot_sold_nonneg"),
        CheckConstraint("merma_kg >= 0", name="ck_lot_merma_nonneg"),
        CheckConstraint("status IN ('DISPONIBLE', 'AGOTADO', 'VENCIDO', 'PAUSADO')", name="ck_lot_status"),
        Index("ix_lots_product_status", "product_id", "status"),
    )


class InventoryMovement(Base):
    """Kardex inmutable de movimientos de inventario de papa (trazabilidad CG05N2 / CES02N2)."""

    __tablename__ = "inventory_movements"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    lot_id: Mapped[int] = mapped_column(ForeignKey("inventory_lots.id"), nullable=False)
    movement_type: Mapped[str] = mapped_column(String(20), nullable=False)
    quantity_kg: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    reference_order_id: Mapped[int | None] = mapped_column(ForeignKey("orders.id"), nullable=True)
    reason: Mapped[str] = mapped_column(String(240), nullable=False)
    performed_by_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=now_lima)

    lot: Mapped["InventoryLot"] = relationship(back_populates="movements")
    performed_by: Mapped["User"] = relationship()

    __table_args__ = (
        CheckConstraint(
            "movement_type IN ('INGRESO', 'RESERVA', 'VENTA', 'LIBERACION', 'MERMA', 'AJUSTE')",
            name="ck_movement_type",
        ),
        CheckConstraint("quantity_kg > 0", name="ck_movement_qty_pos"),
        Index("ix_movements_lot_created", "lot_id", "created_at"),
    )


class Order(Base):
    """Pedidos comerciales de papa con trazabilidad de estados, transporte y flete en PEN."""

    __tablename__ = "orders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    order_code: Mapped[str] = mapped_column(String(40), nullable=False, unique=True)
    buyer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    producer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    destination_market_id: Mapped[int | None] = mapped_column(ForeignKey("markets.id"), nullable=True)
    delivery_address: Mapped[str] = mapped_column(String(240), nullable=False)
    status: Mapped[str] = mapped_column(String(25), nullable=False, default="PENDIENTE")
    transporter_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    vehicle_plate: Mapped[str | None] = mapped_column(String(25), nullable=True)
    dispatch_guide_code: Mapped[str | None] = mapped_column(String(50), nullable=True)
    subtotal_pen: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    estimated_logistics_pen: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal("0.00"))
    total_pen: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    total_kg: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=now_lima)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=now_lima, onupdate=now_lima
    )

    buyer: Mapped["User"] = relationship(foreign_keys=[buyer_id])
    producer: Mapped["User"] = relationship(foreign_keys=[producer_id])
    destination_market: Mapped["Market | None"] = relationship()
    items: Mapped[list["OrderItem"]] = relationship(back_populates="order", cascade="all, delete-orphan")

    __table_args__ = (
        CheckConstraint(
            "status IN ('PENDIENTE', 'CONFIRMADO', 'EN_PREPARACION', 'EN_TRANSITO', 'ENTREGADO', 'CANCELADO')",
            name="ck_order_status",
        ),
        CheckConstraint("total_kg > 0", name="ck_order_kg_pos"),
        CheckConstraint("total_pen >= 0", name="ck_order_total_nonneg"),
        Index("ix_orders_buyer_status", "buyer_id", "status"),
        Index("ix_orders_producer_status", "producer_id", "status"),
        Index("ix_orders_created", "created_at"),
    )


class OrderItem(Base):
    """Detalle de ítems por pedido vinculados a lotes específicos de inventario."""

    __tablename__ = "order_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"), nullable=False)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), nullable=False)
    lot_id: Mapped[int] = mapped_column(ForeignKey("inventory_lots.id"), nullable=False)
    quantity_kg: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    unit_price_pen: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    line_total_pen: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)

    order: Mapped["Order"] = relationship(back_populates="items")
    product: Mapped["Product"] = relationship()
    lot: Mapped["InventoryLot"] = relationship()

    __table_args__ = (
        CheckConstraint("quantity_kg > 0", name="ck_order_item_qty_pos"),
        CheckConstraint("unit_price_pen > 0", name="ck_order_item_price_pos"),
    )


class LogisticsSimulation(Base):
    """Historial persistido de simulaciones matemáticas de costos logísticos y rentabilidad (OE03)."""

    __tablename__ = "logistics_simulations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    product_name: Mapped[str] = mapped_column(String(140), nullable=False)
    origin_district_id: Mapped[int] = mapped_column(ForeignKey("districts.id"), nullable=False)
    destination_market_id: Mapped[int] = mapped_column(ForeignKey("markets.id"), nullable=False)
    quantity_kg: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    vehicle_type: Mapped[str] = mapped_column(String(50), nullable=False)
    sale_price_pen_kg: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    production_cost_pen_kg: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    total_logistics_cost_pen: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    unit_logistics_cost_pen: Mapped[Decimal] = mapped_column(Numeric(10, 4), nullable=False)
    net_profit_pen: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    net_margin_pct: Mapped[Decimal] = mapped_column(Numeric(7, 2), nullable=False)
    break_even_price_pen: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    viability_label: Mapped[str] = mapped_column(String(30), nullable=False)
    payload_json: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=now_lima)

    origin_district: Mapped["District"] = relationship()
    destination_market: Mapped["Market"] = relationship()


class HistoricalDemand(Base):
    """Serie histórica mensual de demanda agrícola por cultivo para pronósticos (OE04)."""

    __tablename__ = "historical_demand"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    crop_name: Mapped[str] = mapped_column(String(120), nullable=False)
    category_id: Mapped[int] = mapped_column(ForeignKey("crop_categories.id"), nullable=False)
    district_name: Mapped[str] = mapped_column(String(100), nullable=False, default="Valle del Mantaro")
    year: Mapped[int] = mapped_column(Integer, nullable=False)
    month: Mapped[int] = mapped_column(Integer, nullable=False)
    demand_kg: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    avg_price_pen_kg: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    data_source_label: Mapped[str] = mapped_column(
        String(180),
        nullable=False,
        default="Serie técnica de referencia para validación de prototipo (no sustituye datos oficiales SIEA/campo)",
    )
    is_reference_dataset: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    category: Mapped["CropCategory"] = relationship()

    __table_args__ = (
        UniqueConstraint("crop_name", "district_name", "year", "month", name="uq_hist_crop_period"),
        CheckConstraint("month >= 1 AND month <= 12", name="ck_hist_month"),
        CheckConstraint("demand_kg >= 0", name="ck_hist_demand_nonneg"),
        Index("ix_hist_crop_time", "crop_name", "year", "month"),
    )


class AuditLog(Base):
    """Bitácora inmutable de eventos críticos de seguridad y trazabilidad de negocio."""

    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    action: Mapped[str] = mapped_column(String(80), nullable=False)
    entity_type: Mapped[str] = mapped_column(String(60), nullable=False)
    entity_id: Mapped[str | None] = mapped_column(String(60), nullable=True)
    ip_address: Mapped[str | None] = mapped_column(String(64), nullable=True)
    detail_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=now_lima)

    __table_args__ = (Index("ix_audit_entity_created", "entity_type", "created_at"),)
