import csv
from decimal import Decimal, ROUND_HALF_UP
import io

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.security import require_roles
from app.models.entities import (
    AuditLog,
    CropCategory,
    District,
    HistoricalDemand,
    InventoryLot,
    InventoryMovement,
    Order,
    OrderItem,
    Product,
    User,
)
from app.schemas.analytics import (
    AnalyticsOverviewOut,
    CategoryKPI,
    DataQualityMetrics,
    DemandForecastOut,
    DistrictVolumeKPI,
    ForecastPointOut,
    HistoricalPointOut,
    LowStockAlertOut,
    ModelEvaluationOut,
)
from app.services.demand_analytics import SeriesPoint, run_demand_forecast

router = APIRouter(prefix="/analytics", tags=["Analítica de Datos y Demanda (OE04)"])


def _r2(val: Decimal | float) -> Decimal:
    return Decimal(str(val)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


@router.get("/overview", response_model=AnalyticsOverviewOut)
def get_analytics_overview(db: Session = Depends(get_db)):
    total_active_products = db.scalar(select(func.count(Product.id)).where(Product.is_active.is_(True))) or 0
    total_producers = db.scalar(select(func.count(User.id)).where(User.role == "PRODUCTOR", User.is_active.is_(True))) or 0
    total_buyers = db.scalar(select(func.count(User.id)).where(User.role == "COMPRADOR", User.is_active.is_(True))) or 0

    lots = db.scalars(
        select(InventoryLot).options(
            joinedload(InventoryLot.product).joinedload(Product.district),
            joinedload(InventoryLot.product).joinedload(Product.category),
        )
    ).unique().all()

    total_initial = sum((l.initial_kg for l in lots), Decimal("0.00"))
    total_avail = sum((l.available_kg for l in lots), Decimal("0.00"))
    total_reserved = sum((l.reserved_kg for l in lots), Decimal("0.00"))
    total_sold = sum((l.sold_kg for l in lots), Decimal("0.00"))
    total_merma = sum((l.merma_kg for l in lots), Decimal("0.00"))
    global_merma_pct = _r2((total_merma / total_initial) * Decimal("100")) if total_initial > 0 else Decimal("0.00")

    orders_full = db.scalars(
        select(Order).options(joinedload(Order.items).joinedload(OrderItem.product))
    ).unique().all()

    non_cancelled = [o for o in orders_full if o.status != "CANCELADO"]
    delivered = [o for o in orders_full if o.status == "ENTREGADO"]
    fulfillment_pct = _r2((len(delivered) / len(non_cancelled)) * 100.0) if non_cancelled else Decimal("0.00")

    gmv = _r2(sum((o.total_pen for o in non_cancelled), Decimal("0.00")))
    avg_order = _r2(gmv / len(non_cancelled)) if non_cancelled else Decimal("0.00")
    total_log = sum((o.estimated_logistics_pen for o in non_cancelled), Decimal("0.00"))
    avg_log_share = _r2((total_log / gmv) * Decimal("100")) if gmv > 0 else Decimal("0.00")

    # KPIs por distrito productor
    producing_districts = db.scalars(
        select(District).where(District.is_producing_zone.is_(True)).order_by(District.name.asc())
    ).all()
    products = db.scalars(
        select(Product).options(joinedload(Product.lots), joinedload(Product.category), joinedload(Product.district))
    ).unique().all()

    by_district: list[DistrictVolumeKPI] = []
    for d in producing_districts:
        d_prods = [p for p in products if p.district_id == d.id and p.is_active]
        d_avail = sum((l.available_kg for p in d_prods for l in p.lots if l.status == "DISPONIBLE"), Decimal("0.00"))
        d_vol = Decimal("0.00")
        d_gmv = Decimal("0.00")
        for o in orders_full:
            if o.status == "CANCELADO":
                continue
            for it in o.items:
                if it.product.district_id == d.id:
                    d_vol += it.quantity_kg
                    d_gmv += it.line_total_pen
        by_district.append(
            DistrictVolumeKPI(
                district_name=d.name,
                province=d.province,
                active_products=len(d_prods),
                available_kg=_r2(d_avail),
                orders_volume_kg=_r2(d_vol),
                gmv_pen=_r2(d_gmv),
            )
        )

    # KPIs por categoría agrícola
    categories = db.scalars(select(CropCategory).order_by(CropCategory.name.asc())).all()
    by_category: list[CategoryKPI] = []
    for c in categories:
        c_prods = [p for p in products if p.category_id == c.id and p.is_active]
        c_lots = [l for p in c_prods for l in p.lots]
        c_avail = sum((l.available_kg for l in c_lots if l.status == "DISPONIBLE"), Decimal("0.00"))
        avg_price = (
            _r2(sum((p.price_per_kg_pen for p in c_prods), Decimal("0.00")) / len(c_prods))
            if c_prods
            else Decimal("0.00")
        )
        c_init = sum((l.initial_kg for l in c_lots), Decimal("0.00"))
        c_merma = sum((l.merma_kg for l in c_lots), Decimal("0.00"))
        avg_merma = _r2((c_merma / c_init) * Decimal("100")) if c_init > 0 else c.default_merma_pct
        by_category.append(
            CategoryKPI(
                category_name=c.name,
                products_count=len(c_prods),
                available_kg=_r2(c_avail),
                avg_price_pen_kg=avg_price,
                avg_merma_pct=avg_merma,
            )
        )

    # Indicadores de calidad y trazabilidad de datos (CG05N2)
    lots_with_movements = db.scalar(select(func.count(func.distinct(InventoryMovement.lot_id)))) or 0
    lots_kardex_pct = _r2((lots_with_movements / len(lots)) * 100.0) if lots else Decimal("100.00")
    valid_priced = sum(1 for p in products if p.price_per_kg_pen > 0 and p.description and p.district_id)
    valid_pricing_pct = _r2((valid_priced / len(products)) * 100.0) if products else Decimal("100.00")
    completeness_pct = _r2((lots_kardex_pct + valid_pricing_pct) / Decimal("2"))
    total_audit = db.scalar(select(func.count(AuditLog.id))) or 0

    # Alertas de stock bajo respecto al punto de reposición PR (CE01N2 / CG05N2)
    low_stock_alerts: list[LowStockAlertOut] = []
    for p in products:
        if not p.is_active:
            continue
        p_avail = sum((l.available_kg for l in p.lots if l.status == "DISPONIBLE"), Decimal("0.00"))
        if p_avail <= p.reorder_point_kg:
            deficit = _r2(max(Decimal("0.00"), p.reorder_point_kg - p_avail))
            sacks_needed = max(1, int(((deficit + Decimal("150.00")) / Decimal("50.00")).to_integral_value(rounding=ROUND_HALF_UP)))
            low_stock_alerts.append(
                LowStockAlertOut(
                    product_id=p.id,
                    product_name=p.name,
                    variety=p.variety,
                    district_name=p.district.name,
                    available_kg=_r2(p_avail),
                    reorder_point_kg=_r2(p.reorder_point_kg),
                    deficit_kg=deficit,
                    recommended_sacks_50kg=sacks_needed,
                )
            )

    return AnalyticsOverviewOut(
        total_active_products=total_active_products,
        total_producers=total_producers,
        total_buyers=total_buyers,
        total_available_stock_kg=_r2(total_avail),
        total_reserved_stock_kg=_r2(total_reserved),
        total_sold_kg=_r2(total_sold),
        total_merma_kg=_r2(total_merma),
        global_merma_rate_pct=global_merma_pct,
        total_orders=len(orders_full),
        delivered_orders=len(delivered),
        fulfillment_rate_pct=fulfillment_pct,
        gross_merchandise_value_pen=gmv,
        avg_order_value_pen=avg_order,
        avg_logistics_share_pct=avg_log_share,
        low_stock_products_count=len(low_stock_alerts),
        low_stock_alerts=low_stock_alerts,
        by_district=by_district,
        by_category=by_category,
        data_quality=DataQualityMetrics(
            completeness_pct=completeness_pct,
            lots_with_kardex_pct=lots_kardex_pct,
            products_with_valid_pricing_pct=valid_pricing_pct,
            total_audit_events=total_audit,
            dataset_notice="Datos transaccionales en vivo de PapaMarket; series de demanda marcadas como dataset técnico de referencia.",
        ),
    )


@router.get("/crops")
def list_forecastable_crops(db: Session = Depends(get_db)):
    rows = db.execute(
        select(HistoricalDemand.crop_name, CropCategory.name, func.count(HistoricalDemand.id))
        .join(CropCategory, HistoricalDemand.category_id == CropCategory.id)
        .group_by(HistoricalDemand.crop_name, CropCategory.name)
        .order_by(HistoricalDemand.crop_name.asc())
    ).all()
    return [{"crop_name": r[0], "category_name": r[1], "observations": r[2]} for r in rows]


@router.get("/demand-forecast", response_model=DemandForecastOut)
def get_demand_forecast(
    crop_name: str = Query(default="Papa Blanca Yungay"),
    horizon_months: int = Query(default=4, ge=1, le=6),
    db: Session = Depends(get_db),
):
    rows = db.scalars(
        select(HistoricalDemand)
        .options(joinedload(HistoricalDemand.category))
        .where(HistoricalDemand.crop_name == crop_name)
        .order_by(HistoricalDemand.year.asc(), HistoricalDemand.month.asc())
    ).unique().all()

    if len(rows) < 4:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No existen suficientes datos históricos mensuales (>=4) para el cultivo '{crop_name}'.",
        )

    series = [
        SeriesPoint(
            year=r.year,
            month=r.month,
            demand_kg=float(r.demand_kg),
            avg_price_pen_kg=float(r.avg_price_pen_kg),
        )
        for r in rows
    ]
    result = run_demand_forecast(series, horizon_months=horizon_months)

    return DemandForecastOut(
        crop_name=crop_name,
        category_name=rows[0].category.name,
        district_scope=rows[0].district_name,
        horizon_months=horizon_months,
        selected_model_code=result["selected_model_code"],
        selected_model_name=result["selected_model_name"],
        trend_direction=result["trend_direction"],
        expected_next_month_kg=result["expected_next_month_kg"],
        expected_horizon_total_kg=result["expected_horizon_total_kg"],
        peak_season_months=result["peak_season_months"],
        historical=[
            HistoricalPointOut(
                period=f"{r.year:04d}-{r.month:02d}",
                year=r.year,
                month=r.month,
                demand_kg=r.demand_kg,
                avg_price_pen_kg=r.avg_price_pen_kg,
            )
            for r in rows
        ],
        forecast=[ForecastPointOut(**fp) for fp in result["forecast"]],
        model_comparison=[ModelEvaluationOut(**mc) for mc in result["model_comparison"]],
        data_source_label=rows[0].data_source_label,
        is_reference_dataset=rows[0].is_reference_dataset,
    )


@router.get("/audit-logs")
def list_audit_logs(
    limit: int = 50,
    _admin: User = Depends(require_roles("ADMIN")),
    db: Session = Depends(get_db),
):
    logs = db.scalars(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(min(limit, 200))).all()
    return [
        {
            "id": lg.id,
            "user_id": lg.user_id,
            "action": lg.action,
            "entity_type": lg.entity_type,
            "entity_id": lg.entity_id,
            "ip_address": lg.ip_address,
            "detail_json": lg.detail_json,
            "created_at": lg.created_at.isoformat(),
        }
        for lg in logs
    ]


@router.get("/export/orders.csv")
def export_orders_csv(
    _user: User = Depends(require_roles("ADMIN", "PRODUCTOR")),
    db: Session = Depends(get_db),
):
    """Exporta reporte comercial de pedidos en formato CSV UTF-8 (CG05N2)."""
    orders = db.scalars(
        select(Order).options(joinedload(Order.buyer), joinedload(Order.producer)).order_by(Order.created_at.desc())
    ).unique().all()

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "CodigoPedido",
            "Estado",
            "Comprador",
            "Productor",
            "VolumenKg",
            "SubtotalPEN",
            "LogisticaEstimadaPEN",
            "TotalPEN",
            "FechaCreacionLima",
        ]
    )
    for o in orders:
        writer.writerow(
            [
                o.order_code,
                o.status,
                o.buyer.full_name,
                o.producer.full_name,
                str(o.total_kg),
                str(o.subtotal_pen),
                str(o.estimated_logistics_pen),
                str(o.total_pen),
                o.created_at.isoformat(),
            ]
        )

    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="agromarket_mantaro_pedidos.csv"'},
    )
