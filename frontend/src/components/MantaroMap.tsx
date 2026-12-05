import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { District, ExternalRouteOut, Market, WeatherItem } from '../types/api';

interface MantaroMapProps {
  districts: District[];
  markets: Market[];
  weather: WeatherItem[];
  activeRoute: ExternalRouteOut | null;
  selectedOriginId: number;
  selectedMarketId: number;
}

export function MantaroMap({
  districts,
  markets,
  weather,
  activeRoute,
  selectedOriginId,
  selectedMarketId,
}: MantaroMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [-11.98, -75.32],
      zoom: 10,
      scrollWheelZoom: false,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);
    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    const districtById = new Map(districts.map((d) => [d.id, d]));
    const weatherByDist = new Map(weather.map((w) => [w.district_id, w]));

    // Marcadores de distritos paperos productores (verde bosque)
    districts
      .filter((d) => d.is_producing_zone)
      .forEach((d) => {
        const isSelected = d.id === selectedOriginId;
        const w = weatherByDist.get(d.id);
        const marker = L.circleMarker([Number(d.latitude), Number(d.longitude)], {
          radius: isSelected ? 10 : 7,
          color: '#ffffff',
          weight: 2,
          fillColor: isSelected ? '#b85224' : '#1b4d36',
          fillOpacity: 0.95,
        });
        marker.bindPopup(
          `<strong>${d.name}</strong> (${d.province})<br/>Altitud: ${d.altitude_masl} m s. n. m.` +
            (w
              ? `<br/>Clima: ${w.temperature_c}°C (mín ${w.temp_min_c}°C) · Lluvia ${w.precipitation_mm} mm<br/><em>${w.agronomic_alert.replace('_', ' ')}</em>`
              : '')
        );
        marker.addTo(group);
      });

    // Marcadores de mercados mayoristas destino (ámbar/terracota)
    markets.forEach((m) => {
      const dist = districtById.get(m.district_id);
      if (!dist) return;
      const isSelected = m.id === selectedMarketId;
      const marker = L.circleMarker([Number(dist.latitude), Number(dist.longitude)], {
        radius: isSelected ? 10 : 6.5,
        color: '#17231c',
        weight: isSelected ? 2.5 : 1.5,
        fillColor: isSelected ? '#e88b2e' : '#f2c14e',
        fillOpacity: 0.92,
      });
      marker.bindPopup(
        `<strong>${m.name}</strong><br/>Tipo: ${m.market_type} · Comisión: ${m.commission_pct}%`
      );
      marker.addTo(group);
    });

    // Trazado de ruta vial real (OSRM / OpenStreetMap) o línea geodésica fallback
    if (activeRoute && activeRoute.geometry_latlng.length >= 2) {
      const poly = L.polyline(activeRoute.geometry_latlng as [number, number][], {
        color: '#b85224',
        weight: 4,
        opacity: 0.88,
        dashArray: activeRoute.source_mode === 'FALLBACK_LOCAL' ? '8 6' : undefined,
      }).addTo(group);
      map.fitBounds(poly.getBounds(), { padding: [36, 36], maxZoom: 12 });
    }
  }, [districts, markets, weather, activeRoute, selectedOriginId, selectedMarketId]);

  return (
    <div
      ref={containerRef}
      style={{
        width: '100%',
        height: '330px',
        borderRadius: 'var(--radius-md)',
        border: '1px solid var(--border-subtle)',
        overflow: 'hidden',
        zIndex: 1,
      }}
      aria-label="Mapa interactivo de distritos paperos y rutas del Valle del Mantaro"
    />
  );
}
