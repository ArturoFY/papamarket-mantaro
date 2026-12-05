# Relación de Funciones, Aportes Individuales y Bitácora del Equipo

- **Proyecto:** PapaMarket Mantaro (Reto: Agroconecta Mantaro — Track 2: Integración de Sistemas)
- **Universidad:** Universidad Peruana Los Andes (UPLA) — III Hackathon en Ingeniería de Sistemas y Computación 2026
- **Nombre del equipo:** `[COMPLETAR NOMBRE DEL EQUIPO]`
- **Código del equipo:** `[COMPLETAR CÓDIGO]`
- **Fecha del evento:** `[CONFIRMAR FECHA OFICIAL CON COMITÉ]`

> **Nota para el equipo:** Completar los campos marcados entre corchetes (`[COMPLETAR ...]`) antes del cierre de entregas, incluyendo los enlaces a commits reales y firmas de conformidad. Este documento sustenta el **Entregable #8 (Bases 9.1)** y la verificación individual del **Instrumento 4 (18 puntos)**.

---

## 1. Matriz de Integrantes y Responsabilidades

| N.º | Rol en el Equipo | Apellidos y Nombres | Código UPLA / Ciclo | Competencias Principales |
|---:|---|---|---|---|
| **1** | **Product Owner (PO) — Líder e Investigador** | **Frank Matias Urcuhuaranga** | `[COMPLETAR CÓDIGO / CICLO]` | `CG01N2`, `CG02N2`, `CG04N2`, `CES04N2`, `CES05N2` |
| **2** | **Scrum Master — Gestión, BD y Analítica** | **Jefferson Paredes Yauri** | `[COMPLETAR CÓDIGO / CICLO]` | `CG01N2`, `CG05N2`, `CE01N2`, `CES02N2`, `CES04N2` |
| **3** | **Backend — Arquitectura, API y Servicios Externos** | **Diego Flores Yupanqui** | `[COMPLETAR CÓDIGO / CICLO]` | `CES01N2`, `CES03N2`, `CG04N2`, `CE01N2` |
| **4** | **Frontend — UX/UI, PWA Offline y Mapas** | **`[COMPLETAR NOMBRE — Frontend]`** | `[COMPLETAR CÓDIGO / CICLO]` | `CG03N2`, `CG04N2`, `CES01N2` |
| **5** | **Pruebas (QA) — Calidad, Evidencias e Infraestructura** | **`[COMPLETAR NOMBRE — Pruebas QA]`** | `[COMPLETAR CÓDIGO / CICLO]` | `CES03N2`, `CES01N2`, `CG01N2`, `CG03N2` |

---

## 2. Detalle de Aportes Verificables por Integrante

### Integrante 1 — Frank Matias Urcuhuaranga (Product Owner)
- **Actividades realizadas:**
  - Delimitación del problema comercial y logístico de la papa en el Valle del Mantaro (`documentacion/01_informe_tecnico_papamarket.md`).
  - Definición de objetivos, usuarios beneficiarios (productores paperos, compradores mayoristas, transportistas) e historias de usuario (`documentacion/03_requerimientos_e_historias_usuario.md`).
  - Evaluación de ética, privacidad (Ley N° 29733), impacto social e innovación (`documentacion/07_innovacion_impacto_y_etica.md`).
  - Estructura y guion de la presentación ejecutiva ante el jurado (`presentacion/05_Presentacion.pptx`).
- **Decisiones clave defendidas:** Especializar el sistema 100% en **papa** con sacos estándar de `50 kg` para entregar una solución realista y profundamente validable en 14 horas.
- **Evidencias verificables:** `documentacion/01_informe_tecnico_papamarket.md`, `documentacion/03_requerimientos_e_historias_usuario.md`, `documentacion/07_innovacion_impacto_y_etica.md`, `presentacion/05_Presentacion.pptx`.
- **Bitácora de avances / mejoras:** `[REGISTRAR HORAS Y AJUSTES REALIZADOS DURANTE LA JORNADA]`

### Integrante 2 — Jefferson Paredes Yauri (Scrum Master / BD y Analítica)
- **Actividades realizadas:**
  - Acta de constitución, planificación por sprints, cronograma de la jornada, tablero Kanban, presupuesto en PEN y matriz de riesgos (`documentacion/02_gestion_proyecto_y_gobierno_ti.md`).
  - Diseño del modelo relacional normalizado en 3FN (13 tablas), generación de `database/schema.sql`, `database/consultas_analiticas.sql` y `database/diccionario_datos.md`.
  - Formulación y validación del modelo de **Punto de Reposición** (`PR = D × L + SS` con 3 escenarios) y métricas de pronóstico de demanda (`MAE`, `RMSE`, `MAPE`) en `documentacion/05_modelos_matematicos_y_analitica.md`.
- **Decisiones clave defendidas:** Normalizar distritos, mercados y categorías en tablas maestras separadas (3FN) y usar tipos `NUMERIC` exactos en PostgreSQL para evitar errores de redondeo en soles (`PEN`) y kilogramos (`kg`).
- **Evidencias verificables:** `database/schema.sql`, `database/consultas_analiticas.sql`, `database/diccionario_datos.md`, `documentacion/02_gestion_proyecto_y_gobierno_ti.md`, `documentacion/05_modelos_matematicos_y_analitica.md`.
- **Bitácora de avances / mejoras:** `[REGISTRAR HORAS Y AJUSTES REALIZADOS DURANTE LA JORNADA]`

### Integrante 3 — Diego Flores Yupanqui (Backend y Arquitectura)
- **Actividades realizadas:**
  - Diseño de arquitectura de Monolito Modular en capas y ADRs (`documentacion/04_arquitectura_uml_y_adrs.md`).
  - Desarrollo de API REST en FastAPI (`backend/app/api/v1/`): autenticación JWT + `PBKDF2-HMAC-SHA256`, RBAC, catálogo de papa, inventario ACID con Kardex, pedidos con devolución automática de stock y trazabilidad por lote.
  - Integración de servicios externos reales (`backend/app/api/v1/external.py`): **Open-Meteo API** (clima y alertas de helada) y **OSRM / OpenStreetMap** (rutas viales reales) con caché TTL y respaldo local.
  - Implementación del motor cuantitativo de fletes, equilibrio, sensibilidad y pronóstico (`logistics_math.py`, `demand_analytics.py`) y despliegue en VPS Docker (`45.94.66.201:8090`).
- **Decisiones clave defendidas:** Elegir Monolito Modular sobre microservicios para garantizar transacciones ACID directas entre `orders` e `inventory_lots` y corregir el sesgo de pendiente en `SEASONAL_OLS` mediante desestacionalización iterativa.
- **Evidencias verificables:** `backend/app/`, `docker-compose.yml`, `documentacion/04_arquitectura_uml_y_adrs.md`, commits en GitHub (`ArturoFY/papamarket-mantaro`).
- **Bitácora de avances / mejoras:** `[REGISTRAR HORAS Y AJUSTES REALIZADOS DURANTE LA JORNADA]`

### Integrante 4 — `[COMPLETAR NOMBRE — Frontend y UX/UI]`
- **Actividades realizadas:**
  - Diseño editorial accesible (contraste WCAG AA+, botones táctiles >= 44px, navegación inferior móvil) en `frontend/src/index.css` y `frontend/src/App.tsx`.
  - Desarrollo de las 4 vistas interactivas (`MarketplacePage`, `OperationsPage`, `LogisticsPage`, `AnalyticsPage`), gráficos SVG nativos (`Charts.tsx`), modal de trazabilidad (`LotTraceModal.tsx`) y mapa interactivo **Leaflet + OpenStreetMap** (`MantaroMap.tsx`).
  - Implementación de **PWA instalable en celular** (`manifest.webmanifest`, `sw.js`, íconos PNG) y **modo sin conexión con sincronización automática FIFO** (`offlineStore.ts`, `offlineLogistics.ts`, `syncEngine.ts`, `OfflineSyncModal.tsx`).
- **Decisiones clave defendidas:** Prescindir de frameworks CSS pesados y librerías masivas de gráficos para lograr un bundle ligero apto para celulares económicos con señal rural intermitente en el Valle del Mantaro.
- **Evidencias verificables:** `frontend/src/`, `frontend/public/manifest.webmanifest`, `frontend/public/sw.js`, capturas móviles en `evidencias/`.
- **Bitácora de avances / mejoras:** `[REGISTRAR HORAS Y AJUSTES REALIZADOS DURANTE LA JORNADA]`

### Integrante 5 — `[COMPLETAR NOMBRE — Pruebas QA e Infraestructura]`
- **Actividades realizadas:**
  - Diseño y ejecución de la matriz formal de pruebas **`CP01–CP12`** (`backend/tests/test_cp01_cp12_hackathon.py`) más pruebas unitarias, seguridad RBAC y pruebas E2E móvil/offline.
  - Documentación de resultados reales, hallazgos y correcciones aplicadas (`pruebas/informe_pruebas_cp01_cp12.md`).
  - Configuración y documentación de infraestructura VPS, topología de red, aislamiento de PostgreSQL, firewall UFW, respaldos diarios y empaquetado de entrega (`infraestructura/`, `documentacion/06_infraestructura_redes_y_seguridad.md`).
  - Verificación de la matriz de autoevaluación de las 11 competencias (`documentacion/08_matriz_cumplimiento_33pts.md`).
- **Decisiones clave defendidas:** Automatizar `CP01–CP12` en `pytest` + Playwright móvil para demostrar con evidencia reproducible que no existe sobreventa, stock negativo ni acceso no autorizado, y verificar conectividad real del servidor.
- **Evidencias verificables:** `backend/tests/`, `pruebas/informe_pruebas_cp01_cp12.md`, `infraestructura/`, `evidencias/`.
- **Bitácora de avances / mejoras:** `[REGISTRAR HORAS Y AJUSTES REALIZADOS DURANTE LA JORNADA]`
