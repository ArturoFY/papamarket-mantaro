import { useEffect, useRef } from 'react';
import L from 'leaflet';

export interface MapMarker {
  id: number | string;
  lat: number;
  lng: number;
  title: string;
  subtitle?: string;
}

interface LocationMapProps {
  centerLat?: number;
  centerLng?: number;
  zoom?: number;
  markers?: MapMarker[];
  interactivePicker?: boolean;
  onPickLocation?: (lat: number, lng: number) => void;
  onSelectMarker?: (id: number | string) => void;
  height?: number;
}

export function LocationMap({
  centerLat = -12.0651,
  centerLng = -75.2049,
  zoom = 11,
  markers = [],
  interactivePicker = false,
  onPickLocation,
  onSelectMarker,
  height = 280,
}: LocationMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const onPickRef = useRef(onPickLocation);
  const onSelectRef = useRef(onSelectMarker);

  useEffect(() => {
    onPickRef.current = onPickLocation;
    onSelectRef.current = onSelectMarker;
  }, [onPickLocation, onSelectMarker]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, { scrollWheelZoom: false }).setView([centerLat, centerLng], zoom);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 18,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    if (interactivePicker) {
      map.on('click', (evt: L.LeafletMouseEvent) => {
        onPickRef.current?.(Number(evt.latlng.lat.toFixed(6)), Number(evt.latlng.lng.toFixed(6)));
      });
    }

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 180);

    return () => {
      window.clearTimeout(resizeTimer);
      map.off();
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interactivePicker]);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    map.setView([centerLat, centerLng], zoom);

    markers.forEach((m) => {
      const marker = L.circleMarker([m.lat, m.lng], {
        radius: 9,
        color: '#ffffff',
        weight: 2.5,
        fillColor: '#14532d',
        fillOpacity: 0.95,
      });

      const popupHtml = m.subtitle
        ? `<strong>${m.title}</strong><br/><span>${m.subtitle}</span>`
        : `<strong>${m.title}</strong>`;
      marker.bindPopup(popupHtml);

      marker.on('click', () => onSelectRef.current?.(m.id));
      marker.addTo(group);
    });

    map.invalidateSize();
  }, [centerLat, centerLng, zoom, markers]);

  return (
    <div
      ref={containerRef}
      className="leaflet-box"
      style={{ height: `${height}px`, width: '100%', borderRadius: '12px', overflow: 'hidden' }}
    />
  );
}
