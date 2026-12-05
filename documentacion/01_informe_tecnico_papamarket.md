# 01. Informe Técnico Integral — PapaMarket Mantaro (CG02N2 · CG03N2)

- **Proyecto:** PapaMarket Mantaro — Plataforma integrada web y móvil (PWA Offline-First) de comercialización, inventarios ACID, trazabilidad y logística inteligente de papa del Valle del Mantaro.
- **Evento:** III Hackathon en Ingeniería de Sistemas y Computación 2026 — Universidad Peruana Los Andes (UPLA)
- **Track:** Track 2 — Integración de Sistemas (Ciclos V–VII · Reto: Agroconecta Mantaro)
- **Responsable principal:** Frank Matias Urcuhuaranga (Product Owner)

---

## 1. Planteamiento y Delimitación del Problema

En el **Valle del Mantaro (Junín, Perú)** —distritos paperos como Sapallanga, Concepción, Chupaca, Matahuasi, Ahuac, Sicaya y Jauja— la papa (*Solanum tuberosum* en variedades blancas como Yungay y Perricholi, rosadas como Canchan, amarillas como Tumbay y nativas como Huayro y Peruanita) constituye uno de los principales motores de ingresos agrícolas familiares. Sin embargo, los pequeños y medianos productores enfrentan brechas estructurales en su gestión comercial y logística:

### Árbol de Causas y Consecuencias

| Causas identificadas | Problema central | Consecuencias observables |
|---|---|---|
| Intermediación sin canales digitales directos entre chacra y plaza mayorista | **Deficiente gestión comercial, de inventarios y logística en la comercialización de papa del Valle del Mantaro** | Menor margen para el productor y asimetría de precios frente al mercado mayorista. |
| Control manual o nulo del inventario por lote, calibre y merma poscosecha | | Sobreventas, quiebres de stock imprevistos, pérdidas no cuantificadas y falta de trazabilidad. |
| Desconocimiento del costo logístico unitario real (flete andino, peajes, estiba, merma y comisión) | | Envíos a plazas con rentabilidad negativa o por debajo del punto de equilibrio ($P_{\text{eq}}$). |
| Conectividad móvil intermitente en zonas rurales y herramientas complejas | | Abandono de plataformas web tradicionales que requieren señal permanente o equipos costosos. |

---

## 2. Usuarios Beneficiarios

1. **Productores y asociaciones paperas del Valle del Mantaro:** Publican variedades por `kg` y sacos de `50 kg`, controlan lotes y mermas en Kardex, calculan su punto de reposición (`PR`) y comparan rentabilidad entre plazas incluso sin señal celular.
2. **Compradores mayoristas, mercados y restaurantes:** Buscan variedades por calibre y distrito, verifican stock disponible real, consultan trazabilidad del lote y generan pedidos sin riesgo de sobreventa.
3. **Transportistas rurales / operadores logísticos:** Reciben referencia de volumen (`kg` y sacos), placa/guía de despacho y rutas viales reales (OpenStreetMap/OSRM) con alertas climáticas (Open-Meteo).

---

## 3. Objetivos del Proyecto

### Objetivo General
Desarrollar e integrar una plataforma web y móvil instalable (**PapaMarket Mantaro**) que conecte a productores paperos del Valle del Mantaro con compradores mayoristas, optimizando el control de inventarios por lote, la trazabilidad, el cálculo de costos logísticos y la estimación de demanda.

### Objetivos Específicos
- **OE01:** Implementar un catálogo digital especializado en papa (`PEN/kg` y sacos `50 kg`) con perfiles RBAC (`PRODUCTOR`, `COMPRADOR`, `ADMIN`) y cumplimiento de la Ley N° 29733.
- **OE02:** Desarrollar un módulo transaccional ACID de inventarios por lote, Kardex inmutable, trazabilidad y gestión de pedidos con datos de transporte.
- **OE03:** Integrar modelos matemáticos auditables de **Punto de Reposición** ($PR = D \times L + SS$), costos logísticos, rentabilidad, equilibrio, sensibilidad y comparador multi-mercado.
- **OE04:** Implementar un tablero de analítica comercial, alertas automáticas de stock bajo, pronóstico de demanda con backtesting y consumo de servicios externos reales (**Open-Meteo** y **OSRM / OpenStreetMap**).
- **OE05:** Validar el funcionamiento, seguridad, accesibilidad móvil offline-first y despliegue en VPS mediante pruebas automatizadas (`CP01–CP12` y E2E).

---

## 4. Metodología de Investigación y Validación

- **Tipo y diseño:** Investigación aplicada con desarrollo tecnológico iterativo (Scrum / ágil) y validación cuantitativa experimental sobre casos de prueba reproducibles (`CP01–CP12`).
- **Principio de integridad de datos:** Ninguna entrevista, encuesta ni resultado de campo ha sido inventado. Los datos técnicos de demostración están explícitamente etiquetados (`is_reference_dataset = true`), y los instrumentos de campo listos para aplicar a productores reales se documentan en [`07_innovacion_impacto_y_etica.md`](07_innovacion_impacto_y_etica.md).

---

## 5. Referencias y Fuentes Verificables

1. Ministerio de Desarrollo Agrario y Riego — **MIDAGRI / SIEA** (Sistema Integrado de Estadística Agraria). Estadísticas de producción y precios mayoristas de papa en Junín y Lima Metropolitana. Disponible en: `https://siea.midagri.gob.pe`
2. Instituto Nacional de Estadística e Informática — **INEI**. IV Censo Nacional Agropecuario (CENAGRO) y Compendio Estadístico Departamental de Junín. Disponible en: `https://www.inei.gob.pe`
3. Congreso de la República del Perú. **Ley N° 29733**, Ley de Protección de Datos Personales y su Reglamento.
4. **Open-Meteo** (2026). Open-Source Weather API Documentation. Disponible en: `https://open-meteo.com/en/docs`
5. **OpenStreetMap Contributors & Project OSRM**. Routing Engine & Open Data Cartography. Disponible en: `https://www.openstreetmap.org`
6. Universidad Peruana Los Andes — **UPLA** (2026). *Bases e Instrumentos 2 y 4 del III Hackathon en Ingeniería de Sistemas y Computación — Track 2*.
