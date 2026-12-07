import { useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  ChevronLeft,
  ChevronRight,
  Filter,
  LayoutGrid,
  Lock,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  Search,
  Sprout,
  Star,
} from 'lucide-react';
import { LocationMap } from '../components/LocationMap';
import {
  DISTRICT_TERRITORIAL_DATA,
  FEATURED_TERRITORIAL_CROPS,
} from '../data/districtTerritorialData';
import type { Category, District, HarvestItem, ProducerSummary, UserMe } from '../types/api';
import { DELIVERY_LABELS, formatPen, PAYMENT_LABELS, UNIT_SHORT } from '../utils/labels';

interface MarketplacePageProps {
  harvests: HarvestItem[];
  producers: ProducerSummary[];
  categories: Category[];
  districts: District[];
  currentUser: UserMe | null;
  loading: boolean;
  onSelectHarvest: (harvest: HarvestItem) => void;
  onSelectProducer: (producerId: number) => void;
  onRequireAuth: (mode: 'login' | 'register' | 'verify') => void;
  onGoToProducerDashboard: () => void;
}

export function MarketplacePage({
  harvests,
  producers,
  categories,
  districts,
  currentUser,
  loading,
  onSelectHarvest,
  onSelectProducer,
  onRequireAuth,
  onGoToProducerDashboard,
}: MarketplacePageProps) {
  const [search, setSearch] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [selectedDistrictId, setSelectedDistrictId] = useState<number | null>(null);
  const [deliveryFilter, setDeliveryFilter] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'price_asc' | 'price_desc' | 'top_rated'>('newest');
  const [showFilters, setShowFilters] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'map'>('grid');
  const [publishNotice, setPublishNotice] = useState<string | null>(null);

  const carouselRef = useRef<HTMLDivElement | null>(null);

  const selectedDistrict = useMemo(
    () => districts.find((d) => d.id === selectedDistrictId) || null,
    [districts, selectedDistrictId]
  );

  const territorialProfile = selectedDistrict
    ? DISTRICT_TERRITORIAL_DATA[selectedDistrict.name] || null
    : null;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = harvests.filter((h) => {
      if (selectedCategoryId && h.category_id !== selectedCategoryId) return false;
      if (selectedDistrictId && h.district_id !== selectedDistrictId) return false;
      if (deliveryFilter && !h.delivery_modes.includes(deliveryFilter)) return false;
      if (paymentFilter && !h.payment_methods.includes(paymentFilter)) return false;
      if (q) {
        const hay = `${h.title} ${h.variety} ${h.category_name} ${h.district_name} ${h.producer.full_name} ${h.producer.farm_name} ${(h.features || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'price_asc') return [...list].sort((a, b) => a.price_per_unit - b.price_per_unit);
    if (sortBy === 'price_desc') return [...list].sort((a, b) => b.price_per_unit - a.price_per_unit);
    if (sortBy === 'top_rated') return [...list].sort((a, b) => b.producer.rating_avg - a.producer.rating_avg);
    return list;
  }, [harvests, selectedCategoryId, selectedDistrictId, deliveryFilter, paymentFilter, search, sortBy]);

  // Productores cercanos para el mapa tipo Airbnb filtrados por distrito y resultados activos
  const mapProducers = useMemo(() => {
    const producerIdsInFiltered = new Set(filtered.map((h) => h.producer_id));
    return producers.filter((p) => {
      if (selectedDistrictId && p.district_id !== selectedDistrictId) return false;
      if (search.trim() || selectedCategoryId || deliveryFilter || paymentFilter) {
        return producerIdsInFiltered.has(p.id);
      }
      return true;
    });
  }, [producers, filtered, selectedDistrictId, search, selectedCategoryId, deliveryFilter, paymentFilter]);

  const mapMarkers = useMemo(
    () =>
      mapProducers
        .filter((p) => p.latitude !== null && p.longitude !== null)
        .map((p) => ({
          id: p.id,
          lat: p.latitude as number,
          lng: p.longitude as number,
          title: p.farm_name || p.full_name,
          subtitle: `${p.district_name || 'Mantaro'} • ${p.active_harvests_count} cosechas`,
        })),
    [mapProducers]
  );

  const mapCenter = useMemo(() => {
    if (selectedDistrict) {
      return { lat: selectedDistrict.latitude, lng: selectedDistrict.longitude, zoom: 13 };
    }
    if (mapMarkers.length > 0) {
      return { lat: mapMarkers[0].lat, lng: mapMarkers[0].lng, zoom: 10 };
    }
    return { lat: -12.0651, lng: -75.2049, zoom: 10 };
  }, [selectedDistrict, mapMarkers]);

  const isVerifiedUser =
    currentUser !== null &&
    (currentUser.verification_status === 'VERIFIED_BETA' || currentUser.role === 'ADMIN');

  // Validación estricta para el botón de publicar cosecha
  const handlePublishClick = () => {
    setPublishNotice(null);
    if (!currentUser) {
      onRequireAuth('login');
      return;
    }
    if (currentUser.role !== 'PRODUCER') {
      setPublishNotice('Solo las cuentas de Productor pueden publicar cosechas. Crea una cuenta de productor para vender.');
      return;
    }
    if (currentUser.verification_status === 'PENDING') {
      onRequireAuth('verify');
      return;
    }
    onGoToProducerDashboard();
  };

  const scrollCarousel = (dir: -1 | 1) => {
    carouselRef.current?.scrollBy({ left: dir * 240, behavior: 'smooth' });
  };

  const territorialItems = territorialProfile
    ? territorialProfile.crops.map((c) => ({ ...c, districtLabel: territorialProfile.districtName }))
    : FEATURED_TERRITORIAL_CROPS.map((c) => ({ ...c, districtLabel: c.district }));

  return (
    <div className="market-two-col">
      {/* COLUMNA IZQUIERDA: Panel compacto de búsqueda y filtros */}
      <aside className="market-sidebar" aria-label="Filtros de búsqueda">
        <div className="sidebar-card">
          <h2 className="sidebar-title">Encuentra tu cosecha</h2>

          <label className="field">
            <span>
              <MapPin size={14} style={{ verticalAlign: 'text-bottom' }} /> Explorar en
            </span>
            <select
              value={selectedDistrictId ?? ''}
              onChange={(e) => setSelectedDistrictId(e.target.value ? Number(e.target.value) : null)}
            >
              <option value="">Todo el Valle del Mantaro ({districts.length})</option>
              {districts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.province})
                </option>
              ))}
            </select>
          </label>

          <div className="search-input-wrap compact-search">
            <Search size={16} />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="¿Qué buscas? Papa, quinua..."
              aria-label="Buscar cosechas"
            />
          </div>

          <div className="sidebar-btn-row">
            <button
              type="button"
              className={`btn btn-ghost btn-sm ${showFilters ? 'active-filter-btn' : ''}`}
              onClick={() => setShowFilters((v) => !v)}
            >
              <Filter size={15} /> Filtros
            </button>
            <button
              type="button"
              className={`btn btn-sm ${viewMode === 'map' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setViewMode(viewMode === 'map' ? 'grid' : 'map')}
            >
              {viewMode === 'map' ? (
                <>
                  <LayoutGrid size={15} /> Lista
                </>
              ) : (
                <>
                  <MapIcon size={15} /> Ver mapa
                </>
              )}
            </button>
          </div>

          {showFilters && (
            <div className="sidebar-extra-filters">
              <label className="field">
                <span>Entrega</span>
                <select value={deliveryFilter} onChange={(e) => setDeliveryFilter(e.target.value)}>
                  <option value="">Cualquier entrega</option>
                  {Object.entries(DELIVERY_LABELS).map(([code, label]) => (
                    <option key={code} value={code}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Medio de pago</span>
                <select value={paymentFilter} onChange={(e) => setPaymentFilter(e.target.value)}>
                  <option value="">Cualquier medio</option>
                  {Object.entries(PAYMENT_LABELS).map(([code, label]) => (
                    <option key={code} value={code}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Ordenar por</span>
                <select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)}>
                  <option value="newest">Más recientes</option>
                  <option value="price_asc">Menor precio</option>
                  <option value="price_desc">Mayor precio</option>
                  <option value="top_rated">Mejor calificados</option>
                </select>
              </label>
            </div>
          )}

          <div className="sidebar-categories">
            <span className="spec-label">Categorías</span>
            <div className="sidebar-cat-chips">
              <button
                type="button"
                className={`cat-pill ${selectedCategoryId === null ? 'active' : ''}`}
                onClick={() => setSelectedCategoryId(null)}
              >
                Todas
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className={`cat-pill ${selectedCategoryId === cat.id ? 'active' : ''}`}
                  onClick={() => setSelectedCategoryId(selectedCategoryId === cat.id ? null : cat.id)}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          {(search || selectedCategoryId || selectedDistrictId || deliveryFilter || paymentFilter) && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ width: '100%' }}
              onClick={() => {
                setSearch('');
                setSelectedCategoryId(null);
                setSelectedDistrictId(null);
                setDeliveryFilter('');
                setPaymentFilter('');
              }}
            >
              Limpiar filtros
            </button>
          )}
        </div>
      </aside>

      {/* COLUMNA DERECHA: Carrusel compacto por distrito + Catálogo / Mapa Airbnb */}
      <div className="market-main-col">
        <div className="market-top-bar">
          <div>
            <h1 className="market-heading">
              {selectedDistrict ? `Cosechas en ${selectedDistrict.name}` : 'Cosechas disponibles'}
            </h1>
            <p className="muted-sm">
              Alimentos de nuestra tierra. Trato directo con quien los cultiva.
            </p>
          </div>
          <div className="market-top-actions">
            <span className="results-counter tabular">{filtered.length} productos</span>
            {currentUser?.role === 'PRODUCER' && (
              <button type="button" className="btn btn-primary btn-sm" onClick={handlePublishClick}>
                <Sprout size={15} /> Publicar cosecha
              </button>
            )}
          </div>
        </div>

        {publishNotice && <div className="alert-warn">{publishNotice}</div>}

        {/* Carrusel compacto de cultivos del distrito seleccionado */}
        <section className="compact-carousel-box" aria-label="Cultivos por distrito">
          <div className="compact-carousel-head">
            <span className="spec-label">
              {territorialProfile
                ? `Cultivos típicos de ${territorialProfile.districtName} (${territorialProfile.province})`
                : 'Cultivos representativos del Valle del Mantaro'}
            </span>
            <div className="carousel-nav-btns">
              <button type="button" className="icon-btn sm" onClick={() => scrollCarousel(-1)} aria-label="Anterior">
                <ChevronLeft size={16} />
              </button>
              <button type="button" className="icon-btn sm" onClick={() => scrollCarousel(1)} aria-label="Siguiente">
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          <div ref={carouselRef} className="mini-crop-carousel">
            {territorialItems.map((crop) => (
              <button
                key={`${crop.districtLabel}-${crop.slug}`}
                type="button"
                className={`mini-crop-chip ${search.toLowerCase() === crop.searchTerm ? 'active' : ''}`}
                onClick={() => {
                  if (!selectedDistrictId) {
                    const matched = districts.find(
                      (d) => d.name.toLowerCase() === crop.districtLabel.toLowerCase()
                    );
                    if (matched) setSelectedDistrictId(matched.id);
                  }
                  setSearch(search.toLowerCase() === crop.searchTerm ? '' : crop.searchTerm);
                }}
              >
                <img src={crop.image} alt={crop.name} loading="lazy" />
                <div>
                  <strong>{crop.name}</strong>
                  <span>{crop.districtLabel}</span>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Vista principal: Catálogo en grilla O Vista Mapa tipo Airbnb */}
        {loading ? (
          <div className="empty-state-card">Cargando cosechas...</div>
        ) : viewMode === 'map' ? (
          <div className="airbnb-map-layout">
            <div className="airbnb-list-col">
              {filtered.length === 0 ? (
                <div className="empty-inline">No hay cosechas en esta zona con los filtros actuales.</div>
              ) : (
                filtered.map((h) => {
                  const cover = h.images[0]?.image_url || '/images/mantaro-hero.jpg';
                  const unitLabel = UNIT_SHORT[h.unit_type] || h.unit_type;
                  return (
                    <article key={`map-${h.id}`} className="airbnb-item-card">
                      <img src={cover} alt={h.title} onClick={() => onSelectHarvest(h)} />
                      <div className="airbnb-item-info">
                        <span className="muted-sm">
                          <MapPin size={12} /> {h.district_name} • {h.category_name}
                        </span>
                        <strong onClick={() => onSelectHarvest(h)}>{h.title}</strong>
                        <div className="price-inline tabular">
                          {formatPen(h.price_per_unit)} / {unitLabel}
                        </div>
                        <div className="row-gap-sm" style={{ marginTop: '0.25rem' }}>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => onSelectHarvest(h)}
                          >
                            Ver oferta
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => onSelectProducer(h.producer_id)}
                          >
                            Productor
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
            <div className="airbnb-map-col">
              <div className="airbnb-map-sticky">
                <p className="muted-sm" style={{ marginBottom: '0.4rem' }}>
                  <strong>{mapMarkers.length} productores</strong> ubicados en{' '}
                  {selectedDistrict ? selectedDistrict.name : 'el Valle del Mantaro'}. Toca un marcador para ver su perfil.
                </p>
                <LocationMap
                  centerLat={mapCenter.lat}
                  centerLng={mapCenter.lng}
                  zoom={mapCenter.zoom}
                  markers={mapMarkers}
                  onSelectMarker={(id) => onSelectProducer(Number(id))}
                  height={460}
                />
              </div>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-state-card">
            <Sprout size={30} />
            <h3>
              {harvests.length === 0
                ? 'Aún no hay cosechas publicadas'
                : 'No encontramos cosechas con esos filtros'}
            </h3>
            <p className="muted-sm">
              {harvests.length === 0
                ? 'Inicia sesión como productor para publicar tu primera cosecha.'
                : 'Prueba limpiando la búsqueda o seleccionando otro distrito.'}
            </p>
            {harvests.length === 0 ? (
              <button type="button" className="btn btn-primary" onClick={handlePublishClick}>
                Publicar mi primera cosecha
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setSearch('');
                  setSelectedCategoryId(null);
                  setSelectedDistrictId(null);
                  setDeliveryFilter('');
                  setPaymentFilter('');
                }}
              >
                Ver todas las cosechas
              </button>
            )}
          </div>
        ) : (
          <section className="harvest-grid compact-grid">
            {filtered.map((h) => {
              const cover = h.images[0]?.image_url || '/images/mantaro-hero.jpg';
              const unitLabel = UNIT_SHORT[h.unit_type] || h.unit_type;
              return (
                <article key={h.id} className="harvest-card">
                  <button
                    type="button"
                    className="harvest-card-media compact-media"
                    onClick={() => onSelectHarvest(h)}
                  >
                    <img src={cover} alt={h.title} loading="lazy" />
                    <span className="card-cat-tag">{h.district_name}</span>
                    {h.is_negotiable && <span className="card-neg-tag">Negociable</span>}
                  </button>

                  <div className="harvest-card-body">
                    <div className="harvest-card-meta">
                      <span>{h.category_name}</span>
                      <span className="tabular">
                        Stock: {h.available_quantity} {unitLabel}
                      </span>
                    </div>

                    <h3 className="harvest-card-title" onClick={() => onSelectHarvest(h)}>
                      {h.title}
                    </h3>

                    {h.features && h.features.length > 0 && (
                      <div className="chips-wrap">
                        {h.features.slice(0, 2).map((feat) => (
                          <span key={feat} className="feature-mini-chip">
                            {feat}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="harvest-price-row">
                      <div className="price-main tabular">
                        {formatPen(h.price_per_unit)} <span>/ {unitLabel}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="card-producer-link"
                      onClick={() => onSelectProducer(h.producer_id)}
                    >
                      <BadgeCheck size={15} className="verified-icon" />
                      <span>{h.producer.farm_name || h.producer.full_name}</span>
                      <span className="rating-mini">
                        <Star size={13} className="star-icon" />
                        {h.producer.rating_count > 0 ? h.producer.rating_avg.toFixed(1) : 'Nuevo'}
                      </span>
                    </button>

                    <div className="harvest-card-footer">
                      <button
                        type="button"
                        className={`btn btn-sm ${isVerifiedUser ? 'btn-whatsapp' : 'btn-secondary'}`}
                        style={{ width: '100%' }}
                        onClick={() => onSelectHarvest(h)}
                      >
                        {isVerifiedUser ? (
                          <>
                            <MessageCircle size={15} /> Negociar por WhatsApp
                          </>
                        ) : (
                          <>
                            <Lock size={14} /> Ver detalles y contacto
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </div>
    </div>
  );
}
