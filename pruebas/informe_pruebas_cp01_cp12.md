# Informe Oficial de Pruebas Funcionales (`CP01–CP12`), Seguridad y E2E Móvil/Offline

**Entregables obligatorios #6 y #15 — PapaMarket Mantaro (III Hackathon UPLA 2026 — Track 2)**  
**Responsable:** `[COMPLETAR NOMBRE — Pruebas QA e Infraestructura]`  
**Entorno verificado:** Python 3.12 + `pytest 9.2.0` + FastAPI TestClient (BD aislada por test) + Playwright Chromium móvil (`390×844`).

---

## 1. Resultados Reales de la Matriz Oficial `CP01–CP12`

Ejecutado mediante `backend/.venv/bin/pytest -v` sobre [`backend/tests/test_cp01_cp12_hackathon.py`](../backend/tests/test_cp01_cp12_hackathon.py): **20/20 pruebas aprobadas (100%)**.

| Código | Caso de prueba | Datos de entrada / Precondición | Resultado esperado | Resultado obtenido (real) | Estado |
|---|---|---|---|---|---|
| **CP01** | Inicio de sesión válido | `productor@papamarket.pe` / `Mantaro2026!` | Acceso concedido con JWT y rol `PRODUCTOR` | HTTP `200`, `token_type="bearer"`, `role="PRODUCTOR"` | **APROBADO** |
| **CP02** | Contraseña incorrecta | `productor@papamarket.pe` / `ClaveIncorrecta999` | Acceso rechazado | HTTP `401 Unauthorized` + evento en `audit_logs` | **APROBADO** |
| **CP03** | Registrar productor | Nuevo usuario `PRODUCTOR` + `privacy_consent_accepted=true` | Registro almacenado con fecha Ley 29733 | HTTP `201 Created`, usuario persistido con rol `PRODUCTOR` | **APROBADO** |
| **CP04** | Agregar producto papa | `Papa Blanca Única de Sicaya`, `1500 kg` (`30 sacos`) | Visible en catálogo con lote inicial | HTTP `201`, `available_sacks_50kg=30`, hallado en `GET /products?search=Única` | **APROBADO** |
| **CP05** | Registrar stock negativo | `POST /inventory/lots` con `initial_kg=-250.00` | Operación rechazada | HTTP `422 Unprocessable Entity` (rechazado por Pydantic y `CHECK`) | **APROBADO** |
| **CP06** | Realizar pedido | Comprador solicita `300 kg` de `Papa Blanca Yungay` | Pedido creado y stock reservado (`available -= 300`, `reserved += 300`) | HTTP `201`, `total_kg=300.00`, reserva exacta en lote | **APROBADO** |
| **CP07** | Confirmar y entregar pedido | Productor pasa `CONFIRMADO` → `EN_TRANSITO` (`W5P-310`) → `ENTREGADO` | Inventario actualizado (`reserved=0`, `sold+=300`) y trazable | HTTP `200` en cada paso; trazabilidad `/trace/{lot_code}` muestra placa `W5P-310` | **APROBADO** |
| **CP08** | Solicitar más del stock disponible | Comprador solicita `99999 kg` de `Papa Nativa Peruanita` | Operación rechazada sin sobreventa | HTTP `409 Conflict` (stock intacto) | **APROBADO** |
| **CP09** | Calcular punto de reposición | `D=30 kg/día`, `L=3 días`, `SS=20 kg`, `Inv=90 kg` | `PR = 110 kg`, decisión `REPONER`, retraso `+2d` = `170 kg` | HTTP `200`, `reorder_point_kg=110.00`, `decision="REPONER"`, 3 escenarios exactos | **APROBADO** |
| **CP10** | Consultar dashboard | `GET /api/v1/analytics/overview` | Indicadores actualizados y alertas de stock bajo | HTTP `200`, `6` variedades activas, `low_stock_products_count >= 1` (`Peruanita`) | **APROBADO** |
| **CP11** | Acceder sin permisos | `GET /orders` sin token y `GET /audit-logs` como `COMPRADOR` | Acceso restringido | HTTP `401` (sin token) y HTTP `403 Forbidden` (rol insuficiente) | **APROBADO** |
| **CP12** | Consumir servicio externo | `GET /external/weather` (Open-Meteo) y `GET /external/route` (OSRM) | Integración funcional con alerta agrícola y distancia vial | HTTP `200`, temperatura + alerta (`Open-Meteo`), distancia + polilínea vial | **APROBADO** |

---

## 2. Pruebas Adicionales Verificadas (Ecuaciones, Seguridad y PWA Móvil)

- **Rigurosidad matemática (`test_math_models.py`):** Verificación exacta de flete, merma, ingreso bruto, utilidad neta (`S/ 2,098.00`), precio de equilibrio (`S/ 1.87/kg`) y selección automática de `SEASONAL_OLS` con `MAPE < 2%`.
- **Seguridad y privacidad (`test_security_audit.py`):** Cabeceras OWASP (`nosniff`, `DENY`, `Referrer-Policy`) presentes y bloqueo HTTP `400` si no se acepta consentimiento Ley N° 29733.
- **PWA Móvil y Sincronización Offline (`Playwright 390×844`):**
  - Verificación de `manifest.webmanifest`, registro activo de Service Worker (`sw.js`) y `0px` de desbordamiento horizontal.
  - Simulación real de **Modo Avión** (`set_offline(True)`): navegación offline por los 4 módulos, cálculo local OE03 + encolado en IndexedDB, pedido offline de papa y **sincronización automática FIFO** al reconectar (`initial_orders → initial_orders + 1` confirmado en base de datos).

---

## 3. Registro de Hallazgos y Correcciones Aplicadas durante QA

| Hallazgo | Causa raíz | Corrección verificada |
|---|---|---|
| `SEASONAL_OLS` registró `MAPE = 6.00%` en backtesting parcial | Pendiente sesgada en cortes de 20 meses no múltiplos de 12 | Desestacionalización iterativa (5 pasadas) en `demand_analytics.py` → `MAPE < 0.50%`. |
| Arranque simultáneo de 2 workers Uvicorn al crear semilla | Condición de carrera en primera inicialización PostgreSQL | Script de inicialización único `backend/app/init_db.py` previo a Uvicorn. |
| Service Worker no se registraba tras carga rápida en dev | `window.addEventListener('load')` dentro de `useEffect` perdía el evento | Verificación de `document.readyState === 'complete'` en `syncEngine.ts`. |
| Formulario logístico bloqueaba envío de `2500 kg` | Conflicto HTML5 entre `min="20"` y `step="50"` | Cambio a `step="any"` en campos numéricos de `LogisticsPage.tsx`. |
