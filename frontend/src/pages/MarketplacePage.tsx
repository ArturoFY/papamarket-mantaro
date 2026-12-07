import { useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Filter,
  Lock,
  MapPin,
  MessageCircle,
  Search,
  Sprout,
  Star,
} from 'lucide-react';
import {
  DISTRICT_TERRITORIAL_DATA,
  FEATURED_TERRITORIAL_CROPS,
} from '../data/districtTerritorialData';
import type { Category, District, HarvestItem, UserMe } from '../types/api';
import { DELIVERY_LABELS, formatPen, PAYMENT_LABELS, UNIT_SHORT } from '../utils/labels';

interface MarketplacePageProps {
  harvests: HarvestItem[];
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

  const carouselRef = useRef<HTMLDivElement | null>(null);

  const districtCounts = useMemo(() => {
    const map = new Map<number, number>();
    harvests.forEach((h) => {
      map.set(h.district_id, (map.get(h.district_id) || 0) + 1);
    });
    return map;
  }, [harvests]);

  const sortedDistricts = useMemo(() => {
    return [...districts].sort((a, b) => {
      const diff = (districtCounts.get(b.id) || 0) - (districtCounts.get(a.id) || 0);
      return diff !== 0 ? diff : a.name.localeCompare(b.name);
    });
  }, [districts, districtCounts]);

  const selectedDistrict = useMemo(
    () => districts.find((d) => d.id === selectedDistrictId) || null,
    [districts, selectedDistrictId]
  );

  const territorialProfile = selectedDistrict
    ? DISTRICT_TERRITORIAL_DATA[selectedDistrict.name] || null
    : null;

  const districtLiveHarvests = useMemo(() => {
    if (!selectedDistrictId) return harvests;
    return harvests.filter((h) => h.district_id === selectedDistrictId);
  }, [harvests, selectedDistrictId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = harvests.filter((h) => {
      if (selectedCategoryId && h.category_id !== selectedCategoryId) return false;
      if (selectedDistrictId && h.district_id !== selectedDistrictId) return false;
      if (deliveryFilter && !h.delivery_modes.includes(deliveryFilter)) return false;
      if (paymentFilter && !h.payment_methods.includes(paymentFilter)) return false;
      if (q) {
        const hay = `${h.title} ${h.variety} ${h.category_name} ${h.district_name} ${h.producer.full_name} ${h.producer.farm_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'price_asc') {
      return [...list].sort((a, b) => a.price_per_unit - b.price_per_unit);
    }
    if (sortBy === 'price_desc') {
      return [...list].sort((a, b) => b.price_per_unit - a.price_per_unit);
    }
    if (sortBy === 'top_rated') {
      return [...list].sort((a, b) => b.producer.rating_avg - a.producer.rating_avg);
    }
    return list;
  }, [harvests, selectedCategoryId, selectedDistrictId, deliveryFilter, paymentFilter, search, sortBy]);

  const isVerifiedUser =
    currentUser !== null &&
    (currentUser.verification_status === 'VERIFIED_BETA' || currentUser.role === 'ADMIN');

  const scrollCarousel = (dir: -1 | 1) => {
    if (!carouselRef.current) return;
    carouselRef.current.scrollBy({ left: dir * 290, behavior: 'smooth' });
  };

  return (
    <div className="page-container">
      {/* Hero limpio y sin botones duplicados respecto a la cabecera */}
      <section className="hero-banner hero-compact">
        <div className="hero-content">
          <span className="hero-pill">Valle del Mantaro • Junín • Comercio Directo</span>
          <h1>Del productor verificado directo a tu mesa o negocio</h1>
          <p>
            Identidad validada con DNI y Face Scan (Beta), ubicación real de chacras y trato directo
            por WhatsApp sin intermediarios.
          </p>
          {currentUser?.verification_status === 'PENDING' && (
            <div className="hero-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onRequireAuth('verify')}
              >
                Completar mi verificación DNI + Face Scan (Beta)
              </button>
            </div>
          )}
          {currentUser?.role === 'PRODUCER' && currentUser.verification_status === 'VERIFIED_BETA' && (
            <div className="hero-actions">
              <button type="button" className="btn btn-primary" onClick={onGoToProducerDashboard}>
                <Sprout size={17} /> Publicar nueva cosecha
              </button>
            </div>
          )}
        </div>
        <div className="hero-visual">
          <img src="/images/mantaro-hero.jpg" alt="Cultivos del Valle del Mantaro" />
        </div>
      </section>

      {/* Carrusel territorial + ofertas reales por distrito */}
      <section className="district-carousel-section" aria-label="Productos agrícolas por distrito">
        <div className="carousel-header-row">
          <div>
            <h2>
              <MapPin size={19} style={{ verticalAlign: 'text-bottom' }} />{' '}
              {selectedDistrict
                ? `Productos de ${territorialProfile?.districtName || selectedDistrict.name}`
                : 'Explora productos por distrito del Valle del Mantaro'}
            </h2>
            <p className="muted-sm">
              {territorialProfile
                ? `${territorialProfile.province} • Selecciona un cultivo para buscar ofertas disponibles.`
                : 'Elige un distrito para ver sus cosechas publicadas y cultivos documentados.'}
            </p>
          </div>
          <div className="carousel-nav-btns">
            <button
              type="button"
              className="icon-btn"
              onClick={() => scrollCarousel(-1)}
              aria-label="Anterior"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => scrollCarousel(1)}
              aria-label="Siguiente"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>

        <div className="district-pills-bar" role="tablist" aria-label="Filtrar por distrito">
          <button
            type="button"
            className={`district-pill ${selectedDistrictId === null ? 'active' : ''}`}
            onClick={() => setSelectedDistrictId(null)}
          >
            Todos ({districts.length})
          </button>
          {sortedDistricts.map((d) => {
            const count = districtCounts.get(d.id) || 0;
            return (
              <button
                key={d.id}
                type="button"
                className={`district-pill ${selectedDistrictId === d.id ? 'active' : ''} ${
                  count > 0 ? 'has-items' : ''
                }`}
                onClick={() => setSelectedDistrictId(selectedDistrictId === d.id ? null : d.id)}
              >
                {d.name} {count > 0 ? `(${count})` : ''}
              </button>
            );
          })}
        </div>

        <div ref={carouselRef} className="harvest-carousel-track">
          {/* Primero: cosechas reales activas del distrito */}
          {districtLiveHarvests.map((h) => {
            const cover = h.images[0]?.image_url || '/images/mantaro-hero.jpg';
            const unitLabel = UNIT_SHORT[h.unit_type] || h.unit_type;
            return (
              <article key={`live-${h.id}`} className="carousel-card live-card">
                <button
                  type="button"
                  className="carousel-card-media"
                  onClick={() => onSelectHarvest(h)}
                >
                  <img src={cover} alt={h.title} loading="lazy" />
                  <span className="card-live-tag">Oferta real • {h.district_name}</span>
                </button>
                <div className="carousel-card-body">
                  <span className="muted-sm">{h.category_name}</span>
                  <strong className="carousel-card-title" onClick={() => onSelectHarvest(h)}>
                    {h.title}
                  </strong>
                  <div className="price-inline tabular">
                    {formatPen(h.price_per_unit)} / {unitLabel}
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => onSelectHarvest(h)}
                  >
                    {isVerifiedUser ? 'Negociar por WhatsApp' : 'Ver detalle'}
                  </button>
                </div>
              </article>
            );
          })}

          {/* Luego: cultivos documentados del distrito seleccionado (o destacados del valle) */}
          {(territorialProfile
            ? territorialProfile.crops.map((c) => ({
                ...c,
                districtLabel: territorialProfile.districtName,
              }))
            : FEATURED_TERRITORIAL_CROPS.map((c) => ({
                ...c,
                districtLabel: c.district,
              }))
          ).map((crop) => (
            <article key={`ref-${crop.districtLabel}-${crop.slug}`} className="carousel-card">
              <button
                type="button"
                className="carousel-card-media"
                onClick={() => setSearch(crop.searchTerm)}
              >
                <img src={crop.image} alt={`${crop.name} en ${crop.districtLabel}`} loading="lazy" />
                <span className="card-cat-tag">{crop.districtLabel}</span>
              </button>
              <div className="carousel-card-body">
                <span className="badge-ref">Referencia territorial</span>
                <strong className="carousel-card-title" onClick={() => setSearch(crop.searchTerm)}>
                  {crop.name}
                </strong>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    const matchedDist = districts.find(
                      (d) => d.name.toLowerCase() === crop.districtLabel.toLowerCase()
                    );
                    if (matchedDist && !selectedDistrictId) {
                      setSelectedDistrictId(matchedDist.id);
                    }
                    setSearch(crop.searchTerm);
                  }}
                >
                  Buscar ofertas
                </button>
              </div>
            </article>
          ))}
        </div>

        {territorialProfile ? (
          <div className="territorial-info-strip">
            <BookOpen size={15} />
            <div>
              <strong>Otros cultivos documentados:</strong> {territorialProfile.otherCrops}{' '}
              <span className="muted-sm">
                ({territorialProfile.summary} Fuentes: {territorialProfile.sources}.)
              </span>
            </div>
          </div>
        ) : (
          <p className="muted-sm" style={{ fontSize: '0.78rem' }}>
            Los cultivos de referencia territorial provienen de registros públicos (INIA, SENASA, PDLC,
            MINCETUR y UNCP) y no implican stock vigente hasta que un productor verificado publique su lote.
          </p>
        )}
      </section>

      {/* Buscador y categorías (sin filtro de distrito duplicado) */}
      <section className="catalog-controls">
        <div className="search-bar-row">
          <div className="search-input-wrap">
            <Search size={18} />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar producto, variedad, categoría o productor..."
              aria-label="Buscar cosechas"
            />
          </div>
          <button
            type="button"
            className={`btn btn-ghost ${showFilters ? 'active-filter-btn' : ''}`}
            onClick={() => setShowFilters((v) => !v)}
          >
            <Filter size={17} /> Más filtros
          </button>
        </div>

        <div className="category-scroll-bar" role="tablist" aria-label="Categorías de productos">
          <button
            type="button"
            className={`cat-pill ${selectedCategoryId === null ? 'active' : ''}`}
            onClick={() => setSelectedCategoryId(null)}
          >
            Todas ({filtered.length})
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

        {showFilters && (
          <div className="filters-drawer filters-drawer-3">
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
              <span>Pago</span>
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
      </section>

      {/* Catálogo real publicado por productores verificados */}
      {loading ? (
        <div className="empty-state-card">
          <p>Cargando cosechas disponibles...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state-card">
          <Sprout size={30} />
          <h3>
            {harvests.length === 0
              ? 'Todavía no hay cosechas publicadas en el catálogo'
              : 'Sin resultados para este filtro'}
          </h3>
          <p className="muted-sm">
            {harvests.length === 0
              ? 'Usa “Registrarme” arriba para crear tu cuenta de productor verificado y publicar tu primera cosecha.'
              : 'Limpia la búsqueda o elige otro distrito/categoría para ver más cosechas.'}
          </p>
          {harvests.length > 0 && (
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
              Limpiar filtros
            </button>
          )}
        </div>
      ) : (
        <section className="harvest-grid">
          {filtered.map((h) => {
            const cover = h.images[0]?.image_url || '/images/mantaro-hero.jpg';
            const unitLabel = UNIT_SHORT[h.unit_type] || h.unit_type;
            return (
              <article key={h.id} className="harvest-card">
                <button
                  type="button"
                  className="harvest-card-media"
                  onClick={() => onSelectHarvest(h)}
                >
                  <img src={cover} alt={h.title} loading="lazy" />
                  <span className="card-cat-tag">{h.category_name}</span>
                  {h.is_negotiable && <span className="card-neg-tag">Negociable</span>}
                </button>

                <div className="harvest-card-body">
                  <div className="harvest-card-meta">
                    <span>
                      <MapPin size={13} /> {h.district_name}
                    </span>
                    <span className="tabular">
                      Stock: {h.available_quantity} {unitLabel}
                    </span>
                  </div>

                  <h3 className="harvest-card-title" onClick={() => onSelectHarvest(h)}>
                    {h.title}
                  </h3>
                  {h.variety && <p className="muted-sm">Variedad: {h.variety} • Calidad {h.quality_grade}</p>}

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
                          <MessageCircle size={16} /> Ver y negociar por WhatsApp
                        </>
                      ) : (
                        <>
                          <Lock size={15} /> Ver detalles y WhatsApp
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
  );
}
