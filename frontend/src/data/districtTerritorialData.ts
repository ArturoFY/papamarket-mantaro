/**
 * Investigación territorial QhatuAgro — Productos agrícolas documentados por distrito
 * Valle del Mantaro, Junín (16 distritos).
 * Nota metodológica: los registros históricos constituyen referencia territorial,
 * no garantizan producción actual ni stock comercial vigente.
 */

export interface TerritorialCrop {
  slug: string;
  name: string;
  image: string;
  searchTerm: string;
}

export interface DistrictTerritorialProfile {
  districtName: string;
  province: string;
  summary: string;
  sources: string;
  otherCrops: string;
  crops: TerritorialCrop[];
}

export const DISTRICT_TERRITORIAL_DATA: Record<string, DistrictTerritorialProfile> = {
  Ahuac: {
    districtName: 'Áhuac (Ahuac)',
    province: 'Chupaca · Junín',
    summary: 'Cuadro distrital de cosechas de 2007; antecedente histórico, no stock actual.',
    sources: 'Municipalidad Provincial de Chupaca, PDLC 2015–2021, pp. 197–198',
    otherCrops: 'Maíz amiláceo, haba, arveja, ajo, quinua, trigo, cebada, olluco.',
    crops: [
      { slug: 'zanahoria', name: 'Zanahoria', image: '/images/crops/zanahoria.jpg', searchTerm: 'zanahoria' },
      { slug: 'cebolla', name: 'Cebolla', image: '/images/crops/cebolla.jpg', searchTerm: 'cebolla' },
      { slug: 'choclo', name: 'Maíz choclo', image: '/images/crops/choclo.jpg', searchTerm: 'choclo' },
      { slug: 'papa', name: 'Papa', image: '/images/crops/papa.jpg', searchTerm: 'papa' },
    ],
  },
  'Chongos Bajo': {
    districtName: 'Chongos Bajo',
    province: 'Chupaca · Junín',
    summary: 'Parcela demostrativa INIA de maíz Blanco Urubamba PMV 560 (2023) y cuadro PDLC 2007.',
    sources: 'INIA (2023) | PDLC Chupaca, p. 198 | Agro Rural (2019)',
    otherCrops: 'Maíz choclo, haba, ajo, beterraga, quinua, cebada, olluco.',
    crops: [
      { slug: 'maiz-blanco-urubamba', name: 'Maíz Blanco Urubamba', image: '/images/crops/maiz-blanco-urubamba.jpg', searchTerm: 'maíz' },
      { slug: 'cebolla', name: 'Cebolla', image: '/images/crops/cebolla.jpg', searchTerm: 'cebolla' },
      { slug: 'papa', name: 'Papa', image: '/images/crops/papa.jpg', searchTerm: 'papa' },
      { slug: 'arveja', name: 'Arveja', image: '/images/crops/arveja.jpg', searchTerm: 'arveja' },
    ],
  },
  Chupaca: {
    districtName: 'Chupaca',
    province: 'Chupaca · Junín',
    summary: 'Registro agrícola de 2007 y estudio de oferta y demanda de zanahoria (2013–2023).',
    sources: 'PDLC Chupaca, p. 197 | CONCYTEC, estudio de zanahoria',
    otherCrops: 'Ajo, arveja, haba, quinua, trigo, cebada, maíz amiláceo.',
    crops: [
      { slug: 'zanahoria', name: 'Zanahoria', image: '/images/crops/zanahoria.jpg', searchTerm: 'zanahoria' },
      { slug: 'cebolla', name: 'Cebolla', image: '/images/crops/cebolla.jpg', searchTerm: 'cebolla' },
      { slug: 'papa', name: 'Papa', image: '/images/crops/papa.jpg', searchTerm: 'papa' },
      { slug: 'choclo', name: 'Maíz choclo', image: '/images/crops/choclo.jpg', searchTerm: 'choclo' },
    ],
  },
  Concepción: {
    districtName: 'Concepción',
    province: 'Concepción · Junín',
    summary: 'Cultivos enumerados en el plan distrital de riesgos 2025–2030 (cuadro 34).',
    sources: 'Municipalidad de Concepción / CENEPRED, cuadro 34, p. 55',
    otherCrops: 'Alfalfa (forraje).',
    crops: [
      { slug: 'papa', name: 'Papa', image: '/images/crops/papa.jpg', searchTerm: 'papa' },
      { slug: 'choclo', name: 'Maíz choclo', image: '/images/crops/choclo.jpg', searchTerm: 'choclo' },
      { slug: 'haba', name: 'Haba verde', image: '/images/crops/haba.jpg', searchTerm: 'haba' },
      { slug: 'arveja', name: 'Arveja verde', image: '/images/crops/arveja.jpg', searchTerm: 'arveja' },
    ],
  },
  Matahuasi: {
    districtName: 'Matahuasi',
    province: 'Concepción · Junín',
    summary: 'Cadena de maíz amiláceo Carhuay (SENASA 2020), papa (ANA 2018) y níspero tradicional.',
    sources: 'SENASA (2020) | ANA (2018) | Municipalidad de Concepción',
    otherCrops: 'Derivados artesanales de níspero.',
    crops: [
      { slug: 'maiz', name: 'Maíz amiláceo Carhuay', image: '/images/crops/maiz.jpg', searchTerm: 'maíz' },
      { slug: 'papa', name: 'Papa', image: '/images/crops/papa.jpg', searchTerm: 'papa' },
      { slug: 'nispero', name: 'Níspero de Matahuasi', image: '/images/crops/nispero-arbol.jpg', searchTerm: 'níspero' },
    ],
  },
  Mito: {
    districtName: 'Mito',
    province: 'Concepción · Junín',
    summary: 'Estudio UNCP (sección 2.1.6) y cadena regional de maíz Carhuay documentada por SENASA.',
    sources: 'UNCP, p. 30 | SENASA (2020)',
    otherCrops: 'Trigo.',
    crops: [
      { slug: 'maiz', name: 'Maíz amiláceo Carhuay', image: '/images/crops/maiz.jpg', searchTerm: 'maíz' },
      { slug: 'papa', name: 'Papa', image: '/images/crops/papa.jpg', searchTerm: 'papa' },
      { slug: 'haba', name: 'Haba', image: '/images/crops/haba.jpg', searchTerm: 'haba' },
      { slug: 'cebada', name: 'Cebada', image: '/images/crops/cebada.jpg', searchTerm: 'cebada' },
    ],
  },
  Chilca: {
    districtName: 'Chilca',
    province: 'Huancayo · Junín',
    summary: 'Evaluación ambiental del Gobierno Regional (2020) en sectores rurales de Azapampa, Llamus y Auquimarca.',
    sources: 'Gobierno Regional Junín, evaluación ambiental, p. 99',
    otherCrops: 'Alfalfa y avena forrajera en sectores rurales.',
    crops: [
      { slug: 'maiz', name: 'Maíz', image: '/images/crops/maiz.jpg', searchTerm: 'maíz' },
      { slug: 'papa', name: 'Papa', image: '/images/crops/papa.jpg', searchTerm: 'papa' },
      { slug: 'cebada', name: 'Cebada', image: '/images/crops/cebada.jpg', searchTerm: 'cebada' },
    ],
  },
  'El Tambo': {
    districtName: 'El Tambo',
    province: 'Huancayo · Junín',
    summary: 'Antecedentes de siembras en anexos Incho y La Esperanza (no es censo actualizado).',
    sources: 'PDLC El Tambo 2009–2019 | JNE, plan de gobierno, p. 57',
    otherCrops: 'Cebada y alfalfa.',
    crops: [
      { slug: 'papa', name: 'Papa', image: '/images/crops/papa.jpg', searchTerm: 'papa' },
      { slug: 'choclo', name: 'Maíz choclo', image: '/images/crops/choclo.jpg', searchTerm: 'choclo' },
      { slug: 'haba', name: 'Haba', image: '/images/crops/haba.jpg', searchTerm: 'haba' },
      { slug: 'arveja', name: 'Arveja', image: '/images/crops/arveja.jpg', searchTerm: 'arveja' },
    ],
  },
  Huancayo: {
    districtName: 'Huancayo',
    province: 'Huancayo · Junín',
    summary: 'Plan Vial Provincial (cuadro 19) y concentración comercial de ferias que reciben cosechas del valle.',
    sources: 'Provías Descentralizado, Plan Vial de Huancayo, cuadro 19',
    otherCrops: 'Maíz amiláceo, haba, arveja, trigo, cebada, olluco, mashua, oca.',
    crops: [
      { slug: 'choclo', name: 'Maíz choclo', image: '/images/crops/choclo.jpg', searchTerm: 'choclo' },
      { slug: 'papa', name: 'Papa', image: '/images/crops/papa.jpg', searchTerm: 'papa' },
      { slug: 'zanahoria', name: 'Zanahoria', image: '/images/crops/zanahoria.jpg', searchTerm: 'zanahoria' },
      { slug: 'cebolla', name: 'Cebolla', image: '/images/crops/cebolla.jpg', searchTerm: 'cebolla' },
    ],
  },
  Huayucachi: {
    districtName: 'Huayucachi',
    province: 'Huancayo · Junín',
    summary: 'Antecedentes del Plan Vial de Huancayo y cadena comercial de maíz amiláceo Carhuay (SENASA).',
    sources: 'Plan Vial Huancayo, cuadro 19 | SENASA (2020)',
    otherCrops: 'Trigo y cebada.',
    crops: [
      { slug: 'choclo', name: 'Maíz choclo', image: '/images/crops/choclo.jpg', searchTerm: 'choclo' },
      { slug: 'maiz', name: 'Maíz amiláceo Carhuay', image: '/images/crops/maiz.jpg', searchTerm: 'maíz' },
      { slug: 'papa', name: 'Papa', image: '/images/crops/papa.jpg', searchTerm: 'papa' },
    ],
  },
  Pilcomayo: {
    districtName: 'Pilcomayo',
    province: 'Huancayo · Junín',
    summary: 'Plan Vial de Huancayo y estudio UNCP que caracteriza la agricultura local y demanda de zanahoria.',
    sources: 'Plan Vial Huancayo, cuadro 19 | UNCP, análisis distrital, p. 170',
    otherCrops: 'Maíz amiláceo, trigo, cebada.',
    crops: [
      { slug: 'zanahoria', name: 'Zanahoria', image: '/images/crops/zanahoria.jpg', searchTerm: 'zanahoria' },
      { slug: 'choclo', name: 'Maíz choclo', image: '/images/crops/choclo.jpg', searchTerm: 'choclo' },
      { slug: 'papa', name: 'Papa', image: '/images/crops/papa.jpg', searchTerm: 'papa' },
      { slug: 'haba', name: 'Haba verde', image: '/images/crops/haba.jpg', searchTerm: 'haba' },
    ],
  },
  Pucará: {
    districtName: 'Pucará',
    province: 'Huancayo · Junín',
    summary: 'Cultivos de papa nativa (Marcavalle), maíz y hortalizas documentados por INIA y SENASA.',
    sources: 'INIA (2023) | SENASA | Municipalidad Provincial de Huancayo (2022)',
    otherCrops: 'Trigo, cebada, hortalizas y cebollita china.',
    crops: [
      { slug: 'papa-nativa', name: 'Papa nativa', image: '/images/crops/papa.jpg', searchTerm: 'papa' },
      { slug: 'maiz', name: 'Maíz', image: '/images/crops/maiz.jpg', searchTerm: 'maíz' },
      { slug: 'arveja', name: 'Arveja', image: '/images/crops/arveja.jpg', searchTerm: 'arveja' },
      { slug: 'haba', name: 'Haba', image: '/images/crops/haba.jpg', searchTerm: 'haba' },
    ],
  },
  'San Agustín de Cajas': {
    districtName: 'San Agustín de Cajas',
    province: 'Huancayo · Junín',
    summary: 'Cultivos tradicionales confirmados en la historia distrital y PDU (sección 1.6.1).',
    sources: 'Municipalidad Distrital | PDU, sección 1.6.1',
    otherCrops: 'Trigo y pastos cultivados (alfalfa y otros).',
    crops: [
      { slug: 'maiz', name: 'Maíz', image: '/images/crops/maiz.jpg', searchTerm: 'maíz' },
      { slug: 'papa', name: 'Papa', image: '/images/crops/papa.jpg', searchTerm: 'papa' },
      { slug: 'haba', name: 'Haba', image: '/images/crops/haba.jpg', searchTerm: 'haba' },
      { slug: 'arveja', name: 'Arveja', image: '/images/crops/arveja.jpg', searchTerm: 'arveja' },
    ],
  },
  Sapallanga: {
    districtName: 'Sapallanga',
    province: 'Huancayo · Junín',
    summary: 'Estadísticas agrarias del PDLC 2012–2022 y asistencia técnica reportada por INIA (2018).',
    sources: 'PDLC Sapallanga 2012–2022, cuadro 102 | INIA (2018)',
    otherCrops: 'Olluco, oca y mashua (cultivos potenciales).',
    crops: [
      { slug: 'choclo', name: 'Maíz choclo', image: '/images/crops/choclo.jpg', searchTerm: 'choclo' },
      { slug: 'maiz', name: 'Maíz amiláceo', image: '/images/crops/maiz.jpg', searchTerm: 'maíz' },
      { slug: 'papa', name: 'Papa', image: '/images/crops/papa.jpg', searchTerm: 'papa' },
    ],
  },
  Sicaya: {
    districtName: 'Sicaya',
    province: 'Huancayo · Junín',
    summary: 'Cultivos característicos de las pampas de Sicaya (MINCETUR) y cadena de maíz Carhuay (SENASA).',
    sources: 'MINCETUR, Pampas de Sicaya, ficha 14115 | SENASA (2020)',
    otherCrops: 'Trigo, calabaza, beterraga, lechuga, haba, cebada y apio.',
    crops: [
      { slug: 'maiz', name: 'Maíz', image: '/images/crops/maiz.jpg', searchTerm: 'maíz' },
      { slug: 'zanahoria', name: 'Zanahoria', image: '/images/crops/zanahoria.jpg', searchTerm: 'zanahoria' },
      { slug: 'quinua', name: 'Quinua', image: '/images/crops/quinua.jpg', searchTerm: 'quinua' },
      { slug: 'alcachofa', name: 'Alcachofa', image: '/images/crops/alcachofa.jpg', searchTerm: 'alcachofa' },
    ],
  },
  Jauja: {
    districtName: 'Jauja',
    province: 'Jauja · Junín',
    summary: 'Registro histórico del PDU 2008–2022 (columna distrito Jauja).',
    sources: 'Ministerio de Vivienda, PDU Jauja, cuadro 2.4-6',
    otherCrops: 'Cebada, trigo, maíz amiláceo, olluco, quinua, haba seca y arveja seca.',
    crops: [
      { slug: 'papa', name: 'Papa', image: '/images/crops/papa.jpg', searchTerm: 'papa' },
      { slug: 'arveja', name: 'Arveja verde', image: '/images/crops/arveja.jpg', searchTerm: 'arveja' },
      { slug: 'choclo', name: 'Maíz choclo', image: '/images/crops/choclo.jpg', searchTerm: 'choclo' },
      { slug: 'haba', name: 'Haba verde', image: '/images/crops/haba.jpg', searchTerm: 'haba' },
    ],
  },
  Viques: {
    districtName: 'Viques',
    province: 'Huancayo · Junín',
    summary: 'Producción agrícola del sur del Valle del Mantaro (Huancayo).',
    sources: 'Referencia territorial QhatuAgro — Valle del Mantaro Sur',
    otherCrops: 'Cebada, trigo, maíz amiláceo, olluco y quinua.',
    crops: [
      { slug: 'papa', name: 'Papa', image: '/images/crops/papa.jpg', searchTerm: 'papa' },
      { slug: 'choclo', name: 'Maíz choclo', image: '/images/crops/choclo.jpg', searchTerm: 'choclo' },
      { slug: 'haba', name: 'Haba verde', image: '/images/crops/haba.jpg', searchTerm: 'haba' },
      { slug: 'arveja', name: 'Arveja verde', image: '/images/crops/arveja.jpg', searchTerm: 'arveja' },
    ],
  },
};

export const FEATURED_TERRITORIAL_CROPS: Array<TerritorialCrop & { district: string }> = [
  { slug: 'papa-nativa', name: 'Papa nativa', image: '/images/crops/papa.jpg', searchTerm: 'papa', district: 'Pucará' },
  { slug: 'zanahoria', name: 'Zanahoria', image: '/images/crops/zanahoria.jpg', searchTerm: 'zanahoria', district: 'Chupaca' },
  { slug: 'maiz-blanco-urubamba', name: 'Maíz Blanco Urubamba', image: '/images/crops/maiz-blanco-urubamba.jpg', searchTerm: 'maíz', district: 'Chongos Bajo' },
  { slug: 'quinua', name: 'Quinua', image: '/images/crops/quinua.jpg', searchTerm: 'quinua', district: 'Sicaya' },
  { slug: 'alcachofa', name: 'Alcachofa', image: '/images/crops/alcachofa.jpg', searchTerm: 'alcachofa', district: 'Sicaya' },
  { slug: 'nispero', name: 'Níspero de Matahuasi', image: '/images/crops/nispero-arbol.jpg', searchTerm: 'níspero', district: 'Matahuasi' },
  { slug: 'choclo', name: 'Maíz choclo', image: '/images/crops/choclo.jpg', searchTerm: 'choclo', district: 'Huancayo' },
  { slug: 'cebolla', name: 'Cebolla', image: '/images/crops/cebolla.jpg', searchTerm: 'cebolla', district: 'Ahuac' },
  { slug: 'arveja', name: 'Arveja verde', image: '/images/crops/arveja.jpg', searchTerm: 'arveja', district: 'Jauja' },
  { slug: 'haba', name: 'Haba verde', image: '/images/crops/haba.jpg', searchTerm: 'haba', district: 'Concepción' },
  { slug: 'cebada', name: 'Cebada', image: '/images/crops/cebada.jpg', searchTerm: 'cebada', district: 'Mito' },
];
