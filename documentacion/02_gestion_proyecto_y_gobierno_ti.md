# 02. Gestión del Proyecto, Gobierno de TI y Bitácora (CG01N2 · CES04N2)

- **Responsable principal:** Jefferson Paredes Yauri (Scrum Master) & Frank Matias Urcuhuaranga (Product Owner)

---

## 1. Acta de Constitución del Proyecto (Project Charter)

| Campo | Especificación |
|---|---|
| **Nombre del proyecto** | **PapaMarket Mantaro** |
| **Patrocinador académico** | Escuela Profesional de Ingeniería de Sistemas y Computación — UPLA (III Hackathon 2026, Track 2) |
| **Propósito de negocio** | Reducir brechas de información comercial, sobreventa y pérdida logística en la comercialización de papa del Valle del Mantaro. |
| **Alcance incluido (MVP v2.0)** | Catálogo especializado en 6 variedades de papa, inventarios ACID por lote y Kardex, trazabilidad, transporte, Punto de Reposición (`PR`), calculadora logística + multi-mercado, analítica + pronóstico de demanda, integración Open-Meteo/OSRM/Leaflet, PWA instalable offline-first, despliegue VPS y pruebas `CP01–CP12`. |
| **Fuera de alcance (v2.0)** | Pasarela bancaria en vivo (Culqi/Yape API) y facturación electrónica directa SUNAT UBL 2.1 (previstos para fase de escalamiento comercial). |
| **Criterios de éxito** | 15/15 entregables del Track 2 cumplidos, `20/20` pruebas `pytest` (`CP01–CP12`) aprobadas, `0px` overflow móvil, sincronización offline verificada y 5/5 integrantes preparados para defensa individual (`Instrumento 4`). |

---

## 2. Tablero Kanban y Cronograma de Desarrollo

| ID | Tarea | Responsable | Estado | Evidencia |
|---|---|---|---|---|
| T-01 | Diagnóstico papero, objetivos y alcance | Frank Matias Urcuhuaranga (PO) | **Completado** | `01_informe_tecnico_papamarket.md` |
| T-02 | Historias de usuario HU-01 a HU-12 y RF/RNF | Frank Matias Urcuhuaranga (PO) | **Completado** | `03_requerimientos_e_historias_usuario.md` |
| T-03 | Modelo 3FN (13 tablas), `schema.sql` y consultas SQL | Jefferson Paredes Yauri (SM) | **Completado** | `database/` |
| T-04 | Modelo de Punto de Reposición (`PR`) y escenarios | Jefferson Paredes Yauri (SM) | **Completado** | `05_modelos_matematicos_y_analitica.md` |
| T-05 | Backend FastAPI ACID, JWT/RBAC, Kardex y Trazabilidad | Diego Flores Yupanqui (Backend) | **Completado** | `backend/app/` |
| T-06 | Integración externa Open-Meteo + OSRM | Diego Flores Yupanqui (Backend) | **Completado** | `backend/app/api/v1/external.py` |
| T-07 | Frontend React, Leaflet, PWA móvil y Offline Auto-Sync | `[COMPLETAR — Frontend]` | **Completado** | `frontend/` |
| T-08 | Suite `CP01–CP12`, pruebas E2E móvil y despliegue VPS | `[COMPLETAR — Pruebas QA]` | **Completado** | `pruebas/`, `infraestructura/` |
| T-09 | Presentación `.pptx`, PDFs y validación de campo real | Equipo completo (5 integrantes) | **En cierre** | `presentacion/`, `evidencias/` |

---

## 3. Presupuesto Referencial de Operación (Soles Peruanos — PEN)

| Rubro | Especificación | Costo mensual (PEN) | Total 6 meses (PEN) |
|---|---|---:|---:|
| Servidor VPS Linux (Contabo / equivalente) | 2–4 vCPU, 4+ GB RAM, SSD, Ubuntu 24.04 | S/ 45.00 | S/ 270.00 |
| Dominio `.pe` / `.com` (prorrateado) | Para habilitar HTTPS/PWA en producción | S/ 12.00 | S/ 72.00 |
| Certificado SSL/TLS (Let's Encrypt) | Renovación automática con Caddy / Certbot | S/ 0.00 | S/ 0.00 |
| Stack y APIs externas | FastAPI, PostgreSQL 16, React, Leaflet, Open-Meteo, OSRM | S/ 0.00 | S/ 0.00 |
| Respaldos externos (Storage S3/B2) | Réplica diaria de `pg_dump` comprimido | S/ 8.00 | S/ 48.00 |
| **Total operativo estimado** | **Piloto productivo Valle del Mantaro** | **S/ 65.00 / mes** | **S/ 390.00** |

---

## 4. Matriz de Riesgos de TI y Controles (CES04N2)

| Riesgo | Probabilidad | Impacto | Medida de control implementada |
|---|---|---|---|
| Pérdida de señal en chacra o durante la demostración | Alta | Alto | **PWA Offline-First**: Service Worker + IndexedDB + cálculo local de fletes/PR + cola FIFO de auto-sincronización + respaldo local si falla internet. |
| Sobreventa de lotes de papa por pedidos concurrentes | Media | Alto | Transacciones ACID en `orders.py`, `CHECK (available_kg >= 0)` en PostgreSQL y bloqueo `409 Conflict` verificado en `CP08`. |
| Acceso no autorizado o fuga de datos personales | Media | Alto | Contraseñas `PBKDF2-HMAC-SHA256` (260k iter), JWT, RBAC estricto (`CP11`), consentimiento Ley 29733, rate-limiting y `audit_logs`. |
| Caída de APIs externas (Open-Meteo / OSRM) | Media | Medio | Caché TTL de 15 minutos + degradación elegante a matriz vial local y estimación climatológica por altitud. |
| Pérdida de base de datos en VPS | Baja | Crítico | Respaldos automáticos diarios (`infraestructura/backup-db.sh`) con retención de 14 días y prueba de restauración (`restore-db.sh`). |

---

## 5. Bitácora de Decisiones, Problemas Resueltos y Mejoras (CG01N2)

| Iteración | Problema detectado | Corrección técnica aplicada | Resultado verificado |
|---|---|---|---|
| Iteración 1 | `SEASONAL_OLS` arrojaba `MAPE = 6.00%` en cortes parciales de 20 meses por sesgo de pendiente. | Se implementó **desestacionalización iterativa (5 pasadas)** antes del ajuste OLS en `demand_analytics.py`. | `MAPE` bajó a `< 0.50%` en backtesting (`test_math_models.py`). |
| Iteración 2 | En despliegue VPS, el volumen `pg_data` conservaba credenciales previas y 2 workers corrían `seed` a la vez. | Se creó `backend/app/init_db.py` en proceso único antes de Uvicorn y manejo seguro de `IntegrityError`. | Arranque determinista y limpio en PostgreSQL 16. |
| Iteración 3 | En prueba móvil Playwright, `window.addEventListener('load')` dentro de `useEffect` no disparaba registro del Service Worker si la página ya estaba cargada. | Se comprobó `document.readyState === 'complete'` en `syncEngine.ts`. | Service Worker activo 100% en primera carga móvil. |
| Iteración 4 | En `LogisticsPage`, `min="20"` + `step="50"` bloqueaba el envío HTML5 del valor `2500 kg`. | Se cambió a `step="any"` en entradas numéricas de logística y reposición. | Simulación y guardado offline 100% operativos. |

---

## 6. Análisis de Viabilidad e Indicadores de Gobierno

- **Viabilidad técnica:** Alta (tecnologías abiertas maduras, Docker reproducible, probado en VPS real).
- **Viabilidad económica:** Alta (operación < S/ 65/mes, cero licencias propietarias).
- **Viabilidad operativa:** Alta mediante diseño móvil simple, sacos de `50 kg` y funcionamiento sin señal rural.
- **Indicadores de gobierno:** Disponibilidad objetivo $\ge 99.0\%$ (`/api/v1/health`), tasa de éxito QA $= 100\%$ (`20/20` pruebas), completitud de datos $\ge 95\%$, RPO $\le 24\text{ h}$.
