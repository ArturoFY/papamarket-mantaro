# 07. Innovación, Ética, Ciudadanía Digital e Impacto (CG04N2 · CES05N2)

**Responsable:** Frank Matias Urcuhuaranga (Product Owner)

---

## 1. Comparación con Soluciones Existentes y Elemento Innovador (`CES05N2`)

| Criterio | Venta tradicional en chacra / WhatsApp | Marketplace genérico (Facebook / MercadoLibre) | **PapaMarket Mantaro (Propuesta)** |
|---|---|---|---|
| Especialización en papa (`kg` y sacos `50 kg`) | Informal | No | **Sí (6 variedades del Mantaro, calibres y sacos 50 kg)** |
| Inventario ACID por lote y Kardex anti-sobreventa | No | Básico o inexistente | **Sí (transacciones ACID + devolución automática)** |
| Modelo matemático de flete andino + multi-mercado | No | No | **Sí (combustible, peajes, merma, $P_{\text{eq}}$, $Q_{\text{eq}}$, 6 plazas)** |
| Punto de reposición (`PR = D×L + SS`) y alertas | No | No | **Sí (3 escenarios y alertas en dashboard)** |
| Clima agrícola (heladas) + Mapa vial integrado | Separado | No | **Sí (Open-Meteo + Leaflet/OSRM integrados)** |
| Funciona en chacra sin internet y sincroniza | No | No | **Sí (PWA instalable + IndexedDB + Cola FIFO auto-sync)** |

### Propuesta de Valor Innovadora
PapaMarket no requiere infraestructura costosa ni hardware propietario: su innovación consiste en **integrar en una sola PWA ligera y offline-first** el comercio directo de papa, el control estricto de inventario/mermas, la trazabilidad de lote, el clima agrícola y modelos matemáticos de decisión económica adaptados a las rutas reales del Valle del Mantaro.

---

## 2. Análisis de Actores, Privacidad, Ética e Inclusión Digital (`CG04N2`)

- **Actores y derechos:** Productores paperos (derecho a precio justo, información transparente y protección de datos personales), compradores (derecho a stock real, calibre verificado y trazabilidad), transportistas (claridad de carga y ruta).
- **Protección de datos (Ley N° 29733 — Perú):** Consentimiento previo obligatorio validado en backend (`POST /api/v1/auth/register` rechaza con HTTP `400` sin aceptación), minimización de datos (sin exigir datos bancarios sensibles) y registro de marca temporal.
- **Accesibilidad e inclusión rural:** Interfaz en español peruano claro, contraste WCAG AA+ (`>12:1`), navegación inferior táctil en celulares, controles `>= 44px`, sin auto-zoom en iOS y modo sin señal para agricultores en zonas de baja cobertura.
- **Riesgos éticos mitigados:** Transparencia explícita de que los pronósticos usan un dataset técnico referencial (`is_reference_dataset = true`) y que el sistema *asiste* la decisión del productor sin imponer precios obligatorios.

---

## 3. Análisis de Impacto Esperado (Hipótesis a Validar en Campo)

> *Conforme a la Guía Track 2 (sección 4.11), los beneficios de campo se presentan como hipótesis verificables y no como resultados ya probados en encuestas no realizadas.*

- **Impacto tecnológico:** Integración demostrada de 4 capas (PWA Offline + API REST ACID + PostgreSQL 3FN + APIs Open-Meteo/OSRM) desplegable con un solo comando Docker.
- **Impacto organizacional:** Estandarización del registro de lotes, mermas poscosecha, guías de transporte y alertas de reposición para asociaciones paperas.
- **Impacto social y económico:** Reducción potencial de pérdidas por ventas debajo del punto de equilibrio y mayor poder de negociación del productor al comparar márgenes reales entre Huancayo y Lima (Santa Anita).

---

## 4. Instrumentos de Validación de Campo (Listos para Aplicar)

1. **Encuesta para productores paperos (Sapallanga, Concepción, Chupaca, Jauja):** Canal de venta actual, registro de mermas, conocimiento de costo de flete por saco de 50 kg, tipo de celular/señal y utilidad percibida (escala Likert 1–5).
2. **Entrevista a compradores mayoristas (Ex-Maltería Huancayo):** Frecuencia de quiebres de stock, importancia del calibre/variedad y valor de la trazabilidad de lote.
3. **Prueba de usabilidad SUS (System Usability Scale, 0–100):** 3 tareas cronometradas (buscar y pedir papa, registrar merma en Kardex, comparar flete Huancayo vs. Lima) con al menos 5 usuarios reales.
