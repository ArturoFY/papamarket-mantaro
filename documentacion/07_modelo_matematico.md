# 07. Modelo Matemático y Lógico del Sistema — Fórmulas, Variables y Escenarios

**Proyecto:** QhatuAgro — Marketplace Agrícola Verificado del Valle del Mantaro (`v3.1.0`)  
**Repositorio oficial:** `https://github.com/ArturoFY/papamarket-mantaro` (rama `main`)  
**Alcance:** Documentación exhaustiva y trazable de todos los modelos matemáticos, estadísticos, geométricos y criptográficos implementados en el código fuente real de QhatuAgro, indicando archivo exacto, función, variables y escenarios numéricos verificados.

---

## 1. Mapa de Modelos Matemáticos en el Código Fuente

| # | Modelo Matemático / Algorítmico | Dónde se usa (Archivo y Función) | Propósito en QhatuAgro |
| :-: | :--- | :--- | :--- |
| **M1** | Valorización de intención de compra (`PEN`) | `backend/app/api/v1/inquiries.py` → `create_inquiry()` | Calcular el monto referencial exacto en soles con aritmética decimal fija (`Decimal`). |
| **M2** | Descuento atómico de inventario y agotamiento | `backend/app/api/v1/inquiries.py` → `update_inquiry_status()` | Descontar stock al cerrar un trato sin permitir saldos negativos. |
| **M3** | Promedio de reputación verificada | `backend/app/api/v1/reviews.py` → `create_review()` | Calcular la calificación media (1–5 estrellas) de cada productor. |
| **M4** | Regla de umbral anti-fraude (Auto-suspensión) | `backend/app/api/v1/moderation.py` → `create_fraud_report()` | Suspender preventivamente cuentas con `>= 3` denunciantes únicos abiertos. |
| **M5** | Visión computacional: Luminancia, YCbCr, Óvalo facial y `faceScore` | `frontend/src/utils/faceScanUtils.ts` → `analyzeVideoOrImageFrame()` | Validar presencia de rostro, iluminación y contraste en Face Scan (Beta). |
| **M6** | Detección de movimiento inter-cuadro (Liveness Beta) | `frontend/src/utils/faceScanUtils.ts` → `computeFrameMotion()` y `FaceScanBeta.tsx` | Verificar movimiento real de persona viva antes de capturar la selfie. |
| **M7** | Control estadístico de calidad de imagen y escalamiento | `backend/app/services/media_service.py` → `save_validated_image()` y `frontend/src/utils/imageCompress.ts` | Rechazar capturas oscuras/borrosas en el servidor y comprimir sin distorsión. |
| **M8** | Limitador de tasa por ventana deslizante y derivación PBKDF2 | `backend/app/core/security.py` → `SimpleRateLimiter.check()`, `hash_password()` | Mitigar ataques de fuerza bruta y proteger contraseñas con 260,000 iteraciones. |

---

## 2. Desarrollo Detallado de Cada Modelo

### M1. Valorización de Intención de Compra en Soles (`PEN`)
**Ubicación:** `backend/app/api/v1/inquiries.py` (`create_inquiry`)

#### Fórmula
$$P_{\text{ef}} = \begin{cases} P_{\text{of}} & \text{si } P_{\text{of}} \neq \text{null} \\ P_{\text{pub}} & \text{si } P_{\text{of}} = \text{null} \end{cases}$$

$$T_{\text{est}} = \text{round}_2\!\left(Q_{\text{sol}} \times P_{\text{ef}}\right)$$

#### Variables y restricciones
* $Q_{\text{sol}} > 0$: Cantidad solicitada en la unidad del lote (`kg`, `saco_50kg`, `caja`, etc.).
* $P_{\text{pub}} > 0$: Precio unitario publicado por el productor (`harvest.price_per_unit`).
* $P_{\text{of}} > 0$: Contraoferta unitaria opcional del comprador (`offered_unit_price`).
* $T_{\text{est}}$: Total estimado en soles (`NUMERIC(12,2)`), calculado con `Decimal.quantize(Decimal("0.01"))` para evitar errores de coma flotante binaria.

#### Escenario verificado (`test_marketplace_mvp.py`)
* Quinua Blanca Orgánica publicada a $P_{\text{pub}} = \text{S/ } 320.00/\text{saco}$.
* Comprador oferta $P_{\text{of}} = \text{S/ } 310.00/\text{saco}$ por $Q_{\text{sol}} = 3\text{ sacos}$.
* Resultado: $T_{\text{est}} = 3 \times 310.00 = \text{S/ } 930.00$.

---

### M2. Descuento Atómico de Stock y Transición a Agotado
**Ubicación:** `backend/app/api/v1/inquiries.py` (`update_inquiry_status`)

#### Fórmula
$$S_{\text{nuevo}} = \max\!\left(0,\; S_{\text{actual}} - Q_{\text{sol}}\right)$$

$$\text{Estado}_{\text{nuevo}} = \begin{cases} \text{SOLD\_OUT} & \text{si } S_{\text{actual}} - Q_{\text{sol}} \le 0 \\ \text{Estado}_{\text{actual}} & \text{si } S_{\text{actual}} - Q_{\text{sol}} > 0 \end{cases}$$

#### Variables y restricciones
* $S_{\text{actual}} \ge 0$: Stock disponible antes de confirmar el trato (`available_quantity`, protegido por `CHECK (available_quantity >= 0)` en PostgreSQL).
* Solo se ejecuta cuando el productor marca `status = COMPLETED` por primera vez (`previous_status != 'COMPLETED'`) y activa `deduct_stock = true`, evitando descuentos duplicados (idempotencia).

#### Escenarios
| Escenario | $S_{\text{actual}}$ | $Q_{\text{sol}}$ | $S_{\text{nuevo}}$ | Estado resultante |
| :--- | :---: | :---: | :---: | :--- |
| Venta parcial (test `pytest`) | `20` sacos | `3` sacos | `17` sacos | `ACTIVE` |
| Venta total o superior al saldo | `5` sacos | `5` sacos | `0` sacos | `SOLD_OUT` |

---

### M3. Modelo de Reputación Verificada del Productor
**Ubicación:** `backend/app/api/v1/reviews.py` (`create_review`)

#### Fórmula
$$\bar{R}_p = \text{round}_2\!\left(\frac{1}{N_p}\sum_{i=1}^{N_p} r_i\right), \quad r_i \in \{1, 2, 3, 4, 5\}$$

#### Restricciones de integridad
* Unicidad por negociación: `UNIQUE (inquiry_id)` en la tabla `reviews` garantiza que un comprador verificado solo puede emitir **1 calificación** por cada intención real no cancelada.
* Rango cerrado en BD: `CHECK (rating >= 1 AND rating <= 5)` y `CHECK (rating_avg >= 0 AND rating_avg <= 5)`.
* El promedio $\bar{R}_p$ y el conteo $N_p$ se persisten en `producer_profiles` dentro de la misma transacción para ordenar el catálogo (`sort=top_rated`) en tiempo $O(1)$ de lectura.

#### Escenario
* Un productor recibe 3 reseñas verificadas: $r = [5, 4, 5] \Rightarrow N_p = 3$, $\bar{R}_p = \text{round}_2(14 / 3) = 4.67$.

---

### M4. Regla de Umbral Anti-Fraude (Auto-Suspensión Preventiva)
**Ubicación:** `backend/app/api/v1/moderation.py` (`create_fraud_report`)

#### Fórmula
$$U_v = \left|\{\, u_{\text{rep}} \in \text{Users} \mid \exists\,\text{reporte}(u_{\text{rep}}, v, \text{OPEN}) \,\}\right|$$

$$\text{Estado}(v) \leftarrow \text{SUSPENDED} \iff U_v \ge \tau \land \text{Estado}(v) \notin \{\text{SUSPENDED}, \text{BANNED}\}$$

#### Variables
* $U_v$: Número de **denunciantes únicos** (verificados) con denuncia `OPEN` contra el usuario $v$ (`COUNT(DISTINCT reporter_id)`).
* $\tau$: Umbral configurable en `.env` (`AUTO_SUSPEND_REPORT_THRESHOLD = 3`).
* Al activarse, todas las cosechas de $v$ desaparecen automáticamente del catálogo público (`WHERE User.verification_status == 'VERIFIED_BETA'`) hasta revisión del Moderador.

---

### M5. Modelo de Visión Computacional para Face Scan (Beta)
**Ubicación:** `frontend/src/utils/faceScanUtils.ts` (`analyzeVideoOrImageFrame`) y `backend/app/api/v1/auth.py` (`verify_identity_beta`)

#### 1. Luminancia perceptual (ITU-R BT.601) y contraste global
Para cada píxel muestreado $(x, y)$ (paso 2 sobre lienzo $240 \times 180$):
$$Y_{x,y} = 0.299\,R_{x,y} + 0.587\,G_{x,y} + 0.114\,B_{x,y}$$

$$\mu_Y = \frac{1}{N}\sum_{i=1}^{N} Y_i, \qquad \sigma_Y = \sqrt{\max\!\left(0,\; \frac{1}{N}\sum_{i=1}^{N} Y_i^2 - \mu_Y^2\right)}$$

#### 2. Segmentación cromática de piel en espacio `YCbCr`
$$C_b = 128 - 0.168736\,R - 0.331264\,G + 0.500000\,B$$
$$C_r = 128 + 0.500000\,R - 0.418688\,G - 0.081312\,B$$

Un píxel se clasifica como tono piel si cumple:
$$Y > 40 \;\land\; 75 \le C_b \le 135 \;\land\; 128 \le C_r \le 180$$

#### 3. Región de interés elíptica (óvalo guía central)
Con centro $(c_x, c_y) = (W/2, H/2)$ y semiejes $r_x = 0.24 W$, $r_y = 0.34 H$:
$$\left(\frac{x - c_x}{r_x}\right)^2 + \left(\frac{y - c_y}{r_y}\right)^2 \le 1$$

La proporción de piel dentro del óvalo es $\rho_{\text{skin}} = \frac{N_{\text{skin}}}{N_{\text{oval}}}$.

#### 4. Regla de detección y puntaje facial (`faceScore`)
* Condición de buena luz y nitidez: $L_{\text{ok}} \iff (35 \le \mu_Y \le 235) \land (\sigma_Y \ge 12)$.
* Detección facial: $\text{faceDetected} \iff \text{FaceDetector}_{\text{nativo}} \lor (L_{\text{ok}} \land \rho_{\text{skin}} \ge 0.14)$.
* Puntaje normalizado:
$$S_{\text{base}} = \begin{cases} 0.78 & \text{si } \text{FaceDetector}_{\text{nativo}} \text{ detecta rostro} \\ 0.45 + \min(0.42,\; 0.9\,\rho_{\text{skin}}) & \text{si usa heurística canvas} \end{cases}$$

$$S_{\text{face}} = \min\!\left(0.98,\; S_{\text{base}} + \begin{cases} 0.12 & \text{si } L_{\text{ok}} \\ 0 & \text{si no} \end{cases}\right)$$

* **Validación en servidor (`auth.py`):** Rechaza con `HTTP 400` si `liveness_passed == false` o $S_{\text{face}} < 0.50$.

---

### M6. Detección de Movimiento Inter-Cuadro (Prueba de Vida / Liveness Beta)
**Ubicación:** `frontend/src/utils/faceScanUtils.ts` (`computeFrameMotion`) y `frontend/src/components/FaceScanBeta.tsx` (`startLiveCamera`)

#### Fórmula
Cada $240\text{ ms}$ se submuestrea la imagen en escala de grises (paso 8 px, $K$ celdas) y se calcula la **Diferencia Absoluta Media (MAD)** respecto al cuadro anterior:
$$M_t = \frac{1}{K}\sum_{k=1}^{K} \left|g_{t,k} - g_{t-1,k}\right|$$

* Si el rostro está detectado, se incrementa $F_{\text{estables}} \leftarrow F_{\text{estables}} + 1$; si además $M_t \ge 2.2$, se acumula $M_{\text{acum}} \leftarrow M_{\text{acum}} + M_t$.
* Barra de progreso visual ($0\text{--}100\%$):
$$P = \min\!\left(100,\; \text{round}\!\left(\min(55,\; 11 F_{\text{estables}}) + \min\!\left(45,\; \frac{M_{\text{acum}}}{10}\cdot 45\right)\right)\right)$$
* **Condición de autocaptura:** $F_{\text{estables}} \ge 5 \;\land\; M_{\text{acum}} \ge 8$.

---

### M7. Control Estadístico de Calidad de Imagen y Escalamiento Proporcional
**Ubicación:** `backend/app/services/media_service.py` (`save_validated_image`) y `frontend/src/utils/imageCompress.ts` (`compressImageFile`)

#### Fórmulas
1. **Escalamiento proporcional sin deformación:**
$$s = \min\!\left(1,\; \frac{D_{\max}}{\max(W, H)}\right), \qquad W' = \text{round}(W \cdot s), \quad H' = \text{round}(H \cdot s)$$
Con $D_{\max} = 1400\text{ px}$ para DNI/cosechas y $1200\text{ px}$ para selfies.
2. **Validación estadística en servidor (Pillow `ImageStat`):**
   * Rechaza si $W < D_{\min}$ o $H < D_{\min}$ (`200 px` en KYC, `120 px` en fotos públicas).
   * Rechaza imágenes planas/borrosas si $\sigma_L < \sigma_{\min}$ (`4.0` en KYC, `1.5` en fotos públicas).
   * Rechaza subexposición o sobreexposición en KYC si $\mu_L < 15.0 \lor \mu_L > 248.0$.

---

### M8. Seguridad Criptográfica y Limitador de Tasa (Rate Limiting)
**Ubicación:** `backend/app/core/security.py` (`hash_password`, `SimpleRateLimiter.check`)

1. **Derivación de contraseñas (`PBKDF2-HMAC-SHA256`):**
$$\text{DK} = \text{PBKDF2}\!\left(\text{HMAC-SHA256},\; \text{Password},\; \text{Salt}_{128\text{ bits}},\; c = 260\,000,\; dkLen = 32\text{ bytes}\right)$$
Verificada en tiempo constante con `hmac.compare_digest` para prevenir ataques de temporización.

2. **Ventana deslizante anti-fuerza bruta (`SimpleRateLimiter`):**
Para cada llave `(endpoint, IP)` en el instante $t_{\text{now}}$:
$$B(t_{\text{now}}) = \{\, t_i \in B \mid t_{\text{now}} - t_i \le W \,\}, \qquad W = 60\text{ s}$$
$$\text{Permitir petición} \iff |B(t_{\text{now}})| < R_{\max}, \qquad R_{\max} = 35$$
Si $|B(t_{\text{now}})| \ge 35$, responde `HTTP 429 Too Many Requests`.

---

> **Nota de referencia (rama archivada `hackathon-upla-2026`):** Los modelos matemáticos adicionales del prototipo académico anterior (optimización de transporte/fletes OE03, punto de reposición $PR = (D \times L) + SS$ y pronóstico de demanda estacional OLS con backtesting MAPE) permanecen archivados e intactos en la etiqueta `hackathon-upla-2026` del repositorio.
