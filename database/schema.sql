-- AgroMantaro PostgreSQL 16 Schema (3FN)
-- Generado desde SQLAlchemy ORM
CREATE TABLE districts (
	id SERIAL NOT NULL, 
	name VARCHAR(80) NOT NULL, 
	province VARCHAR(80) NOT NULL, 
	department VARCHAR(80) NOT NULL, 
	latitude FLOAT NOT NULL, 
	longitude FLOAT NOT NULL, 
	PRIMARY KEY (id)
);
CREATE UNIQUE INDEX ix_districts_name ON districts (name);

CREATE TABLE users (
	id SERIAL NOT NULL, 
	full_name VARCHAR(120) NOT NULL, 
	email VARCHAR(150) NOT NULL, 
	password_hash VARCHAR(255) NOT NULL, 
	role VARCHAR(20) NOT NULL, 
	dni VARCHAR(8) NOT NULL, 
	whatsapp_phone VARCHAR(20) NOT NULL, 
	district_id INTEGER, 
	avatar_url VARCHAR(255), 
	verification_status VARCHAR(20) NOT NULL, 
	verified_at TIMESTAMP WITH TIME ZONE, 
	is_active BOOLEAN NOT NULL, 
	suspension_reason VARCHAR(300), 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_users_role CHECK (role IN ('PRODUCER', 'CONSUMER', 'ADMIN')), 
	CONSTRAINT ck_users_verification_status CHECK (verification_status IN ('PENDING', 'VERIFIED_BETA', 'SUSPENDED', 'BANNED')), 
	FOREIGN KEY(district_id) REFERENCES districts (id)
);
CREATE INDEX ix_users_district_id ON users (district_id);
CREATE UNIQUE INDEX ix_users_dni ON users (dni);
CREATE UNIQUE INDEX ix_users_email ON users (email);
CREATE INDEX ix_users_role ON users (role);
CREATE INDEX ix_users_verification_status ON users (verification_status);
CREATE UNIQUE INDEX ix_users_whatsapp_phone ON users (whatsapp_phone);

CREATE TABLE audit_logs (
	id SERIAL NOT NULL, 
	actor_user_id INTEGER, 
	action VARCHAR(80) NOT NULL, 
	entity_type VARCHAR(50) NOT NULL, 
	entity_id VARCHAR(64), 
	details TEXT, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(actor_user_id) REFERENCES users (id)
);
CREATE INDEX ix_audit_logs_action ON audit_logs (action);
CREATE INDEX ix_audit_logs_actor_user_id ON audit_logs (actor_user_id);

CREATE TABLE categories (
	id SERIAL NOT NULL, 
	name VARCHAR(80) NOT NULL, 
	slug VARCHAR(100) NOT NULL, 
	description VARCHAR(240) NOT NULL, 
	icon_name VARCHAR(40) NOT NULL, 
	is_official BOOLEAN NOT NULL, 
	is_active BOOLEAN NOT NULL, 
	created_by_user_id INTEGER, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(created_by_user_id) REFERENCES users (id)
);
CREATE UNIQUE INDEX ix_categories_slug ON categories (slug);

CREATE TABLE producer_profiles (
	id SERIAL NOT NULL, 
	user_id INTEGER NOT NULL, 
	farm_name VARCHAR(140) NOT NULL, 
	community_name VARCHAR(140) NOT NULL, 
	ruc VARCHAR(11), 
	bio TEXT NOT NULL, 
	experience_years INTEGER NOT NULL, 
	hectares FLOAT, 
	address_reference VARCHAR(220) NOT NULL, 
	latitude FLOAT, 
	longitude FLOAT, 
	delivery_modes VARCHAR(160) NOT NULL, 
	payment_methods VARCHAR(160) NOT NULL, 
	farm_photos_json TEXT NOT NULL, 
	rating_avg FLOAT NOT NULL, 
	rating_count INTEGER NOT NULL, 
	completed_deals_count INTEGER NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_producer_experience CHECK (experience_years >= 0), 
	CONSTRAINT ck_producer_rating_avg CHECK (rating_avg >= 0 AND rating_avg <= 5), 
	UNIQUE (user_id), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE verification_records (
	id SERIAL NOT NULL, 
	user_id INTEGER NOT NULL, 
	dni_number VARCHAR(8) NOT NULL, 
	dni_photo_filename VARCHAR(120) NOT NULL, 
	selfie_photo_filename VARCHAR(120) NOT NULL, 
	liveness_challenge VARCHAR(120) NOT NULL, 
	liveness_passed BOOLEAN NOT NULL, 
	face_score FLOAT NOT NULL, 
	capture_mode VARCHAR(40) NOT NULL, 
	client_metadata TEXT NOT NULL, 
	consent_accepted BOOLEAN NOT NULL, 
	verified_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (user_id), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE harvests (
	id SERIAL NOT NULL, 
	producer_id INTEGER NOT NULL, 
	category_id INTEGER NOT NULL, 
	district_id INTEGER NOT NULL, 
	title VARCHAR(160) NOT NULL, 
	variety VARCHAR(100) NOT NULL, 
	description TEXT NOT NULL, 
	unit_type VARCHAR(30) NOT NULL, 
	unit_weight_kg FLOAT, 
	price_per_unit NUMERIC(10, 2) NOT NULL, 
	available_quantity NUMERIC(12, 2) NOT NULL, 
	min_order_quantity NUMERIC(10, 2) NOT NULL, 
	harvest_date DATE NOT NULL, 
	quality_grade VARCHAR(40) NOT NULL, 
	delivery_modes VARCHAR(160) NOT NULL, 
	payment_methods VARCHAR(160) NOT NULL, 
	is_negotiable BOOLEAN NOT NULL, 
	status VARCHAR(20) NOT NULL, 
	views_count INTEGER NOT NULL, 
	inquiries_count INTEGER NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_harvests_price_positive CHECK (price_per_unit > 0), 
	CONSTRAINT ck_harvests_qty_nonneg CHECK (available_quantity >= 0), 
	CONSTRAINT ck_harvests_min_order_pos CHECK (min_order_quantity > 0), 
	CONSTRAINT ck_harvests_status CHECK (status IN ('ACTIVE', 'PAUSED', 'SOLD_OUT', 'REMOVED')), 
	FOREIGN KEY(producer_id) REFERENCES users (id), 
	FOREIGN KEY(category_id) REFERENCES categories (id), 
	FOREIGN KEY(district_id) REFERENCES districts (id)
);
CREATE INDEX ix_harvests_category_id ON harvests (category_id);
CREATE INDEX ix_harvests_district_id ON harvests (district_id);
CREATE INDEX ix_harvests_producer_id ON harvests (producer_id);
CREATE INDEX ix_harvests_status ON harvests (status);

CREATE TABLE contact_inquiries (
	id SERIAL NOT NULL, 
	harvest_id INTEGER NOT NULL, 
	buyer_id INTEGER NOT NULL, 
	producer_id INTEGER NOT NULL, 
	requested_quantity NUMERIC(10, 2) NOT NULL, 
	offered_unit_price NUMERIC(10, 2), 
	estimated_total_pen NUMERIC(12, 2) NOT NULL, 
	preferred_delivery VARCHAR(60) NOT NULL, 
	preferred_payment VARCHAR(60) NOT NULL, 
	message VARCHAR(500) NOT NULL, 
	channel VARCHAR(20) NOT NULL, 
	status VARCHAR(20) NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_inquiry_qty_pos CHECK (requested_quantity > 0), 
	CONSTRAINT ck_inquiry_channel CHECK (channel IN ('WHATSAPP', 'CALL')), 
	CONSTRAINT ck_inquiry_status CHECK (status IN ('CONTACTED', 'AGREED', 'COMPLETED', 'CANCELLED')), 
	FOREIGN KEY(harvest_id) REFERENCES harvests (id), 
	FOREIGN KEY(buyer_id) REFERENCES users (id), 
	FOREIGN KEY(producer_id) REFERENCES users (id)
);
CREATE INDEX ix_contact_inquiries_buyer_id ON contact_inquiries (buyer_id);
CREATE INDEX ix_contact_inquiries_harvest_id ON contact_inquiries (harvest_id);
CREATE INDEX ix_contact_inquiries_producer_id ON contact_inquiries (producer_id);
CREATE INDEX ix_contact_inquiries_status ON contact_inquiries (status);

CREATE TABLE fraud_reports (
	id SERIAL NOT NULL, 
	reporter_id INTEGER NOT NULL, 
	reported_user_id INTEGER NOT NULL, 
	harvest_id INTEGER, 
	reason VARCHAR(40) NOT NULL, 
	details TEXT NOT NULL, 
	evidence_image_url VARCHAR(255), 
	status VARCHAR(30) NOT NULL, 
	admin_notes TEXT NOT NULL, 
	resolved_by_admin_id INTEGER, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	resolved_at TIMESTAMP WITH TIME ZONE, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_fraud_report_reason CHECK (reason IN ('ESTAFADOR_PAGO', 'PRODUCTO_FALSO', 'SUPLANTACION_IDENTIDAD', 'NO_ENTREGO_PEDIDO', 'PRECIO_ENGANOSO', 'OTRO')), 
	CONSTRAINT ck_fraud_report_status CHECK (status IN ('OPEN', 'REVIEWED_DISMISSED', 'ACTION_SUSPENDED', 'ACTION_BANNED')), 
	FOREIGN KEY(reporter_id) REFERENCES users (id), 
	FOREIGN KEY(reported_user_id) REFERENCES users (id), 
	FOREIGN KEY(harvest_id) REFERENCES harvests (id), 
	FOREIGN KEY(resolved_by_admin_id) REFERENCES users (id)
);
CREATE INDEX ix_fraud_reports_reported_user_id ON fraud_reports (reported_user_id);
CREATE INDEX ix_fraud_reports_reporter_id ON fraud_reports (reporter_id);
CREATE INDEX ix_fraud_reports_status ON fraud_reports (status);

CREATE TABLE harvest_images (
	id SERIAL NOT NULL, 
	harvest_id INTEGER NOT NULL, 
	image_url VARCHAR(255) NOT NULL, 
	sort_order INTEGER NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(harvest_id) REFERENCES harvests (id) ON DELETE CASCADE
);
CREATE INDEX ix_harvest_images_harvest_id ON harvest_images (harvest_id);

CREATE TABLE reviews (
	id SERIAL NOT NULL, 
	inquiry_id INTEGER NOT NULL, 
	producer_id INTEGER NOT NULL, 
	buyer_id INTEGER NOT NULL, 
	rating INTEGER NOT NULL, 
	comment VARCHAR(500) NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT ck_review_rating_range CHECK (rating >= 1 AND rating <= 5), 
	CONSTRAINT uq_review_per_inquiry UNIQUE (inquiry_id), 
	FOREIGN KEY(inquiry_id) REFERENCES contact_inquiries (id), 
	FOREIGN KEY(producer_id) REFERENCES users (id), 
	FOREIGN KEY(buyer_id) REFERENCES users (id)
);
CREATE INDEX ix_reviews_buyer_id ON reviews (buyer_id);
CREATE INDEX ix_reviews_producer_id ON reviews (producer_id);

