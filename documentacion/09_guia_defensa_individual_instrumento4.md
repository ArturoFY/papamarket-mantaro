# 09. Guía de Preparación para la Defensa Individual (`INSTRUMENTO_4.md` — 18/18 Puntos)

En el **Instrumento 4**, el jurado evalúa a **cada integrante individualmente durante 5 a 7 minutos** sobre **6 criterios × 3 puntos = 18 puntos**. Para obtener *Contribución individual plenamente verificada (14–18 pts)*, cada estudiante debe responder con precisión técnica vinculada directamente a **PapaMarket Mantaro** (no respuestas memorizadas genéricas).

---

## 1. Las 5 Preguntas Obligatorias que hará el Jurado (y cómo responderlas)

1. **Contribución individual (`CG01`):** *"¿Qué hiciste exactamente y dónde está tu evidencia en el repositorio?"* → Citar archivo exacto, commit o módulo.
2. **Problema, fuentes y datos (`CG02` / `CG05`):** *"¿Qué problema de la papa en el Mantaro resolvieron y de dónde salen los datos?"* → Explicar la intermediación, desconocimiento de flete/merma y aclarar con honestidad que las series demo están etiquetadas (`is_reference_dataset = true`) y preparadas para fuentes oficiales SIEA-MIDAGRI/INEI.
3. **Pregunta técnica según rol (`CE01` / `CES01` / `CES02`):** Explicar el código, consulta SQL, fórmula matemática o arquitectura concreta de su área.
4. **Riesgos, ética, impacto o innovación (`CG04` / `CES05`):** Destacar consentimiento **Ley N° 29733**, RBAC, contraste WCAG AA+, y la innovación de **PWA instalable + modo offline con sincronización FIFO** para agricultores en chacra sin señal.
5. **Reflexión sobre dificultades y mejoras (`CG01`):** Mencionar un problema real resuelto (ej. sesgo de pendiente en `SEASONAL_OLS` corregido con desestacionalización iterativa, race condition de arranque multi-worker corregida con `init_db.py`, o registro del Service Worker cuando `readyState === 'complete'`).

---

## 2. Guion Personalizado por Integrante

### 1. Frank Matias Urcuhuaranga — Product Owner (PO)
- **Tu foco:** Problema papero del Mantaro, alcance, historias de usuario (`HU-01` a `HU-12`), ética/Ley 29733 e innovación.
- **Pregunta probable:** *¿Por qué se enfocaron solo en papa y no en todos los cultivos?*
  - **Respuesta sólida:** Porque delimitar el problema a la papa del Mantaro nos permitió modelar variables reales del rubro (variedades *Yungay, Canchan, Amarilla Tumbay, Huayro, Peruanita, Perricholi*, sacos estándar de `50 kg`, calibres comerciales y alertas de helada `< 2 °C`) entregando un flujo completo y verificable de principio a fin.
- **Evidencias a mostrar:** `documentacion/01_informe_tecnico_papamarket.md`, `03_requerimientos_e_historias_usuario.md`, `07_innovacion_impacto_y_etica.md`.

### 2. Jefferson Paredes Yauri — Scrum Master (Gestión, BD 3FN y Analítica)
- **Tu foco:** Acta de Constitución, Kanban, riesgos, presupuesto (`S/ 65/mes`), esquema 3FN (`database/schema.sql`), consultas SQL y Punto de Reposición (`PR`).
- **Pregunta probable:** *¿Cómo garantizan la Tercera Forma Normal (3FN) y cómo funciona el Punto de Reposición?*
  - **Respuesta sólida:** Separamos `districts`, `markets` y `crop_categories` en tablas maestras sin dependencias transitivas; todas las cantidades usan `NUMERIC` exacto con `CHECK (available_kg >= 0)`. Para reposición aplicamos $PR = (D \times L) + SS$: por ejemplo, si $D = 30\text{ kg/día}$, $L = 3\text{ días}$ y $SS = 20\text{ kg}$, $PR = 110\text{ kg}$; al tener $90\text{ kg}$ actuales ($90 \le 110$), el sistema recomienda reponer, y compara además escenarios de menor demanda (-30%) y retraso (+2 días).
- **Evidencias a mostrar:** `database/schema.sql`, `database/consultas_analiticas.sql`, `documentacion/02_gestion...`, `05_modelos_matematicos...`.

### 3. Diego Flores Yupanqui — Backend y Arquitectura
- **Tu foco:** Monolito Modular FastAPI, transacciones ACID de inventario/pedidos, JWT/RBAC, APIs externas (Open-Meteo + OSRM) y despliegue Docker en VPS (`45.94.66.201:8090`).
- **Pregunta probable:** *¿Cómo evitan la sobreventa y cómo manejan si la API externa de clima o rutas se cae?*
  - **Respuesta sólida:** En `orders.py` e `inventory_service.py` validamos `available_kg >= quantity_kg` dentro de una transacción única, reservamos atómicamente (`available_kg -= Q`, `reserved_kg += Q`) y registramos Kardex; si falla, devolvemos `409 Conflict` (`CP08`). En `external.py` aplicamos caché TTL de 15 minutos sobre **Open-Meteo** y **OSRM**, y si no hay salida de red degradamos limpiamente a la matriz vial en PostgreSQL sin tumbar la app.
- **Evidencias a mostrar:** `backend/app/api/v1/orders.py`, `external.py`, `logistics_math.py`, `docker-compose.yml` y `/docs`.

### 4. `[COMPLETAR NOMBRE — Frontend y UX/UI]`
- **Tu foco:** Responsividad móvil (`0px` overflow), accesibilidad WCAG AA+, mapa Leaflet, PWA instalable y motor offline IndexedDB + sincronización FIFO.
- **Pregunta probable:** *¿Qué ocurre si un agricultor registra un pedido en la chacra sin internet?*
  - **Respuesta sólida:** El Service Worker (`sw.js`) carga la interfaz desde caché, `api.ts` lee el catálogo y rutas desde IndexedDB (`offlineStore.ts`), `offlineLogistics.ts` calcula el flete localmente, y la escritura se guarda en `sync_queue` en orden FIFO. Apenas vuelve la señal (`window online`), `syncEngine.ts` envía la cola al backend automáticamente; si algún lote se agotó mientras estuvo offline (`409`), lo marca como conflicto visible sin bloquear las demás operaciones.
- **Evidencias a mostrar:** `frontend/src/services/offlineStore.ts`, `syncEngine.ts`, `MantaroMap.tsx`, capturas móviles en `evidencias/`.

### 5. `[COMPLETAR NOMBRE — Pruebas QA e Infraestructura]`
- **Tu foco:** Suite `CP01–CP12`, pruebas de seguridad RBAC, E2E móvil/offline, firewall UFW, aislamiento de PostgreSQL y backups.
- **Pregunta probable:** *¿Qué pruebas críticas ejecutaron y qué fallos encontraron al probar?*
  - **Respuesta sólida:** Ejecutamos los 12 casos oficiales `CP01–CP12` (20 tests en `pytest`) más pruebas E2E en viewport móvil `390×844` con modo avión real. Detectamos y corregimos 4 hallazgos reales: sesgo de pendiente en `SEASONAL_OLS`, inicialización multi-worker en PostgreSQL (`init_db.py`), registro del Service Worker tras evento `load` y validación `step="50"` con `min="20"` en el formulario logístico.
- **Evidencias a mostrar:** `backend/tests/test_cp01_cp12_hackathon.py`, `pruebas/informe_pruebas_cp01_cp12.md`, `infraestructura/backup-db.sh`.
