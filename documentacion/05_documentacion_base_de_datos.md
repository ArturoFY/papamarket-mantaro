# 05. Documentación de Base de Datos — Modelo ER, Normalización y Diccionario

**Proyecto:** AgroMantaro — Marketplace Agrícola Verificado del Valle del Mantaro (`v3.0.0`)  
**Esquema DDL de referencia:** [`database/schema.sql`](../database/schema.sql) | **ORM:** [`backend/app/models/entities.py`](../backend/app/models/entities.py)  
**Responsable:** Diego Flores Yupanqui — *Developer (Arquitectura Core, Modelado de Datos, Despliegue y Estructura Técnica)*

---

## 1. Estrategia de Persistencia y Elección del Motor

* **Producción (VPS):** **PostgreSQL 16 (`postgres:16-alpine`)** con zona horaria `America/Lima`, pool de conexiones gestionado por SQLAlchemy 2.0 (`pool_pre_ping=True`, `pool_size=10`, `max_overflow=20`) y respaldo lógico diario con `pg_dump`.
* **Pruebas automatizadas:** SQLite en memoria con `PRAGMA foreign_keys=ON` garantizando ejecución aislada e idempotente de `pytest`. Por ello el esquema evita tipos propietarios (como `JSONB` o `ARRAY`) y emplea tipos estándar SQL (`NUMERIC`, `VARCHAR`, `TEXT`, `BOOLEAN`, `DATE`, `TIMESTAMP WITH TIME ZONE`).
* **Política de arranque limpio:** Al inicializar el contenedor (`python -m app.init_db`), [`reference_seed.py`](../backend/app/services/reference_seed.py) precarga **únicamente 16 distritos reales del Valle del Mantaro**, **7 categorías agrícolas oficiales** y, de forma opcional, el usuario `ADMIN` si `ADMIN_EMAIL` y `ADMIN_PASSWORD` están definidos en `.env`. **No existen datos de prueba ni cuentas ficticias.**

---

## 2. Diagrama Entidad-Relación (Modelo ER — 11 Tablas)

```mermaid
erDiagram
    districts ||--o{ users : "ubica"
    districts ||--o{ harvests : "origen_cosecha"
    users ||--o| verification_records : "posee_kyc"
    users ||--o| producer_profiles : "tiene_perfil_chacra"
    users ||--o{ categories : "crea_categoria"
    users ||--o{ harvests : "publica"
    categories ||--o{ harvests : "clasifica"
    harvests ||--o{ harvest_images : "contiene_fotos"
    harvests ||--o{ contact_inquiries : "recibe_solicitud"
    users ||--o{ contact_inquiries : "compra_o_vende"
    contact_inquiries ||--o| reviews : "habilita_resena"
    users ||--o{ reviews : "califica_o_recibe"
    users ||--o{ fraud_reports : "reporta_o_reportado_o_resuelve"
    harvests ||--o{ fraud_reports : "relacionada_opcional"
    users ||--o{ audit_logs : "ejecuta_accion"

    districts {
        serial id PK
        varchar name UK
        varchar province
        varchar department
        float latitude
        float longitude
    }

    users {
        serial id PK
        varchar full_name
        varchar email UK
        varchar password_hash
        varchar role
        varchar dni UK
        varchar whatsapp_phone UK
        int district_id FK
        varchar verification_status
        boolean is_active
        timestamptz verified_at
    }

    verification_records {
        serial id PK
        int user_id FK,UK
        varchar dni_number
        varchar dni_photo_filename
        varchar selfie_photo_filename
        boolean liveness_passed
        float face_score
        varchar capture_mode
        boolean consent_accepted
    }

    producer_profiles {
        serial id PK
        int user_id FK,UK
        varchar farm_name
        varchar community_name
        varchar ruc
        int experience_years
        float hectares
        float latitude
        float longitude
        float rating_avg
        int rating_count
        int completed_deals_count
    }

    categories {
        serial id PK
        varchar name
        varchar slug UK
        boolean is_official
        boolean is_active
        int created_by_user_id FK
    }

    harvests {
        serial id PK
        int producer_id FK
        int category_id FK
        int district_id FK
        varchar title
        varchar unit_type
        numeric price_per_unit
        numeric available_quantity
        numeric min_order_quantity
        date harvest_date
        varchar status
    }

    harvest_images {
        serial id PK
        int harvest_id FK
        varchar image_url
        int sort_order
    }

    contact_inquiries {
        serial id PK
        int harvest_id FK
        int buyer_id FK
        int producer_id FK
        numeric requested_quantity
        numeric offered_unit_price
        numeric estimated_total_pen
        varchar channel
        varchar status
    }

    reviews {
        serial id PK
        int inquiry_id FK,UK
        int producer_id FK
        int buyer_id FK
        int rating
        varchar comment
    }

    fraud_reports {
        serial id PK
        int reporter_id FK
        int reported_user_id FK
        int harvest_id FK
        varchar reason
        varchar status
        int resolved_by_admin_id FK
    }

    audit_logs {
        serial id PK
        int actor_user_id FK
        varchar action
        varchar entity_type
        varchar entity_id
        text details
    }
```

---

## 3. Análisis y Justificación de Normalización (1FN, 2FN y 3FN)

1. **Primera Forma Normal (1FN — Atomicidad y eliminación de grupos repetitivos):**
   - Cada tabla posee clave primaria sustituta (`id SERIAL PRIMARY KEY`).
   - Las fotografías de cada cosecha se modelan en la entidad hija **`harvest_images`** (`1:N` con `ON DELETE CASCADE`) con su orden `sort_order`, evitando columnas repetidas (`foto1`, `foto2`, `foto3`).
   - *Excepción controlada y justificada:* `delivery_modes`, `payment_methods` y `farm_photos_json` almacenan códigos cerrados validados en servidor (`validators.py`) o listas de máximo 5 URLs propias de la chacra, evitando 3 tablas puente adicionales que no requieren consultas analíticas independientes en el MVP.
2. **Segunda Forma Normal (2FN — Sin dependencias parciales):**
   - Todas las tablas tienen clave primaria simple (`id`), por lo que todo atributo no clave depende funcionalmente de la totalidad de la clave primaria.
   - Las reglas de unicidad de negocio se imponen mediante índices/constraints `UNIQUE` independientes (`users.dni`, `users.email`, `users.whatsapp_phone`, `categories.slug`, `reviews.inquiry_id`, `producer_profiles.user_id`, `verification_records.user_id`).
3. **Tercera Forma Normal (3FN — Sin dependencias transitivas):**
   - **Separación geográfica (`districts`):** Provincia, departamento y coordenadas base dependen del distrito, no del usuario ni de la cosecha. Extraer `districts` evita anomalías de actualización.
   - **Separación de roles y perfiles (`producer_profiles`):** Datos exclusivos del agricultor (`farm_name`, `community_name`, `ruc`, `hectares`, `experience_years`) viven en una relación `1:1` opcional; así los consumidores y administradores no arrastran decenas de columnas `NULL` en `users`.
   - **Aislamiento de privacidad KYC (`verification_records`):** Los nombres de archivo privados (`dni_photo_filename`, `selfie_photo_filename`), el reto liveness y el consentimiento Ley N° 29733 se aíslan de `users`, reduciendo drásticamente el riesgo de exposición accidental en consultas públicas.
   - **Desnormalización controlada para lectura de alto rendimiento:** `producer_profiles.rating_avg`, `rating_count` y `completed_deals_count`, así como `harvests.views_count` y `inquiries_count`, se actualizan de forma atómica dentro de las transacciones de `reviews.py` e `inquiries.py` para ordenar el catálogo (`sort=top_rated`) sin recalcular agregaciones `AVG()/COUNT()` en cada petición pública.

---

## 4. Diccionario de Datos Completo (PostgreSQL 16)

### 4.1 Tabla `districts` (Catálogo geográfico del Valle del Mantaro)
| Columna | Tipo PostgreSQL | Nulo | Restricciones / Índices | Descripción |
| :--- | :--- | :---: | :--- | :--- |
| `id` | `SERIAL` | NO | `PRIMARY KEY` | Identificador único del distrito. |
| `name` | `VARCHAR(80)` | NO | `UNIQUE INDEX ix_districts_name` | Nombre oficial del distrito (16 distritos de Junín). |
| `province` | `VARCHAR(80)` | NO | — | Provincia (Huancayo, Chupaca, Concepción, Jauja). |
| `department` | `VARCHAR(80)` | NO | Default `'Junín'` | Departamento del Perú. |
| `latitude` | `FLOAT` | NO | — | Latitud referencial WGS84 para centrar el mapa Leaflet. |
| `longitude` | `FLOAT` | NO | — | Longitud referencial WGS84. |

### 4.2 Tabla `users` (Cuentas base: Productores, Consumidores y Moderador)
| Columna | Tipo PostgreSQL | Nulo | Restricciones / Índices | Descripción |
| :--- | :--- | :---: | :--- | :--- |
| `id` | `SERIAL` | NO | `PRIMARY KEY` | Identificador único del usuario. |
| `full_name` | `VARCHAR(120)` | NO | — | Nombre completo (debe coincidir con el DNI). |
| `email` | `VARCHAR(150)` | NO | `UNIQUE INDEX ix_users_email` | Correo electrónico normalizado en minúsculas. |
| `password_hash` | `VARCHAR(255)` | NO | — | Hash `pbkdf2_sha256$260000$<salt>$<dk>`. |
| `role` | `VARCHAR(20)` | NO | `CHECK (role IN ('PRODUCER','CONSUMER','ADMIN'))`, `INDEX` | Rol de autorización RBAC. |
| `dni` | `VARCHAR(8)` | NO | `UNIQUE INDEX ix_users_dni` | DNI peruano de 8 dígitos (1 DNI = 1 cuenta anti-estafa). |
| `whatsapp_phone` | `VARCHAR(20)` | NO | `UNIQUE INDEX ix_users_whatsapp_phone` | Celular peruano normalizado (`+519XXXXXXXX`). |
| `district_id` | `INTEGER` | SÍ | `FK -> districts(id)`, `INDEX` | Distrito principal de residencia u operación. |
| `avatar_url` | `VARCHAR(255)` | SÍ | — | URL pública de foto de perfil (`/api/v1/media/...`). |
| `verification_status` | `VARCHAR(20)` | NO | `CHECK (... IN ('PENDING','VERIFIED_BETA','SUSPENDED','BANNED'))`, `INDEX` | Estado de verificación de identidad y moderación. |
| `verified_at` | `TIMESTAMPTZ` | SÍ | — | Fecha/hora Lima en que completó KYC Beta. |
| `is_active` | `BOOLEAN` | NO | Default `true` | Bandera de habilitación (`false` cuando es `BANNED`). |
| `suspension_reason` | `VARCHAR(300)` | SÍ | — | Motivo de suspensión automática o sanción de moderación. |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | NO | — | Auditoría de creación y actualización. |

### 4.3 Tabla `verification_records` (Evidencia KYC privada — Ley N° 29733)
| Columna | Tipo PostgreSQL | Nulo | Restricciones / Índices | Descripción |
| :--- | :--- | :---: | :--- | :--- |
| `id` | `SERIAL` | NO | `PRIMARY KEY` | Identificador del registro KYC. |
| `user_id` | `INTEGER` | NO | `UNIQUE`, `FK -> users(id) ON DELETE CASCADE` | Relación 1:1 con el usuario verificado. |
| `dni_number` | `VARCHAR(8)` | NO | — | DNI declarado al momento de la verificación. |
| `dni_photo_filename` | `VARCHAR(120)` | NO | — | Nombre UUID `.jpg` almacenado en `private_kyc/` (sin EXIF). |
| `selfie_photo_filename` | `VARCHAR(120)` | NO | — | Nombre UUID `.jpg` de la selfie Face Scan en `private_kyc/`. |
| `liveness_challenge` | `VARCHAR(120)` | NO | — | Reto de vida ejecutado en el navegador. |
| `liveness_passed` | `BOOLEAN` | NO | — | Resultado de la validación de vida/rostro. |
| `face_score` | `FLOAT` | NO | — | Puntaje de detección facial (`0.50` a `1.00`). |
| `capture_mode` | `VARCHAR(40)` | NO | — | `LIVE_WEBCAM_BETA` o `MOBILE_CAMERA_FALLBACK`. |
| `client_metadata` | `TEXT` | NO | — | JSON con motor de detección y métricas Pillow del servidor. |
| `consent_accepted` | `BOOLEAN` | NO | — | Constancia de consentimiento Ley N° 29733. |
| `verified_at` | `TIMESTAMPTZ` | NO | — | Marca temporal de verificación. |

### 4.4 Tabla `producer_profiles` (Perfil de chacra y reputación)
| Columna | Tipo PostgreSQL | Nulo | Restricciones / Índices | Descripción |
| :--- | :--- | :---: | :--- | :--- |
| `id` | `SERIAL` | NO | `PRIMARY KEY` | Identificador del perfil productivo. |
| `user_id` | `INTEGER` | NO | `UNIQUE`, `FK -> users(id) ON DELETE CASCADE` | Relación 1:1 con usuario de rol `PRODUCER`. |
| `farm_name` | `VARCHAR(140)` | NO | — | Nombre de la chacra, fundo o asociación. |
| `community_name` | `VARCHAR(140)` | NO | — | Comunidad campesina o anexo. |
| `ruc` | `VARCHAR(11)` | SÍ | — | RUC opcional validado (11 dígitos iniciando en `10` o `20`). |
| `bio` | `TEXT` | NO | — | Presentación y prácticas agrícolas del productor. |
| `experience_years` | `INTEGER` | NO | `CHECK (experience_years >= 0)` | Años de experiencia agrícola. |
| `hectares` | `FLOAT` | SÍ | — | Área cultivada aproximada en hectáreas. |
| `address_reference` | `VARCHAR(220)` | NO | — | Referencia de llegada (paradero, camino, anexo). |
| `latitude` / `longitude` | `FLOAT` | SÍ | — | Coordenadas de parcela seleccionadas en mapa o GPS. |
| `delivery_modes` | `VARCHAR(160)` | NO | — | CSV validado (`RECOJO_CHACRA`, `ENTREGA_MERCADO`, `ENVIO_COORDINADO`). |
| `payment_methods` | `VARCHAR(160)` | NO | — | CSV validado (`EFECTIVO`, `YAPE`, `PLIN`, `TRANSFERENCIA`). |
| `farm_photos_json` | `TEXT` | NO | — | Arreglo JSON de hasta 5 URLs públicas de fotos de chacra. |
| `rating_avg` | `FLOAT` | NO | `CHECK (rating_avg >= 0 AND rating_avg <= 5)` | Promedio de calificaciones verificadas. |
| `rating_count` | `INTEGER` | NO | — | Cantidad de reseñas recibidas. |
| `completed_deals_count` | `INTEGER` | NO | — | Total de negociaciones marcadas como completadas. |
| `updated_at` | `TIMESTAMPTZ` | NO | — | Última actualización del perfil. |

### 4.5 Tabla `categories` (Categorías agrícolas híbridas)
| Columna | Tipo PostgreSQL | Nulo | Restricciones / Índices | Descripción |
| :--- | :--- | :---: | :--- | :--- |
| `id` | `SERIAL` | NO | `PRIMARY KEY` | Identificador de categoría. |
| `name` | `VARCHAR(80)` | NO | — | Nombre visible de la categoría. |
| `slug` | `VARCHAR(100)` | NO | `UNIQUE INDEX ix_categories_slug` | Identificador normalizado sin tildes para evitar duplicados. |
| `description` | `VARCHAR(240)` | NO | — | Descripción breve de los productos que agrupa. |
| `icon_name` | `VARCHAR(40)` | NO | — | Nombre de ícono UI. |
| `is_official` | `BOOLEAN` | NO | — | `true` si es oficial/Admin; `false` si la creó un productor. |
| `is_active` | `BOOLEAN` | NO | — | Permite desactivar sin borrar historial de cosechas. |
| `created_by_user_id` | `INTEGER` | SÍ | `FK -> users(id)` | Trazabilidad del creador de la categoría. |
| `created_at` | `TIMESTAMPTZ` | NO | — | Fecha de creación. |

### 4.6 Tabla `harvests` (Publicaciones de cosechas)
| Columna | Tipo PostgreSQL | Nulo | Restricciones / Índices | Descripción |
| :--- | :--- | :---: | :--- | :--- |
| `id` | `SERIAL` | NO | `PRIMARY KEY` | Identificador único de la publicación. |
| `producer_id` | `INTEGER` | NO | `FK -> users(id)`, `INDEX` | Productor dueño de la cosecha. |
| `category_id` | `INTEGER` | NO | `FK -> categories(id)`, `INDEX` | Categoría agrícola. |
| `district_id` | `INTEGER` | NO | `FK -> districts(id)`, `INDEX` | Distrito donde se cosecha/entrega. |
| `title` / `variety` / `description` | `VARCHAR/TEXT` | NO | — | Título comercial, variedad y detalle del producto. |
| `unit_type` / `unit_weight_kg` | `VARCHAR(30)` / `FLOAT` | NO / SÍ | — | Unidad (`kg`, `saco_50kg`, `caja`, `arroba`, `unidad`, `tonelada`, `atado`, `litro`). |
| `price_per_unit` | `NUMERIC(10,2)` | NO | `CHECK (price_per_unit > 0)` | Precio unitario referencial en soles (PEN). |
| `available_quantity` | `NUMERIC(12,2)` | NO | `CHECK (available_quantity >= 0)` | Stock disponible actual. |
| `min_order_quantity` | `NUMERIC(10,2)` | NO | `CHECK (min_order_quantity > 0)` | Pedido mínimo aceptado. |
| `harvest_date` | `DATE` | NO | — | Fecha estimada o real de cosecha. |
| `quality_grade` | `VARCHAR(40)` | NO | — | Extra, Primera, Segunda, Orgánica o Artesanal. |
| `delivery_modes` / `payment_methods` | `VARCHAR(160)` | NO | — | Opciones de entrega y pago de esta cosecha. |
| `is_negotiable` | `BOOLEAN` | NO | — | Indica si acepta contraofertas por WhatsApp. |
| `status` | `VARCHAR(20)` | NO | `CHECK (status IN ('ACTIVE','PAUSED','SOLD_OUT','REMOVED'))`, `INDEX` | Estado comercial de la publicación. |
| `views_count` / `inquiries_count` | `INTEGER` | NO | — | Métricas de interés de compradores. |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | NO | — | Marcas temporales. |

### 4.7 Tabla `harvest_images`
| Columna | Tipo PostgreSQL | Nulo | Restricciones / Índices | Descripción |
| :--- | :--- | :---: | :--- | :--- |
| `id` | `SERIAL` | NO | `PRIMARY KEY` | Identificador de imagen. |
| `harvest_id` | `INTEGER` | NO | `FK -> harvests(id) ON DELETE CASCADE`, `INDEX` | Cosecha asociada. |
| `image_url` | `VARCHAR(255)` | NO | — | URL pública (`/api/v1/media/<uuid>.jpg`). |
| `sort_order` | `INTEGER` | NO | — | Posición en la galería (`0` = portada). |
| `created_at` | `TIMESTAMPTZ` | NO | — | Fecha de registro. |

### 4.8 Tabla `contact_inquiries` (Intenciones de compra y enlaces WhatsApp)
| Columna | Tipo PostgreSQL | Nulo | Restricciones / Índices | Descripción |
| :--- | :--- | :---: | :--- | :--- |
| `id` | `SERIAL` | NO | `PRIMARY KEY` | Identificador de negociación. |
| `harvest_id` / `buyer_id` / `producer_id` | `INTEGER` | NO | `FK` + `INDEX` | Cosecha, comprador verificado y productor. |
| `requested_quantity` | `NUMERIC(10,2)` | NO | `CHECK (requested_quantity > 0)` | Cantidad solicitada. |
| `offered_unit_price` | `NUMERIC(10,2)` | SÍ | — | Contraoferta opcional del comprador. |
| `estimated_total_pen` | `NUMERIC(12,2)` | NO | — | Total referencial en soles (`cantidad × precio`). |
| `preferred_delivery` / `preferred_payment` | `VARCHAR(60)` | NO | — | Condiciones elegidas por el comprador. |
| `message` | `VARCHAR(500)` | NO | — | Mensaje inicial adjunto a la intención. |
| `channel` | `VARCHAR(20)` | NO | `CHECK (channel IN ('WHATSAPP','CALL'))` | Canal principal elegido. |
| `status` | `VARCHAR(20)` | NO | `CHECK (status IN ('CONTACTED','AGREED','COMPLETED','CANCELLED'))`, `INDEX` | Estado del trato. |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | NO | — | Auditoría temporal. |

### 4.9 Tabla `reviews` (Reseñas verificadas)
| Columna | Tipo PostgreSQL | Nulo | Restricciones / Índices | Descripción |
| :--- | :--- | :---: | :--- | :--- |
| `id` | `SERIAL` | NO | `PRIMARY KEY` | Identificador de reseña. |
| `inquiry_id` | `INTEGER` | NO | `UNIQUE uq_review_per_inquiry`, `FK -> contact_inquiries(id)` | Garantiza máximo 1 reseña por negociación real. |
| `producer_id` / `buyer_id` | `INTEGER` | NO | `FK -> users(id)`, `INDEX` | Productor calificado y comprador autor. |
| `rating` | `INTEGER` | NO | `CHECK (rating >= 1 AND rating <= 5)` | Puntuación en estrellas. |
| `comment` | `VARCHAR(500)` | NO | — | Comentario sobre calidad y cumplimiento. |
| `created_at` | `TIMESTAMPTZ` | NO | — | Fecha de publicación. |

### 4.10 Tabla `fraud_reports` (Denuncias de estafa y moderación)
| Columna | Tipo PostgreSQL | Nulo | Restricciones / Índices | Descripción |
| :--- | :--- | :---: | :--- | :--- |
| `id` | `SERIAL` | NO | `PRIMARY KEY` | Identificador de denuncia. |
| `reporter_id` / `reported_user_id` | `INTEGER` | NO | `FK -> users(id)`, `INDEX` | Denunciante verificado y cuenta reportada. |
| `harvest_id` | `INTEGER` | SÍ | `FK -> harvests(id)` | Cosecha involucrada (opcional). |
| `reason` | `VARCHAR(40)` | NO | `CHECK (reason IN ('ESTAFADOR_PAGO','PRODUCTO_FALSO','SUPLANTACION_IDENTIDAD','NO_ENTREGO_PEDIDO','PRECIO_ENGANOSO','OTRO'))` | Tipificación estructurada de fraude. |
| `details` | `TEXT` | NO | — | Descripción detallada del incidente. |
| `evidence_image_url` | `VARCHAR(255)` | SÍ | — | Captura de pantalla adjunta (opcional). |
| `status` | `VARCHAR(30)` | NO | `CHECK (status IN ('OPEN','REVIEWED_DISMISSED','ACTION_SUSPENDED','ACTION_BANNED'))`, `INDEX` | Estado de resolución. |
| `admin_notes` / `resolved_by_admin_id` / `resolved_at` | `TEXT` / `INTEGER` / `TIMESTAMPTZ` | NO / SÍ / SÍ | `FK -> users(id)` | Trazabilidad de la decisión de Moderación. |
| `created_at` | `TIMESTAMPTZ` | NO | — | Fecha del reporte. |

### 4.11 Tabla `audit_logs` (Bitácora inmutable de seguridad)
| Columna | Tipo PostgreSQL | Nulo | Restricciones / Índices | Descripción |
| :--- | :--- | :---: | :--- | :--- |
| `id` | `SERIAL` | NO | `PRIMARY KEY` | Identificador de evento. |
| `actor_user_id` | `INTEGER` | SÍ | `FK -> users(id)`, `INDEX` | Usuario que ejecutó la operación. |
| `action` | `VARCHAR(80)` | NO | `INDEX ix_audit_logs_action` | Código de acción (`IDENTITY_VERIFIED_BETA`, `FRAUD_REPORT_CREATED`, `MODERATION_REPORT_BAN_USER`, etc.). |
| `entity_type` / `entity_id` | `VARCHAR(50)` / `VARCHAR(64)` | NO / SÍ | — | Entidad afectada y su ID. |
| `details` | `TEXT` | SÍ | — | Payload JSON contextual de auditoría. |
| `created_at` | `TIMESTAMPTZ` | NO | — | Fecha/hora exacta en `America/Lima`. |
