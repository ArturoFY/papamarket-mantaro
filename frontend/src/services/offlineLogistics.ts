/**
 * Motor matemático local (Offline) para OE03 — Espejo exacto de backend/app/services/logistics_math.py.
 * Permite que un productor en campo sin señal celular calcule fletes, equilibrio, sensibilidad y
 * comparador multi-mercado usando las rutas y mercados cacheados en IndexedDB.
 */

import type {
  District,
  LogisticsCalculationResponse,
  Market,
  RouteDistance,
  ScenarioComparisonItem,
  ScenarioComparisonResponse,
  SensitivityPoint,
  VehicleType,
} from '../types/api';

interface VehicleSpec {
  code: VehicleType;
  label: string;
  capacityKg: number;
  fuelYieldKmPerGal: number;
  driverCostPerTripPen: number;
  maintenancePerKmPen: number;
}

const VEHICLE_CATALOG: Record<VehicleType, VehicleSpec> = {
  CAMIONETA_RURAL: {
    code: 'CAMIONETA_RURAL',
    label: 'Camioneta rural (1,500 kg)',
    capacityKg: 1500,
    fuelYieldKmPerGal: 28,
    driverCostPerTripPen: 65,
    maintenancePerKmPen: 0.45,
  },
  CAMION_FURGON: {
    code: 'CAMION_FURGON',
    label: 'Camión furgón mediano (4,000 kg)',
    capacityKg: 4000,
    fuelYieldKmPerGal: 18,
    driverCostPerTripPen: 120,
    maintenancePerKmPen: 0.7,
  },
  CAMION_MEDIANO: {
    code: 'CAMION_MEDIANO',
    label: 'Camión de carga agrícola (8,000 kg)',
    capacityKg: 8000,
    fuelYieldKmPerGal: 13,
    driverCostPerTripPen: 210,
    maintenancePerKmPen: 1.05,
  },
  TRAILER_CARGA: {
    code: 'TRAILER_CARGA',
    label: 'Tráiler interregional (18,000 kg)',
    capacityKg: 18000,
    fuelYieldKmPerGal: 8.5,
    driverCostPerTripPen: 420,
    maintenancePerKmPen: 1.6,
  },
};

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const s2 = (n: number) => r2(n).toFixed(2);
const s4 = (n: number) => (Math.round((n + Number.EPSILON) * 10000) / 10000).toFixed(4);

function classifyViability(
  netMarginPct: number,
  netProfitPen: number
): { label: 'ALTA' | 'MODERADA' | 'RIESGO' | 'PERDIDA'; recommendation: string } {
  if (netProfitPen <= 0) {
    return {
      label: 'PERDIDA',
      recommendation:
        'Operación no rentable en las condiciones actuales. Evalúe consolidar carga, renegociar precio o elegir un mercado cercano con menor flete.',
    };
  }
  if (netMarginPct < 10) {
    return {
      label: 'RIESGO',
      recommendation:
        'Margen neto ajustado (<10%). Una caída moderada del precio en plaza podría anular la utilidad; priorice mejorar ocupación del vehículo o reducir merma.',
    };
  }
  if (netMarginPct < 22) {
    return {
      label: 'MODERADA',
      recommendation:
        'Rentabilidad positiva y manejable (10%–22%). Revise escenarios alternativos para maximizar el margen por kilogramo.',
    };
  }
  return {
    label: 'ALTA',
    recommendation:
      'Escenario altamente viable (>=22% de margen neto). Estructura logística y precio de venta favorables para comercialización directa.',
  };
}

export function calculateLogisticsOffline(params: {
  productName: string;
  origin: District;
  market: Market;
  route?: RouteDistance;
  quantityKg: number;
  vehicleType: VehicleType;
  salePricePenKg: number;
  productionCostPenKg: number;
  fuelPricePenGal: number;
  packagingCostPerKg: number;
  handlingCostPerKg: number;
  mermaPct: number;
}): LogisticsCalculationResponse {
  const spec = VEHICLE_CATALOG[params.vehicleType];
  const distKm = params.route ? Number(params.route.distance_km) : 30;
  const estHours = params.route ? Number(params.route.estimated_hours) : r2(distKm / 42);
  const tollPen = params.route ? Number(params.route.toll_cost_pen) : 0;
  const roadDiff = params.route ? Number(params.route.road_difficulty_factor) : 1.05;
  const commPct = Number(params.market.commission_pct);
  const unloadFee = Number(params.market.unloading_fee_per_kg);

  const trips = Math.max(1, Math.ceil(params.quantityKg / spec.capacityKg));
  const totalCap = trips * spec.capacityKg;
  const utilizationPct = r2((params.quantityKg / totalCap) * 100);
  const effRoundTripKm = r2(2 * distKm * roadDiff * trips);

  const fuelCost = r2((effRoundTripKm / spec.fuelYieldKmPerGal) * params.fuelPricePenGal);
  const maintCost = r2(effRoundTripKm * spec.maintenancePerKmPen);
  const driverTolls = r2(trips * (spec.driverCostPerTripPen + 2 * tollPen));
  const unitVarHandling = params.packagingCostPerKg + params.handlingCostPerKg + unloadFee;
  const packHandling = r2(params.quantityKg * unitVarHandling);
  const directLogistics = r2(fuelCost + maintCost + driverTolls + packHandling);

  const mermaRatio = params.mermaPct / 100;
  const mermaKg = r2(params.quantityKg * mermaRatio);
  const deliverableKg = r2(params.quantityKg - mermaKg);
  const mermaLoss = r2(mermaKg * params.salePricePenKg);
  const totalLogistics = r2(directLogistics + mermaLoss);
  const unitDirect = directLogistics / params.quantityKg;
  const unitEffective = deliverableKg > 0 ? totalLogistics / deliverableKg : 0;

  const commRatio = commPct / 100;
  const grossRevenue = r2(deliverableKg * params.salePricePenKg);
  const productionCost = r2(params.quantityKg * params.productionCostPenKg);
  const marketCommission = r2(grossRevenue * commRatio);
  const totalCommercialCost = r2(productionCost + directLogistics + marketCommission);
  const netProfit = r2(grossRevenue - totalCommercialCost);
  const grossMarginPct = grossRevenue > 0 ? r2(((grossRevenue - productionCost) / grossRevenue) * 100) : 0;
  const netMarginPct = grossRevenue > 0 ? r2((netProfit / grossRevenue) * 100) : 0;
  const roiPct = totalCommercialCost > 0 ? r2((netProfit / totalCommercialCost) * 100) : 0;

  const denomPrice = deliverableKg * (1 - commRatio);
  const breakEvenPrice = denomPrice > 0 ? r2((productionCost + directLogistics) / denomPrice) : 0;

  const fixedRoute = fuelCost + maintCost + driverTolls;
  const unitContribution =
    params.salePricePenKg * (1 - mermaRatio) * (1 - commRatio) - params.productionCostPenKg - unitVarHandling;
  const breakEvenVolume = unitContribution > 0 ? r2(fixedRoute / unitContribution) : null;

  const { label, recommendation } = classifyViability(netMarginPct, netProfit);

  const sensitivity: SensitivityPoint[] = [-15, -10, -5, 0, 5, 10, 15].map((delta) => {
    const sp = r2(params.salePricePenKg * (1 + delta / 100));
    const rev = r2(deliverableKg * sp);
    const comm = r2(rev * commRatio);
    const cost = r2(productionCost + directLogistics + comm);
    const prof = r2(rev - cost);
    const marg = rev > 0 ? r2((prof / rev) * 100) : 0;
    const v = classifyViability(marg, prof);
    return {
      price_variation_pct: delta,
      sale_price_pen_kg: s2(sp),
      net_profit_pen: s2(prof),
      net_margin_pct: s2(marg),
      viability_label: v.label,
    };
  });

  return {
    simulation_id: null,
    product_name: params.productName,
    quantity_kg: s2(params.quantityKg),
    sale_price_pen_kg: s2(params.salePricePenKg),
    production_cost_pen_kg: s2(params.productionCostPenKg),
    logistics: {
      origin_district_name: params.origin.name,
      destination_market_name: params.market.name,
      vehicle_type: spec.code,
      vehicle_label: spec.label,
      vehicle_capacity_kg: s2(spec.capacityKg),
      distance_km_one_way: s2(distKm),
      effective_round_trip_km: s2(effRoundTripKm),
      road_difficulty_factor: s2(roadDiff),
      estimated_hours_one_way: s2(estHours),
      trips_required: trips,
      capacity_utilization_pct: s2(utilizationPct),
      fuel_cost_pen: s2(fuelCost),
      maintenance_cost_pen: s2(maintCost),
      driver_and_tolls_pen: s2(driverTolls),
      packaging_and_handling_pen: s2(packHandling),
      direct_logistics_cost_pen: s2(directLogistics),
      merma_kg: s2(mermaKg),
      deliverable_net_kg: s2(deliverableKg),
      merma_economic_loss_pen: s2(mermaLoss),
      total_logistics_cost_pen: s2(totalLogistics),
      unit_direct_logistics_pen_kg: s4(unitDirect),
      unit_effective_logistics_pen_kg: s4(unitEffective),
    },
    profitability: {
      gross_revenue_pen: s2(grossRevenue),
      production_cost_pen: s2(productionCost),
      market_commission_pct: s2(commPct),
      market_commission_pen: s2(marketCommission),
      total_commercial_cost_pen: s2(totalCommercialCost),
      net_profit_pen: s2(netProfit),
      gross_margin_pct: s2(grossMarginPct),
      net_margin_pct: s2(netMarginPct),
      roi_pct: s2(roiPct),
      break_even_price_pen_kg: s2(breakEvenPrice),
      break_even_volume_kg: breakEvenVolume !== null ? s2(breakEvenVolume) : null,
      viability_label: label,
      recommendation: `${recommendation} (Calculado localmente en modo sin conexión).`,
    },
    sensitivity,
  };
}

export function compareScenariosOffline(params: {
  productName: string;
  origin: District;
  markets: Market[];
  routes: RouteDistance[];
  quantityKg: number;
  vehicleType: VehicleType;
  productionCostPenKg: number;
  fuelPricePenGal: number;
  packagingCostPerKg: number;
  handlingCostPerKg: number;
  defaultMermaPct: number;
  scenarios: { market_id: number; expected_sale_price_pen_kg: number }[];
}): ScenarioComparisonResponse {
  const evaluated = params.scenarios
    .map((sc) => {
      const market = params.markets.find((m) => m.id === sc.market_id);
      if (!market) return null;
      const route = params.routes.find(
        (r) => r.origin_district_id === params.origin.id && r.destination_market_id === market.id
      );
      const distKm = route ? Number(route.distance_km) : 30;
      const merma = distKm > 150 ? Math.min(45, params.defaultMermaPct + 1.5) : params.defaultMermaPct;

      const calc = calculateLogisticsOffline({
        productName: params.productName,
        origin: params.origin,
        market,
        route,
        quantityKg: params.quantityKg,
        vehicleType: params.vehicleType,
        salePricePenKg: sc.expected_sale_price_pen_kg,
        productionCostPenKg: params.productionCostPenKg,
        fuelPricePenGal: params.fuelPricePenGal,
        packagingCostPerKg: params.packagingCostPerKg,
        handlingCostPerKg: params.handlingCostPerKg,
        mermaPct: merma,
      });

      return {
        market_id: market.id,
        market_name: market.name,
        distance_km_one_way: calc.logistics.distance_km_one_way,
        expected_sale_price_pen_kg: s2(sc.expected_sale_price_pen_kg),
        direct_logistics_cost_pen: calc.logistics.direct_logistics_cost_pen,
        unit_direct_logistics_pen_kg: calc.logistics.unit_direct_logistics_pen_kg,
        net_profit_pen: calc.profitability.net_profit_pen,
        net_margin_pct: calc.profitability.net_margin_pct,
        roi_pct: calc.profitability.roi_pct,
        break_even_price_pen_kg: calc.profitability.break_even_price_pen_kg,
        viability_label: calc.profitability.viability_label,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => Number(b.net_profit_pen) - Number(a.net_profit_pen));

  const ranked: ScenarioComparisonItem[] = evaluated.map((item, idx) => ({
    rank: idx + 1,
    ...item,
  }));

  const advantage =
    ranked.length >= 2
      ? r2(Number(ranked[0].net_profit_pen) - Number(ranked[ranked.length - 1].net_profit_pen))
      : 0;

  return {
    product_name: params.productName,
    origin_district_name: params.origin.name,
    quantity_kg: s2(params.quantityKg),
    best_market_name: ranked[0]?.market_name || '',
    profit_advantage_vs_worst_pen: s2(advantage),
    results: ranked,
  };
}
