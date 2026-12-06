# 06. Infraestructura Tecnológica — Topología, Despliegue y Seguridad

**Proyecto:** AgroMantaro — Marketplace Agrícola Verificado del Valle del Mantaro (`v3.0.0`)  
**Archivos de infraestructura:** [`docker-compose.yml`](../docker-compose.yml), [`backend/Dockerfile`](../backend/Dockerfile), [`frontend/Dockerfile`](../frontend/Dockerfile), [`frontend/nginx.conf`](../frontend/nginx.conf), [`infraestructura/`](../infraestructura/)  
**Responsable:** Diego Flores Yupanqui — *Developer (Arquitectura Core, Modelado de Datos, Despliegue y Estructura Técnica)*

---

## 1. Topología de Red y Contenedores en VPS Ubuntu

El sistema está diseñado para desplegarse en un **VPS Ubuntu** dedicado con dirección IP secundaria **`45.94.66.201`** (puerto **`8090`**), evitando colisiones con otros proyectos que ya operan en la IP principal del servidor (`80`, `443`, `5432`, `3000`, `4000`, `8088`, `8089`).

### Diagrama de Topología de Red y Aislamiento

```mermaid
flowchart TD
    INET["Usuarios Web / Móvil PWA (Valle del Mantaro)"]
    UFW["Firewall Perimetral UFW (VPS Ubuntu)"]

    subgraph VPS["VPS Ubuntu — IP dedicada 45.94.66.201"]
        subgraph DockerNet["Red Docker Bridge Aislada: internal (Sin exposición directa de BD/API)"]
            CADDY["agromantaro-caddy (Opcional --profile tls | Puertos 80/443 HTTPS)"]
            FE["agromantaro-frontend (Nginx 1.27 Alpine | 45.94.66.201:8090 -> :80)"]
            BE["agromantaro-backend (Python 3.12 Slim + Uvicorn 2 workers | :8000 interno)"]
            PG[("agromantaro-postgres (PostgreSQL 16 Alpine | :5432 interno)")]
        end

        VOL_PG[("Volumen pg_data (/var/lib/postgresql/data)")]
        VOL_UP[("Volumen uploads_data (/app/uploads/public + private_kyc)")]
        VOL_BK[("Carpeta ./infraestructura/backups (*.sql.gz)")]
    end

    INET -->|"HTTP :8090 o HTTPS :443"| UFW
    UFW --> CADDY
    UFW --> FE
    CADDY -->|"reverse_proxy TLS"| FE
    FE -->|"Proxy /api/v1/* (max 20 MB)"| BE
    BE -->|"psycopg3 TCP :5432"| PG
    PG --- VOL_PG
    PG --- VOL_BK
    BE --- VOL_UP
```

### Principios de Aislamiento Aplicados
1. **PostgreSQL (`5432`) y FastAPI (`8000`) nunca se exponen a Internet:** Solo son accesibles dentro de la red bridge interna `internal`.
2. **Único punto de entrada:** El tráfico externo entra exclusivamente por `agromantaro-frontend` (Nginx en `45.94.66.201:8090`) o por `agromantaro-caddy` (`80/443` cuando se habilita dominio TLS).
3. **Encadenamiento por salud (`HEALTHCHECK`):** `frontend` no arranca hasta que `backend` responde `200 OK` en `/api/v1/health`, y `backend` no arranca hasta que `postgres` pasa `pg_isready`.

---

## 2. Arquitectura de Contenedores e Imágenes

| Servicio | Imagen Base | Usuario / Privilegios | Puertos | Volúmenes | Healthcheck |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `agromantaro-postgres` | `postgres:16-alpine` | `postgres` (interno) | `5432` (solo interno) | `pg_data`, `./infraestructura/backups` | `pg_isready` cada 10 s |
| `agromantaro-backend` | `python:3.12-slim` | **`agromarket` (UID 1001, no-root)** | `8000` (solo interno) | `uploads_data:/app/uploads` | `curl /api/v1/health` cada 20 s |
| `agromantaro-frontend` | Multi-stage: `node:22-alpine` -> `nginx:1.27-alpine` | Nginx runtime | `${BIND_IP}:${HTTP_PORT}:80` | — (bundle estático en imagen) | `wget http://127.0.0.1/` cada 30 s |
| `agromantaro-caddy` *(opcional)* | `caddy:2-alpine` | Caddy runtime | `80:80`, `443:443` | `Caddyfile`, `caddy_data`, `caddy_config` | Certificado ACME automático |

### Detalles Clave de Compilación y Arranque
* **Inicialización sin condiciones de carrera (`backend/Dockerfile`):** Antes de lanzar los 2 workers de Uvicorn, se ejecuta en proceso único `python -m app.init_db`, creando el esquema y sembrando los 16 distritos, 7 categorías y el Admin opcional de `.env` de forma idempotente.
* **Permisos de almacenamiento multimedia:** El `Dockerfile` crea `/app/uploads/public` y `/app/uploads/private_kyc` y asigna propiedad al usuario no-root `agromarket` (UID 1001) para evitar errores de escritura en el volumen persistente `uploads_data`.
* **Optimización Nginx (`frontend/nginx.conf`):**
  - `client_max_body_size 20m;` para soportar fotos de cosechas y documentos KYC desde teléfonos móviles.
  - Compresión `gzip` habilitada para redes rurales de bajo ancho de banda.
  - `sw.js` y `manifest.webmanifest` servidos con `Cache-Control: no-cache` para propagar actualizaciones de la PWA sin quedarse atrapados en caché antigua.

---

## 3. Procedimiento de Despliegue Idempotente y Respaldos

### 3.1 Despliegue en VPS (`infraestructura/deploy-vps.sh`)
El script `deploy-vps.sh` ejecuta 4 fases verificables con `set -euo pipefail`:
1. Valida existencia de `.env` (permisos `600`) y sintaxis con `docker compose config`.
2. Construye imágenes actualizadas (`docker compose build --pull`).
3. Levanta la pila estándar (`docker compose up -d --remove-orphans`) o con HTTPS automático (`./infraestructura/deploy-vps.sh --tls`).
4. Verifica estado de contenedores y ejecuta prueba viva contra `http://127.0.0.1:8000/api/v1/health`.

### 3.2 Consideración Crítica de HTTPS para Face Scan en Vivo y PWA
Los navegadores modernos (Chrome, Safari, Edge) clasifican las direcciones IP por HTTP plano (`http://45.94.66.201:8090`) como *contexto no seguro*, restringiendo `navigator.mediaDevices.getUserMedia()` (cámara en vivo) y el botón nativo de instalación PWA:
- **En HTTP plano (pruebas por IP):** AgroMantaro activa automáticamente el modo de respaldo `MOBILE_CAMERA_FALLBACK` (`<input type="file" capture="user">`) para que los productores y consumidores puedan verificarse igualmente desde su celular.
- **En HTTPS con dominio propio (`--tls` con Caddy):** Se habilitan de inmediato la **cámara frontal en vivo (liveness)**, la **geolocalización GPS** y la **instalación nativa PWA** en Android/iOS.

### 3.3 Estrategia de Respaldos y Recuperación (RPO / RTO)
* **Respaldo (`infraestructura/backup-db.sh`):** Ejecuta `pg_dump --clean --if-exists | gzip` dentro del contenedor PostgreSQL, nombra el archivo con timestamp en zona `America/Lima` (`agromantaro_YYYYMMDD_HHMMSS.sql.gz`) y aplica **retención automática de 14 días** (`find ... -mtime +14 -delete`). Recomendado en `cron` diario a las `02:00`.
* **Restauración (`infraestructura/restore-db.sh`):** Restaura un dump comprimido específico de forma controlada en PostgreSQL.
* **Respaldo de imágenes:** El volumen `uploads_data` puede sincronizarse periódicamente con `rsync` o snapshot de volumen Docker para preservar fotos de chacras y expedientes KYC.

---

## 4. Arquitectura de Seguridad y Privacidad (OWASP + Ley N° 29733)

| Capa | Control Implementado | Archivo / Evidencia |
| :--- | :--- | :--- |
| **Autenticación y Contraseñas** | Hashing `PBKDF2-HMAC-SHA256` con **260,000 iteraciones**, salt aleatorio de 16 bytes por usuario y comparación en tiempo constante (`hmac.compare_digest`). | `backend/app/core/security.py` |
| **Sesiones y Autorización (RBAC)** | Tokens JWT firmados (`HS256`) con expiración controlada (`ACCESS_TOKEN_EXPIRE_MINUTES=720`), guardias por rol (`require_roles`) y estado KYC (`require_verified_user`). | `backend/app/core/security.py` |
| **Protección contra Fuerza Bruta** | Limitador de tasa en ventana deslizante (`SimpleRateLimiter`: 35 peticiones / 60 s por IP en `/register` y `/login`). | `backend/app/core/security.py`, `auth.py` |
| **Prevención de Inyección SQL** | Consultas 100 % parametrizadas mediante SQLAlchemy 2.0 ORM (`select()`), cero concatenación SQL. | `backend/app/api/v1/*.py` |
| **Privacidad de Identidad (Ley N° 29733)** | Consentimiento explícito obligatorio (`consent_accepted=true`). Fotos de DNI y selfie aisladas en `private_kyc/` (inaccesibles vía `/api/v1/media/`), servidas solo a `ADMIN` con `Cache-Control: no-store`. En `/auth/me` el DNI se devuelve enmascarado (`••••5678`). | `media_service.py`, `auth.py`, `moderation.py` |
| **Seguridad Multimedia** | Límite de 8 MB en backend y 20 MB en Nginx, validación real con Pillow, eliminación total de metadatos EXIF (GPS/modelo de celular), renombrado UUID `.jpg` y regex estricta anti-Path Traversal (`^[a-f0-9]{20,40}\.jpg$`). | `backend/app/services/media_service.py` |
| **Control Anti-Fraude** | Restricción `UNIQUE` en DNI y WhatsApp; ocultamiento server-side de `whatsapp_phone` a anónimos/`PENDING`; suspensión preventiva automática al acumular `>= 3` denuncias únicas abiertas; auditoría inmutable en `audit_logs`. | `entities.py`, `serializers.py`, `moderation.py` |
| **Cabeceras HTTP OWASP** | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: geolocation=(self), camera=(self), microphone=()`, y `HSTS` en Caddy TLS. | `backend/app/main.py`, `frontend/nginx.conf`, `infraestructura/Caddyfile` |
| **Firewall Perimetral (VPS)** | Política `default deny incoming`, `limit 22/tcp` contra fuerza bruta SSH, apertura controlada de puertos HTTP/HTTPS o `8090/tcp`. | `infraestructura/setup-firewall-ufw.sh` |
| **Gestión de Secretos** | `.env` excluido en `.gitignore`; `.env.example` sin contraseñas reales; sin credenciales demo en el código fuente. | `.gitignore`, `.env.example` |
