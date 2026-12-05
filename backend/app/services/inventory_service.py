"""
OE02 — Servicio transaccional ACID de gestión de inventarios agrícolas y Kardex por lote.
Garantiza que no exista sobreventa (available_kg >= 0) y registra trazabilidad inmutable.
"""

from datetime import date
from decimal import Decimal
import uuid

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.time_utils import now_lima
from app.models.entities import InventoryLot, InventoryMovement, Product


def generate_lot_code(district_name: str) -> str:
    prefix = "".join(ch for ch in district_name.upper() if ch.isalpha())[:3] or "MNT"
    year = now_lima().year
    suffix = uuid.uuid4().hex[:5].upper()
    return f"PAPA-{prefix}-{year}-{suffix}"


def _sync_lot_status(lot: InventoryLot) -> None:
    if lot.status == "PAUSADO":
        return
    if lot.expiry_date and lot.expiry_date < now_lima().date() and lot.available_kg > 0:
        lot.status = "VENCIDO"
    elif lot.available_kg <= 0 and lot.reserved_kg <= 0:
        lot.status = "AGOTADO"
    else:
        lot.status = "DISPONIBLE"


def create_inventory_lot(
    db: Session,
    *,
    product: Product,
    harvest_date: date,
    expiry_date: date | None,
    initial_kg: Decimal,
    storage_location: str,
    performed_by_id: int,
) -> InventoryLot:
    """Crea un nuevo lote físico de cosecha y registra su movimiento INGRESO en el Kardex."""
    if expiry_date and expiry_date < harvest_date:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="La fecha de vencimiento estimada no puede ser anterior a la fecha de cosecha.",
        )

    lot = InventoryLot(
        product_id=product.id,
        lot_code=generate_lot_code(product.district.name if product.district else "MNT"),
        harvest_date=harvest_date,
        expiry_date=expiry_date,
        initial_kg=initial_kg,
        available_kg=initial_kg,
        reserved_kg=Decimal("0.00"),
        sold_kg=Decimal("0.00"),
        merma_kg=Decimal("0.00"),
        storage_location=storage_location,
        status="DISPONIBLE",
    )
    db.add(lot)
    db.flush()

    db.add(
        InventoryMovement(
            lot_id=lot.id,
            movement_type="INGRESO",
            quantity_kg=initial_kg,
            reason=f"Registro inicial de cosecha en {storage_location}",
            performed_by_id=performed_by_id,
        )
    )
    _sync_lot_status(lot)
    return lot


def apply_manual_movement(
    db: Session,
    *,
    lot: InventoryLot,
    movement_type: str,
    quantity_kg: Decimal,
    reason: str,
    performed_by_id: int,
) -> InventoryMovement:
    """Registra ingresos adicionales, mermas poscosecha o ajustes de stock con validación estricta."""
    if movement_type == "INGRESO":
        lot.initial_kg += quantity_kg
        lot.available_kg += quantity_kg
    elif movement_type == "MERMA":
        if lot.available_kg < quantity_kg:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Stock disponible insuficiente ({lot.available_kg} kg) para registrar merma de {quantity_kg} kg.",
            )
        lot.available_kg -= quantity_kg
        lot.merma_kg += quantity_kg
    elif movement_type == "AJUSTE":
        if lot.available_kg < quantity_kg:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Stock disponible insuficiente ({lot.available_kg} kg) para ajustar salida de {quantity_kg} kg.",
            )
        lot.available_kg -= quantity_kg
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tipo de movimiento manual no soportado.",
        )

    _sync_lot_status(lot)
    mv = InventoryMovement(
        lot_id=lot.id,
        movement_type=movement_type,
        quantity_kg=quantity_kg,
        reason=reason,
        performed_by_id=performed_by_id,
    )
    db.add(mv)
    return mv


def reserve_stock_for_order(
    db: Session,
    *,
    lot: InventoryLot,
    quantity_kg: Decimal,
    order_id: int,
    order_code: str,
    performed_by_id: int,
) -> None:
    """Reserva atómicamente stock en un lote al crear un pedido."""
    if lot.status != "DISPONIBLE":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"El lote {lot.lot_code} no está disponible para compra (estado: {lot.status}).",
        )
    if lot.available_kg < quantity_kg:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Stock insuficiente en lote {lot.lot_code}. Disponible: {lot.available_kg} kg, solicitado: {quantity_kg} kg.",
        )

    lot.available_kg -= quantity_kg
    lot.reserved_kg += quantity_kg
    _sync_lot_status(lot)

    db.add(
        InventoryMovement(
            lot_id=lot.id,
            movement_type="RESERVA",
            quantity_kg=quantity_kg,
            reference_order_id=order_id,
            reason=f"Reserva automática por pedido {order_code}",
            performed_by_id=performed_by_id,
        )
    )


def finalize_sale_for_order(
    db: Session,
    *,
    lot: InventoryLot,
    quantity_kg: Decimal,
    order_id: int,
    order_code: str,
    performed_by_id: int,
) -> None:
    """Consolida stock reservado como vendido al marcar el pedido como ENTREGADO."""
    if lot.reserved_kg < quantity_kg:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Inconsistencia en stock reservado del lote {lot.lot_code}.",
        )
    lot.reserved_kg -= quantity_kg
    lot.sold_kg += quantity_kg
    _sync_lot_status(lot)

    db.add(
        InventoryMovement(
            lot_id=lot.id,
            movement_type="VENTA",
            quantity_kg=quantity_kg,
            reference_order_id=order_id,
            reason=f"Entrega confirmada del pedido {order_code}",
            performed_by_id=performed_by_id,
        )
    )


def release_stock_for_cancelled_order(
    db: Session,
    *,
    lot: InventoryLot,
    quantity_kg: Decimal,
    order_id: int,
    order_code: str,
    performed_by_id: int,
    reason: str | None = None,
) -> None:
    """Libera stock reservado y lo devuelve a disponible cuando un pedido es CANCELADO."""
    release_qty = min(lot.reserved_kg, quantity_kg)
    if release_qty <= 0:
        return
    lot.reserved_kg -= release_qty
    lot.available_kg += release_qty
    _sync_lot_status(lot)

    db.add(
        InventoryMovement(
            lot_id=lot.id,
            movement_type="LIBERACION",
            quantity_kg=release_qty,
            reference_order_id=order_id,
            reason=reason or f"Liberación de stock por cancelación del pedido {order_code}",
            performed_by_id=performed_by_id,
        )
    )
