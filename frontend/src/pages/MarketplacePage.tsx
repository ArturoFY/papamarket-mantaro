import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  MapPin,
  PackageCheck,
  QrCode,
  Search,
  ShoppingBag,
  Sprout,
  User as UserIcon,
  X,
} from 'lucide-react';
import { LotTraceModal } from '../components/LotTraceModal';
import { api, ApiError, formatKg, formatPen } from '../services/api';
import type { Category, District, LotTraceabilityOut, Market, Product, UserPublic } from '../types/api';

interface MarketplacePageProps {
  districts: District[];
  markets: Market[];
  categories: Category[];
  user: UserPublic | null;
  token: string | null;
  onRequireAuth: () => void;
  onGoToLogistics: (product: Product) => void;
  onOrderCreated: () => void;
}

export function MarketplacePage({
  districts,
  markets,
  categories,
  user,
  token,
  onRequireAuth,
  onGoToLogistics,
  onOrderCreated,
}: MarketplacePageProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [districtId, setDistrictId] = useState<string>('');
  const [qualityGrade, setQualityGrade] = useState<string>('');
  const [activeTrace, setActiveTrace] = useState<LotTraceabilityOut | null>(null);

  // Modal de pedido rápido (OE01 + OE02)
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedLotId, setSelectedLotId] = useState<number>(0);
  const [orderQtyKg, setOrderQtyKg] = useState<string>('100');
  const [destMarketId, setDestMarketId] = useState<number>(markets[0]?.id ?? 1);
  const [deliveryAddress, setDeliveryAddress] = useState('Mercado Mayorista de Huancayo — Puesto de Recepción');
  const [orderNotes, setOrderNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [orderFeedback, setOrderFeedback] = useState<{ type: 'ok' | 'danger'; msg: string } | null>(null);

  const loadProducts = async () => {
    setLoading(true);
    try {
      const list = await api.getProducts({
        search: search || undefined,
        category_id: categoryId ? Number(categoryId) : undefined,
        district_id: districtId ? Number(districtId) : undefined,
        quality_grade: qualityGrade || undefined,
      });
      setProducts(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryId, districtId, qualityGrade]);

  const totalStockKg = products.reduce((acc, p) => acc + Number(p.total_available_kg), 0);
  const totalSacks50 = Math.floor(totalStockKg / 50);
  const uniqueDistricts = new Set(products.map((p) => p.district_name)).size;

  const openOrderModal = (product: Product) => {
    if (!user || !token) {
      onRequireAuth();
      return;
    }
    const availableLot = product.lots.find((l) => l.status === 'DISPONIBLE' && Number(l.available_kg) > 0);
    setSelectedProduct(product);
    setSelectedLotId(availableLot?.id ?? 0);
    setOrderQtyKg(String(Math.max(Number(product.min_order_kg), 50)));
    setDestMarketId(markets[0]?.id ?? 1);
    setOrderNotes('');
    setOrderFeedback(null);
  };

  const openTrace = async (product: Product) => {
    const firstLot = product.lots[0];
    if (!firstLot) return;
    try {
      const trace = await api.traceLot(firstLot.lot_code);
      setActiveTrace(trace);
    } catch {
      // ignore offline uncached trace
    }
  };

  const handleOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !selectedProduct || !selectedLotId) return;
    setSubmitting(true);
    setOrderFeedback(null);
    try {
      const result = await api.createOrder(
        {
          items: [{ lot_id: selectedLotId, quantity_kg: Number(orderQtyKg) }],
          destination_market_id: destMarketId,
          delivery_address: deliveryAddress,
          notes: orderNotes || undefined,
        },
        selectedProduct.name,
        token
      );
      if (result.queuedOffline) {
        setOrderFeedback({
          type: 'ok',
          msg: `Sin conexión: tu pedido de ${formatKg(orderQtyKg)} (${selectedProduct.name}) se guardó en el dispositivo y se sincronizará automáticamente al recuperar internet.`,
        });
      } else if (result.data) {
        setOrderFeedback({
          type: 'ok',
          msg: `Pedido ${result.data.order_code} registrado correctamente. Stock reservado: ${formatKg(result.data.total_kg)}. Total con flete estimado: ${formatPen(result.data.total_pen)}.`,
        });
      }
      await loadProducts();
      onOrderCreated();
    } catch (err) {
      setOrderFeedback({
        type: 'danger',
        msg: err instanceof ApiError ? err.message : 'No se pudo procesar el pedido.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const producingDistricts = districts.filter((d) => d.is_producing_zone);

  return (
    <div>
      {/* Hero Editorial PapaMarket Mantaro */}
      <section className="hero-banner" aria-label="Presentación de PapaMarket Mantaro">
        <img
          src="/images/mantaro-hero.jpg"
          alt="Campos paperos del Valle del Mantaro, Junín, Perú"
          className="hero-bg-img"
        />
        <div className="hero-scrim" />

        <div className="hero-content">
          <p className="hero-eyebrow">PapaMarket · Valle del Mantaro, Junín · S/ por kg y sacos de 50 kg</p>
          <h1>Papa fresca directo de la chacra a tu plaza mayorista</h1>
          <p>
            Conectamos productores paperos de Sapallanga, Concepción, Chupaca, Matahuasi, Ahuac y Jauja con compradores
            mayoristas, integrando inventarios por lote, trazabilidad, mapas climáticos, punto de reposición y cálculo
            exacto de fletes.
          </p>
          <div className="hero-actions">
            <a href="#catalogo-papa" className="btn btn-accent" style={{ textDecoration: 'none' }}>
              <ShoppingBag size={17} />
              Ver variedades de papa
            </a>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                if (products[0]) onGoToLogistics(products[0]);
              }}
            >
              <Calculator size={17} />
              Simular flete y mapa
            </button>
          </div>
        </div>

        <aside className="hero-stats-panel" aria-label="Indicadores en vivo del mercado papero">
          <div>
            <div className="hero-stat-label">Variedades activas</div>
            <div className="hero-stat-value">{products.length} tipos de papa</div>
          </div>
          <div>
            <div className="hero-stat-label">Stock disponible</div>
            <div className="hero-stat-value">{formatKg(totalStockKg)}</div>
          </div>
          <div>
            <div className="hero-stat-label">Equivalente sacos</div>
            <div className="hero-stat-value">{totalSacks50.toLocaleString('es-PE')} sacos</div>
          </div>
          <div>
            <div className="hero-stat-label">Zonas paperas</div>
            <div className="hero-stat-value">{uniqueDistricts || producingDistricts.length} distritos</div>
          </div>
        </aside>
      </section>

      {/* Barra de Búsqueda y Filtros */}
      <section id="catalogo-papa" aria-label="Filtros del catálogo de papa">
        <div className="section-header">
          <div>
            <h2>Catálogo de variedades de papa disponibles (OE01)</h2>
            <p className="section-lead">
              Precios transparentes en soles (S/) por kilogramo, equivalencia en sacos de 50 kg, trazabilidad de lote y
              alertas automáticas de reposición.
            </p>
          </div>
        </div>

        <form
          className="filter-bar"
          onSubmit={(e) => {
            e.preventDefault();
            loadProducts();
          }}
        >
          <div className="field-group">
            <label className="field-label" htmlFor="filter-search">
              Buscar variedad de papa o distrito
            </label>
            <input
              id="filter-search"
              className="input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Ej. Yungay, Canchan, Amarilla, Huayro, Sapallanga..."
            />
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="filter-cat">
              Tipo de papa
            </label>
            <select
              id="filter-cat"
              className="select"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">Todos los tipos de papa</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="filter-dist">
              Distrito productor
            </label>
            <select
              id="filter-dist"
              className="select"
              value={districtId}
              onChange={(e) => setDistrictId(e.target.value)}
            >
              <option value="">Todo el Valle del Mantaro</option>
              {producingDistricts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.province})
                </option>
              ))}
            </select>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="filter-grade">
              Calibre / Calidad
            </label>
            <select
              id="filter-grade"
              className="select"
              value={qualityGrade}
              onChange={(e) => setQualityGrade(e.target.value)}
            >
              <option value="">Todos los calibres</option>
              <option value="ORGANICA">Nativa / Orgánica</option>
              <option value="EXTRA">Extra Seleccionada</option>
              <option value="PRIMERA">Primera Comercial</option>
              <option value="SEGUNDA">Segunda</option>
            </select>
          </div>

          <div className="field-group" style={{ justifyContent: 'flex-end' }}>
            <button type="submit" className="btn btn-primary" style={{ height: '42px' }}>
              <Search size={16} />
              Buscar
            </button>
          </div>
        </form>

        {loading ? (
          <div className="surface-card" style={{ textAlign: 'center', padding: '2.5rem' }}>
            Cargando cosechas de papa del Valle del Mantaro...
          </div>
        ) : products.length === 0 ? (
          <div className="surface-card" style={{ textAlign: 'center', padding: '2.5rem' }}>
            <Sprout size={32} color="var(--ink-muted)" />
            <h3 style={{ marginTop: '0.6rem' }}>No se encontraron variedades de papa con esos filtros</h3>
            <p style={{ color: 'var(--ink-secondary)', marginTop: '0.3rem' }}>
              Intente limpiar la búsqueda o seleccionar otro distrito papero.
            </p>
          </div>
        ) : (
          <div className="product-grid">
            {products.map((p) => {
              const hasStock = Number(p.total_available_kg) > 0;
              return (
                <article key={p.id} className="product-card">
                  <div className="product-media">
                    <img src={p.image_url || '/images/papa-yungay.jpg'} alt={`${p.name} — ${p.district_name}`} loading="lazy" />
                    <span className={`grade-badge ${p.quality_grade === 'ORGANICA' ? 'grade-organica' : ''}`}>
                      CALIDAD {p.quality_grade}
                    </span>
                    {p.is_low_stock && (
                      <span
                        className="grade-badge"
                        style={{ left: 'auto', right: '0.75rem', background: '#a8241d', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                      >
                        <AlertTriangle size={12} /> STOCK BAJO
                      </span>
                    )}
                  </div>

                  <div className="product-body">
                    <div className="product-meta-row">
                      <span>{p.category_name}</span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                        <MapPin size={13} />
                        {p.district_name}, {p.province_name}
                      </span>
                    </div>

                    <div>
                      <h3 className="product-title">{p.name}</h3>
                      <div className="product-variety">Variedad: {p.variety}</div>
                    </div>

                    <p className="product-desc">{p.description}</p>

                    <div className="producer-line">
                      <UserIcon size={13} />
                      <span>{p.producer_organization || p.producer_name}</span>
                    </div>

                    <div className="price-stock-strip">
                      <div>
                        <span className="price-figure">{formatPen(p.price_per_kg_pen)}</span>
                        <span className="price-unit"> / kg</span>
                        <div style={{ fontSize: '0.73rem', color: 'var(--ink-muted)' }}>
                          Saco 50 kg: {formatPen(Number(p.price_per_kg_pen) * 50)}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div className="stock-figure">
                          {formatKg(p.total_available_kg)} ({p.available_sacks_50kg} sacos)
                        </div>
                        <div style={{ fontSize: '0.73rem', color: 'var(--ink-muted)' }}>
                          Pedido mín. {formatKg(p.min_order_kg)}
                        </div>
                      </div>
                    </div>

                    <div className="product-actions" style={{ gridTemplateColumns: '1fr auto auto' }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={!hasStock}
                        onClick={() => openOrderModal(p)}
                      >
                        <PackageCheck size={15} />
                        {hasStock ? 'Pedir papa' : 'Sin stock'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => openTrace(p)}
                        title="Consultar trazabilidad del lote de papa"
                      >
                        <QrCode size={15} />
                        Lote
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => onGoToLogistics(p)}
                        title="Evaluar costo de transporte y rentabilidad"
                      >
                        <Calculator size={15} />
                        Flete
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {activeTrace && <LotTraceModal trace={activeTrace} onClose={() => setActiveTrace(null)} />}

      {/* Modal de Solicitud de Pedido con Reserva ACID */}
      {selectedProduct && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="order-modal-title">
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <h2 id="order-modal-title" style={{ fontSize: '1.3rem' }}>
                  Generar pedido directo — {selectedProduct.name}
                </h2>
                <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>
                  Origen: {selectedProduct.district_name} · Precio unitario: {formatPen(selectedProduct.price_per_kg_pen)}/kg
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setSelectedProduct(null)}
                aria-label="Cerrar modal"
              >
                <X size={18} />
              </button>
            </div>

            {user?.role === 'PRODUCTOR' && (
              <div className="notice-box notice-warn" style={{ marginBottom: '1rem' }}>
                <span>
                  Ha iniciado sesión con perfil <strong>PRODUCTOR</strong>. Para registrar pedidos de compra utilice una
                  cuenta de <strong>COMPRADOR</strong> o <strong>ADMIN</strong>.
                </span>
              </div>
            )}

            {orderFeedback && (
              <div
                className={`notice-box ${orderFeedback.type === 'ok' ? 'notice-ok' : 'notice-danger'}`}
                style={{ marginBottom: '1rem' }}
                role="alert"
              >
                <span>{orderFeedback.msg}</span>
              </div>
            )}

            <form className="form-stack" onSubmit={handleOrderSubmit}>
              <div className="field-group">
                <label className="field-label" htmlFor="ord-lot">
                  Lote de cosecha (stock verificado en kg)
                </label>
                <select
                  id="ord-lot"
                  className="select"
                  value={selectedLotId}
                  onChange={(e) => setSelectedLotId(Number(e.target.value))}
                  required
                >
                  {selectedProduct.lots
                    .filter((l) => l.status === 'DISPONIBLE' && Number(l.available_kg) > 0)
                    .map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.lot_code} — Disponible: {formatKg(l.available_kg)} (Cosecha: {l.harvest_date})
                      </option>
                    ))}
                </select>
              </div>

              <div className="two-col">
                <div className="field-group">
                  <label className="field-label" htmlFor="ord-qty">
                    Cantidad solicitada (kg)
                  </label>
                  <input
                    id="ord-qty"
                    type="number"
                    step="1"
                    min={Number(selectedProduct.min_order_kg)}
                    className="input mono"
                    required
                    value={orderQtyKg}
                    onChange={(e) => setOrderQtyKg(e.target.value)}
                  />
                  <span style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
                    Mínimo: {formatKg(selectedProduct.min_order_kg)}
                  </span>
                </div>

                <div className="field-group">
                  <label className="field-label" htmlFor="ord-market">
                    Mercado destino (para flete)
                  </label>
                  <select
                    id="ord-market"
                    className="select"
                    value={destMarketId}
                    onChange={(e) => setDestMarketId(Number(e.target.value))}
                  >
                    {markets.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="ord-addr">
                  Dirección o puesto de entrega
                </label>
                <input
                  id="ord-addr"
                  className="input"
                  required
                  minLength={5}
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="ord-notes">
                  Observaciones de empaque o despacho (opcional)
                </label>
                <input
                  id="ord-notes"
                  className="input"
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  placeholder="Ej. Empacar en sacos de 50 kg, descarga 05:00 a. m."
                />
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '0.85rem 1rem',
                  background: 'var(--bg-subtle)',
                  borderRadius: 'var(--radius-sm)',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)', fontWeight: 700 }}>
                    SUBTOTAL PRODUCTO (SIN FLETE)
                  </div>
                  <div className="mono" style={{ fontSize: '1.25rem', fontWeight: 600, color: 'var(--brand-primary)' }}>
                    {formatPen(Number(orderQtyKg || 0) * Number(selectedProduct.price_per_kg_pen))}
                  </div>
                </div>
                <span style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', maxWidth: '22ch', textAlign: 'right' }}>
                  El flete estimado se calcula automáticamente según la ruta seleccionada.
                </span>
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                disabled={submitting || user?.role === 'PRODUCTOR'}
              >
                <PackageCheck size={17} />
                {submitting ? 'Reservando inventario...' : 'Confirmar pedido y reservar stock'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
