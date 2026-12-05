from decimal import Decimal, ROUND_HALF_UP
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.security import get_current_user
from app.core.time_utils import now_lima
from app.models.entities import (
    InventoryLot,
    Market,
    Order,
    OrderItem,
    Product,
    RouteDistance,
    User,
)
from app.schemas.orders import OrderCreateRequest, OrderItemOut, OrderOut, OrderStatusUpdateRequest
from app.services.audit_service import record_audit_event
from app.services.inventory_service import (
    finalize_sale_for_order,
    release_stock_for_cancelled_order,
    reserve_stock_for_order,
)
from app.services.logistics_math import calculate_logistics_and_profitability

router = APIRouter(prefix="/orders", tags=["Pedidos y Despacho (OE02)"])

VALID_TRANSITIONS: dict[str, set[str]] = {
    "PENDIENTE": {"CONFIRMADO", "CANCELADO"},
    "CONFIRMADO": {"EN_PREPARACION", "EN_TRANSITO", "CANCELADO"},
    "EN_PREPARACION": {"EN_TRANSITO", "CANCELADO"},
    "EN_TRANSITO": {"ENTREGADO", "CANCELADO"},
    "ENTREGADO": set(),
    "CANCELADO": set(),
}


def _r2(val: Decimal) -> Decimal:
    return val.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _serialize_order(o: Order) -> OrderOut:
    return OrderOut(
        id=o.id,
        order_code=o.order_code,
        buyer_id=o.buyer_id,
        buyer_name=o.buyer.full_name,
        producer_id=o.producer_id,
        producer_name=o.producer.full_name,
        destination_market_id=o.destination_market_id,
        destination_market_name=o.destination_market.name if o.destination_market else None,
        delivery_address=o.delivery_address,
        status=o.status,
        transporter_name=o.transporter_name,
        vehicle_plate=o.vehicle_plate,
        dispatch_guide_code=o.dispatch_guide_code,
        subtotal_pen=o.subtotal_pen,
        estimated_logistics_pen=o.estimated_logistics_pen,
        total_pen=o.total_pen,
        total_kg=o.total_kg,
        notes=o.notes,
        items=[
            OrderItemOut(
                id=it.id,
                product_id=it.product_id,
                product_name=it.product.name,
                lot_id=it.lot_id,
                lot_code=it.lot.lot_code,
                quantity_kg=it.quantity_kg,
                unit_price_pen=it.unit_price_pen,
                line_total_pen=it.line_total_pen,
            )
            for it in o.items
        ],
        created_at=o.created_at,
        updated_at=o.updated_at,
    )


def _load_order(db: Session, order_id: int) -> Order | None:
    stmt = (
        select(Order)
        .options(
            joinedload(Order.buyer),
            joinedload(Order.producer),
            joinedload(Order.destination_market),
            joinedload(Order.items).joinedload(OrderItem.product),
            joinedload(Order.items).joinedload(OrderItem.lot),
        )
        .where(Order.id == order_id)
    )
    return db.scalars(stmt).unique().first()


@router.get("", response_model=list[OrderOut])
def list_orders(
    status_filter: str | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Order)
        .options(
            joinedload(Order.buyer),
            joinedload(Order.producer),
            joinedload(Order.destination_market),
            joinedload(Order.items).joinedload(OrderItem.product),
            joinedload(Order.items).joinedload(OrderItem.lot),
        )
        .order_by(Order.created_at.desc())
    )
    if current_user.role == "COMPRADOR":
        stmt = stmt.where(Order.buyer_id == current_user.id)
    elif current_user.role == "PRODUCTOR":
        stmt = stmt.where(Order.producer_id == current_user.id)

    if status_filter:
        stmt = stmt.where(Order.status == status_filter)

    orders = db.scalars(stmt).unique().all()
    return [_serialize_order(o) for o in orders]


@router.post("", response_model=OrderOut, status_code=status.HTTP_201_CREATED)
def create_order(
    payload: OrderCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role not in ("COMPRADOR", "ADMIN"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Solo compradores o administradores pueden generar pedidos de compra.",
        )

    # Validar lotes, stock, pedido mínimo y unicidad de productor por orden
    resolved_lines: list[tuple[InventoryLot, Product, Decimal, Decimal]] = []
    producer_ids: set[int] = set()
    origin_district_id: int | None = None

    for item_in in payload.items:
        lot = db.scalars(
            select(InventoryLot)
            .options(joinedload(InventoryLot.product).joinedload(Product.district))
            .where(InventoryLot.id == item_in.lot_id)
        ).first()
        if lot is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Lote de inventario #{item_in.lot_id} no encontrado.",
            )
        product = lot.product
        if not product.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"El producto '{product.name}' ya no se encuentra activo.",
            )
        if item_in.quantity_kg < product.min_order_kg:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"La cantidad mínima para '{product.name}' es {product.min_order_kg} kg.",
            )
        producer_ids.add(product.producer_id)
        origin_district_id = origin_district_id or product.district_id
        line_total = _r2(item_in.quantity_kg * product.price_per_kg_pen)
        resolved_lines.append((lot, product, item_in.quantity_kg, line_total))

    if len(producer_ids) > 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cada pedido debe corresponder a un único productor para gestionar el despacho y flete.",
        )

    producer_id = next(iter(producer_ids))
    subtotal = _r2(sum((ln[3] for ln in resolved_lines), Decimal("0.00")))
    total_kg = _r2(sum((ln[2] for ln in resolved_lines), Decimal("0.00")))

    # Estimación logística automática si se selecciona un mercado destino
    estimated_logistics = Decimal("0.00")
    market: Market | None = None
    if payload.destination_market_id is not None:
        market = db.get(Market, payload.destination_market_id)
        if market is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mercado destino no encontrado.")
        route = db.scalar(
            select(RouteDistance).where(
                RouteDistance.origin_district_id == origin_district_id,
                RouteDistance.destination_market_id == market.id,
            )
        )
        dist_km = route.distance_km if route else Decimal("25.00")
        est_hrs = route.estimated_hours if route else Decimal("0.60")
        toll = route.toll_cost_pen if route else Decimal("0.00")
        diff = route.road_difficulty_factor if route else Decimal("1.05")
        vehicle = "CAMIONETA_RURAL" if total_kg <= Decimal("1500") else "CAMION_FURGON"
        avg_price = _r2(subtotal / total_kg)
        logistics_calc, _, _ = calculate_logistics_and_profitability(
            origin_district_name=resolved_lines[0][1].district.name,
            destination_market_name=market.name,
            distance_km_one_way=dist_km,
            estimated_hours_one_way=est_hrs,
            toll_cost_one_way_pen=toll,
            road_difficulty_factor=diff,
            market_commission_pct=market.commission_pct,
            unloading_fee_per_kg=market.unloading_fee_per_kg,
            quantity_kg=total_kg,
            vehicle_type=vehicle,
            sale_price_pen_kg=avg_price,
            production_cost_pen_kg=resolved_lines[0][1].production_cost_per_kg_pen,
            fuel_price_pen_gal=Decimal("16.50"),
            packaging_cost_per_kg=Decimal("0.08"),
            handling_cost_per_kg=Decimal("0.06"),
            merma_pct=Decimal("3.00"),
        )
        estimated_logistics = logistics_calc.direct_logistics_cost_pen

    order_code = f"PED-{now_lima().year}-{uuid.uuid4().hex[:6].upper()}"
    order = Order(
        order_code=order_code,
        buyer_id=current_user.id,
        producer_id=producer_id,
        destination_market_id=market.id if market else None,
        delivery_address=payload.delivery_address.strip(),
        status="PENDIENTE",
        subtotal_pen=subtotal,
        estimated_logistics_pen=estimated_logistics,
        total_pen=_r2(subtotal + estimated_logistics),
        total_kg=total_kg,
        notes=payload.notes.strip() if payload.notes else None,
    )
    db.add(order)
    db.flush()

    # Reserva atómica de inventario por cada lote
    for lot, product, qty_kg, line_total in resolved_lines:
        reserve_stock_for_order(
            db,
            lot=lot,
            quantity_kg=qty_kg,
            order_id=order.id,
            order_code=order.order_code,
            performed_by_id=current_user.id,
        )
        db.add(
            OrderItem(
                order_id=order.id,
                product_id=product.id,
                lot_id=lot.id,
                quantity_kg=qty_kg,
                unit_price_pen=product.price_per_kg_pen,
                line_total_pen=line_total,
            )
        )

    record_audit_event(
        db,
        action="ORDER_CREATED",
        entity_type="ORDER",
        entity_id=order.id,
        user_id=current_user.id,
        detail={
            "order_code": order.order_code,
            "total_kg": str(order.total_kg),
            "total_pen": str(order.total_pen),
        },
    )
    db.commit()
    return _serialize_order(_load_order(db, order.id))


@router.patch("/{order_id}/status", response_model=OrderOut)
def update_order_status(
    order_id: int,
    payload: OrderStatusUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = _load_order(db, order_id)
    if order is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pedido no encontrado.")

    is_buyer = order.buyer_id == current_user.id
    is_producer = order.producer_id == current_user.id
    is_admin = current_user.role == "ADMIN"

    if not (is_buyer or is_producer or is_admin):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="No tiene permisos sobre este pedido.")

    # Reglas de autorización por transición
    if payload.status == "CANCELADO":
        if is_buyer and order.status not in ("PENDIENTE", "CONFIRMADO"):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="El comprador solo puede cancelar pedidos en estado PENDIENTE o CONFIRMADO.",
            )
    else:
        if not (is_producer or is_admin):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Solo el productor o un administrador puede avanzar el estado logístico del pedido.",
            )

    allowed = VALID_TRANSITIONS.get(order.status, set())
    if payload.status not in allowed:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Transición de estado inválida: de {order.status} a {payload.status}.",
        )

    old_status = order.status
    order.status = payload.status
    if payload.transporter_name:
        order.transporter_name = payload.transporter_name.strip()
    if payload.vehicle_plate:
        order.vehicle_plate = payload.vehicle_plate.strip().upper()
    if payload.dispatch_guide_code:
        order.dispatch_guide_code = payload.dispatch_guide_code.strip().upper()

    if payload.status == "ENTREGADO":
        for item in order.items:
            finalize_sale_for_order(
                db,
                lot=item.lot,
                quantity_kg=item.quantity_kg,
                order_id=order.id,
                order_code=order.order_code,
                performed_by_id=current_user.id,
            )
    elif payload.status == "CANCELADO":
        for item in order.items:
            release_stock_for_cancelled_order(
                db,
                lot=item.lot,
                quantity_kg=item.quantity_kg,
                order_id=order.id,
                order_code=order.order_code,
                performed_by_id=current_user.id,
                reason=payload.reason,
            )

    record_audit_event(
        db,
        action="ORDER_STATUS_UPDATED",
        entity_type="ORDER",
        entity_id=order.id,
        user_id=current_user.id,
        detail={"from": old_status, "to": payload.status, "reason": payload.reason},
    )
    db.commit()
    return _serialize_order(_load_order(db, order.id))
