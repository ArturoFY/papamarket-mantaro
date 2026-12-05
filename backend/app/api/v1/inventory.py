from decimal import Decimal, ROUND_HALF_UP
import math

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.security import get_current_user, require_roles
from app.models.entities import InventoryLot, InventoryMovement, Order, OrderItem, Product, User
from app.schemas.inventory import (
    InventoryAdjustmentRequest,
    InventoryLotCreateRequest,
    InventoryLotDetailOut,
    InventoryMovementOut,
    LotTraceabilityOrderOut,
    LotTraceabilityOut,
    ReorderPointRequest,
    ReorderPointResponse,
    ReorderPointScenarioOut,
)
from app.services.audit_service import record_audit_event
from app.services.inventory_service import apply_manual_movement, create_inventory_lot

router = APIRouter(prefix="/inventory", tags=["Inventarios, Kardex, Reposición y Trazabilidad (OE02 / CE01N2)"])

Q2 = Decimal("0.01")


def _r2(val: Decimal) -> Decimal:
    return val.quantize(Q2, rounding=ROUND_HALF_UP)


def _serialize_lot(lot: InventoryLot) -> InventoryLotDetailOut:
    merma_rate = (
        (lot.merma_kg / lot.initial_kg * Decimal("100")).quantize(Q2, rounding=ROUND_HALF_UP)
        if lot.initial_kg > 0
        else Decimal("0.00")
    )
    return InventoryLotDetailOut(
        id=lot.id,
        product_id=lot.product_id,
        product_name=lot.product.name,
        variety=lot.product.variety,
        producer_id=lot.product.producer_id,
        producer_name=lot.product.producer.full_name,
        district_name=lot.product.district.name,
        lot_code=lot.lot_code,
        harvest_date=lot.harvest_date,
        expiry_date=lot.expiry_date,
        initial_kg=lot.initial_kg,
        available_kg=lot.available_kg,
        reserved_kg=lot.reserved_kg,
        sold_kg=lot.sold_kg,
        merma_kg=lot.merma_kg,
        storage_location=lot.storage_location,
        status=lot.status,
        merma_rate_pct=merma_rate,
        created_at=lot.created_at,
    )


@router.post("/reorder-point", response_model=ReorderPointResponse, summary="Modelo de Punto de Reposición PR = (D × L) + SS (CP09)")
def calculate_reorder_point(payload: ReorderPointRequest):
    """
    Calcula el Punto de Reposición de inventario de papa conforme a la rúbrica CE01N2:
        PR = (D × L) + SS
    donde D es la demanda diaria promedio (kg/día), L el tiempo de reposición (días) y SS el stock de seguridad (kg).
    Incluye comparación automática de 3 escenarios (Base, Menor demanda -30% y Retraso de proveedor +2 días).
    """

    def _eval_scenario(name: str, d: Decimal, l: Decimal, ss: Decimal) -> ReorderPointScenarioOut:
        pr = _r2((d * l) + ss)
        needs = payload.current_inventory_kg <= pr
        rec_kg = max(Decimal("0.00"), pr - payload.current_inventory_kg + (d * Decimal("2"))) if needs else Decimal("0.00")
        sacks = int(math.ceil(float(rec_kg / Decimal("50")))) if rec_kg > 0 else 0
        return ReorderPointScenarioOut(
            scenario_name=name,
            daily_demand_kg=_r2(d),
            lead_time_days=_r2(l),
            safety_stock_kg=_r2(ss),
            reorder_point_kg=pr,
            current_inventory_kg=_r2(payload.current_inventory_kg),
            decision="REPONER" if needs else "NO ACTIVAR REPOSICION",
            recommended_sacks_50kg=sacks,
        )

    pr_base = _r2((payload.daily_demand_kg * payload.lead_time_days) + payload.safety_stock_kg)
    days_remaining = _r2(payload.current_inventory_kg / payload.daily_demand_kg)
    needs_reorder = payload.current_inventory_kg <= pr_base
    deficit = _r2(max(Decimal("0.00"), pr_base - payload.current_inventory_kg))
    # Pedido sugerido para recuperar nivel por encima del PR + 3 días de cobertura
    recommended_kg = (
        _r2(deficit + (payload.daily_demand_kg * Decimal("3"))) if needs_reorder else Decimal("0.00")
    )
    recommended_sacks = int(math.ceil(float(recommended_kg / Decimal("50")))) if recommended_kg > 0 else 0

    if needs_reorder:
        explanation = (
            f"Inventario actual ({payload.current_inventory_kg} kg) <= Punto de Reposición ({pr_base} kg). "
            f"Quedan {days_remaining} días de cobertura: se recomienda iniciar reposición inmediata de "
            f"{recommended_kg} kg (~{recommended_sacks} sacos de 50 kg)."
        )
    else:
        explanation = (
            f"Inventario actual ({payload.current_inventory_kg} kg) > Punto de Reposición ({pr_base} kg). "
            f"Cobertura estimada de {days_remaining} días: no es necesario activar reposición todavía."
        )

    scenarios = [
        _eval_scenario("Escenario Base", payload.daily_demand_kg, payload.lead_time_days, payload.safety_stock_kg),
        _eval_scenario(
            "Menor demanda (-30%)",
            payload.daily_demand_kg * Decimal("0.70"),
            payload.lead_time_days,
            payload.safety_stock_kg,
        ),
        _eval_scenario(
            "Retraso logístico (+2 días)",
            payload.daily_demand_kg,
            payload.lead_time_days + Decimal("2"),
            payload.safety_stock_kg,
        ),
    ]

    return ReorderPointResponse(
        product_name=payload.product_name.strip(),
        formula="PR = (D × L) + SS",
        reorder_point_kg=pr_base,
        current_inventory_kg=_r2(payload.current_inventory_kg),
        days_of_stock_remaining=days_remaining,
        deficit_kg=deficit,
        recommended_order_kg=recommended_kg,
        recommended_sacks_50kg=recommended_sacks,
        decision="REPONER" if needs_reorder else "STOCK_SUFICIENTE",
        explanation=explanation,
        scenarios=scenarios,
    )


@router.get("/trace/{lot_code}", response_model=LotTraceabilityOut, summary="Trazabilidad completa de un lote de papa")
def trace_potato_lot(lot_code: str, db: Session = Depends(get_db)):
    """Consulta pública de trazabilidad de origen, cosecha, Kardex y despachos de un lote de papa."""
    lot = db.scalars(
        select(InventoryLot)
        .options(
            joinedload(InventoryLot.product).joinedload(Product.producer),
            joinedload(InventoryLot.product).joinedload(Product.district),
            joinedload(InventoryLot.product).joinedload(Product.category),
            joinedload(InventoryLot.movements).joinedload(InventoryMovement.performed_by),
        )
        .where(InventoryLot.lot_code == lot_code.strip().upper())
    ).unique().first()

    if lot is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No se encontró el lote de papa '{lot_code}'.",
        )

    order_items = db.scalars(
        select(OrderItem)
        .options(
            joinedload(OrderItem.order).joinedload(Order.buyer),
            joinedload(OrderItem.order).joinedload(Order.destination_market),
        )
        .where(OrderItem.lot_id == lot.id)
    ).unique().all()

    linked_orders = [
        LotTraceabilityOrderOut(
            order_code=it.order.order_code,
            status=it.order.status,
            quantity_kg=it.quantity_kg,
            buyer_name=it.order.buyer.full_name,
            destination_market_name=it.order.destination_market.name if it.order.destination_market else None,
            transporter_name=it.order.transporter_name,
            vehicle_plate=it.order.vehicle_plate,
            dispatch_guide_code=it.order.dispatch_guide_code,
            created_at=it.order.created_at,
        )
        for it in order_items
    ]

    movements_out = [
        InventoryMovementOut(
            id=m.id,
            lot_id=m.lot_id,
            lot_code=lot.lot_code,
            product_name=lot.product.name,
            movement_type=m.movement_type,
            quantity_kg=m.quantity_kg,
            reference_order_id=m.reference_order_id,
            reason=m.reason,
            performed_by_name=m.performed_by.full_name,
            created_at=m.created_at,
        )
        for m in lot.movements
    ]

    return LotTraceabilityOut(
        lot_code=lot.lot_code,
        product_name=lot.product.name,
        variety=lot.product.variety,
        category_name=lot.product.category.name,
        quality_grade=lot.product.quality_grade,
        producer_name=lot.product.producer.full_name,
        producer_organization=lot.product.producer.organization_name,
        origin_district=lot.product.district.name,
        origin_province=lot.product.district.province,
        origin_altitude_masl=lot.product.district.altitude_masl,
        harvest_date=lot.harvest_date,
        expiry_date=lot.expiry_date,
        storage_location=lot.storage_location,
        status=lot.status,
        initial_kg=lot.initial_kg,
        available_kg=lot.available_kg,
        reserved_kg=lot.reserved_kg,
        sold_kg=lot.sold_kg,
        merma_kg=lot.merma_kg,
        available_sacks_50kg=int(lot.available_kg // Decimal("50")),
        movements=movements_out,
        linked_orders=linked_orders,
    )


@router.get("/lots", response_model=list[InventoryLotDetailOut])
def list_inventory_lots(
    product_id: int | None = None,
    status_filter: str | None = None,
    mine_only: bool = False,
    current_user: User | None = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = (
        select(InventoryLot)
        .join(Product)
        .options(
            joinedload(InventoryLot.product).joinedload(Product.producer),
            joinedload(InventoryLot.product).joinedload(Product.district),
        )
        .order_by(InventoryLot.created_at.desc())
    )
    if product_id is not None:
        stmt = stmt.where(InventoryLot.product_id == product_id)
    if status_filter:
        stmt = stmt.where(InventoryLot.status == status_filter)
    if mine_only and current_user and current_user.role == "PRODUCTOR":
        stmt = stmt.where(Product.producer_id == current_user.id)

    lots = db.scalars(stmt).unique().all()
    return [_serialize_lot(l) for l in lots]


@router.post("/lots", response_model=InventoryLotDetailOut, status_code=status.HTTP_201_CREATED)
def create_lot(
    payload: InventoryLotCreateRequest,
    current_user: User = Depends(require_roles("PRODUCTOR", "ADMIN")),
    db: Session = Depends(get_db),
):
    product = db.scalars(
        select(Product)
        .options(joinedload(Product.district), joinedload(Product.producer))
        .where(Product.id == payload.product_id)
    ).first()
    if product is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Variedad de papa no encontrada.")
    if current_user.role != "ADMIN" and product.producer_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No puede registrar lotes para un producto de otro productor.",
        )

    lot = create_inventory_lot(
        db,
        product=product,
        harvest_date=payload.harvest_date,
        expiry_date=payload.expiry_date,
        initial_kg=payload.initial_kg,
        storage_location=payload.storage_location.strip(),
        performed_by_id=current_user.id,
    )
    record_audit_event(
        db,
        action="INVENTORY_LOT_CREATED",
        entity_type="INVENTORY_LOT",
        entity_id=lot.id,
        user_id=current_user.id,
        detail={"lot_code": lot.lot_code, "initial_kg": str(lot.initial_kg)},
    )
    db.commit()

    loaded = db.scalars(
        select(InventoryLot)
        .options(
            joinedload(InventoryLot.product).joinedload(Product.producer),
            joinedload(InventoryLot.product).joinedload(Product.district),
        )
        .where(InventoryLot.id == lot.id)
    ).first()
    return _serialize_lot(loaded)


@router.post("/lots/{lot_id}/movements", response_model=InventoryLotDetailOut)
def record_lot_movement(
    lot_id: int,
    payload: InventoryAdjustmentRequest,
    current_user: User = Depends(require_roles("PRODUCTOR", "ADMIN")),
    db: Session = Depends(get_db),
):
    lot = db.scalars(
        select(InventoryLot)
        .options(
            joinedload(InventoryLot.product).joinedload(Product.producer),
            joinedload(InventoryLot.product).joinedload(Product.district),
        )
        .where(InventoryLot.id == lot_id)
    ).first()
    if lot is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lote de inventario no encontrado.")
    if current_user.role != "ADMIN" and lot.product.producer_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Solo el productor propietario o un administrador puede ajustar este lote.",
        )

    apply_manual_movement(
        db,
        lot=lot,
        movement_type=payload.movement_type,
        quantity_kg=payload.quantity_kg,
        reason=payload.reason.strip(),
        performed_by_id=current_user.id,
    )
    record_audit_event(
        db,
        action=f"INVENTORY_{payload.movement_type}",
        entity_type="INVENTORY_LOT",
        entity_id=lot.id,
        user_id=current_user.id,
        detail={"quantity_kg": str(payload.quantity_kg), "reason": payload.reason},
    )
    db.commit()
    db.refresh(lot)
    return _serialize_lot(lot)


@router.get("/movements", response_model=list[InventoryMovementOut])
def list_movements(
    lot_id: int | None = None,
    limit: int = 50,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = (
        select(InventoryMovement)
        .options(
            joinedload(InventoryMovement.lot).joinedload(InventoryLot.product),
            joinedload(InventoryMovement.performed_by),
        )
        .order_by(InventoryMovement.created_at.desc())
        .limit(min(limit, 200))
    )
    if lot_id is not None:
        stmt = stmt.where(InventoryMovement.lot_id == lot_id)

    mvs = db.scalars(stmt).unique().all()
    if current_user.role == "PRODUCTOR":
        mvs = [m for m in mvs if m.lot.product.producer_id == current_user.id]

    return [
        InventoryMovementOut(
            id=m.id,
            lot_id=m.lot_id,
            lot_code=m.lot.lot_code,
            product_name=m.lot.product.name,
            movement_type=m.movement_type,
            quantity_kg=m.quantity_kg,
            reference_order_id=m.reference_order_id,
            reason=m.reason,
            performed_by_name=m.performed_by.full_name,
            created_at=m.created_at,
        )
        for m in mvs
    ]
