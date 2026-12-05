# PapaMarket Mantaro

**Plataforma web y móvil (PWA Offline-First) especializada en la comercialización inteligente, control de inventarios ACID, trazabilidad, cálculo logístico y pronóstico de demanda de PAPA del Valle del Mantaro (Junín, Perú).**

- **Evento:** III Hackathon en Ingeniería de Sistemas y Computación 2026 — Universidad Peruana Los Andes (UPLA)
- **Track:** Track 2 — Integración de Sistemas (Ciclos V al VII · Nivel 2)
- **Reto:** Agroconecta Mantaro (enfoque especializado en cadena comercial de la papa)
- **Nombre del equipo:** `[COMPLETAR NOMBRE DEL EQUIPO]`
- **Moneda / Unidad / Zona horaria:** Soles peruanos (`PEN`, `S/`) · Kilogramo (`kg`) y sacos estándar de `50 kg` · `America/Lima` (UTC-5)

---

## Equipo del Proyecto (5 Integrantes)

| Rol | Integrante | Responsabilidad principal |
|---|---|---|
| **Product Owner (PO)** | **Frank Matias Urcuhuaranga** | Diagnóstico del problema papero, objetivos, alcance, usuarios beneficiarios, ética, impacto y sustentación. |
| **Scrum Master** | **Jefferson Paredes Yauri** | Planificación ágil, tablero Kanban, gestión de riesgos, modelo relacional 3FN, consultas SQL y modelos cuantitativos. |
| **Backend** | **Diego Flores Yupanqui** | Arquitectura FastAPI, seguridad JWT/RBAC, transacciones ACID, integración externa (Open-Meteo + OSRM) y despliegue. |
| **Frontend** | **`[COMPLETAR NOMBRE — Frontend y UX/UI]`** | Interfaz responsiva móvil, PWA instalable, modo offline IndexedDB + auto-sync, accesibilidad y mapa Leaflet. |
| **Pruebas (QA)** | **`[COMPLETAR NOMBRE — Pruebas QA e Infraestructura]`** | Matriz de pruebas CP01–CP12, pruebas E2E móvil/offline, evidencias de conectividad, seguridad y manuales. |

Ver detalle de contribuciones verificables en [`aportes_integrantes.md`](aportes_integrantes.md).

---

## Funcionalidades Implementadas (15/15 Entregables · 11 Competencias)

1. **Catálogo Especializado de Papa (`OE01`):** 6 variedades reales del Valle del Mantaro (*Papa Blanca Yungay, Papa Rosada Canchan, Papa Amarilla Tumbay, Papa Nativa Huayro Rojo, Papa Nativa Peruanita y Papa Blanca Perricholi*) con precio `S//kg`, precio por saco `50 kg`, filtros por distrito/calibre y alertas de stock bajo.
2. **Inventarios ACID, Kardex, Transporte y Trazabilidad (`OE02`):** Lotes físicos (`PAPA-XXX-YYYY-NNN`), bloqueo anti-sobreventa (`409 Conflict`), devolución automática al cancelar, Kardex inmutable, placa/guía de transporte y consulta completa de trazabilidad por lote (`/api/v1/inventory/trace/{lot_code}`).
3. **Modelos Matemáticos Integrados (`OE03 / CE01N2`):**
   - **Punto de Reposición:** $PR = (D \times L) + SS$ con comparación de 3 escenarios (Base, Menor demanda -30%, Retraso +2 días) y cálculo de sacos a reponer.
   - **Costos Logísticos y Rentabilidad:** Combustible ajustado por dificultad vial andina, peajes, chofer, empaque/estiba, merma económica, utilidad neta, ROI, **Precio y Volumen de Equilibrio**, sensibilidad `-15%` a `+15%` y **Comparador Multi-Mercado** (Huancayo, Chupaca, Concepción, Jauja, Tarma, Santa Anita Lima).
4. **Integración de Servicios Externos Reales (`Entregable #14 / CP12`):**
   - **Open-Meteo API** (`api.open-meteo.com`): clima agrícola en tiempo real y alertas de helada/lluvia por distrito papero.
   - **Leaflet + OpenStreetMap + OSRM** (`router.project-osrm.org`): mapa interactivo de distritos paperos y trazado de rutas viales reales con respaldo offline.
5. **Analítica Comercial y Estimación de Demanda (`OE04 / CG05N2`):** Dashboard con alertas de stock bajo, calidad de datos, exportación CSV y pronóstico comparando **WMA-3**, **Holt Doble Exponencial** y **Regresión Lineal Estacional** (`MAE`, `RMSE`, `MAPE` + banda de confianza 90%).
6. **PWA Instalable en Celular + Modo Sin Conexión (`CG04N2`):** Navegación inferior móvil táctil, Service Worker, caché local en IndexedDB, cálculo matemático local sin señal y **cola FIFO de sincronización automática** al reconectar.

---

## Estructura del Repositorio (Guía Track 2 — Sección 7.2)

```text
papamarket-mantaro/
├── frontend/                          # React + TypeScript + Vite + Leaflet + PWA Offline-First
├── backend/                           # FastAPI + SQLAlchemy 2.0 + Open-Meteo/OSRM + Pytest
├── database/                          # schema.sql (PostgreSQL 3FN), consultas_analiticas.sql, diccionario
├── documentacion/                     # 9 informes técnicos cubriendo las 11 competencias e Instrumento 4
├── infraestructura/                   # Scripts VPS, Caddy HTTPS, backups, UFW y empaquetador ZIP
├── pruebas/                           # Matriz formal CP01–CP12 ejecutada y evidencias de QA
├── evidencias/                        # Capturas reales (escritorio, celular PWA, offline/sync, mapa, PR)
├── presentacion/                      # 05_Presentacion.pptx + guion de demostración ante el jurado
├── docker-compose.yml                 # Orquestación PostgreSQL 16 + FastAPI + Nginx (+ Caddy TLS)
├── README.md                          # Guía de instalación y ejecución
├── declaracion_herramientas_IA.md     # Declaración formal (Bases Art. 10 y 11)
├── aportes_integrantes.md             # Aportes y bitácora por integrante (Instrumento 4)
├── Enlace_Repositorio_GitHub.txt      # URL oficial del repositorio
└── .env.example                       # Variables de entorno sin secretos
```

---

## Instrucciones de Instalación y Ejecución

### Opción 1: Ejecución Local Rápida (Desarrollo / Laboratorio)

#### 1. Backend (FastAPI — Puerto `8000`)
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
Documentación interactiva Swagger/OpenAPI: `http://localhost:8000/docs`

#### 2. Frontend PWA (React + Vite — Puerto `5173`)
```bash
cd frontend
npm install
npm run dev
```
Aplicación web y móvil local: `http://localhost:5173`

#### 3. Ejecutar Suite Oficial de Pruebas (`CP01–CP12`, 20 tests)
```bash
cd backend
.venv/bin/pytest -v
```

### Opción 2: Despliegue en Producción VPS con Docker Compose
```bash
cp .env.example .env
# Configurar POSTGRES_PASSWORD, JWT_SECRET_KEY (openssl rand -hex 32), BIND_IP y HTTP_PORT
chmod +x infraestructura/*.sh
./infraestructura/deploy-vps.sh
```

---

## Cuentas de Demostración (Evaluación del Jurado)

| Rol | Correo electrónico | Contraseña |
|---|---|---|
| **Productor Papero** | `productor@papamarket.pe` | `Mantaro2026!` |
| **Comprador Mayorista** | `comprador@papamarket.pe` | `Mantaro2026!` |
| **Administrador** | `admin@papamarket.pe` | `AdminMantaro2026!` |
