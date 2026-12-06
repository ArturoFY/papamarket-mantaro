# 04. Diseño del Sistema — Arquitectura, UML y Módulos

**Proyecto:** AgroMantaro — Marketplace Agrícola Verificado del Valle del Mantaro (`v3.0.0`)  
**Repositorio oficial:** `https://github.com/ArturoFY/papamarket-mantaro` (rama `main`)  
**Responsable:** Diego Flores Yupanqui — *Developer (Arquitectura Core, Modelado de Datos, Despliegue y Estructura Técnica)*  
**Justificación del rol:** Encargado de definir la arquitectura base del sistema, el modelado lógico/físico de datos, la separación modular Backend/Frontend, los mecanismos de verificación y privacidad, y la estructura de despliegue en servidor VPS.

---

## 1. Visión y Estilo Arquitectónico

AgroMantaro adopta una arquitectura de **Monolito Modular desacoplado en capas (Backend REST API)** combinado con una **SPA/PWA Offline-First (Frontend)** detrás de un **Proxy Inverso (Nginx / Caddy)** y persistencia relacional en **PostgreSQL 16**.

### ¿Por qué Monolito Modular + PWA y no Microservicios?
1. **Viabilidad operativa en VPS único:** El sistema opera sobre un servidor VPS Ubuntu (`45.94.66.201`). Un monolito modular en FastAPI elimina latencia de red entre servicios, sobrecosto de orquestación y complejidad innecesaria, manteniendo fronteras limpias por dominio (`auth`, `categories`, `producers`, `harvests`, `inquiries`, `reviews`, `moderation`, `media`).
2. **Transacciones ACID simples:** Operaciones críticas como completar una negociación descontando stock, calcular promedios de reputación o suspender automáticamente una cuenta al alcanzar 3 denuncias únicas se ejecutan en una sola transacción atómica de PostgreSQL.
3. **Conectividad rural intermitente:** En parcelas del Valle del Mantaro la señal móvil es inestable; la PWA con Service Worker + IndexedDB permite consultar cosechas en caché y guardar borradores de publicación sin conexión.

---

## 2. Diagrama de Arquitectura de Componentes

```mermaid
flowchart TD
    subgraph Cliente["Capa de Presentación (Navegador Web / Móvil PWA)"]
        UI["React 19 + TypeScript + Vite"]
        KYC["FaceScanBeta.tsx (Cámara + Liveness + Compresión JPEG)"]
        MAP["LocationMap.tsx (Leaflet + OpenStreetMap)"]
        SW["Service Worker (sw.js) + IndexedDB (offlineStore.ts)"]
        SYNC["Motor FIFO (syncEngine.ts)"]
        UI --> KYC
        UI --> MAP
        UI --> SW
        SW --> SYNC
    end

    subgraph Edge["Capa Perimetral / Proxy Inverso"]
        CADDY["Caddy 2 (Opcional --profile tls: HTTPS 80/443)"]
        NGINX["Nginx 1.27 Alpine (Puerto 8090 / SPA + Proxy /api/)"]
        CADDY --> NGINX
    end

    subgraph Backend["Capa de Aplicación (FastAPI + Uvicorn — Puerto Interno 8000)"]
        MW["CORS + Cabeceras OWASP + Rate Limiter"]
        API["Routers API v1 (9 módulos REST)"]
        SEC["Seguridad JWT HS256 + PBKDF2 + RBAC + KYC Guard"]
        SRV["Servicios de Dominio (validators, media_service, audit_service, reference_seed)"]
        ORM["SQLAlchemy 2.0 ORM"]
        MW --> API
        API --> SEC
        API --> SRV
        API --> ORM
    end

    subgraph Persistencia["Capa de Datos y Almacenamiento Persistente"]
        PG[("PostgreSQL 16 (11 tablas 3FN)")]
        PUB["Volumen /app/uploads/public (Fotos chacra/cosecha)"]
        PRIV["Volumen /app/uploads/private_kyc (DNI + Selfie — Solo Admin)"]
    end

    UI -->|"HTTPS / HTTP REST JSON + Multipart"| NGINX
    SYNC -->|"Reintento automático FIFO al reconectar"| NGINX
    NGINX -->|"/api/v1/*"| MW
    ORM --> PG
    SRV --> PUB
    SRV --> PRIV
```

---

## 3. Actores y Casos de Uso Principales

```mermaid
flowchart LR
    V["Visitante Anónimo"]
    C["Consumidor Verificado (DNI + Face Scan)"]
    P["Productor Verificado (DNI + Face Scan)"]
    A["Moderador / Admin (.env)"]

    UC1(["Explorar catálogo y filtrar por categoría/distrito"])
    UC2(["Ver perfil público de productor y mapa"])
    UC3(["Registrarse y verificar identidad (DNI + Face Scan Beta)"])
    UC4(["Registrar intención de compra y abrir WhatsApp/Llamada"])
    UC5(["Calificar productor (1-5 estrellas) tras negociar"])
    UC6(["Reportar fraude / estafa con evidencia"])
    UC7(["Gestionar perfil de chacra, fotos y ubicación GPS"])
    UC8(["Publicar/editar cosechas (online u offline) y crear categorías"])
    UC9(["Cerrar trato con descuento automático de stock"])
    UC10(["Auditar denuncias, ver KYC privado y suspender/banear"])
    UC11(["Administrar categorías oficiales y comunitarias"])

    V --> UC1
    V --> UC2
    V --> UC3

    C --> UC1
    C --> UC2
    C --> UC4
    C --> UC5
    C --> UC6

    P --> UC1
    P --> UC6
    P --> UC7
    P --> UC8
    P --> UC9

    A --> UC10
    A --> UC11
```

---

## 4. Diagrama de Clases UML del Dominio

```mermaid
classDiagram
    class District {
        +int id
        +str name
        +str province
        +str department
        +float latitude
        +float longitude
    }

    class User {
        +int id
        +str full_name
        +str email
        +str password_hash
        +str role
        +str dni
        +str whatsapp_phone
        +str verification_status
        +bool is_active
        +str suspension_reason
        +datetime verified_at
    }

    class VerificationRecord {
        +int id
        +str dni_number
        +str dni_photo_filename
        +str selfie_photo_filename
        +str liveness_challenge
        +bool liveness_passed
        +float face_score
        +str capture_mode
        +bool consent_accepted
    }

    class ProducerProfile {
        +int id
        +str farm_name
        +str community_name
        +str ruc
        +str bio
        +int experience_years
        +float hectares
        +float latitude
        +float longitude
        +str delivery_modes
        +str payment_methods
        +str farm_photos_json
        +float rating_avg
        +int rating_count
        +int completed_deals_count
    }

    class Category {
        +int id
        +str name
        +str slug
        +str description
        +bool is_official
        +bool is_active
    }

    class Harvest {
        +int id
        +str title
        +str variety
        +str unit_type
        +Decimal price_per_unit
        +Decimal available_quantity
        +Decimal min_order_quantity
        +date harvest_date
        +str quality_grade
        +bool is_negotiable
        +str status
    }

    class HarvestImage {
        +int id
        +str image_url
        +int sort_order
    }

    class ContactInquiry {
        +int id
        +Decimal requested_quantity
        +Decimal offered_unit_price
        +Decimal estimated_total_pen
        +str preferred_delivery
        +str preferred_payment
        +str channel
        +str status
    }

    class Review {
        +int id
        +int rating
        +str comment
    }

    class FraudReport {
        +int id
        +str reason
        +str details
        +str evidence_image_url
        +str status
        +str admin_notes
    }

    District "1" --> "0..*" User : ubica
    District "1" --> "0..*" Harvest : origen
    User "1" --> "0..1" VerificationRecord : valida_kyc
    User "1" --> "0..1" ProducerProfile : perfil_chacra
    User "1" --> "0..*" Harvest : publica
    Category "1" --> "0..*" Harvest : clasifica
    Harvest "1" *-- "0..5" HarvestImage : galerias
    Harvest "1" --> "0..*" ContactInquiry : recibe_ofertas
    User "1" --> "0..*" ContactInquiry : solicita_compra
    ContactInquiry "1" --> "0..1" Review : habilita_resena
    User "1" --> "0..*" FraudReport : denuncia_o_reportado
```

---

## 5. Diagramas de Secuencia y Estados Críticos

### 5.1 Secuencia: Registro y Verificación Automática DNI + Face Scan (Beta)

```mermaid
sequenceDiagram
    actor U as Usuario (Productor / Consumidor)
    participant FE as Frontend (AuthVerifyModal + FaceScanBeta)
    participant API as Backend FastAPI (/api/v1/auth)
    participant IMG as media_service.py (Pillow)
    participant DB as PostgreSQL 16

    U->>FE: Completa datos (DNI 8 dígitos, WhatsApp +51, rol)
    FE->>API: POST /api/v1/auth/register
    API->>DB: Valida UNIQUE (email, dni, whatsapp_phone) e inserta User (PENDING)
    DB-->>API: User creado (+ ProducerProfile si PRODUCER)
    API-->>FE: 201 Created + JWT Bearer + status=PENDING

    U->>FE: Toma foto DNI + completa Face Scan (cámara en vivo o fallback móvil) + acepta Ley 29733
    FE->>FE: analyzeVideoOrImageFrame() + computeFrameMotion() + compressImageFile()
    FE->>API: POST /api/v1/auth/verify-identity (multipart/form-data)
    API->>IMG: save_validated_image() -> valida contraste/tamaño, elimina EXIF, guarda en private_kyc/
    IMG-->>API: dni_filename, selfie_filename + métricas
    API->>DB: Inserta VerificationRecord + actualiza User.verification_status = VERIFIED_BETA + AuditLog
    DB-->>API: Commit atómico
    API-->>FE: 200 OK (Sello Identidad Verificada Beta activo)
```

### 5.2 Secuencia: Protección Anti-Estafa, Negociación por WhatsApp y Reseña

```mermaid
sequenceDiagram
    actor B as Comprador
    participant FE as Frontend (HarvestDetailModal)
    participant API as Backend FastAPI
    participant DB as PostgreSQL 16

    B->>FE: Abre detalle de cosecha
    FE->>API: GET /api/v1/harvests/{id} (sin token o PENDING)
    API-->>FE: HarvestOut (contact_locked=true, whatsapp_phone=null)
    Note over FE: Muestra candado anti-estafa y botón "Verificarme"

    B->>FE: Inicia sesión como VERIFIED_BETA y envía cantidad/oferta
    FE->>API: POST /api/v1/inquiries (Bearer JWT)
    API->>API: require_verified_user() valida VERIFIED_BETA y buyer != producer
    API->>DB: Inserta ContactInquiry + incrementa Harvest.inquiries_count
    API-->>FE: 201 Created + whatsapp_url (wa.me prellenado) + tel_url
    FE-->>B: Habilita botón "Abrir WhatsApp con mensaje listo" y "Llamar"
```

### 5.3 Diagrama de Estados: Ciclo de Vida de Cuenta (`verification_status`)

```mermaid
stateDiagram-v2
    [*] --> PENDING : Registro inicial (POST /auth/register)
    PENDING --> VERIFIED_BETA : DNI + Face Scan Beta aprobados
    VERIFIED_BETA --> SUSPENDED : Auto-suspensión (>= 3 denuncias OPEN) o acción Admin
    SUSPENDED --> VERIFIED_BETA : Admin reactiva tras revisión
    SUSPENDED --> BANNED : Admin confirma fraude (is_active = false)
    VERIFIED_BETA --> BANNED : Bloqueo directo por Admin
    BANNED --> [*]
```

---

## 6. Estructura Modular del Sistema

### 6.1 Módulos del Backend (`backend/app/`)

| Módulo / Archivo | Responsabilidad Técnica |
| :--- | :--- |
| `core/config.py` | Configuración vía `pydantic-settings` (`DATABASE_URL`, `UPLOAD_DIR`, `AUTO_SUSPEND_REPORT_THRESHOLD=3`, `ADMIN_*` opcional por entorno). |
| `core/database.py` | Motor SQLAlchemy 2.0 (`pool_pre_ping=True`, `pool_size=10` en PostgreSQL; `PRAGMA foreign_keys=ON` en SQLite). |
| `core/security.py` | Hashing `PBKDF2-HMAC-SHA256` (260k iteraciones), firma/verificación JWT `HS256`, guardias `get_current_user`, `require_verified_user`, `require_roles` y `SimpleRateLimiter`. |
| `core/time_utils.py` | Normalización de marcas temporales en zona horaria `America/Lima` (UTC-5). |
| `models/entities.py` | Definición ORM 3FN de las 11 tablas del sistema con restricciones `CHECK`, `UNIQUE` e índices. |
| `services/validators.py` | Normalización y validación estricta de DNI peruano (8 dígitos), WhatsApp (`+519XXXXXXXX`), RUC (`10`/`20` + 9 dígitos), slugs de categorías y generación de enlaces `wa.me` / `tel:`. |
| `services/media_service.py` | Validación binaria de imágenes con Pillow, eliminación de metadatos EXIF, chequeo de luminancia/desviación estándar y separación segura entre `public/` y `private_kyc/`. |
| `services/reference_seed.py` | Precarga limpia idempotente (16 distritos del Valle del Mantaro, 7 categorías oficiales y Admin solo si está en `.env`). Cero datos demo. |
| `services/audit_service.py` | Registro inmutable de eventos sensibles en `audit_logs`. |
| `api/v1/serializers.py` | Serialización consciente de privacidad: oculta `whatsapp_phone` (`null`) y activa `contact_locked=true` a cualquier visitante no verificado. |
| `api/v1/*.py` | 9 routers REST: `health`, `auth`, `categories`, `media`, `producers`, `harvests`, `inquiries`, `reviews`, `moderation`. |

### 6.2 Módulos del Frontend (`frontend/src/`)

| Módulo / Archivo | Responsabilidad Técnica |
| :--- | :--- |
| `App.tsx` | Enrutamiento por pestañas, sesión JWT, banners de estado KYC/suspensión, deep-links (`?producer=ID`, `?harvest=ID`), barra inferior móvil y eventos PWA. |
| `pages/MarketplacePage.tsx` | Catálogo público de cosechas, búsqueda, píldoras dinámicas de categorías, filtros y estado vacío sin datos ficticios. |
| `pages/ProducersPage.tsx` | Directorio de productores verificados con mapa interactivo del Valle del Mantaro. |
| `pages/ProducerDashboardPage.tsx` | Panel del productor: publicación de cosechas (online u offline), creación rápida de categorías, edición de perfil/chacra/GPS y gestión de interesados con descuento de stock. |
| `pages/DealsPage.tsx` | Historial de negociaciones del comprador, acceso rápido a WhatsApp/llamada y publicación de reseñas verificadas. |
| `pages/ModerationPage.tsx` | Consola exclusiva de Admin: bandeja de denuncias, visor autenticado de KYC privado (`private_kyc`), control de usuarios y gobierno de categorías. |
| `components/FaceScanBeta.tsx` | Flujo interactivo de foto DNI + escaneo facial en vivo (`getUserMedia`) + fallback móvil (`capture="user"`). |
| `components/AuthVerifyModal.tsx` | Login por correo/DNI y registro en 2 pasos (datos -> KYC Beta). |
| `components/HarvestDetailModal.tsx` | Detalle de cosecha, bloqueo anti-estafa y registro de intención de compra que desbloquea WhatsApp. |
| `components/ProducerProfileModal.tsx` | Perfil público completo del productor, galería de chacra, mapa Leaflet, cosechas activas y reseñas. |
| `components/LocationMap.tsx` | Componente reutilizable Leaflet + OpenStreetMap (modo visualización y modo selector interactivo de coordenadas). |
| `components/FraudReportModal.tsx` | Reporte de fraude/estafa con subida opcional de evidencia. |
| `services/api.ts` | Cliente HTTP con manejo tipado de errores, `multipart/form-data`, fallback a caché IndexedDB y encolado offline de cosechas. |
| `services/offlineStore.ts` & `syncEngine.ts` | Persistencia IndexedDB (`agromantaro_offline_v1`), cola FIFO de borradores y registro de Service Worker (`sw.js`). |
| `utils/faceScanUtils.ts` & `imageCompress.ts` | Detección facial (`FaceDetector` nativo + heurística YCbCr/movimiento en canvas) y compresión JPEG en cliente. |

---

## 7. Matriz de Endpoints REST (`/api/v1`)

| Método | Ruta | Acceso / RBAC | Propósito |
| :--- | :--- | :--- | :--- |
| `GET` | `/health`, `/meta/districts`, `/meta/options` | Público | Salud de BD, 16 distritos y catálogos de unidades/entregas/pagos. |
| `POST` | `/auth/register`, `/auth/login` | Público (Rate-limited) | Registro (`PENDING`) e inicio de sesión por correo o DNI. |
| `POST` | `/auth/verify-identity` | Autenticado | Sube DNI + Selfie, valida liveness/calidad y promueve a `VERIFIED_BETA`. |
| `GET` | `/auth/me` | Autenticado | Retorna perfil propio, DNI enmascarado y contador de reportes (Admin). |
| `GET` | `/categories` | Público / Admin | Lista categorías activas (Admin puede ver inactivas). |
| `POST` | `/categories` | `PRODUCER` verificado / `ADMIN` | Crea categoría con deduplicación estricta por `slug`. |
| `PATCH`/`DELETE` | `/categories/{id}` | Solo `ADMIN` | Edita, promueve a oficial, desactiva o elimina categoría sin uso. |
| `POST`/`GET` | `/media/upload`, `/media/{filename}` | Auth (POST) / Público (GET) | Sube y sirve imágenes públicas comprimidas y sin EXIF. |
| `GET` | `/producers`, `/producers/{id}` | Público (WhatsApp oculto si no verificado) | Directorio y perfil completo de productores verificados. |
| `PATCH` | `/producers/me/profile` | `PRODUCER` | Actualiza chacra, RUC, comunidad, mapa GPS, fotos y medios de pago. |
| `GET` | `/harvests`, `/harvests/{id}` | Público (WhatsApp oculto si no verificado) | Catálogo y detalle de cosechas activas de productores verificados. |
| `GET`/`POST`/`PATCH`/`DELETE` | `/harvests/mine`, `/harvests`, `/harvests/{id}` | `PRODUCER` verificado | Gestión completa de cosechas propias. |
| `POST`/`GET`/`PATCH` | `/inquiries`, `/inquiries/mine`, `/inquiries/{id}/status` | Verificado | Registra intención, entrega link WhatsApp/llamada y permite descontar stock al completar. |
| `POST`/`GET` | `/reviews`, `/producers/{id}/reviews` | Verificado (POST) / Público (GET) | Registra calificación única por intención y recalcula reputación. |
| `POST` | `/reports` | Verificado | Registra denuncia de fraude; auto-suspende si alcanza 3 denunciantes únicos. |
| `GET`/`PATCH` | `/moderation/dashboard`, `/reports`, `/users`, `/kyc-file/{filename}` | Solo `ADMIN` | Consola de moderación y auditoría segura de documentos KYC privados. |

---

## 8. Decisiones de Arquitectura (ADRs)

* **ADR-01 — Verificación KYC Beta en navegador + respaldo móvil:** Ejecutar detección facial ligera en el cliente (`FaceDetector` + heurística YCbCr/movimiento) y validación de nitidez/luminancia en el servidor (Pillow) evita costos mensuales de APIs biométricas de terceros en etapa MVP, mientras `MOBILE_CAMERA_FALLBACK` asegura operación incluso antes de habilitar HTTPS.
* **ADR-02 — Aislamiento de contacto como control anti-estafa:** La serialización en el servidor (`serializers.py`) decide si incluye `whatsapp_phone` basándose en el token JWT del solicitante. Incluso si un atacante inspecciona la red o llama directamente al API sin verificarse, nunca obtiene el teléfono del productor.
* **ADR-03 — Categorías híbridas con `slug` único:** Permite diversificar el marketplace más allá de un solo cultivo (papa, quinua, hortalizas, lácteos, frutas) sin fragmentar el catálogo en duplicados por tildes o mayúsculas (`"Flores"` y `"FLÓRES"` colisionan en `slug="flores"`).
* **ADR-04 — Registro de intención previo a WhatsApp:** Resuelve el problema de fuga de plataforma: la negociación ocurre donde el agricultor ya está acostumbrado (WhatsApp), pero AgroMantaro conserva trazabilidad del pedido, habilita reseñas verificadas y permite descontar stock real.
