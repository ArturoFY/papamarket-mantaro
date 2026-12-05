# 05. Modelos Matemáticos y Analítica Aplicada a la Papa (CE01N2 · CG05N2)

**Responsable principal:** Jefferson Paredes Yauri (Scrum Master / Analítica) & Diego Flores Yupanqui (Backend)

PapaMarket Mantaro integra **tres familias de modelos cuantitativos auditables** implementados con aritmética decimal exacta (`Decimal`) y validados mediante pruebas unitarias automatizadas.

---

## 1. Modelo 1 — Punto de Reposición de Inventario (`CP09` · CE01N2)

Implementado en [`backend/app/api/v1/inventory.py`](../backend/app/api/v1/inventory.py) (`POST /api/v1/inventory/reorder-point`) y en la pestaña **Punto de Reposición (PR)** del módulo Inventarios.

### Fórmula y Variables
$$PR = (D \times L) + SS$$

| Variable | Significado | Unidad |
|---|---|---|
| $PR$ | Punto de reposición del inventario de papa | $\text{kg}$ |
| $D$ | Demanda promedio diaria de la variedad | $\text{kg/día}$ |
| $L$ | Tiempo de reposición / cosecha y acopio (*lead time*) | $\text{días}$ |
| $SS$ | Stock de seguridad frente a variabilidad climática o de demanda | $\text{kg}$ |

### Regla de Decisión Técnica y Comparación de Escenarios
- Si $\text{Inventario Actual} \le PR \implies$ **ACTIVAR REPOSICIÓN** y recomendar volumen en sacos de $50\text{ kg}$: $\lceil (PR - \text{Inv} + 3D) / 50 \rceil$.
- **Verificación ejecutada en `test_cp09_calcular_punto_de_reposicion`** (ejemplo exacto de la Guía Track 2):

| Escenario | $D$ ($\text{kg/día}$) | $L$ ($\text{días}$) | $SS$ ($\text{kg}$) | $PR$ ($\text{kg}$) | Inventario ($\text{kg}$) | Decisión técnica |
|---|---:|---:|---:|---:|---:|---|
| **Base** | 30.00 | 3.00 | 20.00 | **110.00** | 90.00 | **REPONER** |
| **Menor demanda (-30%)** | 21.00 | 3.00 | 20.00 | **83.00** | 90.00 | **NO ACTIVAR REPOSICIÓN** |
| **Retraso logístico (+2 días)** | 30.00 | 5.00 | 20.00 | **170.00** | 90.00 | **REPONER** |

- **Supuestos y limitaciones reconocidos:** Asume demanda diaria promedio y tiempo de reposición deterministas; por ello el sistema ofrece el análisis de escenarios (caída de demanda y retraso de transporte) para decisiones prudentes.

---

## 2. Modelo 2 — Costos Logísticos de Transporte, Rentabilidad y Equilibrio (OE03)

Implementado en [`backend/app/services/logistics_math.py`](../backend/app/services/logistics_math.py) y replicado offline en [`frontend/src/services/offlineLogistics.ts`](../frontend/src/services/offlineLogistics.ts).

1. **Viajes y distancia efectiva ida y vuelta (ajustada por pendiente andina $f_r \ge 1$):**
   $$N_{\text{viajes}} = \left\lceil \frac{Q}{C_v} \right\rceil, \qquad D_{\text{ef}} = 2 \cdot d_{\text{km}} \cdot f_r \cdot N_{\text{viajes}}$$
2. **Costo logístico directo ($\text{PEN}$):**
   $$C_{\text{log\_dir}} = \underbrace{\frac{D_{\text{ef}}}{R_v} P_{\text{comb}}}_{\text{Combustible}} + \underbrace{D_{\text{ef}} c_{\text{mant}}}_{\text{Mantenimiento}} + \underbrace{N_{\text{viajes}}(C_{\text{chofer}} + 2C_{\text{peaje}})}_{\text{Chofer y peajes}} + \underbrace{Q(c_{\text{emp}} + c_{\text{est}} + c_{\text{desc}})}_{\text{Empaque y estiba}}$$
3. **Merma en tránsito y utilidad neta:**
   $$Q_{\text{neto}} = Q\left(1 - \frac{m}{100}\right), \qquad I_{\text{bruto}} = Q_{\text{neto}} P_{\text{venta}}, \qquad C_{\text{com}} = I_{\text{bruto}}\frac{\tau}{100}$$
   $$U_{\text{neta}} = I_{\text{bruto}} - (Q c_{\text{prod}} + C_{\text{log\_dir}} + C_{\text{com}})$$
4. **Precio de equilibrio ($P_{\text{eq}}$) y Volumen de equilibrio ($Q_{\text{eq}}$):**
   $$P_{\text{eq}} = \frac{Q c_{\text{prod}} + C_{\text{log\_dir}}}{Q_{\text{neto}}(1 - \tau/100)}, \qquad Q_{\text{eq}} = \frac{F_{\text{ruta}}}{P_{\text{venta}}(1 - m/100)(1 - \tau/100) - c_{\text{prod}} - c_{\text{var}}}$$
5. **Análisis de sensibilidad y Comparador Multi-Mercado:** Evalúa choques de precio de $-15\%$ a $+15\%$ y rankea 6 plazas mayoristas (Huancayo, Chupaca, Concepción, Jauja, Tarma y Santa Anita Lima) para maximizar $U_{\text{neta}}$.

---

## 3. Modelo 3 — Estimación de Demanda Estacional de Papa (OE04)

Implementado en [`backend/app/services/demand_analytics.py`](../backend/app/services/demand_analytics.py). Evalúa en competencia 3 modelos transparentes sobre series mensuales de 24 meses:
1. **Promedio Móvil Ponderado (`WMA_3`):** $\hat{Y}_t = 0.50\,Y_{t-1} + 0.30\,Y_{t-2} + 0.20\,Y_{t-3}$.
2. **Suavizamiento Exponencial Doble de Holt (`HOLT_LINEAR`):** nivel $L_t$ + tendencia $T_t$ ($\alpha = 0.45, \beta = 0.20$).
3. **Regresión Lineal con Desestacionalización Multiplicativa Iterativa (`SEASONAL_OLS`):** 5 pasadas de desestacionalización + OLS + índices estacionales normalizados para capturar la campaña grande de papa (marzo–junio en Junín).

Se elige automáticamente el modelo con menor **RMSE** en backtesting y se calcula la banda de confianza empírica al 90%:
$$\text{IC}_{90\%}(h) = \hat{Y}_{n+h} \pm 1.645 \cdot \text{RMSE} \cdot \sqrt{1 + 0.15(h - 1)}$$
