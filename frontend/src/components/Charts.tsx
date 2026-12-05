import type { DemandForecast, SensitivityPoint } from '../types/api';
import { formatKg, formatPen } from '../services/api';

interface SensitivityChartProps {
  points: SensitivityPoint[];
}

export function SensitivityChart({ points }: SensitivityChartProps) {
  if (!points.length) return null;

  const width = 640;
  const height = 230;
  const pad = { top: 24, right: 24, bottom: 38, left: 74 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const profits = points.map((p) => Number(p.net_profit_pen));
  const minVal = Math.min(0, ...profits) * 1.12;
  const maxVal = Math.max(100, ...profits) * 1.12;
  const range = maxVal - minVal || 1;

  const xPos = (idx: number) => pad.left + (idx / Math.max(1, points.length - 1)) * plotW;
  const yPos = (val: number) => pad.top + ((maxVal - val) / range) * plotH;
  const zeroY = yPos(0);

  const pathD = points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xPos(i).toFixed(1)} ${yPos(Number(pt.net_profit_pen)).toFixed(1)}`)
    .join(' ');

  return (
    <div className="chart-container">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: 'auto', display: 'block' }}
        role="img"
        aria-label="Gráfico de sensibilidad de utilidad neta ante variaciones de precio"
      >
        {/* Líneas guía horizontales */}
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const val = maxVal - t * range;
          const y = pad.top + t * plotH;
          return (
            <g key={t}>
              <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} stroke="#e7e2d8" strokeDasharray="3 3" />
              <text x={pad.left - 8} y={y + 4} textAnchor="end" fontSize="10.5" fill="#66756d" fontFamily="JetBrains Mono">
                {formatPen(val)}
              </text>
            </g>
          );
        })}

        {/* Línea de equilibrio (Utilidad = 0) */}
        <line x1={pad.left} x2={width - pad.right} y1={zeroY} y2={zeroY} stroke="#a8241d" strokeWidth="1.5" strokeDasharray="5 4" />
        <text x={width - pad.right - 4} y={zeroY - 5} textAnchor="end" fontSize="10" fill="#a8241d" fontWeight="700">
          Equilibrio (S/ 0)
        </text>

        {/* Curva de utilidad */}
        <path d={pathD} fill="none" stroke="#1b4d36" strokeWidth="2.8" strokeLinejoin="round" />

        {/* Puntos y etiquetas */}
        {points.map((pt, i) => {
          const cx = xPos(i);
          const cy = yPos(Number(pt.net_profit_pen));
          const isBase = pt.price_variation_pct === 0;
          const isLoss = Number(pt.net_profit_pen) <= 0;
          return (
            <g key={pt.price_variation_pct}>
              <circle
                cx={cx}
                cy={cy}
                r={isBase ? 6 : 4.5}
                fill={isLoss ? '#a8241d' : isBase ? '#b85224' : '#1b4d36'}
                stroke="#fff"
                strokeWidth="2"
              >
                <title>
                  Variación {pt.price_variation_pct > 0 ? `+${pt.price_variation_pct}%` : `${pt.price_variation_pct}%`} ({formatPen(pt.sale_price_pen_kg)}/kg): Utilidad {formatPen(pt.net_profit_pen)} (Margen {pt.net_margin_pct}%)
                </title>
              </circle>
              <text
                x={cx}
                y={height - 14}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight={isBase ? '700' : '500'}
                fill={isBase ? '#b85224' : '#43534a'}
                fontFamily="JetBrains Mono"
              >
                {pt.price_variation_pct > 0 ? `+${pt.price_variation_pct}%` : `${pt.price_variation_pct}%`}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

interface DemandForecastChartProps {
  data: DemandForecast;
}

export function DemandForecastChart({ data }: DemandForecastChartProps) {
  const hist = data.historical;
  const fc = data.forecast;
  const totalCount = hist.length + fc.length;
  if (totalCount < 2) return null;

  const width = 780;
  const height = 285;
  const pad = { top: 24, right: 24, bottom: 44, left: 74 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const allVals = [
    ...hist.map((h) => Number(h.demand_kg)),
    ...fc.map((f) => Number(f.upper_bound_kg)),
    ...fc.map((f) => Number(f.lower_bound_kg)),
  ];
  const minVal = Math.max(0, Math.min(...allVals) * 0.85);
  const maxVal = Math.max(...allVals) * 1.08;
  const range = maxVal - minVal || 1;

  const xPos = (idx: number) => pad.left + (idx / (totalCount - 1)) * plotW;
  const yPos = (val: number) => pad.top + ((maxVal - val) / range) * plotH;

  const histPath = hist
    .map((h, i) => `${i === 0 ? 'M' : 'L'} ${xPos(i).toFixed(1)} ${yPos(Number(h.demand_kg)).toFixed(1)}`)
    .join(' ');

  const lastHistIdx = hist.length - 1;
  const lastHistVal = Number(hist[lastHistIdx].demand_kg);

  const fcPath = [
    `M ${xPos(lastHistIdx).toFixed(1)} ${yPos(lastHistVal).toFixed(1)}`,
    ...fc.map((f, i) => `L ${xPos(hist.length + i).toFixed(1)} ${yPos(Number(f.predicted_kg)).toFixed(1)}`),
  ].join(' ');

  const upperPoints = [
    `${xPos(lastHistIdx).toFixed(1)},${yPos(lastHistVal).toFixed(1)}`,
    ...fc.map((f, i) => `${xPos(hist.length + i).toFixed(1)},${yPos(Number(f.upper_bound_kg)).toFixed(1)}`),
  ];
  const lowerPoints = [
    ...fc
      .map((f, i) => `${xPos(hist.length + i).toFixed(1)},${yPos(Number(f.lower_bound_kg)).toFixed(1)}`)
      .reverse(),
    `${xPos(lastHistIdx).toFixed(1)},${yPos(lastHistVal).toFixed(1)}`,
  ];
  const bandPolygon = [...upperPoints, ...lowerPoints].join(' ');

  const labels = [...hist.map((h) => h.period), ...fc.map((f) => f.period)];

  return (
    <div className="chart-container">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: 'auto', display: 'block' }}
        role="img"
        aria-label={`Serie histórica y pronóstico de demanda para ${data.crop_name}`}
      >
        {/* Rejilla Y */}
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const val = maxVal - t * range;
          const y = pad.top + t * plotH;
          return (
            <g key={t}>
              <line x1={pad.left} x2={width - pad.right} y1={y} y2={y} stroke="#e7e2d8" strokeDasharray="3 3" />
              <text x={pad.left - 8} y={y + 4} textAnchor="end" fontSize="10.5" fill="#66756d" fontFamily="JetBrains Mono">
                {Math.round(val).toLocaleString('es-PE')} kg
              </text>
            </g>
          );
        })}

        {/* Separador histórico vs pronóstico */}
        <line
          x1={xPos(lastHistIdx)}
          x2={xPos(lastHistIdx)}
          y1={pad.top}
          y2={height - pad.bottom}
          stroke="#ccc5b7"
          strokeDasharray="4 4"
        />

        {/* Banda de confianza al 90% */}
        <polygon points={bandPolygon} fill="rgba(184, 82, 36, 0.16)" />

        {/* Serie histórica */}
        <path d={histPath} fill="none" stroke="#1b4d36" strokeWidth="2.5" strokeLinejoin="round" />

        {/* Pronóstico */}
        <path d={fcPath} fill="none" stroke="#b85224" strokeWidth="2.8" strokeDasharray="6 4" strokeLinejoin="round" />

        {/* Puntos históricos */}
        {hist.map((h, i) => (
          <circle key={h.period} cx={xPos(i)} cy={yPos(Number(h.demand_kg))} r="3.2" fill="#1b4d36">
            <title>
              {h.period}: {formatKg(h.demand_kg)} (Precio prom. {formatPen(h.avg_price_pen_kg)}/kg)
            </title>
          </circle>
        ))}

        {/* Puntos pronosticados */}
        {fc.map((f, i) => (
          <circle
            key={f.period}
            cx={xPos(hist.length + i)}
            cy={yPos(Number(f.predicted_kg))}
            r="4.8"
            fill="#b85224"
            stroke="#fff"
            strokeWidth="1.8"
          >
            <title>
              Pronóstico {f.period}: {formatKg(f.predicted_kg)} (IC 90%: {formatKg(f.lower_bound_kg)} – {formatKg(f.upper_bound_kg)})
            </title>
          </circle>
        ))}

        {/* Etiquetas X espaciadas */}
        {labels.map((lbl, idx) => {
          const show = idx === 0 || idx === labels.length - 1 || idx === lastHistIdx || idx % 4 === 0;
          if (!show) return null;
          return (
            <text
              key={lbl}
              x={xPos(idx)}
              y={height - 15}
              textAnchor="middle"
              fontSize="10"
              fill={idx > lastHistIdx ? '#b85224' : '#5b6961'}
              fontWeight={idx > lastHistIdx ? '700' : '500'}
              fontFamily="JetBrains Mono"
            >
              {lbl}
            </text>
          );
        })}
      </svg>

      <div className="chart-legend">
        <span>
          <span className="legend-dot" style={{ background: '#1b4d36' }} />
          Demanda histórica mensual (kg)
        </span>
        <span>
          <span className="legend-dot" style={{ background: '#b85224' }} />
          Demanda estimada ({data.selected_model_name})
        </span>
        <span>
          <span className="legend-dot" style={{ background: 'rgba(184, 82, 36, 0.35)' }} />
          Intervalo de confianza empírico (90%)
        </span>
      </div>
    </div>
  );
}
