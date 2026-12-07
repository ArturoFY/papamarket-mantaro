import { useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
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

  // Conteo de cosechas por distrito para resaltar los distritos con oferta activa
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

  const carouselHarvests = useMemo(() => {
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

  const selectedDistrictName =
    districts.find((d) => d.id === selectedDistrictId)?.name || 'todos los distritos';

  const scrollCarousel = (dir: -1 | 1) => {
    if (!carouselRef.current) return;
    carouselRef.current.scrollBy({ left: dir * 310, behavior: 'smooth' });
  };

  return (
    <div className="page-container">
      <section className="hero-banner">
        <div className="hero-content">
          <div className="hero-badge-row">
            <span className="hero-pill">QhatuAgro • Valle del Mantaro • Comercio Directo</span>
          </div>
          <h1>Cosechas frescas directo del productor verificado a tu mesa o negocio</h1>
          <p>
            Productores y compradores validados con DNI y Face Scan (Beta). Explora precios reales por
            distrito, revisa la ubicación de cada chacra y negocia directo por WhatsApp.
          </p>
          <div className="hero-actions">
            {!currentUser ? (
              <>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onRequireAuth('register')}
                >
                  Registrarme como Productor o Comprador
                </button>
                <button
                  type="button"
                  className="btn btn-surface"
                  onClick={() => onRequireAuth('login')}
                >
                  Ya tengo cuenta
                </button>
              </>
            ) : currentUser.verification_status === 'PENDING' ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onRequireAuth('verify')}
              >
                Completar mi verificación DNI + Face Scan (Beta)
              </button>
            ) : currentUser.role === 'PRODUCER' ? (
              <button type="button" className="btn btn-primary" onClick={onGoToProducerDashboard}>
                <Sprout size={17} /> Publicar nueva cosecha
              </button>
            ) : (
              <span className="hero-verified-note">
                <BadgeCheck size={18} /> Cuenta verificada: puedes negociar por WhatsApp con cualquier productor
              </span>
            )}
          </div>
        </div>
        <div className="hero-visual">
          <img src="/images/mantaro-hero.jpg" alt="Cultivos del Valle del Mantaro" />
        </div>
      </section>

      {/* Carrusel interactivo por distritos */}
      <section className="district-carousel-section" aria-label="Carrusel de productos por distrito">
        <div className="carousel-header-row">
          <div>
            <h2>
              <MapPin size={19} style={{ verticalAlign: 'text-bottom' }} /> Cosechas por distrito
            </h2>
            <p className="muted-sm">
              Selecciona un distrito para ver al instante los productos disponibles en esa zona (
              <strong>{selectedDistrictName}</strong>).
            </p>
          </div>
          {carouselHarvests.length > 0 && (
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
          )}
        </div>

        <div className="district-pills-bar" role="tablist" aria-label="Filtrar por distrito">
          <button
            type="button"
            className={`district-pill ${selectedDistrictId === null ? 'active' : ''}`}
            onClick={() => setSelectedDistrictId(null)}
          >
            Todos ({harvests.length})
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

        {carouselHarvests.length > 0 ? (
          <div ref={carouselRef} className="harvest-carousel-track">
            {carouselHarvests.map((h) => {
              const cover = h.images[0]?.image_url || '/images/mantaro-hero.jpg';
              const unitLabel = UNIT_SHORT[h.unit_type] || h.unit_type;
              return (
                <article key={`car-${h.id}`} className="carousel-card">
                  <button
                    type="button"
                    className="carousel-card-media"
                    onClick={() => onSelectHarvest(h)}
                  >
                    <img src={cover} alt={h.title} loading="lazy" />
                    <span className="card-cat-tag">{h.district_name}</span>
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
                      className="btn btn-secondary btn-sm"
                      onClick={() => onSelectHarvest(h)}
                    >
                      {isVerifiedUser ? 'Negociar' : 'Ver producto'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="empty-inline">
            <MapPin size={16} />
            <span>
              {selectedDistrictId
                ? `Aún no hay productos publicados en ${selectedDistrictName}. Prueba otro distrito o publica tu cosecha.`
                : 'Cuando los productores verifiquen su cuenta y publiquen cosechas aparecerán en este carrusel por distrito.'}
            </span>
          </div>
        )}
      </section>

      <section className="catalog-controls">
        <div className="search-bar-row">
          <div className="search-input-wrap">
            <Search size={18} />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar papa, quinua, queso, verduras, distrito o productor..."
              aria-label="Buscar cosechas"
            />
          </div>
          <button
            type="button"
            className={`btn btn-ghost ${showFilters ? 'active-filter-btn' : ''}`}
            onClick={() => setShowFilters((v) => !v)}
          >
            <Filter size={17} /> Filtros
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
          <div className="filters-drawer">
            <label className="field">
              <span>Distrito</span>
              <select
                value={selectedDistrictId ?? ''}
                onChange={(e) => setSelectedDistrictId(e.target.value ? Number(e.target.value) : null)}
              >
                <option value="">Todos los distritos</option>
                {districts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.province})
                  </option>
                ))}
              </select>
            </label>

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

      {loading ? (
        <div className="empty-state-card">
          <p>Cargando cosechas disponibles del Valle del Mantaro...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state-card">
          <Sprout size={34} />
          <h3>
            {harvests.length === 0
              ? 'Aún no hay cosechas publicadas'
              : 'No encontramos cosechas con esos filtros'}
          </h3>
          <p className="muted-sm">
            {harvests.length === 0
              ? 'Sé el primer productor verificado de QhatuAgro en publicar tus productos reales.'
              : 'Prueba limpiando el buscador o seleccionando otra categoría o distrito.'}
          </p>
          {harvests.length === 0 ? (
            currentUser?.role === 'PRODUCER' ? (
              <button type="button" className="btn btn-primary" onClick={onGoToProducerDashboard}>
                Ir a Mi Chacra para publicar
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onRequireAuth('register')}
              >
                Registrarme como Productor Verificado
              </button>
            )
          ) : (
            <button
              type="button"
              className="btn btn-ghost"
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
                    <span>
                      {h.producer.farm_name || h.producer.full_name}
                    </span>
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
