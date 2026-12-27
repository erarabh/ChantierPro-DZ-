import { getSupabaseClient, isSupabaseConfigured, SUPABASE_PORTFOLIO_BUCKET } from '../lib/supabase';
import type {
  AccountRole,
  AccountUser,
  AppState,
  ArtisanProfile,
  CatalogCategory,
  CatalogItem,
  CcpPaymentRequest,
  CcpPaymentStatus,
  Client,
  DirectoryArtisan,
  Language,
  LeadRequest,
  Payment,
  PlanDurationDays,
  PortfolioItem,
  PortfolioStage,
  PublicPortfolioData,
  PublicPortfolioItem,
  Quote,
  Site,
  SubscriptionStatus,
  UserRole,
  WhatsAppLang,
} from '../types';
import { formatTodayISO, getProfilePhoto } from '../utils/format';
import {
  dataUrlToBlob,
  InvalidImageFileError,
  STORAGE_MAX_IMAGE_BYTES,
} from '../utils/imageCompression';
import {
  addDaysToIsoDate,
  isSubscriptionActivePro,
  normalizeAccountRole,
  normalizeDbUserRole,
  normalizePhoneDigits,
  SUPER_ADMIN_CONTACT,
} from './saas';

const VALID_CATEGORIES = new Set<CatalogCategory>([
  'plumbing',
  'electricity',
  'painting',
  'tiling',
  'masonry',
]);
const VALID_STAGES = new Set<PortfolioStage>(['finished', 'before', 'after']);

function parsePlanDays(raw: unknown): PlanDurationDays | undefined {
  if (raw === 'unlimited' || raw === 'lifetime') return 'unlimited';
  if (raw === '30d' || raw === '1m') return 30;
  if (raw === '90d' || raw === '3m') return 90;
  if (raw === '365d' || raw === '1y') return 365;
  const num = Number(raw);
  if (num === 30 || num === 90 || num === 365) return num;
  return undefined;
}

function serializePlanDays(days?: PlanDurationDays): string | null {
  if (!days) return null;
  return String(days);
}

function inferCategoryFromSpecialty(specialty: string): CatalogCategory {
  const s = (specialty || '').toLowerCase();
  if (s.includes('électr') || s.includes('electr')) return 'electricity';
  if (s.includes('peint')) return 'painting';
  if (s.includes('carrel') || s.includes('faïen') || s.includes('marbr')) return 'tiling';
  if (s.includes('maçon') || s.includes('macon')) return 'masonry';
  return 'plumbing';
}

function isSafeDisplayUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/')) {
    return trimmed;
  }
  if (
    trimmed.startsWith('data:image/webp') ||
    trimmed.startsWith('data:image/jpeg') ||
    trimmed.startsWith('data:image/png')
  ) {
    return trimmed;
  }
  return undefined;
}

// ============================================================
// Salted SHA-256 password hashing (Web Crypto API)
// ============================================================
function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function hashPassword(password: string): Promise<string> {
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const salt = bytesToHex(saltBytes);
  const data = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return `sha256$${salt}$${bytesToHex(new Uint8Array(digest))}`;
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

async function verifyPasswordHash(password: string, stored: string): Promise<boolean> {
  if (!stored || !password) return false;
  const trimmedStored = stored.trim();
  if (trimmedStored.startsWith('sha256$')) {
    const parts = trimmedStored.split('$');
    if (parts.length !== 3) return false;
    const [, salt, expectedHex] = parts;
    const actualHex = await sha256Hex(`${salt}:${password}`);
    return timingSafeEqualStr(actualHex, expectedHex.toLowerCase());
  }
  // Support raw SHA-256 hex (e.g. PostgreSQL pgcrypto encode(digest(pwd, 'sha256'), 'hex') or bytea '\x...')
  const normalizedHex = trimmedStored.replace(/^\\x/i, '').toLowerCase();
  if (/^[0-9a-f]{64}$/.test(normalizedHex)) {
    const actualHex = await sha256Hex(password);
    return timingSafeEqualStr(actualHex, normalizedHex);
  }
  return false;
}

// ============================================================
// Row mappers (explicit safe column projections, never exposing password_hash)
// ============================================================
// Exact existing columns of public.app_users:
// id, username, phone, password_hash, role, subscription_status, plan_code,
// full_name, specialty, wilaya, avatar_url, bio, expires_at, activated_at, activated_by
interface AppUserRow {
  id: string;
  username: string;
  phone: string;
  password_hash?: string;
  role: string;
  subscription_status: SubscriptionStatus;
  plan_code?: string | null;
  full_name?: string | null;
  specialty?: string | null;
  wilaya?: string | null;
  avatar_url?: string | null;
  bio?: string | null;
  expires_at?: string | null;
  activated_at?: string | null;
  activated_by?: string | null;
}

const PUBLIC_USER_COLUMNS =
  'id, username, phone, role, subscription_status, plan_code, full_name, specialty, wilaya, avatar_url, bio, expires_at, activated_at, activated_by';

function mapAppUserRow(row: AppUserRow): AccountUser {
  const displayName = (row.full_name || '').trim() || row.username;
  const specialty = row.specialty?.trim() || undefined;
  const wilaya = row.wilaya?.trim() || undefined;
  return {
    id: row.id,
    username: row.username,
    role: normalizeAccountRole(row.role),
    name: displayName,
    full_name: displayName,
    specialty,
    city: wilaya,
    bio: row.bio?.trim() || undefined,
    specialtyOrCity: [specialty, wilaya].filter(Boolean).join(' · '),
    phone: row.phone,
    photo: isSafeDisplayUrl(row.avatar_url),
    status:
      (row.subscription_status as string) === 'active'
        ? 'active_pro'
        : row.subscription_status || 'free_test',
    planDays: parsePlanDays(row.plan_code),
    activatedAt: row.activated_at || undefined,
    activatedBy: row.activated_by || undefined,
    expiresAt: row.expires_at || undefined,
    createdAt: (row.activated_at || formatTodayISO()).slice(0, 10),
  };
}

// Exact existing columns of public.portfolio_items:
// id, artisan_id, title, category, wilaya, description, image_url,
// storage_path, before_after, sort_order, is_published, created_at
interface PortfolioItemRow {
  id: string;
  artisan_id: string;
  title: string;
  category: string;
  wilaya?: string | null;
  description: string | null;
  image_url: string;
  storage_path?: string | null;
  before_after?: boolean | string | null;
  sort_order?: number | null;
  is_published?: boolean | null;
  created_at?: string | null;
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    (value || '').trim()
  );
}

function mapPortfolioItemRow(row: PortfolioItemRow): PortfolioItem {
  let stage: PortfolioStage = 'finished';
  if (typeof row.before_after === 'boolean') {
    stage = row.before_after ? 'after' : 'finished';
  } else if (typeof row.before_after === 'string' && VALID_STAGES.has(row.before_after as PortfolioStage)) {
    stage = row.before_after as PortfolioStage;
  }
  return {
    id: row.id,
    title: row.title,
    category: VALID_CATEGORIES.has(row.category as CatalogCategory)
      ? (row.category as CatalogCategory)
      : 'plumbing',
    wilaya: row.wilaya?.trim() || undefined,
    description: row.description || '',
    stage,
    imageUrl: isSafeDisplayUrl(row.image_url) || '',
    storagePath: row.storage_path || undefined,
    sortOrder: typeof row.sort_order === 'number' ? row.sort_order : 0,
    isPublished: row.is_published !== false,
    createdAt: (row.created_at || formatTodayISO()).slice(0, 10),
    isDemo: false,
  };
}

interface CcpPaymentRow {
  id: string;
  user_id: string;
  username: string;
  user_name?: string | null;
  user_phone: string;
  user_email?: string | null;
  plan_days: string;
  amount_dzd: number;
  ccp_reference?: string | null;
  status: CcpPaymentStatus;
  admin_note?: string | null;
  created_at?: string | null;
  submitted_at?: string | null;
  reviewed_at?: string | null;
}

function mapCcpPaymentRow(row: CcpPaymentRow): CcpPaymentRequest {
  return {
    id: row.id,
    userId: row.user_id,
    username: row.username,
    userName: row.user_name || undefined,
    userPhone: row.user_phone,
    userEmail: row.user_email || undefined,
    planDays: parsePlanDays(row.plan_days) || 30,
    amountDzd: Number(row.amount_dzd) || 0,
    ccpReference: row.ccp_reference || undefined,
    status: row.status || 'pending',
    adminNote: row.admin_note || undefined,
    submittedAt: (row.submitted_at || row.created_at || formatTodayISO()).slice(0, 10),
    reviewedAt: row.reviewed_at ? row.reviewed_at.slice(0, 10) : undefined,
  };
}

interface LeadRequestRow {
  id: string;
  artisan_id?: string | null;
  artisan_name?: string | null;
  client_user_id?: string | null;
  client_name: string;
  client_phone: string;
  specialty: string;
  city: string;
  description: string;
  status: 'new' | 'contacted' | 'closed';
  created_at?: string | null;
}

function mapLeadRequestRow(row: LeadRequestRow): LeadRequest {
  return {
    id: row.id,
    artisanId: row.artisan_id || undefined,
    artisanName: row.artisan_name || undefined,
    clientUserId: row.client_user_id || undefined,
    clientName: row.client_name,
    clientPhone: row.client_phone,
    specialty: row.specialty,
    city: row.city,
    description: row.description,
    status: row.status || 'new',
    createdAt: (row.created_at || formatTodayISO()).slice(0, 10),
  };
}

// ============================================================
// Auth against public.app_users
// ============================================================
export class AuthServiceError extends Error {
  code: 'not_configured' | 'invalid_credentials' | 'duplicate' | 'network' | 'setup_needed';
  constructor(
    code: 'not_configured' | 'invalid_credentials' | 'duplicate' | 'network' | 'setup_needed',
    message: string
  ) {
    super(message);
    this.name = 'AuthServiceError';
    this.code = code;
  }
}

export async function hasExistingSuperAdmin(): Promise<boolean> {
  if (!isSupabaseConfigured) return true;
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('app_users')
    .select('id, username, phone, role')
    .eq('role', 'super_admin')
    .limit(1);
  if (error) {
    // Fail safe: never show the initial setup screen if the check fails
    throw new AuthServiceError('network', error.message || 'Erreur de vérification Super Admin.');
  }
  return Array.isArray(data) && data.length > 0;
}

export async function loginWithSupabase(
  username: string,
  phone: string,
  password: string
): Promise<AccountUser> {
  if (!isSupabaseConfigured) {
    throw new AuthServiceError(
      'not_configured',
      'Supabase non configuré (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).'
    );
  }
  const client = getSupabaseClient();
  const cleanUser = username.trim();
  const phoneDigits = normalizePhoneDigits(phone);

  if (!cleanUser || !phoneDigits || !password) {
    throw new AuthServiceError('invalid_credentials', 'Champs requis manquants.');
  }

  const { data, error } = await client
    .from('app_users')
    .select(`${PUBLIC_USER_COLUMNS}, password_hash`)
    .ilike('username', cleanUser)
    .limit(5);

  if (error) {
    throw new AuthServiceError('network', error.message || 'Erreur de connexion Supabase.');
  }

  const rows = (data || []) as AppUserRow[];
  const matched = rows.find((r) => normalizePhoneDigits(r.phone) === phoneDigits);

  if (!matched) {
    // Allow one-time Super Admin bootstrap only when NO super_admin row exists in app_users
    const matchesAdminIdentity =
      cleanUser.toLowerCase() === SUPER_ADMIN_CONTACT.username.toLowerCase() &&
      phoneDigits === SUPER_ADMIN_CONTACT.phone;
    if (matchesAdminIdentity) {
      try {
        const exists = await hasExistingSuperAdmin();
        if (!exists) {
          throw new AuthServiceError(
            'setup_needed',
            'Aucun compte Super Admin trouvé. Créez le mot de passe initial ci-dessous.'
          );
        }
      } catch (err) {
        if (err instanceof AuthServiceError && err.code === 'setup_needed') {
          throw err;
        }
      }
    }
    throw new AuthServiceError('invalid_credentials', 'Identifiants invalides.');
  }

  const ok = await verifyPasswordHash(password, matched.password_hash || '');
  if (!ok) {
    throw new AuthServiceError('invalid_credentials', 'Identifiants invalides.');
  }

  return mapAppUserRow(matched);
}

export async function claimInitialSuperAdmin(password: string): Promise<AccountUser> {
  const client = getSupabaseClient();
  if (!password || password.length < 6) {
    throw new AuthServiceError(
      'invalid_credentials',
      'Choisissez un mot de passe d’au moins 6 caractères.'
    );
  }
  const exists = await hasExistingSuperAdmin();
  if (exists) {
    throw new AuthServiceError(
      'duplicate',
      'Le compte Super Admin est déjà initialisé.'
    );
  }

  const passwordHash = await hashPassword(password);
  const today = formatTodayISO();
  const { data, error } = await client
    .from('app_users')
    .insert({
      username: SUPER_ADMIN_CONTACT.username,
      phone: SUPER_ADMIN_CONTACT.phone,
      password_hash: passwordHash,
      role: 'super_admin',
      subscription_status: 'active_pro',
      plan_code: 'unlimited',
      full_name: 'Rabeh (Super Admin)',
      specialty: null,
      wilaya: null,
      avatar_url: null,
      bio: null,
      expires_at: null,
      activated_at: today,
      activated_by: 'system',
    })
    .select(PUBLIC_USER_COLUMNS)
    .single();

  if (error || !data) {
    throw new AuthServiceError('network', error?.message || 'Erreur lors de la création.');
  }
  return mapAppUserRow(data as AppUserRow);
}

export async function registerWithSupabase(params: {
  username: string;
  phone: string;
  password: string;
  role: UserRole | 'client';
  fullName?: string;
  specialty?: string;
  city?: string;
  bio?: string;
}): Promise<AccountUser> {
  if (!isSupabaseConfigured) {
    throw new AuthServiceError(
      'not_configured',
      'Supabase non configuré (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).'
    );
  }
  const client = getSupabaseClient();
  const cleanUser = params.username.trim();
  const cleanPhone = params.phone.trim();
  const phoneDigits = normalizePhoneDigits(cleanPhone);

  if (!cleanUser || !phoneDigits || !params.password) {
    throw new AuthServiceError('invalid_credentials', 'Champs requis manquants.');
  }
  if (
    cleanUser.toLowerCase() === SUPER_ADMIN_CONTACT.username.toLowerCase() ||
    phoneDigits === SUPER_ADMIN_CONTACT.phone
  ) {
    throw new AuthServiceError('duplicate', 'Identifiant ou téléphone réservé.');
  }

  const safeUserFilter = cleanUser.replace(/[%,()]/g, '');
  const safePhoneFilter = cleanPhone.replace(/[%,()]/g, '');
  const { data: existing, error: lookupErr } = await client
    .from('app_users')
    .select('id, phone')
    .or(`username.ilike.${safeUserFilter},phone.eq.${safePhoneFilter},phone.eq.${phoneDigits}`)
    .limit(5);

  if (lookupErr) {
    throw new AuthServiceError('network', lookupErr.message);
  }
  if (existing && existing.length > 0) {
    throw new AuthServiceError('duplicate', 'Cet identifiant ou téléphone existe déjà.');
  }

  const passwordHash = await hashPassword(params.password);
  const cleanFullName = params.fullName?.trim() || cleanUser;
  const primaryDbRole = normalizeDbUserRole(params.role);
  const cleanSpecialty = primaryDbRole === 'artisan' ? params.specialty?.trim() || null : null;
  const cleanWilaya = params.city?.trim() || null;

  const insertPayload = {
    username: cleanUser,
    phone: cleanPhone,
    password_hash: passwordHash,
    role: primaryDbRole,
    subscription_status: 'free_test',
    plan_code: null,
    full_name: cleanFullName,
    specialty: cleanSpecialty,
    wilaya: cleanWilaya,
    avatar_url: null,
    bio: params.bio?.trim() || null,
    expires_at: null,
    activated_at: null,
    activated_by: null,
  };

  let { data, error } = await client
    .from('app_users')
    .insert(insertPayload)
    .select(PUBLIC_USER_COLUMNS)
    .single();

  // Compatibility fallback if the DB check constraint allows 'particulier' instead of 'client'
  if (
    error &&
    primaryDbRole === 'client' &&
    (error.code === '23514' || /app_users_role_check/i.test(error.message || ''))
  ) {
    const retry = await client
      .from('app_users')
      .insert({ ...insertPayload, role: 'particulier' })
      .select(PUBLIC_USER_COLUMNS)
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error || !data) {
    if (error?.code === '23505') {
      throw new AuthServiceError('duplicate', 'Cet identifiant ou téléphone existe déjà.');
    }
    throw new AuthServiceError('network', error?.message || 'Inscription impossible.');
  }

  const createdUser = mapAppUserRow(data as AppUserRow);

  if (params.role === 'artisan') {
    try {
      await saveArtisanWorkspace(createdUser.id, {
        profile: {
          businessName: cleanFullName,
          specialty: cleanSpecialty || '',
          phone: cleanPhone,
          address: cleanWilaya || '',
          showAvatarOnPdf: true,
          defaultDepositPercent: 40,
        },
        clients: [],
        quotes: [],
        sites: [],
        payments: [],
        catalog: [],
        userQuotesCreated: 0,
        isBlankMode: false,
        language: 'fr',
        whatsappLang: 'fr',
      });
    } catch {
      // Non-fatal: workspace will be initialized on first artisan mutation
    }
  }

  return createdUser;
}

// ============================================================
// Super Admin: app_users & ccp_payments
// ============================================================
export async function fetchAppUserById(userId: string): Promise<AccountUser | null> {
  if (!isSupabaseConfigured || !userId) return null;
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('app_users')
    .select(PUBLIC_USER_COLUMNS)
    .eq('id', userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapAppUserRow(data as AppUserRow) : null;
}

export async function fetchAllAppUsers(): Promise<AccountUser[]> {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('app_users')
    .select(PUBLIC_USER_COLUMNS)
    .order('username', { ascending: true });
  if (error) throw new Error(error.message);
  return (data || []).map((row) => mapAppUserRow(row as AppUserRow));
}

export async function fetchAllCcpPayments(): Promise<CcpPaymentRequest[]> {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('ccp_payments')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data || []).map((row) => mapCcpPaymentRow(row as CcpPaymentRow));
}

export async function submitCcpPaymentProof(params: {
  user: AccountUser;
  planDays: PlanDurationDays;
  amountDzd: number;
  email?: string;
  ccpReference?: string;
}): Promise<{ payment: CcpPaymentRequest; user: AccountUser }> {
  const client = getSupabaseClient();
  const paymentId = `CCP-${Date.now().toString(36).toUpperCase()}`;

  const { data: payData, error: payErr } = await client
    .from('ccp_payments')
    .insert({
      id: paymentId,
      user_id: params.user.id,
      username: params.user.username,
      user_name: params.user.full_name || params.user.username,
      user_phone: params.user.phone,
      user_email: params.email || params.user.email || null,
      plan_days: serializePlanDays(params.planDays) || '30',
      amount_dzd: Math.round(params.amountDzd),
      ccp_reference: params.ccpReference || null,
      status: 'pending',
    })
    .select('*')
    .single();

  if (payErr || !payData) {
    throw new Error(payErr?.message || 'Impossible d’enregistrer la demande CCP.');
  }

  const { data: userData, error: userErr } = await client
    .from('app_users')
    .update({
      subscription_status: 'pending_verification',
      plan_code: serializePlanDays(params.planDays),
    })
    .eq('id', params.user.id)
    .select(PUBLIC_USER_COLUMNS)
    .single();

  if (userErr || !userData) {
    throw new Error(userErr?.message || 'Impossible de mettre à jour le statut utilisateur.');
  }

  const mappedUser = mapAppUserRow(userData as AppUserRow);
  return {
    payment: mapCcpPaymentRow(payData as CcpPaymentRow),
    user: {
      ...mappedUser,
      email: params.email || params.user.email,
      ccpReference: params.ccpReference || params.user.ccpReference,
      proofSubmittedAt: formatTodayISO(),
    },
  };
}

export async function updateAppUserSubscription(params: {
  userId: string;
  status: SubscriptionStatus;
  planDays?: PlanDurationDays;
  activatedBy?: string;
  ccpReference?: string;
}): Promise<AccountUser> {
  const client = getSupabaseClient();
  const today = formatTodayISO();

  const patch: Record<string, string | null> = {
    subscription_status: params.status,
  };

  if (params.status === 'active_pro') {
    const days = params.planDays || 30;
    patch.plan_code = serializePlanDays(days);
    patch.activated_at = today;
    patch.activated_by = params.activatedBy || SUPER_ADMIN_CONTACT.username;
    patch.expires_at = days === 'unlimited' ? null : addDaysToIsoDate(today, days);
  } else if (params.status === 'free_test') {
    patch.plan_code = null;
    patch.activated_at = null;
    patch.activated_by = null;
    patch.expires_at = null;
  }

  const { data, error } = await client
    .from('app_users')
    .update(patch)
    .eq('id', params.userId)
    .select(PUBLIC_USER_COLUMNS)
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Mise à jour du compte impossible.');
  }
  const mappedUser = mapAppUserRow(data as AppUserRow);
  return params.ccpReference !== undefined
    ? { ...mappedUser, ccpReference: params.ccpReference || undefined }
    : mappedUser;
}

export async function reviewCcpPayment(params: {
  payment: CcpPaymentRequest;
  decision: 'approved' | 'rejected';
  days?: PlanDurationDays;
  adminNote?: string;
  activatedBy?: string;
}): Promise<{ payment: CcpPaymentRequest; user: AccountUser }> {
  const client = getSupabaseClient();
  const chosenDays = params.days || params.payment.planDays || 30;

  const { data: payData, error: payErr } = await client
    .from('ccp_payments')
    .update({
      status: params.decision,
      plan_days: serializePlanDays(chosenDays) || '30',
      admin_note: params.adminNote || null,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', params.payment.id)
    .select('*')
    .single();

  if (payErr || !payData) {
    throw new Error(payErr?.message || 'Mise à jour de la demande CCP impossible.');
  }

  const updatedUser = await updateAppUserSubscription({
    userId: params.payment.userId,
    status: params.decision === 'approved' ? 'active_pro' : 'free_test',
    planDays: chosenDays,
    activatedBy: params.activatedBy,
    ccpReference: params.adminNote || params.payment.ccpReference,
  });

  return {
    payment: mapCcpPaymentRow(payData as CcpPaymentRow),
    user: updatedUser,
  };
}

export async function updateAppUserProfile(
  userId: string,
  profile: ArtisanProfile,
  bio?: string
): Promise<AccountUser> {
  const client = getSupabaseClient();
  const photo = getProfilePhoto(profile);
  const patch: Record<string, string | null> = {
    specialty: profile.specialty.trim() || null,
    wilaya: profile.address.trim() || null,
  };
  if (profile.businessName.trim()) {
    patch.full_name = profile.businessName.trim();
  }
  if (profile.phone.trim()) {
    patch.phone = profile.phone.trim();
  }
  if (!photo) {
    patch.avatar_url = null;
  } else if (!photo.startsWith('data:')) {
    patch.avatar_url = photo;
  }
  if (bio !== undefined) {
    patch.bio = bio.trim() || null;
  }

  const { data, error } = await client
    .from('app_users')
    .update(patch)
    .eq('id', userId)
    .select(PUBLIC_USER_COLUMNS)
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Synchronisation du profil impossible.');
  }
  return mapAppUserRow(data as AppUserRow);
}

// ============================================================
// Supabase Storage bucket "portfolios" (<= 512 Ko WebP/JPEG)
// ============================================================
export async function uploadImageToPortfoliosBucket(
  userId: string,
  folder: 'avatar' | 'items' | 'sites',
  dataUrl: string
): Promise<{ publicUrl: string; storagePath: string }> {
  const client = getSupabaseClient();
  const blob = dataUrlToBlob(dataUrl);

  if (blob.size > STORAGE_MAX_IMAGE_BYTES) {
    throw new InvalidImageFileError(
      'Image trop volumineuse (> 512 Ko). Réessayez avec une photo plus légère.'
    );
  }

  const ext = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg';
  const safeUser = userId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const storagePath = `${safeUser}/${folder}/${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}.${ext}`;

  const { error: uploadErr } = await client.storage
    .from(SUPABASE_PORTFOLIO_BUCKET)
    .upload(storagePath, blob, {
      contentType: blob.type,
      cacheControl: '31536000',
      upsert: true,
    });

  if (uploadErr) {
    throw new Error(uploadErr.message || 'Échec de l’envoi vers Supabase Storage.');
  }

  const { data } = client.storage
    .from(SUPABASE_PORTFOLIO_BUCKET)
    .getPublicUrl(storagePath);

  return {
    publicUrl: data.publicUrl,
    storagePath,
  };
}

export async function removeStorageObject(storagePath?: string): Promise<void> {
  if (!storagePath || !isSupabaseConfigured) return;
  try {
    const client = getSupabaseClient();
    await client.storage.from(SUPABASE_PORTFOLIO_BUCKET).remove([storagePath]);
  } catch {
    // Best-effort cleanup
  }
}

// ============================================================
// portfolio_items CRUD
// ============================================================
export async function fetchPortfolioItems(artisanId: string): Promise<PortfolioItem[]> {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('portfolio_items')
    .select('*')
    .eq('artisan_id', artisanId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data || []).map((row) => mapPortfolioItemRow(row as PortfolioItemRow));
}

export async function upsertPortfolioItemInDb(
  artisanId: string,
  item: PortfolioItem,
  mode: 'insert' | 'update' = 'update'
): Promise<PortfolioItem> {
  if (!item.imageUrl || item.imageUrl.startsWith('data:')) {
    throw new Error(
      'La photo doit d’abord être envoyée vers le bucket Storage "portfolios" avant l’enregistrement.'
    );
  }
  const client = getSupabaseClient();
  const payload = {
    artisan_id: artisanId,
    title: item.title.trim(),
    category: item.category,
    wilaya: item.wilaya?.trim() || null,
    description: item.description.trim(),
    image_url: item.imageUrl,
    storage_path: item.storagePath || null,
    before_after: item.stage === 'before' || item.stage === 'after',
    sort_order: typeof item.sortOrder === 'number' ? item.sortOrder : 0,
    is_published: item.isPublished !== false,
  };

  let query;
  if (mode === 'insert') {
    query = client
      .from('portfolio_items')
      .insert(payload)
      .select('*')
      .single();
  } else if (isUuid(item.id)) {
    query = client
      .from('portfolio_items')
      .update(payload)
      .eq('id', item.id)
      .select('*')
      .single();
  } else if (item.storagePath) {
    query = client
      .from('portfolio_items')
      .update(payload)
      .eq('storage_path', item.storagePath)
      .select('*')
      .single();
  } else if (item.imageUrl && !item.imageUrl.startsWith('data:')) {
    query = client
      .from('portfolio_items')
      .update(payload)
      .eq('image_url', item.imageUrl)
      .select('*')
      .single();
  } else {
    query = client
      .from('portfolio_items')
      .insert(payload)
      .select('*')
      .single();
  }

  const { data, error } = await query;
  if (error || !data) {
    throw new Error(error?.message || 'Impossible de sauvegarder la réalisation.');
  }
  return mapPortfolioItemRow(data as PortfolioItemRow);
}

export async function deletePortfolioItemInDb(
  itemId: string,
  storagePath?: string,
  imageUrl?: string
): Promise<void> {
  const client = getSupabaseClient();
  let error: { message: string } | null = null;

  if (isUuid(itemId)) {
    const res = await client.from('portfolio_items').delete().eq('id', itemId);
    error = res.error;
  } else if (storagePath) {
    const res = await client
      .from('portfolio_items')
      .delete()
      .eq('storage_path', storagePath);
    error = res.error;
  } else if (imageUrl && !imageUrl.startsWith('data:')) {
    const res = await client
      .from('portfolio_items')
      .delete()
      .eq('image_url', imageUrl);
    error = res.error;
  }

  if (error) throw new Error(error.message);
  await removeStorageObject(storagePath);
}

// ============================================================
// artisan_workspaces sync
// ============================================================
export interface PersistedWorkspaceData {
  profile?: ArtisanProfile;
  clients?: Client[];
  quotes?: Quote[];
  sites?: Site[];
  payments?: Payment[];
  catalog?: CatalogItem[];
  userQuotesCreated?: number;
  isBlankMode?: boolean;
  language?: Language;
  whatsappLang?: WhatsAppLang;
  projects?: Site[];
  expenses?: unknown[];
  reminders?: unknown[];
  updatedAt?: string;
}

function buildEmptyReconstructedWorkspace(
  updatedAt?: string | null
): PersistedWorkspaceData {
  return {
    clients: [],
    quotes: [],
    sites: [],
    projects: [],
    expenses: [],
    reminders: [],
    payments: [],
    updatedAt: updatedAt || undefined,
  };
}

function reconstructWorkspaceFromColumns(
  row: Record<string, unknown>
): PersistedWorkspaceData {
  const clients = Array.isArray(row.clients) ? (row.clients as Client[]) : [];
  const quotes = Array.isArray(row.quotes) ? (row.quotes as Quote[]) : [];
  const projects = Array.isArray(row.projects) ? (row.projects as Site[]) : [];
  const expenses = Array.isArray(row.expenses) ? row.expenses : [];
  const reminders = Array.isArray(row.reminders) ? row.reminders : [];
  const updatedAt =
    typeof row.updated_at === 'string' ? row.updated_at : undefined;

  return {
    clients,
    quotes,
    sites: projects,
    projects,
    expenses,
    reminders,
    payments: [],
    updatedAt,
  };
}

export async function fetchArtisanWorkspace(
  artisanId: string
): Promise<PersistedWorkspaceData | null> {
  const client = getSupabaseClient();
  try {
    const { data, error } = await client
      .from('artisan_workspaces')
      .select('*')
      .eq('artisan_id', artisanId)
      .maybeSingle();

    if (error) {
      console.error('[artisan_workspaces fetch fallback]', error.message);
      return buildEmptyReconstructedWorkspace();
    }
    if (!data || typeof data !== 'object') {
      return buildEmptyReconstructedWorkspace();
    }

    const row = data as Record<string, unknown>;
    if (
      row.workspace_data &&
      typeof row.workspace_data === 'object' &&
      !Array.isArray(row.workspace_data)
    ) {
      const ws = row.workspace_data as PersistedWorkspaceData;
      return {
        ...ws,
        clients: Array.isArray(ws.clients)
          ? ws.clients
          : Array.isArray(row.clients)
          ? (row.clients as Client[])
          : [],
        quotes: Array.isArray(ws.quotes)
          ? ws.quotes
          : Array.isArray(row.quotes)
          ? (row.quotes as Quote[])
          : [],
        sites: Array.isArray(ws.sites)
          ? ws.sites
          : Array.isArray(row.projects)
          ? (row.projects as Site[])
          : [],
        projects: Array.isArray(row.projects)
          ? (row.projects as Site[])
          : Array.isArray(ws.sites)
          ? ws.sites
          : [],
        expenses: Array.isArray(row.expenses) ? row.expenses : ws.expenses || [],
        reminders: Array.isArray(row.reminders)
          ? row.reminders
          : ws.reminders || [],
        updatedAt:
          typeof row.updated_at === 'string' ? row.updated_at : ws.updatedAt,
      };
    }

    return reconstructWorkspaceFromColumns(row);
  } catch (err) {
    console.error('[artisan_workspaces fetch exception]', err);
    return buildEmptyReconstructedWorkspace();
  }
}

export async function saveArtisanWorkspace(
  artisanId: string,
  state: Pick<
    AppState,
    | 'profile'
    | 'clients'
    | 'quotes'
    | 'sites'
    | 'payments'
    | 'catalog'
    | 'userQuotesCreated'
    | 'isBlankMode'
    | 'language'
    | 'whatsappLang'
  >
): Promise<void> {
  const client = getSupabaseClient();
  const updatedAt = new Date().toISOString();
  const payload: PersistedWorkspaceData = {
    profile: state.profile,
    clients: state.clients,
    quotes: state.quotes,
    sites: state.sites,
    payments: state.payments,
    catalog: state.catalog,
    userQuotesCreated: state.userQuotesCreated,
    isBlankMode: state.isBlankMode,
    language: state.language,
    whatsappLang: state.whatsappLang,
  };

  const { error } = await client.from('artisan_workspaces').upsert({
    artisan_id: artisanId,
    workspace_data: payload,
    updated_at: updatedAt,
  });

  if (error && /workspace_data/i.test(error.message || '')) {
    const flatExpenses = state.sites.flatMap((s) =>
      Array.isArray(s.expenses) ? s.expenses : []
    );
    const { error: flatErr } = await client.from('artisan_workspaces').upsert({
      artisan_id: artisanId,
      clients: state.clients,
      quotes: state.quotes,
      projects: state.sites,
      expenses: flatExpenses,
      reminders: [],
      updated_at: updatedAt,
    });
    if (flatErr) throw new Error(flatErr.message);
    return;
  }

  if (error) throw new Error(error.message);
}

// ============================================================
// Public Directory (app_users + portfolio_items) & lead_requests
// ============================================================
export async function fetchDirectoryArtisansFromSupabase(): Promise<DirectoryArtisan[]> {
  const client = getSupabaseClient();
  const [{ data: usersData, error: usersErr }, { data: itemsData, error: itemsErr }] =
    await Promise.all([
      client
        .from('app_users')
        .select(PUBLIC_USER_COLUMNS)
        .eq('role', 'artisan')
        .neq('subscription_status', 'expired')
        .order('full_name', { ascending: true }),
      client
        .from('portfolio_items')
        .select('*')
        .order('created_at', { ascending: false }),
    ]);

  if (usersErr) throw new Error(usersErr.message);
  if (itemsErr) throw new Error(itemsErr.message);

  const itemsByArtisan = new Map<string, PublicPortfolioItem[]>();
  for (const raw of itemsData || []) {
    const row = raw as PortfolioItemRow;
    const mapped = mapPortfolioItemRow(row);
    const list = itemsByArtisan.get(row.artisan_id) || [];
    list.push({
      id: mapped.id,
      title: mapped.title,
      category: mapped.category,
      description: mapped.description,
      stage: mapped.stage,
      imageUrl: mapped.imageUrl,
      createdAt: mapped.createdAt,
    });
    itemsByArtisan.set(row.artisan_id, list);
  }

  return (usersData || []).map((raw) => {
    const user = mapAppUserRow(raw as AppUserRow);
    const specialty = user.specialty || 'Artisan Bâtiment';
    return {
      id: user.id,
      businessName: user.full_name || user.username,
      specialty,
      category: inferCategoryFromSpecialty(specialty),
      city: user.city || 'Alger',
      phone: user.phone,
      photo: user.photo,
      verified: isSubscriptionActivePro(user),
      items: itemsByArtisan.get(user.id) || [],
    };
  });
}

export async function fetchPublicPortfolioByArtisanId(
  artisanId: string
): Promise<PublicPortfolioData | null> {
  if (!isSupabaseConfigured || !artisanId) return null;
  const client = getSupabaseClient();
  const [{ data: userData, error: userErr }, { data: itemsData, error: itemsErr }] =
    await Promise.all([
      client
        .from('app_users')
        .select(PUBLIC_USER_COLUMNS)
        .eq('id', artisanId)
        .maybeSingle(),
      client
        .from('portfolio_items')
        .select('*')
        .eq('artisan_id', artisanId)
        .order('created_at', { ascending: false }),
    ]);

  if (userErr || itemsErr || !userData) return null;
  const user = mapAppUserRow(userData as AppUserRow);
  const items: PublicPortfolioItem[] = (itemsData || []).map((raw) => {
    const mapped = mapPortfolioItemRow(raw as PortfolioItemRow);
    return {
      id: mapped.id,
      title: mapped.title,
      category: mapped.category,
      description: mapped.description,
      stage: mapped.stage,
      imageUrl: mapped.imageUrl,
      createdAt: mapped.createdAt,
    };
  });

  return {
    id: user.id,
    source: 'cloud',
    verified: isSubscriptionActivePro(user),
    artisan: {
      businessName: user.full_name || user.username,
      specialty: user.specialty || '',
      phone: user.phone,
      address: user.city || '',
      photo: user.photo,
    },
    items,
  };
}

export async function createLeadRequest(params: {
  artisanId?: string;
  artisanName?: string;
  clientUserId?: string;
  clientName: string;
  clientPhone: string;
  specialty: string;
  city: string;
  description: string;
}): Promise<LeadRequest> {
  const client = getSupabaseClient();
  const id = `LEAD-${Date.now().toString(36).toUpperCase()}`;
  const { data, error } = await client
    .from('lead_requests')
    .insert({
      id,
      artisan_id: params.artisanId || null,
      artisan_name: params.artisanName || null,
      client_user_id: params.clientUserId || null,
      client_name: params.clientName.trim(),
      client_phone: params.clientPhone.trim(),
      specialty: params.specialty.trim(),
      city: params.city.trim(),
      description: params.description.trim(),
      status: 'new',
    })
    .select('*')
    .single();
  if (error || !data) {
    throw new Error(error?.message || 'Impossible d’enregistrer la demande de devis.');
  }
  return mapLeadRequestRow(data as LeadRequestRow);
}

export async function fetchArtisanLeads(artisanId: string): Promise<LeadRequest[]> {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('lead_requests')
    .select('*')
    .eq('artisan_id', artisanId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data || []).map((row) => mapLeadRequestRow(row as LeadRequestRow));
}

export async function updateLeadRequestStatus(
  leadId: string,
  status: 'new' | 'contacted' | 'closed'
): Promise<LeadRequest> {
  const client = getSupabaseClient();
  const { data, error } = await client
    .from('lead_requests')
    .update({ status })
    .eq('id', leadId)
    .select('*')
    .single();
  if (error || !data) {
    throw new Error(error?.message || 'Mise à jour de la demande impossible.');
  }
  return mapLeadRequestRow(data as LeadRequestRow);
}
