import { useMemo, useState } from 'react';
import { BadgeCheck, MapPin, Search, Sprout, Star, User as UserIcon } from 'lucide-react';
import { LocationMap } from '../components/LocationMap';
import type { District, ProducerSummary } from '../types/api';
import { DELIVERY_LABELS, PAYMENT_LABELS } from '../utils/labels';

interface ProducersPageProps {
  producers: ProducerSummary[];
  districts: District[];
  loading: boolean;
  onSelectProducer: (producerId: number) => void;
  onRequireRegisterProducer: () => void;
}

export function ProducersPage({
  producers,
  districts,
  loading,
  onSelectProducer,
  onRequireRegisterProducer,
}: ProducersPageProps) {
  const [search, setSearch] = useState('');
  const [districtId, setDistrictId] = useState<number | null>(null);
  const [showMap, setShowMap] = useState(true);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return producers.filter((p) => {
      if (districtId && p.district_id !== districtId) return false;
      if (q) {
        const hay = `${p.full_name} ${p.farm_name} ${p.community_name} ${p.district_name || ''} ${p.bio}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [producers, districtId, search]);

  const markers = filtered
    .filter((p) => p.latitude !== null && p.longitude !== null)
    .map((p) => ({
      id: p.id,
      lat: p.latitude as number,
      lng: p.longitude as number,
      title: p.farm_name || p.full_name,
      subtitle: `${p.district_name || 'Mantaro'} • ${p.active_harvests_count} cosechas activas`,
    }));

  return (
    <div className="page-container">
      <div className="section-head-row">
        <div>
          <h2>Productores Verificados del Valle del Mantaro</h2>
          <p className="muted-sm">
            Todos los productores listados completaron verificación de DNI + Face Scan (Beta).
          </p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowMap((v) => !v)}>
          <MapPin size={16} /> {showMap ? 'Ocultar mapa' : 'Ver mapa de chacras'}
        </button>
      </div>

      <div className="filters-inline-row">
        <div className="search-input-wrap" style={{ flex: 1 }}>
          <Search size={17} />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar productor, fundo, comunidad o distrito..."
          />
        </div>
        <select
          value={districtId ?? ''}
          onChange={(e) => setDistrictId(e.target.value ? Number(e.target.value) : null)}
          className="compact-select"
        >
          <option value="">Todos los distritos</option>
          {districts.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </div>

      {showMap && markers.length > 0 && (
        <div className="map-panel-card">
          <LocationMap
            centerLat={markers[0].lat}
            centerLng={markers[0].lng}
            zoom={10}
            markers={markers}
            onSelectMarker={(id) => onSelectProducer(Number(id))}
            height={270}
          />
        </div>
      )}

      {loading ? (
        <div className="empty-state-card">Cargando directorio de productores...</div>
      ) : filtered.length === 0 ? (
        <div className="empty-state-card">
          <Sprout size={32} />
          <h3>No hay productores verificados registrados todavía</h3>
          <p className="muted-sm">
            Regístrate como productor con tu DNI y Face Scan (Beta) para aparecer en este directorio.
          </p>
          <button type="button" className="btn btn-primary" onClick={onRequireRegisterProducer}>
            Crear mi perfil de Productor
          </button>
        </div>
      ) : (
        <div className="producers-grid">
          {filtered.map((p) => (
            <article key={p.id} className="producer-card">
              <div className="producer-card-top">
                <div className="avatar-circle lg">
                  {p.avatar_url ? <img src={p.avatar_url} alt={p.full_name} /> : <UserIcon size={24} />}
                </div>
                <div style={{ flex: 1 }}>
                  <div className="verified-row">
                    <h3>{p.farm_name || p.full_name}</h3>
                    <span className="badge badge-verified">
                      <BadgeCheck size={14} /> Verificado
                    </span>
                  </div>
                  <p className="muted-sm">{p.full_name}</p>
                  <p className="muted-sm">
                    <MapPin size={13} style={{ verticalAlign: 'text-bottom' }} />{' '}
                    {p.district_name || 'Valle del Mantaro'}
                    {p.community_name ? ` • ${p.community_name}` : ''}
                  </p>
                </div>
              </div>

              {p.bio && <p className="producer-card-bio">{p.bio}</p>}

              <div className="producer-card-stats">
                <span>
                  <Star size={14} className="star-icon" />{' '}
                  {p.rating_count > 0 ? `${p.rating_avg.toFixed(1)} (${p.rating_count})` : 'Sin reseñas'}
                </span>
                <span>• {p.active_harvests_count} cosechas activas</span>
                <span>• {p.experience_years} años exp.</span>
              </div>

              <div className="chips-wrap">
                {p.delivery_modes.map((m) => (
                  <span key={m} className="tag-chip">
                    {DELIVERY_LABELS[m] || m}
                  </span>
                ))}
                {p.payment_methods.slice(0, 3).map((pm) => (
                  <span key={pm} className="tag-chip">
                    {PAYMENT_LABELS[pm] || pm}
                  </span>
                ))}
              </div>

              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ width: '100%', marginTop: 'auto' }}
                onClick={() => onSelectProducer(p.id)}
              >
                Ver perfil, chacra y productos
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
