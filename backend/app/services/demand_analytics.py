"""
OE04 / CE01N2 / CG05N2 — Motor de analítica de datos y estimación de demanda agrícola.

Implementa y compara tres métodos cuantitativos auditables sobre series históricas mensuales:
1. Promedio Móvil Ponderado (WMA-3)
2. Suavizamiento Exponencial Doble de Holt (nivel + tendencia)
3. Regresión Lineal con Descomposición Estacional Multiplicativa (ciclos agrícolas del Valle del Mantaro)

Selecciona automáticamente el modelo con menor RMSE en validación retrospectiva (backtesting).
"""

from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP
import math

Q2 = Decimal("0.01")

MONTH_NAMES_ES = {
    1: "Enero",
    2: "Febrero",
    3: "Marzo",
    4: "Abril",
    5: "Mayo",
    6: "Junio",
    7: "Julio",
    8: "Agosto",
    9: "Septiembre",
    10: "Octubre",
    11: "Noviembre",
    12: "Diciembre",
}


def _d2(val: float) -> Decimal:
    return Decimal(str(round(val, 2))).quantize(Q2, rounding=ROUND_HALF_UP)


@dataclass
class SeriesPoint:
    year: int
    month: int
    demand_kg: float
    avg_price_pen_kg: float


@dataclass
class ModelResult:
    code: str
    name: str
    formula_summary: str
    mae: float
    rmse: float
    mape: float
    forecasts: list[float]


def _compute_metrics(actuals: list[float], preds: list[float]) -> tuple[float, float, float]:
    n = len(actuals)
    if n == 0:
        return 0.0, 0.0, 0.0
    abs_errors = [abs(a - p) for a, p in zip(actuals, preds)]
    sq_errors = [(a - p) ** 2 for a, p in zip(actuals, preds)]
    pct_errors = [abs(a - p) / a * 100.0 for a, p in zip(actuals, preds) if a > 0]
    mae = sum(abs_errors) / n
    rmse = math.sqrt(sum(sq_errors) / n)
    mape = sum(pct_errors) / len(pct_errors) if pct_errors else 0.0
    return mae, rmse, mape


def _fit_and_forecast_wma(values: list[float], horizon: int) -> ModelResult:
    """Promedio Móvil Ponderado de 3 períodos con pesos [0.20, 0.30, 0.50]."""
    weights = (0.20, 0.30, 0.50)
    actuals: list[float] = []
    preds: list[float] = []
    for i in range(3, len(values)):
        pred = weights[0] * values[i - 3] + weights[1] * values[i - 2] + weights[2] * values[i - 1]
        actuals.append(values[i])
        preds.append(pred)

    eval_window = min(6, len(actuals))
    mae, rmse, mape = _compute_metrics(actuals[-eval_window:], preds[-eval_window:])

    history = list(values)
    forecasts: list[float] = []
    for _ in range(horizon):
        nxt = weights[0] * history[-3] + weights[1] * history[-2] + weights[2] * history[-1]
        nxt = max(0.0, nxt)
        forecasts.append(nxt)
        history.append(nxt)

    return ModelResult(
        code="WMA_3",
        name="Promedio Móvil Ponderado (3 meses)",
        formula_summary="Ŷ(t) = 0.50·Y(t-1) + 0.30·Y(t-2) + 0.20·Y(t-3)",
        mae=mae,
        rmse=rmse,
        mape=mape,
        forecasts=forecasts,
    )


def _fit_and_forecast_holt(
    values: list[float], horizon: int, alpha: float = 0.45, beta: float = 0.20
) -> ModelResult:
    """Suavizamiento Exponencial Doble de Holt (nivel L_t + tendencia T_t)."""
    level = values[0]
    trend = values[1] - values[0] if len(values) > 1 else 0.0

    actuals: list[float] = []
    preds: list[float] = []
    for t in range(1, len(values)):
        one_step_pred = level + trend
        actuals.append(values[t])
        preds.append(max(0.0, one_step_pred))

        prev_level = level
        level = alpha * values[t] + (1.0 - alpha) * (level + trend)
        trend = beta * (level - prev_level) + (1.0 - beta) * trend

    eval_window = min(6, len(actuals))
    mae, rmse, mape = _compute_metrics(actuals[-eval_window:], preds[-eval_window:])

    forecasts = [max(0.0, level + (h * trend)) for h in range(1, horizon + 1)]
    return ModelResult(
        code="HOLT_LINEAR",
        name="Suavizamiento Exponencial Doble de Holt",
        formula_summary=f"L(t)=αY(t)+(1-α)(L(t-1)+T(t-1)), T(t)=β(L(t)-L(t-1))+(1-β)T(t-1); α={alpha}, β={beta}",
        mae=mae,
        rmse=rmse,
        mape=mape,
        forecasts=forecasts,
    )


def _linear_regression(y: list[float]) -> tuple[float, float]:
    """Mínimos cuadrados ordinarios sobre t = 0, 1, ..., n-1."""
    n = len(y)
    if n < 2:
        return (y[0] if y else 0.0), 0.0
    x_mean = (n - 1) / 2.0
    y_mean = sum(y) / n
    num = sum((t - x_mean) * (y[t] - y_mean) for t in range(n))
    den = sum((t - x_mean) ** 2 for t in range(n))
    slope = num / den if den > 0 else 0.0
    intercept = y_mean - slope * x_mean
    return intercept, slope


def _fit_and_forecast_seasonal_regression(points: list[SeriesPoint], horizon: int) -> ModelResult:
    """
    Regresión lineal con índices estacionales multiplicativos por mes calendario.
    Captura simultáneamente tendencia interanual y campañas de cosecha del Valle del Mantaro.
    """
    values = [p.demand_kg for p in points]
    n = len(values)

    def _build_seasonal_model(subset: list[SeriesPoint]) -> tuple[float, float, dict[int, float]]:
        y_sub = [p.demand_kg for p in subset]
        norm_indices: dict[int, float] = {m: 1.0 for m in range(1, 13)}
        a, b = _linear_regression(y_sub)

        # Desestacionalización iterativa (5 pasadas) para evitar sesgo de pendiente en cortes no múltiplos de 12
        for _ in range(5):
            deseasonalized = [pt.demand_kg / max(0.05, norm_indices[pt.month]) for pt in subset]
            a, b = _linear_regression(deseasonalized)
            month_ratios: dict[int, list[float]] = {m: [] for m in range(1, 13)}
            for idx, pt in enumerate(subset):
                trend_val = max(1.0, a + b * idx)
                month_ratios[pt.month].append(pt.demand_kg / trend_val)
            raw_indices = {
                m: (sum(month_ratios[m]) / len(month_ratios[m]) if month_ratios[m] else 1.0)
                for m in range(1, 13)
            }
            avg_idx = sum(raw_indices.values()) / 12.0
            norm_indices = (
                {m: raw_indices[m] / avg_idx for m in range(1, 13)} if avg_idx > 0 else {m: 1.0 for m in range(1, 13)}
            )
        return a, b, norm_indices

    # Backtesting out-of-sample en los últimos 4 meses si hay >= 16 observaciones
    actuals: list[float] = []
    preds: list[float] = []
    if n >= 16:
        split = n - 4
        a_tr, b_tr, s_tr = _build_seasonal_model(points[:split])
        for idx in range(split, n):
            pred = max(0.0, (a_tr + b_tr * idx) * s_tr[points[idx].month])
            actuals.append(points[idx].demand_kg)
            preds.append(pred)
    else:
        a_all, b_all, s_all = _build_seasonal_model(points)
        for idx, pt in enumerate(points):
            actuals.append(pt.demand_kg)
            preds.append(max(0.0, (a_all + b_all * idx) * s_all[pt.month]))

    mae, rmse, mape = _compute_metrics(actuals, preds)

    # Ajuste final sobre la serie completa para proyectar el horizonte futuro
    a_full, b_full, s_full = _build_seasonal_model(points)
    last_year = points[-1].year
    last_month = points[-1].month
    forecasts: list[float] = []
    for step in range(1, horizon + 1):
        total_m = (last_year * 12 + (last_month - 1)) + step
        f_month = (total_m % 12) + 1
        t_idx = n - 1 + step
        pred = max(0.0, (a_full + b_full * t_idx) * s_full[f_month])
        forecasts.append(pred)

    return ModelResult(
        code="SEASONAL_OLS",
        name="Regresión Lineal con Estacionalidad Agrícola",
        formula_summary=f"Ŷ(t) = ({a_full:.1f} + {b_full:.2f}·t) × S[mes(t)]",
        mae=mae,
        rmse=rmse,
        mape=mape,
        forecasts=forecasts,
    )


def run_demand_forecast(points: list[SeriesPoint], horizon_months: int = 4) -> dict:
    """
    Evalúa los 3 modelos cuantitativos, selecciona el de menor RMSE y devuelve
    pronósticos con banda de confianza al 90% (±1.645·RMSE) y meses pico.
    """
    if len(points) < 4:
        raise ValueError("Se requieren al menos 4 observaciones mensuales para estimar la demanda.")

    values = [p.demand_kg for p in points]
    candidates = [
        _fit_and_forecast_wma(values, horizon_months),
        _fit_and_forecast_holt(values, horizon_months),
        _fit_and_forecast_seasonal_regression(points, horizon_months),
    ]
    winner = min(candidates, key=lambda m: (m.rmse, m.mape))

    # Tendencia general usando pendiente OLS
    _, slope = _linear_regression(values)
    avg_val = sum(values) / len(values)
    rel_slope = (slope / avg_val) * 100.0 if avg_val > 0 else 0.0
    if rel_slope > 0.35:
        trend_direction = "CRECIENTE"
    elif rel_slope < -0.35:
        trend_direction = "DECRECIENTE"
    else:
        trend_direction = "ESTABLE"

    # Meses pico por promedio histórico
    by_month: dict[int, list[float]] = {}
    for pt in points:
        by_month.setdefault(pt.month, []).append(pt.demand_kg)
    month_avgs = sorted(
        ((m, sum(vals) / len(vals)) for m, vals in by_month.items()),
        key=lambda x: x[1],
        reverse=True,
    )
    peak_months = [MONTH_NAMES_ES[m] for m, _ in month_avgs[:3]]

    # Construcción de serie futura con bandas 90%
    last_year = points[-1].year
    last_month = points[-1].month
    margin_90 = 1.645 * winner.rmse

    forecast_points = []
    for step, pred in enumerate(winner.forecasts, start=1):
        total_m = (last_year * 12 + (last_month - 1)) + step
        f_year = total_m // 12
        f_month = (total_m % 12) + 1
        # Incertidumbre crece ligeramente con el horizonte sqrt(step)
        band = margin_90 * math.sqrt(1.0 + 0.15 * (step - 1))
        forecast_points.append(
            {
                "period": f"{f_year:04d}-{f_month:02d}",
                "year": f_year,
                "month": f_month,
                "predicted_kg": _d2(pred),
                "lower_bound_kg": _d2(max(0.0, pred - band)),
                "upper_bound_kg": _d2(pred + band),
            }
        )

    model_comparison = [
        {
            "model_code": m.code,
            "model_name": m.name,
            "formula_summary": m.formula_summary,
            "mae_kg": _d2(m.mae),
            "rmse_kg": _d2(m.rmse),
            "mape_pct": _d2(m.mape),
            "is_selected": m.code == winner.code,
        }
        for m in candidates
    ]

    return {
        "selected_model_code": winner.code,
        "selected_model_name": winner.name,
        "trend_direction": trend_direction,
        "expected_next_month_kg": forecast_points[0]["predicted_kg"],
        "expected_horizon_total_kg": _d2(sum(winner.forecasts)),
        "peak_season_months": peak_months,
        "forecast": forecast_points,
        "model_comparison": model_comparison,
    }
