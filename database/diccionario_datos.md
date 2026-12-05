# Diccionario de Datos y Normalización 3FN — PapaMarket Mantaro (CES02N2)

## 1. Modelo Conceptual, Lógico y Físico

El esquema relacional está implementado en **PostgreSQL 16** (ver [`schema.sql`](schema.sql)) con **13 tablas normalizadas en Tercera Forma Normal (3FN)**, restricciones `CHECK`, llaves únicas compuestas e índices de rendimiento.

```mermaid
erDiagram
    DISTRICTS ||--o{ USERS : reside_en
    DISTRICTS ||--o{ MARKETS : aloja
    DISTRICTS ||--o{ PRODUCTS : produce_papa
    DISTRICTS ||--o{ ROUTE_DISTANCES : origen
    MARKETS ||--o{ ROUTE_DISTANCES : destino
    CROP_CATEGORIES ||--o{ PRODUCTS : clasifica_tipo_papa
    CROP_CATEGORIES ||--o{ HISTORICAL_DEMAND : agrupa_serie
    USERS ||--o{ PRODUCTS : publica
    PRODUCTS ||--o{ INVENTORY_LOTS : divide_en_lotes
    INVENTORY_LOTS ||--o{ INVENTORY_MOVEMENTS : registra_kardex
    USERS ||--o{ ORDERS : compra_o_vende
    MARKETS ||--o{ ORDERS : mercado_destino
    ORDERS ||--|{ ORDER_ITEMS : detalla
    INVENTORY_LOTS ||--o{ ORDER_ITEMS : reserva_desde
    DISTRICTS ||--o{ LOGISTICS_SIMULATIONS : origen_sim
    MARKETS ||--o{ LOGISTICS_SIMULATIONS : destino_sim
    USERS ||--o{ AUDIT_LOGS : audita
```

---

## 2. Resumen de las 13 Tablas en 3FN

| # | Tabla | Propósito en el proceso agro-logístico de la papa | Restricciones e Índices clave |
|---:|---|---|---|
| 1 | `districts` | Distritos paperos del Mantaro y destinos con altitud y coordenadas GPS | `UNIQUE(name, province)`, `ix_districts_producing` |
| 2 | `markets` | Plazas mayoristas y acopios con comisión (%) y tarifa de descarga | `UNIQUE(name)`, `FK district_id` |
| 3 | `route_distances` | Distancias viales (km), horas, peajes y dificultad vial andina | `UNIQUE(origin_district_id, destination_market_id)`, `CHECK(distance_km > 0)` |
| 4 | `users` | Productores, compradores y administradores con consentimiento Ley 29733 | `UNIQUE(email)`, `CHECK(role IN ...)` |
| 5 | `crop_categories` | Tipos de papa (Blanca, Color, Amarilla, Nativa) con merma referencial | `UNIQUE(slug)`, `UNIQUE(name)` |
| 6 | `products` | Oferta de variedades de papa (`PEN/kg`, sacos 50 kg, punto de reposición `PR`) | `CHECK(price_per_kg_pen > 0)`, `ix_products_filter` |
| 7 | `inventory_lots` | Lotes físicos de cosecha (`PAPA-XXX-YYYY-NNN`) en `kg` | `CHECK(available_kg >= 0)`, `ix_lots_product_status` |
| 8 | `inventory_movements` | Kardex inmutable (`INGRESO`, `RESERVA`, `VENTA`, `LIBERACION`, `MERMA`, `AJUSTE`) | `CHECK(quantity_kg > 0)`, `ix_movements_lot_created` |
| 9 | `orders` | Pedidos con flete estimado, estados y datos de transporte (`placa`, `guía`) | `UNIQUE(order_code)`, `ix_orders_buyer_status`, `ix_orders_producer_status` |
| 10 | `order_items` | Líneas por pedido ligadas al lote físico exacto | `CHECK(quantity_kg > 0)`, `FK order_id, product_id, lot_id` |
| 11 | `logistics_simulations` | Historial auditable de simulaciones matemáticas de flete y rentabilidad | `FK origin_district_id, destination_market_id` |
| 12 | `historical_demand` | Serie histórica mensual de demanda y precios por variedad de papa | `UNIQUE(crop_name, district_name, year, month)`, `ix_hist_crop_time` |
| 13 | `audit_logs` | Bitácora de eventos de seguridad y negocio con IP y detalle JSON | `ix_audit_entity_created` |

---

## 3. Verificación de Normalización (1FN → 2FN → 3FN)
- **1FN:** Ninguna tabla almacena listas separadas por coma ni atributos compuestos; los ítems de pedido viven en `order_items` y los movimientos de stock en `inventory_movements`.
- **2FN:** Todas las tablas poseen llave primaria simple (`id`) y restricciones `UNIQUE` sobre llaves naturales compuestas.
- **3FN:** Ningún atributo no clave depende transitivamente de otro no clave (`province`/`altitude_masl` viven solo en `districts`; `commission_pct` solo en `markets`; `default_merma_pct` solo en `crop_categories`). Los montos en `orders`/`order_items` son instantáneas contables históricas inmutables.
