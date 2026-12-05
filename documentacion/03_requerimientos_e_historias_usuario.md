# 03. Especificación de Requerimientos e Historias de Usuario (CES01N2 · CG03N2)

**Entregable específico Track 2 (#10) — PapaMarket Mantaro**  
**Responsable:** Frank Matias Urcuhuaranga (Product Owner)

---

## 1. Requerimientos Funcionales (RF)

| Código | Módulo | Descripción verificable | Endpoint / Pantalla |
|---|---|---|---|
| **RF01** | Autenticación | Permitir registro con roles `PRODUCTOR` y `COMPRADOR` exigiendo consentimiento informado Ley N° 29733. | `POST /api/v1/auth/register` |
| **RF02** | Autenticación | Validar inicio de sesión con correo/contraseña y emitir JWT con control RBAC. | `POST /api/v1/auth/login` |
| **RF03** | Catálogo Papa | Listar y filtrar variedades de papa por búsqueda, tipo (Blanca, Color, Amarilla, Nativa), distrito y calibre. | `GET /api/v1/products` |
| **RF04** | Catálogo Papa | Permitir al productor publicar variedades de papa con precio (`S//kg`), costo de producción, punto de reposición (`PR`) y lote inicial. | `POST /api/v1/products` |
| **RF05** | Inventarios | Controlar lotes físicos (`PAPA-XXX-YYYY-NNN`) en `kg` y sacos de `50 kg`, rechazando valores negativos. | `POST /api/v1/inventory/lots` |
| **RF06** | Kardex | Registrar ingresos, mermas poscosecha y ajustes en un Kardex inmutable con motivo y responsable. | `POST /api/v1/inventory/lots/{id}/movements` |
| **RF07** | Pedidos ACID | Crear pedidos reservando stock atómicamente, bloqueando sobreventas (`409 Conflict`) y calculando flete estimado. | `POST /api/v1/orders` |
| **RF08** | Despacho y Transporte | Avanzar estados (`PENDIENTE` → `CONFIRMADO` → `EN_PREPARACION` → `EN_TRANSITO` → `ENTREGADO` / `CANCELADO`), registrar placa/transportista y devolver stock al cancelar. | `PATCH /api/v1/orders/{id}/status` |
| **RF09** | Trazabilidad | Consultar trazabilidad completa de cualquier lote de papa (origen, altitud, cosecha, Kardex y despachos). | `GET /api/v1/inventory/trace/{lot_code}` |
| **RF10** | Punto de Reposición | Calcular `PR = (D × L) + SS` con 3 escenarios (Base, Menor demanda, Retraso) y sacos sugeridos a reponer. | `POST /api/v1/inventory/reorder-point` |
| **RF11** | Logística OE03 | Calcular costo logístico, utilidad neta, margen, ROI, equilibrio (`P_eq`, `Q_eq`), sensibilidad y comparador multi-mercado. | `POST /api/v1/logistics/calculate` y `/compare-scenarios` |
| **RF12** | Analítica OE04 | Mostrar dashboard en vivo con GMV, alertas de stock bajo, calidad de datos, exportación CSV y pronóstico de demanda. | `GET /api/v1/analytics/overview` y `/demand-forecast` |
| **RF13** | Servicios Externos | Consumir clima agrícola en vivo (Open-Meteo) y rutas viales reales (OSRM/OpenStreetMap) con mapa Leaflet. | `GET /api/v1/external/weather` y `/route` |
| **RF14** | Offline-First PWA | Permitir uso sin internet (caché IndexedDB, cálculo local y cola FIFO) y sincronización automática al reconectar. | `sw.js`, `offlineStore.ts`, `syncEngine.ts` |

---

## 2. Requerimientos No Funcionales (RNF)

| Código | Categoría | Especificación medible |
|---|---|---|
| **RNF01** | Seguridad | Contraseñas con `PBKDF2-HMAC-SHA256` (260,000 iteraciones), RBAC en backend, cabeceras OWASP y rate-limiting en auth. |
| **RNF02** | Integridad de datos | Aritmética decimal exacta (`NUMERIC` / `Decimal`), integridad referencial FK y `CHECK (available_kg >= 0)`. |
| **RNF03** | Responsividad móvil | Interfaz adaptable a pantallas desde `360px` con `0px` de desbordamiento horizontal y controles táctiles `>= 44px`. |
| **RNF04** | Accesibilidad | Contraste WCAG AA+ (`> 12:1`), foco visible, `skip-link` y lenguaje claro en español (`es-PE`). |
| **RNF05** | Disponibilidad y Resiliencia | Contenedores Docker con `HEALTHCHECK`, política `restart: unless-stopped` y modo offline en el cliente. |
| **RNF06** | Localización | Moneda `PEN (S/)`, unidad `kg` (y sacos `50 kg`), zona horaria `America/Lima` (UTC-5). |
| **RNF07** | Privacidad | Cumplimiento de consentimiento informado previo de la Ley N° 29733 registrado con marca temporal. |
| **RNF08** | Mantenibilidad | Arquitectura modular separada por capas (`api`, `schemas`, `services`, `models`), OpenAPI automático y suite `pytest`. |

---

## 3. Historias de Usuario (HU) con Criterios de Aceptación

- **HU-01 (Registro con privacidad):** *Como productor papero*, quiero registrarme aceptando el uso comercial de mis datos (Ley 29733) para publicar mis cosechas con respaldo legal. **Criterio:** Si no marca consentimiento, el sistema rechaza el registro (HTTP 400).
- **HU-02 (Publicación por variedad y sacos):** *Como productor*, quiero publicar Papa Blanca Yungay con precio por kg, lote inicial y punto de reposición para que aparezca visible en el catálogo. **Criterio:** El catálogo muestra `S//kg`, precio por saco `50 kg` y stock exacto.
- **HU-03 (Búsqueda filtrada):** *Como comprador mayorista*, quiero filtrar papa por tipo, distrito del Mantaro y calibre para encontrar el lote adecuado rápidamente.
- **HU-04 (Pedido sin sobreventa):** *Como comprador*, quiero solicitar un volumen en kg y que el sistema reserve mi stock evitando que se venda dos veces. **Criterio:** Si pido más del stock disponible, retorna error `409 Conflict`.
- **HU-05 (Control de merma Kardex):** *Como productor*, quiero registrar mermas poscosecha en un lote para conocer mi tasa real de pérdida. **Criterio:** Se descuenta `available_kg`, aumenta `merma_kg` y queda fila inmutable en Kardex.
- **HU-06 (Cancelación con devolución automática):** *Como comprador o productor*, quiero cancelar un pedido pendiente y que los kg reservados regresen automáticamente a stock disponible.
- **HU-07 (Despacho con transporte y trazabilidad):** *Como productor*, quiero asignar transportista, placa y guía al despachar para que el comprador consulte la trazabilidad completa del lote (`PAPA-XXX`).
- **HU-08 (Punto de reposición):** *Como gestor de acopio*, quiero calcular `PR = (D × L) + SS` y ver 3 escenarios para decidir cuántos sacos de 50 kg reponer antes de quedarme sin stock.
- **HU-09 (Optimización de flete multi-mercado):** *Como productor*, quiero comparar mi utilidad neta vendiendo en Huancayo vs. Chupaca, Concepción, Jauja, Tarma o Santa Anita (Lima) para elegir la plaza más rentable.
- **HU-10 (Clima y mapa en vivo):** *Como productor*, quiero ver en un mapa la ruta hacia el mercado y la alerta de heladas/lluvias (Open-Meteo) en mi distrito para programar la cosecha y el toldo del camión.
- **HU-11 (Dashboard y pronóstico):** *Como administrador/productor*, quiero visualizar alertas de stock bajo y el pronóstico de demanda a 4 meses con métricas `MAE/RMSE/MAPE` para planificar la siguiente campaña.
- **HU-12 (Uso móvil en chacra sin señal):** *Como productor rural*, quiero instalar la app en mi celular, usarla sin señal y que mis registros se sincronicen solos cuando regrese a la ciudad.
