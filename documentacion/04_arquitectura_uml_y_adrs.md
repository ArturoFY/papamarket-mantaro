# 04. Diseño de Arquitectura, Diagramas UML y ADRs (CES01N2 · CG03N2)

**Entregable específico Track 2 (#11) — PapaMarket Mantaro**  
**Responsable:** Diego Flores Yupanqui (Backend y Arquitectura)

---

## 1. Arquitectura Integrada del Sistema (Monolito Modular + PWA Offline + APIs Externas)

```mermaid
flowchart LR
    subgraph Cliente["Dispositivo Móvil / PC (PWA Instalable)"]
        UI["React 19 + TS + Leaflet Map"]
        SW["Service Worker (sw.js)\nCaché App Shell + Fotos"]
        IDB[("IndexedDB\nCaché + Cola FIFO Offline")]
        UI <--> SW
        UI <--> IDB
    end

    subgraph VPS["Servidor VPS Ubuntu — Docker Compose (45.94.66.201:8090)"]
        NGX["Nginx Reverse Proxy\n(SPA + Gzip + OWASP Headers)"]
        API["FastAPI Monolito Modular\n(Uvicorn 2 Workers, no-root)"]
        DB[("PostgreSQL 16\n13 Tablas 3FN — Red Interna")]
        NGX -->|"/api/v1/*"| API
        API -->|SQLAlchemy 2.0| DB
    end

    subgraph Externos["Servicios Externos Reales (CP12)"]
        OM["Open-Meteo API\nClima y Alertas de Helada"]
        OSRM["OSRM / OpenStreetMap\nRutas Viales y Mapas"]
    end

    UI -->|"HTTP/HTTPS + Auto-Sync"| NGX
    API -->|"HTTPS + TTL Cache 15m"| OM
    API -->|"HTTPS + Fallback Local"| OSRM
    UI -->|"Tiles Cartográficos"| OSRM
```

---

## 2. Decisiones de Arquitectura (ADRs)

| ADR | Decisión adoptada | Alternativa descartada | Justificación técnica |
|---|---|---|---|
| **ADR-001** | **Monolito Modular** en FastAPI | Microservicios con colas externas | Garantiza transacciones ACID directas entre `orders` e `inventory_lots`, menor latencia y consumo óptimo en VPS. |
| **ADR-002** | **PostgreSQL 16** (3FN) + `Decimal` | Base NoSQL / `float` | Evita errores de redondeo monetario (`PEN`) y asegura `CHECK (available_kg >= 0)` a nivel motor de BD. |
| **ADR-003** | **PWA Offline-First con IndexedDB + Cola FIFO** | App web dependiente 100% de señal | Resuelve la conectividad intermitente en chacras del Valle del Mantaro sin exigir publicación en Play Store/App Store. |
| **ADR-004** | **Open-Meteo + OSRM/Leaflet** con respaldo local | Google Maps API (de pago / requiere tarjeta) | 100% gratuito, licencia abierta verificable, sin API keys privadas expuestas y con degradación elegante offline. |
| **ADR-005** | **PBKDF2-HMAC-SHA256 (260k) + JWT + RBAC** | Sesiones en memoria / hashes simples | Cumple guías OWASP, auditable y sin dependencias C frágiles en contenedores Alpine/Slim. |

---

## 3. Diagrama de Casos de Uso (UML)

```mermaid
flowchart LR
    P["Productor Papero"]
    C["Comprador Mayorista"]
    A["Administrador"]

    UC1(["Registrarse con Ley 29733"])
    UC2(["Filtrar catálogo de papa por tipo/distrito"])
    UC3(["Publicar variedad de papa y lotes en kg"])
    UC4(["Registrar mermas e ingresos en Kardex"])
    UC5(["Generar pedido ACID (online u offline)"])
    UC6(["Gestionar despacho y transporte (placa/guía)"])
    UC7(["Consultar trazabilidad del lote"])
    UC8(["Calcular Punto de Reposición PR"])
    UC9(["Simular flete, rentabilidad y mapa climático"])
    UC10(["Ver dashboard, stock bajo y pronóstico"])
    UC11(["Auditar seguridad y exportar CSV"])

    P --> UC1 & UC2 & UC3 & UC4 & UC6 & UC7 & UC8 & UC9 & UC10
    C --> UC1 & UC2 & UC5 & UC7 & UC9
    A --> UC3 & UC4 & UC6 & UC8 & UC10 & UC11
```

---

## 4. Diagrama de Secuencia — Sincronización Offline → Online con Reserva ACID

```mermaid
sequenceDiagram
    actor ProductorComprador as Usuario en Campo (Celular)
    participant PWA as React PWA + IndexedDB
    participant API as FastAPI Orders
    participant DB as PostgreSQL 16

    Note over ProductorComprador,PWA: Sin señal celular (Modo Avión)
    ProductorComprador->>PWA: Registra pedido de 100 kg Papa Yungay
    PWA->>PWA: Detecta offline -> Guarda en IndexedDB sync_queue (FIFO)
    PWA-->>ProductorComprador: "Guardado localmente (Pendientes: 1)"

    Note over ProductorComprador,API: Recupera señal 4G / Wi-Fi
    PWA->>PWA: Evento window 'online' -> syncOfflineQueue()
    PWA->>API: POST /api/v1/orders (Bearer JWT)
    API->>DB: Valida stock >= 100 kg, reserva lote, crea Kardex + COMMIT
    alt Stock suficiente
        API-->>PWA: 201 Created (PED-2026-XXXXXX)
        PWA->>PWA: Elimina ítem de sync_queue y refresca caché
        PWA-->>ProductorComprador: "Conexión restablecida: 1 operación sincronizada"
    else Stock agotado mientras estuvo offline
        API-->>PWA: 409 Conflict (Stock insuficiente)
        PWA->>PWA: Marca ítem FAILED con mensaje claro para revisión
    end
```
