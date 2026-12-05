# Declaración de Herramientas, Fuentes, Bibliotecas, Datos e Inteligencia Artificial

**Entregable obligatorio #9 — Bases del III Hackathon UPLA 2026 (Apartados 9.1, 10 y 11)**  
**Proyecto:** PapaMarket Mantaro (`https://github.com/ArturoFY/papamarket-mantaro`)

---

## 1. Declaración Explícita de Uso de Inteligencia Artificial (Art. 11)

Conforme al apartado 11 de las Bases oficiales, el equipo declara de manera transparente el uso de asistencia de Inteligencia Artificial durante la preparación, prototipado, pruebas y documentación técnica:

| Herramienta de IA | Finalidad de uso | Verificación y responsabilidad asumida por el equipo |
|---|---|---|
| **Antigravity (Google DeepMind — asistente de ingeniería de software)** | Apoyo en estructuración modular del código (FastAPI / React / TypeScript / PWA Offline), generación de casos de prueba `pytest`, redacción estructurada de documentación técnica y generación de fotografías editoriales ilustrativas de variedades de papa. | Todo el código fue compilado, auditado y probado localmente y en VPS (`20/20` pruebas `pytest` + pruebas E2E en navegador real). No se incluyó ningún dato personal real ni confidencial sin autorización. Cada integrante domina y defiende su módulo ante el jurado (Instrumento 4). |

> **Declaración de integridad (Art. 10 y 11):** La IA no sustituye la autoría, criterio de ingeniería ni defensa individual del equipo. Cualquier recurso genérico de base reutilizado durante la jornada del Hackathon queda expresamente declarado aquí, y ningún dato de campo, entrevista o prueba no ejecutada ha sido fabricado.

---

## 2. Lenguajes, Frameworks y Bibliotecas de Software Libre

| Capa | Tecnología / Biblioteca | Licencia | Finalidad |
|---|---|---|---|
| **Backend** | Python 3.12, FastAPI, Uvicorn, Pydantic v2 | PSF / MIT / BSD | API REST modular, validación estricta y OpenAPI automático |
| **Persistencia** | PostgreSQL 16, SQLAlchemy 2.0, psycopg 3, Alembic | PostgreSQL / MIT / LGPL | Base de datos relacional 3FN, transacciones ACID y migraciones |
| **Seguridad** | PyJWT, `hashlib.pbkdf2_hmac` (stdlib Python) | MIT / PSF | Firma de tokens JWT y hashing `PBKDF2-HMAC-SHA256` (260k iter) |
| **Cliente HTTP / Pruebas** | `httpx`, `pytest`, Playwright | BSD / MIT / Apache 2.0 | Consumo de APIs externas y pruebas automatizadas `CP01–CP12` + E2E |
| **Frontend** | React 19, TypeScript, Vite, Lucide React | MIT / Apache 2.0 / ISC | SPA responsiva móvil y PWA instalable sin frameworks CSS pesados |
| **Mapas** | Leaflet + OpenStreetMap tiles | BSD-2 / ODbL | Visualización geográfica de distritos paperos y rutas del Mantaro |
| **Infraestructura** | Docker, Docker Compose, Nginx, Caddy 2, UFW | Apache 2.0 / BSD | Contenerización, proxy inverso, Gzip, HTTPS automático y firewall |
| **Documentación / Presentación** | Markdown, Mermaid, `python-pptx`, Chromium PDF | MIT / Apache 2.0 | Diagramas UML/ER, informes técnicos y generación de `.pptx`/PDF |

---

## 3. Servicios Externos Consumidos (Entregable #14 / CP12)

| Servicio Externo | Endpoint / Proveedor | Licencia / Atribución | Uso en PapaMarket |
|---|---|---|---|
| **Open-Meteo Weather API** | `https://api.open-meteo.com/v1/forecast` | CC BY 4.0 (Open-Meteo) | Consulta de temperatura, mínimo nocturno y lluvia por distrito papero del Mantaro para alertas de heladas y despacho. |
| **OSRM / OpenStreetMap Routing** | `https://router.project-osrm.org/route/v1/driving/` | BSD-2 / © OpenStreetMap contributors | Obtención de distancia vial, tiempo de viaje y polilínea real entre distrito productor y mercado destino (con respaldo local offline). |
| **OpenStreetMap Tile Server** | `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png` | © OpenStreetMap contributors (ODbL) | Cartografía base del mapa interactivo en el módulo de Logística. |

---

## 4. Fuentes de Datos y Transparencia Metodológica (`CG02N2`)

1. **Datos geográficos y comerciales de referencia:** Coordenadas aproximadas, altitudes y corredores viales de Huancayo, Chupaca, Concepción, Jauja, Sicaya, Sapallanga, Matahuasi, Ahuac, Tarma y Santa Anita (Lima).
2. **Dataset técnico de demostración (etiquetado en BD con `is_reference_dataset = true`):**
   - Los perfiles de usuarios de prueba (`*@papamarket.pe`), lotes iniciales de 6 variedades de papa y las series históricas mensuales de 24 meses constituyen un **conjunto de datos técnicos de demostración** para validar los algoritmos de OE02, OE03 y OE04.
   - **No representan entrevistas reales ni reemplazan boletines oficiales.** Para la fase de validación de campo, el equipo contrastará con fuentes verificables del **SIEA-MIDAGRI** (Sistema Integrado de Estadística Agraria), **EMMSA** (Gran Mercado Mayorista de Lima) e **INEI** (CENAGRO / Compendio Estadístico de Junín).
3. **Imágenes del catálogo:** Fotografías ilustrativas libres de derechos de terceros generadas expresamente para la demostración del prototipo (`frontend/public/images/papa-*.jpg`).
4. **Documentos oficiales del concurso citados:**
   - Universidad Peruana Los Andes (2026). *Bases del III Hackathon en Ingeniería de Sistemas y Computación 2026*.
   - Universidad Peruana Los Andes (2026). *Instrumento 2: Rúbrica de evaluación del Track 2 — Integración de Sistemas*.
   - Universidad Peruana Los Andes (2026). *Instrumento 4: Ficha de defensa individual*.
