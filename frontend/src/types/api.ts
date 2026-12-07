export type UserRole = 'PRODUCER' | 'CONSUMER' | 'ADMIN';
export type VerificationStatus = 'PENDING' | 'VERIFIED_BETA' | 'SUSPENDED' | 'BANNED';

export interface District {
  id: number;
  name: string;
  province: string;
  department: string;
  latitude: number;
  longitude: number;
}

export interface OptionItem {
  code: string;
  label: string;
}

export interface SystemOptions {
  units: OptionItem[];
  delivery_modes: OptionItem[];
  payment_methods: OptionItem[];
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  icon_name: string;
  is_official: boolean;
  is_active: boolean;
  created_by_user_id: number | null;
  created_by_name: string | null;
  active_harvests_count: number;
  created_at: string;
}

export interface ProducerProfile {
  id: number;
  farm_name: string;
  community_name: string;
  ruc: string | null;
  bio: string;
  experience_years: number;
  hectares: number | null;
  address_reference: string;
  latitude: number | null;
  longitude: number | null;
  delivery_modes: string[];
  payment_methods: string[];
  farm_photos: string[];
  rating_avg: number;
  rating_count: number;
  completed_deals_count: number;
}

export interface UserMe {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  dni_masked: string;
  whatsapp_phone: string;
  district_id: number | null;
  district_name: string | null;
  avatar_url: string | null;
  verification_status: VerificationStatus;
  verified_at: string | null;
  suspension_reason: string | null;
  created_at: string;
  producer_profile: ProducerProfile | null;
  open_reports_count: number;
}

export interface AuthTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: UserMe;
}

export interface HarvestImage {
  id: number;
  image_url: string;
  sort_order: number;
}

export interface ProducerMini {
  id: number;
  full_name: string;
  avatar_url: string | null;
  farm_name: string;
  community_name: string;
  district_name: string | null;
  verification_status: VerificationStatus;
  rating_avg: number;
  rating_count: number;
  completed_deals_count: number;
}

export interface HarvestItem {
  id: number;
  producer_id: number;
  category_id: number;
  category_name: string;
  district_id: number;
  district_name: string;
  title: string;
  variety: string;
  description: string;
  unit_type: string;
  unit_weight_kg: number | null;
  price_per_unit: number;
  available_quantity: number;
  min_order_quantity: number;
  harvest_date: string;
  quality_grade: string;
  delivery_modes: string[];
  payment_methods: string[];
  features: string[];
  is_negotiable: boolean;
  status: 'ACTIVE' | 'PAUSED' | 'SOLD_OUT' | 'REMOVED';
  views_count: number;
  inquiries_count: number;
  images: HarvestImage[];
  producer: ProducerMini;
  contact_locked: boolean;
  whatsapp_phone: string | null;
  created_at: string;
  updated_at: string;
}

export interface ReviewItem {
  id: number;
  inquiry_id: number;
  producer_id: number;
  buyer_id: number;
  buyer_name: string;
  rating: number;
  comment: string;
  created_at: string;
}

export interface ProducerSummary {
  id: number;
  full_name: string;
  avatar_url: string | null;
  verification_status: VerificationStatus;
  district_id: number | null;
  district_name: string | null;
  farm_name: string;
  community_name: string;
  ruc: string | null;
  bio: string;
  experience_years: number;
  hectares: number | null;
  latitude: number | null;
  longitude: number | null;
  delivery_modes: string[];
  payment_methods: string[];
  farm_photos: string[];
  rating_avg: number;
  rating_count: number;
  completed_deals_count: number;
  active_harvests_count: number;
  contact_locked: boolean;
  whatsapp_phone: string | null;
}

export interface ProducerPublicDetail extends ProducerSummary {
  address_reference: string;
  verified_at: string | null;
  harvests: HarvestItem[];
  reviews: ReviewItem[];
}

export interface ContactInquiry {
  id: number;
  harvest_id: number;
  harvest_title: string;
  harvest_unit_type: string;
  harvest_price_per_unit: number;
  buyer_id: number;
  buyer_name: string;
  buyer_whatsapp: string | null;
  producer_id: number;
  producer_name: string;
  producer_farm_name: string;
  producer_whatsapp: string;
  requested_quantity: number;
  offered_unit_price: number | null;
  estimated_total_pen: number;
  preferred_delivery: string;
  preferred_payment: string;
  message: string;
  channel: 'WHATSAPP' | 'CALL';
  status: 'CONTACTED' | 'AGREED' | 'COMPLETED' | 'CANCELLED';
  whatsapp_url: string;
  tel_url: string;
  has_review: boolean;
  review: ReviewItem | null;
  created_at: string;
  updated_at: string;
}

export interface MyInquiriesResponse {
  sent: ContactInquiry[];
  received: ContactInquiry[];
}

export type FraudReason =
  | 'ESTAFADOR_PAGO'
  | 'PRODUCTO_FALSO'
  | 'SUPLANTACION_IDENTIDAD'
  | 'NO_ENTREGO_PEDIDO'
  | 'PRECIO_ENGANOSO'
  | 'OTRO';

export interface FraudReport {
  id: number;
  reporter_id: number;
  reporter_name: string;
  reported_user_id: number;
  reported_user_name: string;
  reported_user_role: string;
  reported_user_dni: string;
  reported_user_whatsapp: string;
  reported_user_status: VerificationStatus;
  harvest_id: number | null;
  harvest_title: string | null;
  reason: FraudReason;
  details: string;
  evidence_image_url: string | null;
  status: 'OPEN' | 'REVIEWED_DISMISSED' | 'ACTION_SUSPENDED' | 'ACTION_BANNED';
  admin_notes: string;
  resolved_by_admin_name: string | null;
  dni_photo_filename: string | null;
  selfie_photo_filename: string | null;
  face_score: number | null;
  capture_mode: string | null;
  created_at: string;
  resolved_at: string | null;
}

export interface UserModerationItem {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  dni: string;
  whatsapp_phone: string;
  district_name: string | null;
  verification_status: VerificationStatus;
  suspension_reason: string | null;
  open_reports_count: number;
  dni_photo_filename: string | null;
  selfie_photo_filename: string | null;
  face_score: number | null;
  capture_mode: string | null;
  created_at: string;
}

export interface ModerationDashboard {
  total_users: number;
  verified_producers: number;
  verified_consumers: number;
  suspended_users: number;
  banned_users: number;
  active_harvests: number;
  total_inquiries: number;
  open_reports: number;
  custom_categories_count: number;
}
