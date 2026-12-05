-- =============================================================================
-- PapaMarket Mantaro — Esquema Físico Relacional 3FN (PostgreSQL 16)
-- III Hackathon en Ingeniería de Sistemas y Computación UPLA 2026 — Track 2
-- Generado directamente desde el modelo ORM SQLAlchemy 2.0 (13 tablas 3FN)
-- =============================================================================

SET TIME ZONE 'America/Lima';

CREATE TABLE crop_categories (
	id SERIAL NOT NULL, 
	slug VARCHAR(60) NOT NULL, 
	name VARCHAR(80) NOT NULL, 
	default_merma_pct NUMERIC(5, 2) NOT NULL, 
	storage_days_typical INTEGER NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (slug), 
	UNIQUE (name)
);

CREATE TABLE districts (
	id SERIAL NOT NULL, 
	name VARCHAR(100) NOT NULL, 
	province VARCHAR(100) NOT NULL, 
	department VARCHAR(80) NOT NULL, 
	altitude_masl INTEGER NOT NULL, 
	is_producing_zone BOOLEAN NOT NULL, 
	latitude NUMERIC(9, 6) NOT NULL, 
	longitude NUMERIC(9, 6) NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_district_name_province UNIQUE (name, province)
);

CREATE INDEX ix_districts_producing ON districts (is_producing_zone, province);

CREATE TABLE historical_demand (
	id SERIAL NOT NULL, 
	crop_name VARCHAR(120) NOT NULL, 
	category_id INTEGER NOT NULL, 
	district_name VARCHAR(100) NOT NULL, 
	year INTEGER NOT NULL, 
	month INTEGER NOT NULL, 
	demand_kg NUMERIC(12, 2) NOT NULL, 
	avg_price_pen_kg NUMERIC(10, 2) NOT NULL, 
	data_source_label VARCHAR(180) NOT NULL, 
	is_reference_dataset BOOLEAN NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_hist_crop_period UNIQUE (crop_name, district_name, year, month), 
	CONSTRAINT ck_hist_month CHECK (month >= 1 AND month <= 12), 
	CONSTRAINT ck_hist_demand_nonneg CHECK (demand_kg >= 0), 
	FOREIGN KEY(category_id) REFERENCES crop_categories (id)
);

CREATE INDEX ix_hist_crop_time ON historical_demand (crop_name, year, month);

CREATE TABLE markets (
	id SERIAL NOT NULL, 
	name VARCHAR(140) NOT NULL, 
	market_type VARCHAR(40) NOT NULL, 
	district_id INTEGER NOT NULL, 
	commission_pct NUMERIC(5, 2) NOT NULL, 
	unloading_fee_per_kg NUMERIC(8, 4) NOT NULL, 
	notes TEXT, 
	PRIMARY KEY (id), 
	UNIQUE (name), 
	FOREIGN KEY(district_id) REFERENCES districts (id)
);

CREATE TABLE users (
	id SERIAL NOT NULL, 
	full_name VARCHAR(120) NOT NULL, 
	email VARCHAR(160) NOT NULL, 
	password_hash VARCHAR(255) NOT NULL, 
	role VARCHAR(20) NOT NULL, 
	phone VARCHAR(25), 
	organization_name VARCHAR(140), 
	district_id INTEGER, 
	privacy_consent_accepted BOOLEAN NOT NULL, 
	privacy_consent_at TIMESTAMP WITH TIME ZONE, 
	is_active BOOLEAN NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_user_role CHECK (role IN ('PRODUCTOR', 'COMPRADOR', 'ADMIN')), 
	FOREIGN KEY(district_id) REFERENCES districts (id)
);

CREATE UNIQUE INDEX ix_users_email ON users (email);

CREATE TABLE audit_logs (
	id SERIAL NOT NULL, 
	user_id INTEGER, 
	action VARCHAR(80) NOT NULL, 
	entity_type VARCHAR(60) NOT NULL, 
	entity_id VARCHAR(60), 
	ip_address VARCHAR(64), 
	detail_json TEXT, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES users (id)
);

CREATE INDEX ix_audit_entity_created ON audit_logs (entity_type, created_at);

CREATE TABLE logistics_simulations (
	id SERIAL NOT NULL, 
	user_id INTEGER, 
	product_name VARCHAR(140) NOT NULL, 
	origin_district_id INTEGER NOT NULL, 
	destination_market_id INTEGER NOT NULL, 
	quantity_kg NUMERIC(12, 2) NOT NULL, 
	vehicle_type VARCHAR(50) NOT NULL, 
	sale_price_pen_kg NUMERIC(10, 2) NOT NULL, 
	production_cost_pen_kg NUMERIC(10, 2) NOT NULL, 
	total_logistics_cost_pen NUMERIC(12, 2) NOT NULL, 
	unit_logistics_cost_pen NUMERIC(10, 4) NOT NULL, 
	net_profit_pen NUMERIC(12, 2) NOT NULL, 
	net_margin_pct NUMERIC(7, 2) NOT NULL, 
	break_even_price_pen NUMERIC(10, 2) NOT NULL, 
	viability_label VARCHAR(30) NOT NULL, 
	payload_json TEXT NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES users (id), 
	FOREIGN KEY(origin_district_id) REFERENCES districts (id), 
	FOREIGN KEY(destination_market_id) REFERENCES markets (id)
);

CREATE TABLE orders (
	id SERIAL NOT NULL, 
	order_code VARCHAR(40) NOT NULL, 
	buyer_id INTEGER NOT NULL, 
	producer_id INTEGER NOT NULL, 
	destination_market_id INTEGER, 
	delivery_address VARCHAR(240) NOT NULL, 
	status VARCHAR(25) NOT NULL, 
	transporter_name VARCHAR(120), 
	vehicle_plate VARCHAR(25), 
	dispatch_guide_code VARCHAR(50), 
	subtotal_pen NUMERIC(12, 2) NOT NULL, 
	estimated_logistics_pen NUMERIC(12, 2) NOT NULL, 
	total_pen NUMERIC(12, 2) NOT NULL, 
	total_kg NUMERIC(12, 2) NOT NULL, 
	notes TEXT, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_order_status CHECK (status IN ('PENDIENTE', 'CONFIRMADO', 'EN_PREPARACION', 'EN_TRANSITO', 'ENTREGADO', 'CANCELADO')), 
	CONSTRAINT ck_order_kg_pos CHECK (total_kg > 0), 
	CONSTRAINT ck_order_total_nonneg CHECK (total_pen >= 0), 
	UNIQUE (order_code), 
	FOREIGN KEY(buyer_id) REFERENCES users (id), 
	FOREIGN KEY(producer_id) REFERENCES users (id), 
	FOREIGN KEY(destination_market_id) REFERENCES markets (id)
);

CREATE INDEX ix_orders_buyer_status ON orders (buyer_id, status);
CREATE INDEX ix_orders_created ON orders (created_at);
CREATE INDEX ix_orders_producer_status ON orders (producer_id, status);

CREATE TABLE products (
	id SERIAL NOT NULL, 
	producer_id INTEGER NOT NULL, 
	category_id INTEGER NOT NULL, 
	district_id INTEGER NOT NULL, 
	name VARCHAR(140) NOT NULL, 
	variety VARCHAR(100) NOT NULL, 
	quality_grade VARCHAR(20) NOT NULL, 
	price_per_kg_pen NUMERIC(10, 2) NOT NULL, 
	production_cost_per_kg_pen NUMERIC(10, 2) NOT NULL, 
	min_order_kg NUMERIC(10, 2) NOT NULL, 
	sack_weight_kg NUMERIC(6, 2) NOT NULL, 
	reorder_point_kg NUMERIC(10, 2) NOT NULL, 
	description TEXT NOT NULL, 
	image_url VARCHAR(255), 
	is_active BOOLEAN NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_product_grade CHECK (quality_grade IN ('EXTRA', 'PRIMERA', 'SEGUNDA', 'ORGANICA')), 
	CONSTRAINT ck_product_price_pos CHECK (price_per_kg_pen > 0), 
	CONSTRAINT ck_product_cost_nonneg CHECK (production_cost_per_kg_pen >= 0), 
	CONSTRAINT ck_product_min_order_pos CHECK (min_order_kg > 0), 
	CONSTRAINT ck_product_reorder_nonneg CHECK (reorder_point_kg >= 0), 
	FOREIGN KEY(producer_id) REFERENCES users (id), 
	FOREIGN KEY(category_id) REFERENCES crop_categories (id), 
	FOREIGN KEY(district_id) REFERENCES districts (id)
);

CREATE INDEX ix_products_filter ON products (is_active, category_id, district_id);
CREATE INDEX ix_products_producer ON products (producer_id, is_active);

CREATE TABLE route_distances (
	id SERIAL NOT NULL, 
	origin_district_id INTEGER NOT NULL, 
	destination_market_id INTEGER NOT NULL, 
	distance_km NUMERIC(8, 2) NOT NULL, 
	estimated_hours NUMERIC(5, 2) NOT NULL, 
	toll_cost_pen NUMERIC(10, 2) NOT NULL, 
	road_difficulty_factor NUMERIC(4, 2) NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_route_origin_dest UNIQUE (origin_district_id, destination_market_id), 
	CONSTRAINT ck_route_distance_positive CHECK (distance_km > 0), 
	CONSTRAINT ck_route_toll_nonneg CHECK (toll_cost_pen >= 0), 
	FOREIGN KEY(origin_district_id) REFERENCES districts (id), 
	FOREIGN KEY(destination_market_id) REFERENCES markets (id)
);

CREATE TABLE inventory_lots (
	id SERIAL NOT NULL, 
	product_id INTEGER NOT NULL, 
	lot_code VARCHAR(50) NOT NULL, 
	harvest_date DATE NOT NULL, 
	expiry_date DATE, 
	initial_kg NUMERIC(12, 2) NOT NULL, 
	available_kg NUMERIC(12, 2) NOT NULL, 
	reserved_kg NUMERIC(12, 2) NOT NULL, 
	sold_kg NUMERIC(12, 2) NOT NULL, 
	merma_kg NUMERIC(12, 2) NOT NULL, 
	storage_location VARCHAR(160) NOT NULL, 
	status VARCHAR(20) NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_lot_initial_pos CHECK (initial_kg > 0), 
	CONSTRAINT ck_lot_avail_nonneg CHECK (available_kg >= 0), 
	CONSTRAINT ck_lot_reserved_nonneg CHECK (reserved_kg >= 0), 
	CONSTRAINT ck_lot_sold_nonneg CHECK (sold_kg >= 0), 
	CONSTRAINT ck_lot_merma_nonneg CHECK (merma_kg >= 0), 
	CONSTRAINT ck_lot_status CHECK (status IN ('DISPONIBLE', 'AGOTADO', 'VENCIDO', 'PAUSADO')), 
	FOREIGN KEY(product_id) REFERENCES products (id), 
	UNIQUE (lot_code)
);

CREATE INDEX ix_lots_product_status ON inventory_lots (product_id, status);

CREATE TABLE inventory_movements (
	id SERIAL NOT NULL, 
	lot_id INTEGER NOT NULL, 
	movement_type VARCHAR(20) NOT NULL, 
	quantity_kg NUMERIC(12, 2) NOT NULL, 
	reference_order_id INTEGER, 
	reason VARCHAR(240) NOT NULL, 
	performed_by_id INTEGER NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_movement_type CHECK (movement_type IN ('INGRESO', 'RESERVA', 'VENTA', 'LIBERACION', 'MERMA', 'AJUSTE')), 
	CONSTRAINT ck_movement_qty_pos CHECK (quantity_kg > 0), 
	FOREIGN KEY(lot_id) REFERENCES inventory_lots (id), 
	FOREIGN KEY(reference_order_id) REFERENCES orders (id), 
	FOREIGN KEY(performed_by_id) REFERENCES users (id)
);

CREATE INDEX ix_movements_lot_created ON inventory_movements (lot_id, created_at);

CREATE TABLE order_items (
	id SERIAL NOT NULL, 
	order_id INTEGER NOT NULL, 
	product_id INTEGER NOT NULL, 
	lot_id INTEGER NOT NULL, 
	quantity_kg NUMERIC(12, 2) NOT NULL, 
	unit_price_pen NUMERIC(10, 2) NOT NULL, 
	line_total_pen NUMERIC(12, 2) NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_order_item_qty_pos CHECK (quantity_kg > 0), 
	CONSTRAINT ck_order_item_price_pos CHECK (unit_price_pen > 0), 
	FOREIGN KEY(order_id) REFERENCES orders (id), 
	FOREIGN KEY(product_id) REFERENCES products (id), 
	FOREIGN KEY(lot_id) REFERENCES inventory_lots (id)
);
