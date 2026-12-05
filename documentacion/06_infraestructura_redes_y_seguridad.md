# 06. Infraestructura de Redes, Despliegue VPS y Seguridad (CES03N2 · CG04N2)

**Responsables:** Diego Flores Yupanqui (Backend/VPS) & `[COMPLETAR NOMBRE — Pruebas QA e Infraestructura]`

---

## 1. Topología de Red y Despliegue en VPS Multi-IP

El sistema corre contenerizado en **Ubuntu VPS** asignado a la IP dedicada **`45.94.66.201:8090`**, sin interferir con otros servicios existentes del host (`apache2` en `80/443`, `nginx` en `8088/8089`, `postgres` local en `5432`).

```mermaid
flowchart TB
    Users["Productores / Compradores\n(Celular PWA y PC)"] -->|"TCP 8090 (o HTTPS 443 con dominio)"| UFW["Firewall Perimetral UFW\nRegla dedicada: to 45.94.66.201 port 8090"]
    UFW --> Frontend["Contenedor papamarket-frontend\nNginx 1.27 Alpine (SPA + Gzip + Proxy /api)"]
    Frontend -->|"Red privada Docker: internal"| Backend["Contenedor papamarket-backend\nFastAPI + 2 Workers Uvicorn (no-root uid 1001)"]
    Backend -->|"TCP 5432 (NO expuesto al host)"| PG[("Contenedor papamarket-postgres\nPostgreSQL 16 Alpine + TZ=America/Lima")]
    Backend -->|"HTTPS saliente"| EXT["Open-Meteo API & OSRM/OSM"]
    Cron["Cron Diario 02:00 a. m. Lima"] -.->|"pg_dump .sql.gz (retención 14 días)"| PG
```

---

## 2. Controles de Seguridad, Disponibilidad y Conectividad

| Dimensión | Implementación verificable |
|---|---|
| **Aislamiento de red** | PostgreSQL (`5432`) y FastAPI (`8000`) **no están expuestos al exterior**; únicamente Nginx publica `BIND_IP:HTTP_PORT`. |
| **Principio de menor privilegio** | El backend ejecuta como usuario sin privilegios `agromarket` (`uid 1001`) y el firewall UFW cierra todo puerto no autorizado. |
| **Seguridad web (OWASP)** | Cabeceras `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, JWT firmado con expiración, `PBKDF2-HMAC-SHA256` (260k iter), rate-limiting y `audit_logs`. |
| **Disponibilidad** | `HEALTHCHECK` activo cada 20–30 s en PostgreSQL (`pg_isready`), Backend (`/api/v1/health`) y Frontend, más `restart: unless-stopped` y **modo offline PWA** en celulares. |
| **Respaldos y recuperación** | Scripts probados [`infraestructura/backup-db.sh`](../infraestructura/backup-db.sh) y [`infraestructura/restore-db.sh`](../infraestructura/restore-db.sh). |
| **HTTPS para instalación PWA móvil** | Perfil opcional `--profile tls` con [`infraestructura/Caddyfile`](../infraestructura/Caddyfile) (Let's Encrypt automático) o proxy inverso en Apache + Certbot sobre un subdominio. |

---

## 3. Verificación de Conectividad y Despliegue (Evidencia reproducible)

```bash
# 1. Validar sintaxis de infraestructura
docker compose config --quiet

# 2. Desplegar en VPS (IP dedicada 45.94.66.201:8090)
./infraestructura/deploy-vps.sh

# 3. Comprobar conectividad y zona horaria desde otro dispositivo o terminal
curl -s http://45.94.66.201:8090/api/v1/health
# Respuesta esperada: {"status":"ok","service":"PapaMarket Mantaro","timezone":"America/Lima","currency":"PEN","primary_unit":"kg","database":"connected"}
```
