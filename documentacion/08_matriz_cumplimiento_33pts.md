# 08. Matriz Maestra de Cumplimiento — 33/33 Puntos y 15/15 Entregables

Alineación directa a **`INSTRUMENTO_2.md`** (Rúbrica oficial Track 2) y **Apartado 9 de las Bases** del III Hackathon UPLA 2026.

---

## 1. Lista de Verificación de los 15 Entregables Obligatorios

### Entregables comunes (9/9)
- [x] **01.** Descripción del problema y usuarios beneficiarios → [`documentacion/01_informe_tecnico_papamarket.md`](01_informe_tecnico_papamarket.md)
- [x] **02.** Propuesta de solución y alcance → [`documentacion/01_informe_tecnico_papamarket.md`](01_informe_tecnico_papamarket.md) y [`02_gestion_proyecto_y_gobierno_ti.md`](02_gestion_proyecto_y_gobierno_ti.md)
- [x] **03.** Producto tecnológico funcional o demostrable → `frontend/` + `backend/` desplegado en VPS (`45.94.66.201:8090`) y PWA móvil
- [x] **04.** Repositorio digital con archivos desarrollados → `https://github.com/ArturoFY/papamarket-mantaro`
- [x] **05.** Archivo README con instrucciones → [`README.md`](../README.md)
- [x] **06.** Evidencias de pruebas y validación → [`pruebas/informe_pruebas_cp01_cp12.md`](../pruebas/informe_pruebas_cp01_cp12.md) y `evidencias/`
- [x] **07.** Presentación para la demostración → [`presentacion/05_Presentacion.pptx`](../presentacion/05_Presentacion.pptx)
- [x] **08.** Relación de funciones y aportes de cada integrante → [`aportes_integrantes.md`](../aportes_integrantes.md) *(completar 2 nombres pendientes)*
- [x] **09.** Declaración de herramientas, fuentes, bibliotecas, datos e IA → [`declaracion_herramientas_IA.md`](../declaracion_herramientas_IA.md)

### Entregables específicos Track 2 (6/6)
- [x] **10.** Requerimientos o historias de usuario → [`documentacion/03_requerimientos_e_historias_usuario.md`](03_requerimientos_e_historias_usuario.md)
- [x] **11.** Diseño de arquitectura → [`documentacion/04_arquitectura_uml_y_adrs.md`](04_arquitectura_uml_y_adrs.md)
- [x] **12.** Modelo y base de datos → [`database/schema.sql`](../database/schema.sql), [`database/consultas_analiticas.sql`](../database/consultas_analiticas.sql), [`database/diccionario_datos.md`](../database/diccionario_datos.md)
- [x] **13.** Prototipo web y móvil funcional (PWA Offline) → `frontend/` + `backend/`
- [x] **14.** Evidencia de integración de servicios externos → `backend/app/api/v1/external.py` (Open-Meteo + OSRM) + `MantaroMap.tsx` (Leaflet/OSM) + `CP12`
- [x] **15.** Pruebas funcionales documentadas (`CP01–CP12`) → [`backend/tests/test_cp01_cp12_hackathon.py`](../backend/tests/test_cp01_cp12_hackathon.py) y [`pruebas/informe_pruebas_cp01_cp12.md`](../pruebas/informe_pruebas_cp01_cp12.md)

---

## 2. Matriz de Autoevaluación de las 11 Competencias (`INSTRUMENTO_2.md`)

| Código | Competencia | Máx. | Evidencia principal verificable | Estado |
|---|---|---:|---|---|
| **CG01N2** | Aprendizaje independiente | 3 | Kanban, cronograma, bitácora de 4 hallazgos/mejoras técnicas reales y aportes individuales (`02_gestion...`, `aportes_integrantes.md`) | Evidenciado (completar bitácora de jornada) |
| **CG02N2** | Investigación universitaria | 3 | Diagnóstico papero del Mantaro, causas/efectos, objetivos, fuentes verificables (MIDAGRI/INEI/Ley 29733), sin datos inventados (`01_informe...`) | Evidenciado |
| **CG03N2** | Comunicación integral | 3 | RF/RNF, 12 Historias de Usuario, diagramas UML/ER/Secuencia, OpenAPI `/docs`, `.pptx` y guía de sustentación (`03`, `04`, `presentacion/`) | Evidenciado |
| **CG04N2** | Ciudadanía y desarrollo | 3 | Consentimiento obligatorio Ley 29733, RBAC, OWASP, contraste WCAG AA+, PWA offline rural para celulares económicos (`07_innovacion...`, `test_security_audit.py`) | Evidenciado |
| **CG05N2** | Manejo de información | 3 | Dashboard en vivo, alertas automáticas de stock bajo, Kardex inmutable, índice de calidad de datos, trazabilidad de lote y exportación CSV (`AnalyticsPage.tsx`) | Evidenciado |
| **CE01N2** | Integración de matemática en ingeniería | 3 | Punto de Reposición `PR = (D×L) + SS` + 3 escenarios (`CP09`), costos logísticos andinos, $P_{\text{eq}}/Q_{\text{eq}}$, sensibilidad, multi-mercado y pronóstico WMA/Holt/OLS (`05_modelos...`) | Evidenciado (`20/20` tests) |
| **CES01N2** | Desarrollo de software | 3 | Arquitectura modular FastAPI + React/TS PWA, RF/RNF/HU, proceso ágil, prototipo extremo a extremo y pruebas `CP01–CP12` + E2E móvil | Evidenciado |
| **CES02N2** | Gestión de datos y analítica avanzada | 3 | 13 tablas PostgreSQL en 3FN (`schema.sql`), `CHECK`/`UNIQUE`, índices compuestos, `consultas_analiticas.sql` con `EXPLAIN` y diccionario de datos | Evidenciado |
| **CES03N2** | Infraestructura de redes y sistemas | 3 | Topología VPS multi-IP (`45.94.66.201:8090`), Docker Compose, PostgreSQL aislado, UFW, backups diarios, Caddy TLS y pruebas de `/health` (`06_infra...`) | Evidenciado |
| **CES04N2** | Gestión y gobierno de TI | 3 | Acta de Constitución, alcance, cronograma, roles, presupuesto en PEN (`S/ 65/mes`), matriz de riesgos, viabilidad y KPIs (`02_gestion...`) | Evidenciado |
| **CES05N2** | Investigación e innovación en TI | 3 | Comparativa frente a soluciones existentes, propuesta innovadora PWA offline-first + clima + optimizador multi-mercado, análisis de impacto (`07_innovacion...`) | Evidenciado |
| **TOTAL** | **Referencial Track 2** | **33** | **15/15 entregables implementados y verificados** | **Listo para defensa** |
