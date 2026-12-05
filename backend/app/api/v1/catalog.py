from datetime import timedelta
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.security import require_roles
from app.core.time_utils import now_lima
from app.models.entities import CropCategory, District, Market, Product, RouteDistance, User
from app.schemas.catalog import (
    CategoryOut,
    DistrictOut,
    LotSummaryOut,
    MarketOut,
    ProductCreateRequest,
    ProductOut,
    ProductUpdateRequest,
)
from app.services.audit_service import record_audit_event
from app.services.inventory_service import create_inventory_lot

router = APIRouter(tags=["Comercialización y Catálogo (OE01)"])


def _serialize_product(p: Product) -> ProductOut:
    active_lots = [l for l in p.lots if l.status == "DISPONIBLE" and l.available_kg > 0]
    total_avail = sum((l.available_kg for l in active_lots), Decimal("0.00"))
    sack_w = p.sack_weight_kg if p.sack_weight_kg and p.sack_weight_kg > 0 else Decimal("50.00")
    sacks_50 = int(total_avail // sack_w)
    return ProductOut(
        id=p.id,
        producer_id=p.producer_id,
        producer_name=p.producer.full_name,
        producer_organization=p.producer.organization_name,
        producer_phone=p.producer.phone,
        category_id=p.category_id,
        category_name=p.category.name,
        district_id=p.district_id,
        district_name=p.district.name,
        province_name=p.district.province,
        name=p.name,
        variety=p.variety,
        quality_grade=p.quality_grade,
        price_per_kg_pen=p.price_per_kg_pen,
        production_cost_per_kg_pen=p.production_cost_per_kg_pen,
        min_order_kg=p.min_order_kg,
        sack_weight_kg=sack_w,
        reorder_point_kg=p.reorder_point_kg,
        is_low_stock=total_avail <= p.reorder_point_kg,
        available_sacks_50kg=sacks_50,
        description=p.description,
        image_url=p.image_url,
        is_active=p.is_active,
        total_available_kg=total_avail,
        active_lots_count=len(active_lots),
        lots=[LotSummaryOut.model_validate(l) for l in p.lots],
        created_at=p.created_at,
    )


@router.get("/reference/districts", response_model=list[DistrictOut])
def list_districts(producing_only: bool = False, db: Session = Depends(get_db)):
    stmt = select(District).order_by(District.is_producing_zone.desc(), District.name.asc())
    if producing_only:
        stmt = stmt.where(District.is_producing_zone.is_(True))
    return list(db.scalars(stmt).all())


@router.get("/reference/markets", response_model=list[MarketOut])
def list_markets(db: Session = Depends(get_db)):
    markets = db.scalars(select(Market).options(joinedload(Market.district)).order_by(Market.id.asc())).all()
    return [
        MarketOut(
            id=m.id,
            name=m.name,
            market_type=m.market_type,
            district_id=m.district_id,
            district_name=m.district.name,
            commission_pct=m.commission_pct,
            unloading_fee_per_kg=m.unloading_fee_per_kg,
            notes=m.notes,
        )
        for m in markets
    ]


@router.get("/reference/categories", response_model=list[CategoryOut])
def list_categories(db: Session = Depends(get_db)):
    return list(db.scalars(select(CropCategory).order_by(CropCategory.name.asc())).all())


@router.get("/reference/routes")
def list_routes(origin_district_id: int | None = None, db: Session = Depends(get_db)):
    stmt = select(RouteDistance).options(
        joinedload(RouteDistance.origin_district),
        joinedload(RouteDistance.destination_market),
    )
    if origin_district_id is not None:
        stmt = stmt.where(RouteDistance.origin_district_id == origin_district_id)
    routes = db.scalars(stmt.order_by(RouteDistance.distance_km.asc())).all()
    return [
        {
            "id": r.id,
            "origin_district_id": r.origin_district_id,
            "origin_district_name": r.origin_district.name,
            "destination_market_id": r.destination_market_id,
            "destination_market_name": r.destination_market.name,
            "distance_km": str(r.distance_km),
            "estimated_hours": str(r.estimated_hours),
            "toll_cost_pen": str(r.toll_cost_pen),
            "road_difficulty_factor": str(r.road_difficulty_factor),
        }
        for r in routes
    ]


@router.get("/products", response_model=list[ProductOut])
def list_products(
    search: str | None = Query(default=None, max_length=100),
    category_id: int | None = None,
    district_id: int | None = None,
    quality_grade: str | None = None,
    max_price_pen: Decimal | None = None,
    only_available: bool = False,
    producer_id: int | None = None,
    db: Session = Depends(get_db),
):
    stmt = (
        select(Product)
        .options(
            joinedload(Product.producer),
            joinedload(Product.category),
            joinedload(Product.district),
            joinedload(Product.lots),
        )
        .where(Product.is_active.is_(True))
        .order_by(Product.created_at.desc())
    )
    if category_id is not None:
        stmt = stmt.where(Product.category_id == category_id)
    if district_id is not None:
        stmt = stmt.where(Product.district_id == district_id)
    if quality_grade:
        stmt = stmt.where(Product.quality_grade == quality_grade)
    if max_price_pen is not None:
        stmt = stmt.where(Product.price_per_kg_pen <= max_price_pen)
    if producer_id is not None:
        stmt = stmt.where(Product.producer_id == producer_id)

    products = list(db.scalars(stmt).unique().all())
    if search:
        q = search.lower().strip()
        products = [
            p
            for p in products
            if q in p.name.lower()
            or q in p.variety.lower()
            or q in p.description.lower()
            or q in p.district.name.lower()
        ]

    serialized = [_serialize_product(p) for p in products]
    if only_available:
        serialized = [p for p in serialized if p.total_available_kg > 0]
    return serialized


@router.get("/products/{product_id}", response_model=ProductOut)
def get_product(product_id: int, db: Session = Depends(get_db)):
    stmt = (
        select(Product)
        .options(
            joinedload(Product.producer),
            joinedload(Product.category),
            joinedload(Product.district),
            joinedload(Product.lots),
        )
        .where(Product.id == product_id)
    )
    product = db.scalars(stmt).unique().first()
    if product is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Producto agrícola no encontrado.")
    return _serialize_product(product)


@router.post("/products", response_model=ProductOut, status_code=status.HTTP_201_CREATED)
def create_product(
    payload: ProductCreateRequest,
    current_user: User = Depends(require_roles("PRODUCTOR", "ADMIN")),
    db: Session = Depends(get_db),
):
    category = db.get(CropCategory, payload.category_id)
    if category is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Categoría agrícola no encontrada.")
    district = db.get(District, payload.district_id)
    if district is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Distrito de origen no encontrado.")

    default_images = {
        "papa-blanca": "/images/papa-yungay.jpg",
        "papa-color": "/images/papa-canchan.jpg",
        "papa-amarilla": "/images/papa-amarilla.jpg",
        "papa-nativa": "/images/papa-nativa.jpg",
    }
    product = Product(
        producer_id=current_user.id,
        category_id=category.id,
        district_id=district.id,
        name=payload.name.strip(),
        variety=payload.variety.strip(),
        quality_grade=payload.quality_grade,
        price_per_kg_pen=payload.price_per_kg_pen,
        production_cost_per_kg_pen=payload.production_cost_per_kg_pen,
        min_order_kg=payload.min_order_kg,
        sack_weight_kg=Decimal("50.00"),
        reorder_point_kg=payload.reorder_point_kg,
        description=payload.description.strip(),
        image_url=payload.image_url or default_images.get(category.slug, "/images/papa-yungay.jpg"),
        is_active=True,
    )
    db.add(product)
    db.flush()
    db.refresh(product)

    if payload.initial_lot_kg is not None:
        harvest_dt = payload.harvest_date or now_lima().date()
        expiry_dt = harvest_dt + timedelta(days=category.storage_days_typical)
        create_inventory_lot(
            db,
            product=product,
            harvest_date=harvest_dt,
            expiry_date=expiry_dt,
            initial_kg=payload.initial_lot_kg,
            storage_location=payload.storage_location or f"Acopio {district.name}",
            performed_by_id=current_user.id,
        )

    record_audit_event(
        db,
        action="PRODUCT_CREATED",
        entity_type="PRODUCT",
        entity_id=product.id,
        user_id=current_user.id,
        detail={"name": product.name, "price_per_kg_pen": str(product.price_per_kg_pen)},
    )
    db.commit()

    return get_product(product.id, db)


@router.patch("/products/{product_id}", response_model=ProductOut)
def update_product(
    product_id: int,
    payload: ProductUpdateRequest,
    current_user: User = Depends(require_roles("PRODUCTOR", "ADMIN")),
    db: Session = Depends(get_db),
):
    product = db.get(Product, product_id)
    if product is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Producto agrícola no encontrado.")
    if current_user.role != "ADMIN" and product.producer_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Solo el productor propietario o un administrador puede modificar este producto.",
        )

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(product, field, value.strip() if isinstance(value, str) else value)

    record_audit_event(
        db,
        action="PRODUCT_UPDATED",
        entity_type="PRODUCT",
        entity_id=product.id,
        user_id=current_user.id,
        detail=updates,
    )
    db.commit()
    return get_product(product.id, db)
