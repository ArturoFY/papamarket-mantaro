import type {
  AuthTokenResponse,
  Category,
  ContactInquiry,
  District,
  FraudReason,
  FraudReport,
  HarvestItem,
  ModerationDashboard,
  MyInquiriesResponse,
  ProducerPublicDetail,
  ProducerSummary,
  ReviewItem,
  SystemOptions,
  UserMe,
  UserModerationItem,
  VerificationStatus,
} from '../types/api';
import { cacheGet, cacheSet, enqueueOfflineHarvest } from './offlineStore';
import { setLastSyncTimestamp } from './syncEngine';

const API_BASE = import.meta.env.VITE_API_BASE || '/api/v1';

export class OfflineQueuedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OfflineQueuedError';
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function isNetworkFailure(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  if (err instanceof TypeError) return true;
  return false;
}

async function parseErrorDetail(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { detail?: unknown };
    if (typeof data.detail === 'string') return data.detail;
    if (Array.isArray(data.detail) && data.detail.length > 0) {
      const first = data.detail[0] as { msg?: string; loc?: unknown[] };
      if (first?.msg) return first.msg;
    }
  } catch {
    // noop
  }
  return `Error HTTP ${res.status}`;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  } catch (err) {
    if (isNetworkFailure(err)) {
      throw new ApiError('Sin conexión a internet en este momento.', 0);
    }
    throw err;
  }

  if (!res.ok) {
    throw new ApiError(await parseErrorDetail(res), res.status);
  }
  return (await res.json()) as T;
}

async function cachedGet<T>(path: string, cacheKey: string, token?: string | null): Promise<T> {
  try {
    const data = await request<T>(path, { method: 'GET' }, token);
    await cacheSet(cacheKey, data);
    return data;
  } catch (err) {
    if (isNetworkFailure(err) || (err instanceof ApiError && err.status === 0)) {
      const cached = await cacheGet<T>(cacheKey);
      if (cached) return cached.data;
    }
    throw err;
  }
}

export const api = {
  // Referencias y salud
  getHealth: () => request<{ status: string; service: string; version: string }>('/health'),
  getDistricts: () => cachedGet<District[]>('/meta/districts', 'districts'),
  getOptions: () => cachedGet<SystemOptions>('/meta/options', 'meta_options'),
  getPublicSettings: () =>
    request<{ require_kyc_verification: boolean }>('/meta/settings'),

  // Categorías
  getCategories: (includeInactive = false, token?: string | null) =>
    cachedGet<Category[]>(
      `/categories?include_inactive=${includeInactive ? 'true' : 'false'}`,
      `categories:${includeInactive}`,
      token
    ),
  createCategory: (
    payload: { name: string; description: string; icon_name?: string },
    token: string
  ) =>
    request<Category>('/categories', { method: 'POST', body: JSON.stringify(payload) }, token),
  updateCategory: (
    id: number,
    payload: Partial<{ name: string; description: string; icon_name: string; is_official: boolean; is_active: boolean }>,
    token: string
  ) =>
    request<Category>(`/categories/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }, token),
  deleteCategory: (id: number, token: string) =>
    request<{ message: string }>(`/categories/${id}`, { method: 'DELETE' }, token),

  // Multimedia
  uploadImage: async (file: File, token: string) => {
    const fd = new FormData();
    fd.append('file', file);
    return request<{ filename: string; url: string; width: number; height: number; bytes: number }>(
      '/media/upload',
      { method: 'POST', body: fd },
      token
    );
  },

  // Autenticación e identidad
  register: (payload: Record<string, unknown>) =>
    request<AuthTokenResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (identifier: string, password: string, rememberMe = true) =>
    request<AuthTokenResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password, remember_me: rememberMe }),
    }),
  getMe: (token: string) => request<UserMe>('/auth/me', {}, token),
  updateMyProfile: (payload: Record<string, unknown>, token: string) =>
    request<UserMe>('/auth/me', { method: 'PATCH', body: JSON.stringify(payload) }, token),
  verifyIdentityBeta: (formData: FormData, token: string) =>
    request<UserMe>('/auth/verify-identity', { method: 'POST', body: formData }, token),

  // Productores
  getProducers: (
    params: { district_id?: number; search?: string; delivery_mode?: string; payment_method?: string } = {},
    token?: string | null
  ) => {
    const qs = new URLSearchParams();
    if (params.district_id) qs.set('district_id', String(params.district_id));
    if (params.search) qs.set('search', params.search);
    if (params.delivery_mode) qs.set('delivery_mode', params.delivery_mode);
    if (params.payment_method) qs.set('payment_method', params.payment_method);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return cachedGet<ProducerSummary[]>(
      `/producers${suffix}`,
      `producers:${suffix}:${token ? 'auth' : 'anon'}`,
      token
    );
  },
  getProducerDetail: (producerId: number, token?: string | null) =>
    request<ProducerPublicDetail>(`/producers/${producerId}`, {}, token),
  updateMyProducerProfile: (payload: Record<string, unknown>, token: string) =>
    request<UserMe>('/producers/me/profile', { method: 'PATCH', body: JSON.stringify(payload) }, token),

  // Cosechas
  getHarvests: (
    params: {
      category_id?: number;
      district_id?: number;
      search?: string;
      max_price?: number;
      delivery_mode?: string;
      payment_method?: string;
      sort?: string;
    } = {},
    token?: string | null
  ) => {
    const qs = new URLSearchParams();
    if (params.category_id) qs.set('category_id', String(params.category_id));
    if (params.district_id) qs.set('district_id', String(params.district_id));
    if (params.search) qs.set('search', params.search);
    if (params.max_price && params.max_price > 0) qs.set('max_price', String(params.max_price));
    if (params.delivery_mode) qs.set('delivery_mode', params.delivery_mode);
    if (params.payment_method) qs.set('payment_method', params.payment_method);
    if (params.sort) qs.set('sort', params.sort);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return cachedGet<HarvestItem[]>(
      `/harvests${suffix}`,
      `harvests:${suffix}:${token ? 'auth' : 'anon'}`,
      token
    );
  },
  getMyHarvests: (token: string) => request<HarvestItem[]>('/harvests/mine', {}, token),
  getHarvestDetail: (id: number, token?: string | null) =>
    request<HarvestItem>(`/harvests/${id}`, {}, token),
  createHarvest: async (payload: Record<string, unknown>, token: string): Promise<HarvestItem> => {
    try {
      const created = await request<HarvestItem>(
        '/harvests',
        { method: 'POST', body: JSON.stringify(payload) },
        token
      );
      setLastSyncTimestamp();
      return created;
    } catch (err) {
      if (isNetworkFailure(err) || (err instanceof ApiError && err.status === 0)) {
        const title = String(payload.title || 'Nueva cosecha');
        await enqueueOfflineHarvest(`Publicar cosecha: ${title}`, payload);
        throw new OfflineQueuedError(
          'Sin internet en chacra: la cosecha se guardó como borrador y se publicará automáticamente al volver la señal.'
        );
      }
      throw err;
    }
  },
  updateHarvest: (id: number, payload: Record<string, unknown>, token: string) =>
    request<HarvestItem>(`/harvests/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }, token),
  deleteHarvest: (id: number, token: string) =>
    request<{ message: string }>(`/harvests/${id}`, { method: 'DELETE' }, token),

  // Negociación WhatsApp y reseñas
  createInquiry: (
    payload: {
      harvest_id: number;
      requested_quantity: number;
      offered_unit_price?: number | null;
      preferred_delivery: string;
      preferred_payment: string;
      message: string;
      channel: 'WHATSAPP' | 'CALL';
    },
    token: string
  ) => request<ContactInquiry>('/inquiries', { method: 'POST', body: JSON.stringify(payload) }, token),
  getMyInquiries: (token: string) => request<MyInquiriesResponse>('/inquiries/mine', {}, token),
  updateInquiryStatus: (
    id: number,
    payload: { status: 'CONTACTED' | 'AGREED' | 'COMPLETED' | 'CANCELLED'; deduct_stock?: boolean },
    token: string
  ) => request<ContactInquiry>(`/inquiries/${id}/status`, { method: 'PATCH', body: JSON.stringify(payload) }, token),
  createReview: (payload: { inquiry_id: number; rating: number; comment: string }, token: string) =>
    request<ReviewItem>('/reviews', { method: 'POST', body: JSON.stringify(payload) }, token),

  // Anti-fraude y Moderación
  createReport: (
    payload: {
      reported_user_id: number;
      harvest_id?: number | null;
      reason: FraudReason;
      details: string;
      evidence_image_url?: string | null;
    },
    token: string
  ) => request<FraudReport>('/reports', { method: 'POST', body: JSON.stringify(payload) }, token),
  getModerationDashboard: (token: string) =>
    request<ModerationDashboard>('/moderation/dashboard', {}, token),
  getModerationReports: (statusFilter: string | null, token: string) =>
    request<FraudReport[]>(
      statusFilter ? `/moderation/reports?status=${encodeURIComponent(statusFilter)}` : '/moderation/reports',
      {},
      token
    ),
  resolveModerationReport: (
    reportId: number,
    payload: { action: 'DISMISS' | 'SUSPEND_USER' | 'BAN_USER' | 'REACTIVATE_USER'; admin_notes: string },
    token: string
  ) =>
    request<FraudReport>(
      `/moderation/reports/${reportId}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token
    ),
  getModerationUsers: (token: string, statusFilter?: string) =>
    request<UserModerationItem[]>(
      statusFilter ? `/moderation/users?verification_status=${encodeURIComponent(statusFilter)}` : '/moderation/users',
      {},
      token
    ),
  updateModerationUserStatus: (
    userId: number,
    payload: { verification_status: VerificationStatus; reason: string },
    token: string
  ) =>
    request<{ user_id: number; verification_status: VerificationStatus }>(
      `/moderation/users/${userId}/status`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token
    ),
  adminResetUserPassword: (userId: number, newPassword: string, token: string) =>
    request<{ user_id: number; message: string }>(
      `/moderation/users/${userId}/password`,
      { method: 'PATCH', body: JSON.stringify({ new_password: newPassword }) },
      token
    ),
  updateModerationSettings: (
    payload: { require_kyc_verification: boolean; apply_to_existing_users: boolean },
    token: string
  ) =>
    request<{ require_kyc_verification: boolean; affected_users: number; message: string }>(
      '/moderation/settings',
      { method: 'PATCH', body: JSON.stringify(payload) },
      token
    ),
  fetchPrivateKycBlobUrl: async (filename: string, token: string): Promise<string> => {
    const res = await fetch(`${API_BASE}/moderation/kyc-file/${encodeURIComponent(filename)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new ApiError('No se pudo cargar el archivo KYC privado.', res.status);
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },
};
