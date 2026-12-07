import { useEffect, useState, type FormEvent } from 'react';
import {
  Camera,
  CheckCircle2,
  LocateFixed,
  MessageCircle,
  PauseCircle,
  PlayCircle,
  Plus,
  Sprout,
  Trash2,
  Upload,
} from 'lucide-react';
import { LocationMap } from '../components/LocationMap';
import { PhoneInputPE } from '../components/PhoneInputPE';
import { api, ApiError, OfflineQueuedError } from '../services/api';
import type {
  Category,
  ContactInquiry,
  District,
  HarvestItem,
  SystemOptions,
  UserMe,
} from '../types/api';
import { compressImageFile } from '../utils/imageCompress';
import {
  DELIVERY_LABELS,
  formatPen,
  INQUIRY_STATUS_LABELS,
  PAYMENT_LABELS,
  UNIT_SHORT,
} from '../utils/labels';

const SUGGESTED_FEATURES = [
  'Recién cosechado',
  'Orgánico',
  'Sin agroquímicos',
  'Selección manual',
  'Precio por mayor',
  'Entrega el mismo día',
  'Lavado y ensacado',
  'Semilla certificada',
];

interface ProducerDashboardPageProps {
  currentUser: UserMe;
  token: string;
  categories: Category[];
  districts: District[];
  options: SystemOptions | null;
  myHarvests: HarvestItem[];
  receivedInquiries: ContactInquiry[];
  onRefreshAll: () => void;
  onUserUpdated: (user: UserMe) => void;
  onRequireVerify: () => void;
}

export function ProducerDashboardPage({
  currentUser,
  token,
  categories,
  districts,
  options,
  myHarvests,
  receivedInquiries,
  onRefreshAll,
  onUserUpdated,
  onRequireVerify,
}: ProducerDashboardPageProps) {
  const [subTab, setSubTab] = useState<'harvests' | 'profile' | 'inquiries'>('harvests');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(null);

  // Formulario de nueva cosecha
  const [catId, setCatId] = useState<number>(categories[0]?.id || 1);
  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');

  const [harvestDistrictId, setHarvestDistrictId] = useState<number>(
    currentUser.district_id || districts[0]?.id || 1
  );
  const [title, setTitle] = useState('');
  const [variety, setVariety] = useState('');
  const [description, setDescription] = useState('');
  const [unitType, setUnitType] = useState('kg');
  const [pricePerUnit, setPricePerUnit] = useState('');
  const [availableQty, setAvailableQty] = useState('');
  const [minOrderQty, setMinOrderQty] = useState('1');
  const [harvestDate, setHarvestDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [qualityGrade, setQualityGrade] = useState('Primera');
  const [isNegotiable, setIsNegotiable] = useState(true);
  const [features, setFeatures] = useState<string[]>([]);
  const [customFeature, setCustomFeature] = useState('');
  const [hDelivery, setHDelivery] = useState<string[]>(
    currentUser.producer_profile?.delivery_modes || ['RECOJO_CHACRA', 'ENTREGA_MERCADO']
  );
  const [hPayment, setHPayment] = useState<string[]>(
    currentUser.producer_profile?.payment_methods || ['EFECTIVO', 'YAPE', 'PLIN']
  );
  const [harvestImages, setHarvestImages] = useState<string[]>([]);
  const [uploadingHarvestImg, setUploadingHarvestImg] = useState(false);
  const [publishing, setPublishing] = useState(false);

  // Edición rápida de stock/precio
  const [editingHarvestId, setEditingHarvestId] = useState<number | null>(null);
  const [editPrice, setEditPrice] = useState('');
  const [editQty, setEditQty] = useState('');

  // Formulario de perfil y chacra
  const prof = currentUser.producer_profile;
  const [fullName, setFullName] = useState(currentUser.full_name);
  const [whatsapp, setWhatsapp] = useState(currentUser.whatsapp_phone);
  const [profDistrictId, setProfDistrictId] = useState<number>(
    currentUser.district_id || districts[0]?.id || 1
  );
  const [avatarUrl, setAvatarUrl] = useState(currentUser.avatar_url || '');
  const [farmName, setFarmName] = useState(prof?.farm_name || '');
  const [communityName, setCommunityName] = useState(prof?.community_name || '');
  const [ruc, setRuc] = useState(prof?.ruc || '');
  const [experienceYears, setExperienceYears] = useState(String(prof?.experience_years ?? 0));
  const [hectares, setHectares] = useState(prof?.hectares ? String(prof.hectares) : '');
  const [addressRef, setAddressRef] = useState(prof?.address_reference || '');
  const [bio, setBio] = useState(prof?.bio || '');
  const [lat, setLat] = useState<number>(prof?.latitude ?? -12.0651);
  const [lng, setLng] = useState<number>(prof?.longitude ?? -75.2049);
  const [pDelivery, setPDelivery] = useState<string[]>(
    prof?.delivery_modes || ['RECOJO_CHACRA', 'ENTREGA_MERCADO']
  );
  const [pPayment, setPPayment] = useState<string[]>(
    prof?.payment_methods || ['EFECTIVO', 'YAPE', 'PLIN']
  );
  const [farmPhotos, setFarmPhotos] = useState<string[]>(prof?.farm_photos || []);
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (categories.length > 0 && !categories.some((c) => c.id === catId)) {
      setCatId(categories[0].id);
    }
  }, [categories, catId]);

  const isVerified = currentUser.verification_status === 'VERIFIED_BETA';

  const toggleChip = (list: string[], code: string, setter: (next: string[]) => void) => {
    if (list.includes(code)) {
      if (list.length === 1) return;
      setter(list.filter((c) => c !== code));
    } else {
      setter([...list, code]);
    }
  };

  const handleUploadImage = async (
    file: File | undefined,
    onUrl: (url: string) => void,
    setBusy: (b: boolean) => void
  ) => {
    if (!file) return;
    setBusy(true);
    setFeedback(null);
    try {
      const compressed = await compressImageFile(file, 1280, 0.82);
      const uploaded = await api.uploadImage(compressed, token);
      onUrl(uploaded.url);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'No se pudo subir la imagen.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCustomCategory = async () => {
    if (!newCatName.trim()) return;
    setFeedback(null);
    try {
      const created = await api.createCategory(
        { name: newCatName.trim(), description: newCatDesc.trim(), icon_name: 'sprout' },
        token
      );
      setCatId(created.id);
      setNewCatName('');
      setNewCatDesc('');
      setShowNewCat(false);
      setFeedback({ type: 'ok', text: `Categoría "${created.name}" creada y seleccionada.` });
      onRefreshAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'No se pudo crear la categoría.',
      });
    }
  };

  const handlePublishHarvest = async (e: FormEvent) => {
    e.preventDefault();
    if (!isVerified) {
      onRequireVerify();
      return;
    }
    setPublishing(true);
    setFeedback(null);
    try {
      await api.createHarvest(
        {
          category_id: catId,
          district_id: harvestDistrictId,
          title: title.trim(),
          variety: variety.trim(),
          description: description.trim(),
          unit_type: unitType,
          price_per_unit: Number(pricePerUnit),
          available_quantity: Number(availableQty),
          min_order_quantity: Number(minOrderQty) || 1,
          harvest_date: harvestDate,
          quality_grade: qualityGrade,
          delivery_modes: hDelivery,
          payment_methods: hPayment,
          is_negotiable: isNegotiable,
          features,
          image_urls: harvestImages,
        },
        token
      );
      setTitle('');
      setVariety('');
      setDescription('');
      setPricePerUnit('');
      setAvailableQty('');
      setFeatures([]);
      setCustomFeature('');
      setHarvestImages([]);
      setFeedback({ type: 'ok', text: 'Cosecha publicada en el catálogo verificado.' });
      onRefreshAll();
    } catch (err) {
      if (err instanceof OfflineQueuedError) {
        setTitle('');
        setVariety('');
        setDescription('');
        setPricePerUnit('');
        setAvailableQty('');
        setFeatures([]);
        setCustomFeature('');
        setHarvestImages([]);
        setFeedback({ type: 'warn', text: err.message });
      } else {
        setFeedback({
          type: 'err',
          text: err instanceof ApiError ? err.message : 'Error al publicar la cosecha.',
        });
      }
    } finally {
      setPublishing(false);
    }
  };

  const handleSaveHarvestQuickEdit = async (h: HarvestItem) => {
    try {
      await api.updateHarvest(
        h.id,
        {
          price_per_unit: Number(editPrice) || h.price_per_unit,
          available_quantity: Number(editQty),
        },
        token
      );
      setEditingHarvestId(null);
      setFeedback({ type: 'ok', text: 'Stock y precio actualizados.' });
      onRefreshAll();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Error al actualizar.' });
    }
  };

  const handleToggleHarvestStatus = async (h: HarvestItem) => {
    const nextStatus = h.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    try {
      await api.updateHarvest(h.id, { status: nextStatus }, token);
      onRefreshAll();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Error al cambiar estado.' });
    }
  };

  const handleDeleteHarvest = async (h: HarvestItem) => {
    try {
      await api.deleteHarvest(h.id, token);
      setFeedback({ type: 'ok', text: `Publicación "${h.title}" retirada.` });
      onRefreshAll();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Error al retirar.' });
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setFeedback(null);
    try {
      const updated = await api.updateMyProducerProfile(
        {
          full_name: fullName.trim(),
          whatsapp_phone: whatsapp.trim(),
          district_id: profDistrictId,
          avatar_url: avatarUrl || null,
          farm_name: farmName.trim(),
          community_name: communityName.trim(),
          ruc: ruc.trim() || null,
          experience_years: Number(experienceYears) || 0,
          hectares: hectares.trim() ? Number(hectares) : null,
          address_reference: addressRef.trim(),
          bio: bio.trim(),
          latitude: lat,
          longitude: lng,
          delivery_modes: pDelivery,
          payment_methods: pPayment,
          farm_photos: farmPhotos,
        },
        token
      );
      onUserUpdated(updated);
      setFeedback({ type: 'ok', text: 'Tu perfil de productor y chacra se guardaron correctamente.' });
      onRefreshAll();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'No se pudieron guardar los cambios.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleLocateGps = () => {
    if (!navigator.geolocation) {
      setFeedback({ type: 'warn', text: 'Tu navegador no soporta GPS o está en HTTP plano. Toca el mapa directamente.' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Number(pos.coords.latitude.toFixed(6)));
        setLng(Number(pos.coords.longitude.toFixed(6)));
        setFeedback({ type: 'ok', text: 'Ubicación GPS capturada. Guarda tu perfil para aplicarla.' });
      },
      () => {
        setFeedback({ type: 'warn', text: 'No se pudo obtener ubicación GPS. Toca un punto en el mapa.' });
      }
    );
  };

  const handleInquiryStatus = async (
    inq: ContactInquiry,
    status: 'AGREED' | 'COMPLETED' | 'CANCELLED',
    deductStock = false
  ) => {
    try {
      await api.updateInquiryStatus(inq.id, { status, deduct_stock: deductStock }, token);
      setFeedback({
        type: 'ok',
        text: deductStock
          ? 'Trato completado y stock descontado automáticamente.'
          : `Estado actualizado a ${INQUIRY_STATUS_LABELS[status] || status}.`,
      });
      onRefreshAll();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Error al actualizar pedido.' });
    }
  };

  return (
    <div className="page-container">
      <div className="section-head-row">
        <div>
          <h2>Mi Chacra y Publicaciones</h2>
          <p className="muted-sm">
            Gestiona tus cosechas, tu perfil verificable y los interesados que te escriben por WhatsApp.
          </p>
        </div>
        <div className="subtabs-row">
          <button
            type="button"
            className={`tab-pill ${subTab === 'harvests' ? 'active' : ''}`}
            onClick={() => setSubTab('harvests')}
          >
            Mis cosechas ({myHarvests.length})
          </button>
          <button
            type="button"
            className={`tab-pill ${subTab === 'profile' ? 'active' : ''}`}
            onClick={() => setSubTab('profile')}
          >
            Mi perfil y chacra
          </button>
          <button
            type="button"
            className={`tab-pill ${subTab === 'inquiries' ? 'active' : ''}`}
            onClick={() => setSubTab('inquiries')}
          >
            Interesados ({receivedInquiries.length})
          </button>
        </div>
      </div>

      {!isVerified && (
        <div className="alert-warn" style={{ marginBottom: '1rem' }}>
          <span>
            {currentUser.verification_status === 'PENDING'
              ? 'Tu cuenta aún no está verificada. Completa la verificación de identidad para publicar cosechas.'
              : currentUser.suspension_reason || 'Tu cuenta está suspendida por moderación.'}
          </span>
          {currentUser.verification_status === 'PENDING' && (
            <button type="button" className="btn btn-primary btn-sm" onClick={onRequireVerify}>
              Verificarme ahora
            </button>
          )}
        </div>
      )}

      {feedback && (
        <div
          className={
            feedback.type === 'ok'
              ? 'alert-info'
              : feedback.type === 'warn'
                ? 'alert-warn'
                : 'alert-danger'
          }
          style={{ marginBottom: '1rem' }}
        >
          {feedback.text}
        </div>
      )}

      {subTab === 'harvests' && (
        <div className="two-col-dashboard">
          <form onSubmit={handlePublishHarvest} className="panel-card stack-form">
            <h3>Publicar nueva cosecha</h3>
            <div className="field">
              <div className="label-action-row">
                <span>Categoría del producto</span>
                <button
                  type="button"
                  className="text-link-btn"
                  onClick={() => setShowNewCat((v) => !v)}
                >
                  <Plus size={14} /> {showNewCat ? 'Cancelar' : 'Nueva categoría'}
                </button>
              </div>
              <select value={catId} onChange={(e) => setCatId(Number(e.target.value))}>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {!c.is_official ? '(Comunidad)' : ''}
                  </option>
                ))}
              </select>
            </div>

            {showNewCat && (
              <div className="inline-new-cat">
                <input
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="Nombre (ej. Flores y Ornamentales)"
                />
                <input
                  type="text"
                  value={newCatDesc}
                  onChange={(e) => setNewCatDesc(e.target.value)}
                  placeholder="Descripción breve (opcional)"
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleCreateCustomCategory}
                >
                  Crear y seleccionar
                </button>
              </div>
            )}

            <div className="form-grid-2">
              <label className="field">
                <span>Nombre del producto</span>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej. Papa Nativa, Maíz Choclo, Zanahoria, Quinua..."
                />
              </label>

              <label className="field">
                <span>Variedad / Presentación</span>
                <input
                  type="text"
                  value={variety}
                  onChange={(e) => setVariety(e.target.value)}
                  placeholder="Ej. Tumbay / Molde 1 kg / Orgánica"
                />
              </label>

              <label className="field">
                <span>Unidad de venta</span>
                <select value={unitType} onChange={(e) => setUnitType(e.target.value)}>
                  {(options?.units || [
                    { code: 'kg', label: 'Kilogramo (kg)' },
                    { code: 'saco_50kg', label: 'Saco (50 kg)' },
                    { code: 'caja', label: 'Caja / Jaba' },
                    { code: 'arroba', label: 'Arroba (11.5 kg)' },
                    { code: 'unidad', label: 'Unidad' },
                    { code: 'atado', label: 'Atado / Manojo' },
                    { code: 'litro', label: 'Litro (L)' },
                    { code: 'tonelada', label: 'Tonelada (t)' },
                  ]).map((u) => (
                    <option key={u.code} value={u.code}>
                      {u.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Precio por {UNIT_SHORT[unitType] || unitType} (S/)</span>
                <input
                  type="number"
                  step="0.01"
                  min="0.1"
                  required
                  value={pricePerUnit}
                  onChange={(e) => setPricePerUnit(e.target.value)}
                  placeholder="Ej. 2.80"
                />
              </label>

              <label className="field">
                <span>Cantidad disponible</span>
                <input
                  type="number"
                  step="any"
                  min="0.1"
                  required
                  value={availableQty}
                  onChange={(e) => setAvailableQty(e.target.value)}
                  placeholder="Ej. 500"
                />
              </label>

              <label className="field">
                <span>Pedido mínimo</span>
                <input
                  type="number"
                  step="any"
                  min="0.1"
                  required
                  value={minOrderQty}
                  onChange={(e) => setMinOrderQty(e.target.value)}
                />
              </label>

              <label className="field">
                <span>Distrito de la cosecha</span>
                <select
                  value={harvestDistrictId}
                  onChange={(e) => setHarvestDistrictId(Number(e.target.value))}
                >
                  {districts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.province})
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Fecha de cosecha</span>
                <input
                  type="date"
                  required
                  value={harvestDate}
                  onChange={(e) => setHarvestDate(e.target.value)}
                />
              </label>

              <label className="field">
                <span>Calidad</span>
                <select value={qualityGrade} onChange={(e) => setQualityGrade(e.target.value)}>
                  <option value="Extra">Extra</option>
                  <option value="Primera">Primera</option>
                  <option value="Segunda">Segunda</option>
                  <option value="Orgánica">Orgánica</option>
                  <option value="Artesanal">Artesanal</option>
                </select>
              </label>

              <label className="consent-checkbox" style={{ alignSelf: 'end', marginBottom: '0.35rem' }}>
                <input
                  type="checkbox"
                  checked={isNegotiable}
                  onChange={(e) => setIsNegotiable(e.target.checked)}
                />
                <span>Precio negociable por WhatsApp</span>
              </label>
            </div>

            <label className="field">
              <span>Descripción para compradores</span>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Calibre, empaque, horario de entrega o detalles clave..."
              />
            </label>

            <div className="field">
              <span>Características de la cosecha (opcional, máx. 12)</span>
              <div className="chip-check-group">
                {SUGGESTED_FEATURES.map((feat) => {
                  const selected = features.includes(feat);
                  return (
                    <button
                      key={feat}
                      type="button"
                      className={`chip-toggle ${selected ? 'active' : ''}`}
                      onClick={() => {
                        if (selected) {
                          setFeatures((prev) => prev.filter((f) => f !== feat));
                        } else if (features.length < 12) {
                          setFeatures((prev) => [...prev, feat]);
                        }
                      }}
                    >
                      {feat}
                    </button>
                  );
                })}
              </div>
              <div className="inline-cat-form" style={{ marginTop: '0.45rem' }}>
                <input
                  type="text"
                  maxLength={60}
                  value={customFeature}
                  onChange={(e) => setCustomFeature(e.target.value)}
                  placeholder="Agregar característica propia (ej. Cosecha de altura 3,600 msnm)"
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={!customFeature.trim() || features.length >= 12}
                  onClick={() => {
                    const clean = customFeature.trim();
                    if (!clean || features.includes(clean) || features.length >= 12) return;
                    setFeatures((prev) => [...prev, clean]);
                    setCustomFeature('');
                  }}
                >
                  <Plus size={14} /> Agregar
                </button>
              </div>
              {features.length > 0 && (
                <div className="chip-check-group" style={{ marginTop: '0.4rem' }}>
                  {features.map((feat) => (
                    <span key={feat} className="badge badge-info">
                      {feat}{' '}
                      <button
                        type="button"
                        onClick={() => setFeatures((prev) => prev.filter((f) => f !== feat))}
                        style={{
                          border: 0,
                          background: 'transparent',
                          cursor: 'pointer',
                          fontWeight: 700,
                          marginLeft: 4,
                        }}
                        aria-label={`Quitar ${feat}`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="form-grid-2">
              <div className="field">
                <span>Entregas</span>
                <div className="chip-check-group">
                  {Object.entries(DELIVERY_LABELS).map(([code, label]) => (
                    <button
                      key={code}
                      type="button"
                      className={`chip-toggle ${hDelivery.includes(code) ? 'active' : ''}`}
                      onClick={() => toggleChip(hDelivery, code, setHDelivery)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="field">
                <span>Medios de pago</span>
                <div className="chip-check-group">
                  {Object.entries(PAYMENT_LABELS).map(([code, label]) => (
                    <button
                      key={code}
                      type="button"
                      className={`chip-toggle ${hPayment.includes(code) ? 'active' : ''}`}
                      onClick={() => toggleChip(hPayment, code, setHPayment)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="field">
              <span>Fotos reales del producto (máximo 5)</span>
              <div className="upload-photos-row">
                {harvestImages.map((url, idx) => (
                  <div key={url + idx} className="uploaded-thumb-item">
                    <img src={url} alt={`Foto ${idx + 1}`} />
                    <button
                      type="button"
                      onClick={() => setHarvestImages(harvestImages.filter((_, i) => i !== idx))}
                      aria-label="Quitar foto"
                    >
                      ×
                    </button>
                  </div>
                ))}
                {harvestImages.length < 5 && (
                  <label className="add-photo-tile">
                    <Camera size={20} />
                    <span>{uploadingHarvestImg ? 'Subiendo...' : 'Agregar foto'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={(e) =>
                        handleUploadImage(
                          e.target.files?.[0],
                          (url) => setHarvestImages((prev) => [...prev, url].slice(0, 5)),
                          setUploadingHarvestImg
                        )
                      }
                    />
                  </label>
                )}
              </div>
            </div>

            <button type="submit" className="btn btn-primary" disabled={publishing || uploadingHarvestImg}>
              <Sprout size={17} /> {publishing ? 'Publicando...' : 'Publicar cosecha'}
            </button>
          </form>

          <div className="panel-card">
            <h3>Mis publicaciones ({myHarvests.length})</h3>
            {myHarvests.length === 0 ? (
              <div className="empty-inline">Aún no publicas cosechas. Usa el formulario para subir la primera.</div>
            ) : (
              <div className="my-harvests-list">
                {myHarvests.map((h) => {
                  const unitLabel = UNIT_SHORT[h.unit_type] || h.unit_type;
                  const isEditing = editingHarvestId === h.id;
                  return (
                    <div key={h.id} className="my-harvest-row">
                      <img
                        src={h.images[0]?.image_url || '/images/mantaro-hero.jpg'}
                        alt={h.title}
                        className="row-thumb"
                      />
                      <div style={{ flex: 1 }}>
                        <div className="verified-row">
                          <strong>{h.title}</strong>
                          <span
                            className={`badge ${
                              h.status === 'ACTIVE'
                                ? 'badge-ok'
                                : h.status === 'PAUSED'
                                  ? 'badge-warn'
                                  : 'badge-danger'
                            }`}
                          >
                            {h.status === 'ACTIVE' ? 'Activa' : h.status === 'PAUSED' ? 'Pausada' : 'Agotada'}
                          </span>
                        </div>
                        <p className="muted-sm">
                          {h.category_name} • {h.district_name} • {h.inquiries_count} interesados
                        </p>

                        {isEditing ? (
                          <div className="quick-edit-row">
                            <input
                              type="number"
                              step="0.01"
                              value={editPrice}
                              onChange={(e) => setEditPrice(e.target.value)}
                              aria-label="Nuevo precio"
                            />
                            <input
                              type="number"
                              step="any"
                              value={editQty}
                              onChange={(e) => setEditQty(e.target.value)}
                              aria-label="Nuevo stock"
                            />
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => handleSaveHarvestQuickEdit(h)}
                            >
                              Guardar
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => setEditingHarvestId(null)}
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <p className="tabular" style={{ fontWeight: 600, marginTop: '0.25rem' }}>
                            {formatPen(h.price_per_unit)} / {unitLabel} — Stock: {h.available_quantity} {unitLabel}
                          </p>
                        )}
                      </div>

                      <div className="row-actions-col">
                        {!isEditing && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => {
                              setEditingHarvestId(h.id);
                              setEditPrice(String(h.price_per_unit));
                              setEditQty(String(h.available_quantity));
                            }}
                          >
                            Editar stock/precio
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => handleToggleHarvestStatus(h)}
                        >
                          {h.status === 'ACTIVE' ? (
                            <>
                              <PauseCircle size={14} /> Pausar
                            </>
                          ) : (
                            <>
                              <PlayCircle size={14} /> Activar
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm danger-text"
                          onClick={() => handleDeleteHarvest(h)}
                        >
                          <Trash2 size={14} /> Retirar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="panel-card stack-form">
          <h3>Perfil Público de Chacra y Ubicación</h3>
          <div className="form-grid-2">
            <label className="field">
              <span>Nombre completo</span>
              <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </label>
            <label className="field">
              <span>WhatsApp de ventas (+51)</span>
              <PhoneInputPE required value={whatsapp} onChange={setWhatsapp} />
            </label>
            <label className="field">
              <span>Distrito principal</span>
              <select
                value={profDistrictId}
                onChange={(e) => setProfDistrictId(Number(e.target.value))}
              >
                {districts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.province})
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Nombre de chacra / fundo / asociación</span>
              <input type="text" required value={farmName} onChange={(e) => setFarmName(e.target.value)} />
            </label>
            <label className="field">
              <span>Comunidad campesina / anexo</span>
              <input
                type="text"
                value={communityName}
                onChange={(e) => setCommunityName(e.target.value)}
              />
            </label>
            <label className="field">
              <span>RUC (opcional, 11 dígitos)</span>
              <input
                type="text"
                maxLength={11}
                value={ruc}
                onChange={(e) => setRuc(e.target.value.replace(/\D/g, ''))}
              />
            </label>
            <label className="field">
              <span>Años de experiencia</span>
              <input
                type="number"
                min={0}
                max={90}
                value={experienceYears}
                onChange={(e) => setExperienceYears(e.target.value)}
              />
            </label>
            <label className="field">
              <span>Hectáreas cultivadas</span>
              <input
                type="number"
                step="0.1"
                min={0}
                value={hectares}
                onChange={(e) => setHectares(e.target.value)}
              />
            </label>
          </div>

          <label className="field">
            <span>Referencia de ubicación (camino, paradero o anexo)</span>
            <input type="text" value={addressRef} onChange={(e) => setAddressRef(e.target.value)} />
          </label>

          <label className="field">
            <span>Historia / descripción de tu chacra</span>
            <textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} />
          </label>

          <div className="form-grid-2">
            <div className="field">
              <span>Entregas disponibles</span>
              <div className="chip-check-group">
                {Object.entries(DELIVERY_LABELS).map(([code, label]) => (
                  <button
                    key={code}
                    type="button"
                    className={`chip-toggle ${pDelivery.includes(code) ? 'active' : ''}`}
                    onClick={() => toggleChip(pDelivery, code, setPDelivery)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="field">
              <span>Medios de pago aceptados</span>
              <div className="chip-check-group">
                {Object.entries(PAYMENT_LABELS).map(([code, label]) => (
                  <button
                    key={code}
                    type="button"
                    className={`chip-toggle ${pPayment.includes(code) ? 'active' : ''}`}
                    onClick={() => toggleChip(pPayment, code, setPPayment)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <span>Foto de perfil del productor</span>
              <div className="row-gap-sm">
                {avatarUrl && <img src={avatarUrl} alt="Avatar" className="avatar-preview-sm" />}
                <label className="btn btn-ghost btn-sm file-btn-label">
                  <Upload size={15} /> Subir foto de perfil
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) =>
                      handleUploadImage(
                        e.target.files?.[0],
                        (url) => setAvatarUrl(url),
                        setSavingProfile
                      )
                    }
                  />
                </label>
              </div>
            </div>

            <div className="field">
              <span>Galería de tu chacra (máx. 5 fotos)</span>
              <div className="upload-photos-row">
                {farmPhotos.map((url, idx) => (
                  <div key={url + idx} className="uploaded-thumb-item">
                    <img src={url} alt={`Chacra ${idx + 1}`} />
                    <button
                      type="button"
                      onClick={() => setFarmPhotos(farmPhotos.filter((_, i) => i !== idx))}
                    >
                      ×
                    </button>
                  </div>
                ))}
                {farmPhotos.length < 5 && (
                  <label className="add-photo-tile">
                    <Camera size={18} />
                    <span>Foto chacra</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) =>
                        handleUploadImage(
                          e.target.files?.[0],
                          (url) => setFarmPhotos((prev) => [...prev, url].slice(0, 5)),
                          setSavingProfile
                        )
                      }
                    />
                  </label>
                )}
              </div>
            </div>
          </div>

          <div className="field">
            <div className="label-action-row">
              <span>Ubicación en mapa (toca un punto del mapa o usa tu GPS)</span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={handleLocateGps}>
                <LocateFixed size={15} /> Usar mi ubicación actual
              </button>
            </div>
            <LocationMap
              centerLat={lat}
              centerLng={lng}
              zoom={13}
              interactivePicker
              onPickLocation={(newLat, newLng) => {
                setLat(newLat);
                setLng(newLng);
              }}
              markers={[
                {
                  id: 'me',
                  lat,
                  lng,
                  title: farmName || fullName,
                  subtitle: `${lat}, ${lng}`,
                },
              ]}
              height={250}
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={savingProfile}>
            <CheckCircle2 size={17} /> {savingProfile ? 'Guardando...' : 'Guardar perfil de chacra'}
          </button>
        </form>
      )}

      {subTab === 'inquiries' && (
        <div className="panel-card">
          <h3>Compradores verificados interesados ({receivedInquiries.length})</h3>
          {receivedInquiries.length === 0 ? (
            <div className="empty-inline">
              Cuando un comprador verificado solicite negociar contigo por WhatsApp aparecerá aquí.
            </div>
          ) : (
            <div className="inquiries-list">
              {receivedInquiries.map((inq) => {
                const buyerWa = inq.buyer_whatsapp
                  ? `https://wa.me/${inq.buyer_whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(
                      `Hola ${inq.buyer_name}, te respondo de QhatuAgro sobre tu solicitud de ${inq.harvest_title}.`
                    )}`
                  : null;
                return (
                  <div key={inq.id} className="inquiry-card">
                    <div className="inquiry-top">
                      <div>
                        <strong>{inq.buyer_name}</strong>{' '}
                        <span className="muted-sm">({inq.buyer_whatsapp || 'Verificado'})</span>
                        <p className="muted-sm">
                          Producto: <strong>{inq.harvest_title}</strong> • Cantidad:{' '}
                          <strong className="tabular">
                            {inq.requested_quantity} {UNIT_SHORT[inq.harvest_unit_type] || inq.harvest_unit_type}
                          </strong>{' '}
                          • Total estimado:{' '}
                          <strong className="tabular">{formatPen(inq.estimated_total_pen)}</strong>
                        </p>
                        <p className="muted-sm">
                          Entrega: {DELIVERY_LABELS[inq.preferred_delivery] || inq.preferred_delivery} • Pago:{' '}
                          {PAYMENT_LABELS[inq.preferred_payment] || inq.preferred_payment}
                        </p>
                        {inq.message && <p className="quote-msg">“{inq.message}”</p>}
                      </div>
                      <span className="badge badge-info">
                        {INQUIRY_STATUS_LABELS[inq.status] || inq.status}
                      </span>
                    </div>

                    <div className="inquiry-actions">
                      {buyerWa && (
                        <a
                          href={buyerWa}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-whatsapp btn-sm"
                        >
                          <MessageCircle size={15} /> Responder WhatsApp
                        </a>
                      )}
                      {inq.status !== 'COMPLETED' && inq.status !== 'CANCELLED' && (
                        <>
                          {inq.status === 'CONTACTED' && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleInquiryStatus(inq, 'AGREED', false)}
                            >
                              Marcar acordado
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => handleInquiryStatus(inq, 'COMPLETED', true)}
                          >
                            Trato completado (descontar stock)
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
