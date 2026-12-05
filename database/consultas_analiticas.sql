-- =============================================================================
-- PapaMarket Mantaro — Consultas SQL Analíticas y Verificación de Índices (CES02N2)
-- Motor: PostgreSQL 16 | Zona horaria: America/Lima | Moneda: PEN | Unidad: kg
-- =============================================================================

-- 1. Catálogo activo de variedades de papa con stock disponible y equivalencia en sacos (50 kg)
SELECT
    p.id,
    p.name AS variedad_papa,
    c.name AS tipo_papa,
    d.name AS distrito_origen,
    d.altitude_masl AS altitud_msnm,
    p.price_per_kg_pen AS precio_kg_pen,
    ROUND(p.price_per_kg_pen * 50, 2) AS precio_saco_50kg_pen,
    COALESCE(SUM(CASE WHEN l.status = 'DISPONIBLE' THEN l.available_kg ELSE 0 END), 0) AS stock_disponible_kg,
    FLOOR(COALESCE(SUM(CASE WHEN l.status = 'DISPONIBLE' THEN l.available_kg ELSE 0 END), 0) / 50) AS sacos_disponibles,
    p.reorder_point_kg AS punto_reposicion_kg,
    CASE
        WHEN COALESCE(SUM(CASE WHEN l.status = 'DISPONIBLE' THEN l.available_kg ELSE 0 END), 0) <= p.reorder_point_kg
        THEN 'REPONER'
        ELSE 'STOCK_SUFICIENTE'
    END AS alerta_reposicion
FROM products p
JOIN crop_categories c ON c.id = p.category_id
JOIN districts d ON d.id = p.district_id
LEFT JOIN inventory_lots l ON l.product_id = p.id
WHERE p.is_active = TRUE
GROUP BY p.id, c.name, d.name, d.altitude_masl
ORDER BY alerta_reposicion ASC, stock_disponible_kg DESC;

-- 2. Volumen comercial (GMV en PEN) y kilogramos vendidos por distrito productor del Valle del Mantaro
SELECT
    d.name AS distrito,
    d.province AS provincia,
    COUNT(DISTINCT o.id) AS total_pedidos,
    ROUND(SUM(oi.quantity_kg), 2) AS volumen_vendido_kg,
    ROUND(SUM(oi.line_total_pen), 2) AS ventas_pen
FROM orders o
JOIN order_items oi ON oi.order_id = o.id
JOIN products p ON p.id = oi.product_id
JOIN districts d ON d.id = p.district_id
WHERE o.status <> 'CANCELADO'
GROUP BY d.name, d.province
ORDER BY ventas_pen DESC;

-- 3. Control de merma poscosecha por lote de papa y porcentaje de pérdida
SELECT
    l.lot_code,
    p.name AS variedad_papa,
    l.initial_kg,
    l.available_kg,
    l.reserved_kg,
    l.sold_kg,
    l.merma_kg,
    ROUND((l.merma_kg / NULLIF(l.initial_kg, 0)) * 100, 2) AS tasa_merma_pct,
    l.storage_location
FROM inventory_lots l
JOIN products p ON p.id = l.product_id
ORDER BY tasa_merma_pct DESC, l.harvest_date DESC;

-- 4. Trazabilidad completa de Kardex por lote (auditoría CG05N2)
SELECT
    im.created_at AT TIME ZONE 'America/Lima' AS fecha_lima,
    l.lot_code,
    p.name AS variedad_papa,
    im.movement_type,
    im.quantity_kg,
    im.reason,
    u.full_name AS responsable
FROM inventory_movements im
JOIN inventory_lots l ON l.id = im.lot_id
JOIN products p ON p.id = l.product_id
JOIN users u ON u.id = im.performed_by_id
ORDER BY im.created_at DESC
LIMIT 50;

-- 5. Demanda histórica agregada y estacionalidad mensual por variedad de papa (insumo OE04)
SELECT
    crop_name AS variedad_papa,
    month AS mes,
    ROUND(AVG(demand_kg), 2) AS demanda_promedio_kg,
    ROUND(AVG(avg_price_pen_kg), 2) AS precio_promedio_pen_kg
FROM historical_demand
GROUP BY crop_name, month
ORDER BY crop_name, mes;

-- 6. Verificación de uso de índices compuestos (optimización CES02N2)
EXPLAIN ANALYZE
SELECT p.id, p.name, p.price_per_kg_pen
FROM products p
WHERE p.is_active = TRUE AND p.category_id = 1 AND p.district_id = 6;
