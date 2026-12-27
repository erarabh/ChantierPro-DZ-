import type {
  AccountRole,
  AccountUser,
  AppState,
  DirectoryArtisan,
  Language,
  PlanDurationDays,
  UserRole,
} from '../types';
import { formatPhoneForWhatsApp } from '../utils/format';

export function isClientRole(role: unknown): boolean {
  const r = String(role || '').trim().toLowerCase();
  return r === 'particulier' || r === 'client';
}

export function normalizeAccountRole(raw: unknown): AccountRole {
  const r = String(raw || '').trim().toLowerCase();
  if (r === 'super_admin') return 'super_admin';
  if (r === 'artisan') return 'artisan';
  return 'particulier';
}

export function normalizeDbUserRole(
  role: UserRole | 'client'
): 'artisan' | 'client' {
  return String(role || '').trim().toLowerCase() === 'artisan'
    ? 'artisan'
    : 'client';
}

export const SUPER_ADMIN_CONTACT = {
  username: 'Rabeh',
  phone: '0554889458',
};

export const SAAS_ADMIN_PAYMENT_CONFIG = {
  ccp: '0023849102 Clé 77',
  ripBaridiMob: '00799999002384910277',
  accountHolder: 'ChantierPro DZ — Rabeh (Activation SaaS)',
  adminWhatsapp: '0554 88 94 58',
  adminEmail: 'rabhirabah2015@gmail.com',
  plans: [
    { days: 30 as PlanDurationDays, priceDzd: 1500 },
    { days: 90 as PlanDurationDays, priceDzd: 4000 },
    { days: 365 as PlanDurationDays, priceDzd: 14000 },
    { days: 'unlimited' as PlanDurationDays, priceDzd: 29000 },
  ],
};

export function normalizePhoneDigits(phone: string): string {
  return phone.replace(/\D/g, '');
}

export function isSuperAdminIdentity(username: string, phone: string): boolean {
  const cleanUser = username.trim();
  const cleanPhone = normalizePhoneDigits(phone);
  return (
    cleanUser === SUPER_ADMIN_CONTACT.username &&
    cleanPhone === SUPER_ADMIN_CONTACT.phone
  );
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  const parts = isoDate.split('-').map(Number);
  const base =
    parts.length === 3 && !parts.some(Number.isNaN)
      ? new Date(parts[0], parts[1] - 1, parts[2])
      : new Date();
  base.setDate(base.getDate() + days);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function generateSaasUserId(): string {
  const num = Math.floor(1000 + Math.random() * 8999);
  return `USR-DZ-${num}`;
}

export function isSubscriptionActivePro(user?: AccountUser | null): boolean {
  if (!user || user.status !== 'active_pro') return false;
  if (user.planDays === 'unlimited' || !user.expiresAt) return true;
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
  return user.expiresAt >= today;
}

export function getCurrentAccountUser(
  state: Pick<AppState, 'saasUsers' | 'currentUserId' | 'userRole' | 'profile'>
): AccountUser {
  const found = state.saasUsers.find((u) => u.id === state.currentUserId);
  if (found) return found;
  return {
    id: state.currentUserId || '',
    username: state.profile.businessName || 'artisan',
    password: '',
    role: state.userRole,
    name: state.profile.businessName || 'Artisan',
    specialtyOrCity:
      [state.profile.specialty, state.profile.address].filter(Boolean).join(' · ') ||
      '',
    phone: state.profile.phone || '',
    status: 'free_test',
    createdAt: '2026-12-01',
  };
}

export function isStateProActive(
  state: Pick<AppState, 'saasUsers' | 'currentUserId' | 'userRole' | 'profile'>
): boolean {
  return isSubscriptionActivePro(getCurrentAccountUser(state));
}

export function buildAdminProofWhatsAppUrl(params: {
  userId: string;
  username: string;
  role: UserRole;
  name: string;
  phone: string;
  email?: string;
  planDays: PlanDurationDays;
  priceDzd: number;
  ccpReference?: string;
  lang: Language;
}): string {
  const adminDigits = formatPhoneForWhatsApp(
    SAAS_ADMIN_PAYMENT_CONFIG.adminWhatsapp
  );
  const roleLabel =
    params.lang === 'ar'
      ? params.role === 'artisan'
        ? 'حرفي'
        : 'زبون / خاص'
      : params.role === 'artisan'
      ? 'Artisan'
      : 'Client / Particulier';

  const planLabel =
    params.planDays === 'unlimited'
      ? params.lang === 'ar'
        ? 'غير محدود'
        : 'Illimité'
      : `${params.planDays} ${params.lang === 'ar' ? 'يوم' : 'jours'}`;

  const lines =
    params.lang === 'ar'
      ? [
          `السلام عليكم، هاهو إثبات الدفع (CCP / BaridiMob) لتفعيل حساب ChantierPro DZ :`,
          `• المعرّف : ${params.username} (${params.userId})`,
          `• نوع الحساب : ${roleLabel}`,
          `• الاسم : ${params.name || '—'}`,
          `• الهاتف : ${params.phone || '—'}`,
          params.email ? `• البريد : ${params.email}` : '',
          `• الباقة المطلوبة : ${planLabel} (${params.priceDzd} دج)`,
          params.ccpReference ? `• مرجع العملية CCP : ${params.ccpReference}` : '',
          `(سأرفق صورة وصل الدفع في هذه المحادثة)`,
        ]
      : [
          `Bonjour, voici ma preuve de paiement CCP / BaridiMob pour activer mon compte ChantierPro DZ :`,
          `• Identifiant : ${params.username} (${params.userId})`,
          `• Profil : ${roleLabel}`,
          `• Nom : ${params.name || '—'}`,
          `• Téléphone : ${params.phone || '—'}`,
          params.email ? `• Email : ${params.email}` : '',
          `• Formule choisie : ${planLabel} (${params.priceDzd} DA)`,
          params.ccpReference ? `• Référence reçu CCP : ${params.ccpReference}` : '',
          `(Je joins la capture/photo du reçu ci-dessous)`,
        ];

  const text = lines.filter(Boolean).join('\n');
  return `https://wa.me/${adminDigits}?text=${encodeURIComponent(text)}`;
}

export function buildAdminProofEmailUrl(params: {
  userId: string;
  username: string;
  role: UserRole;
  name: string;
  phone: string;
  email?: string;
  planDays: PlanDurationDays;
  priceDzd: number;
  ccpReference?: string;
  lang: Language;
}): string {
  const planLabel =
    params.planDays === 'unlimited'
      ? params.lang === 'ar'
        ? 'غير محدود'
        : 'Illimité'
      : `${params.planDays} ${params.lang === 'ar' ? 'يوم' : 'jours'}`;

  const subject =
    params.lang === 'ar'
      ? `[ChantierPro DZ] إثبات دفع CCP — ${params.username} (${params.phone})`
      : `[ChantierPro DZ] Preuve paiement CCP — ${params.username} (${params.phone})`;

  const body =
    params.lang === 'ar'
      ? [
          `السلام عليكم،`,
          ``,
          `أرسل لكم إثبات الدفع عبر CCP / BaridiMob لتفعيل حسابي :`,
          `- المعرّف : ${params.username} (${params.userId})`,
          `- الاسم : ${params.name || '—'}`,
          `- الهاتف : ${params.phone || '—'}`,
          params.email ? `- البريد : ${params.email}` : '',
          `- الباقة : ${planLabel} (${params.priceDzd} دج)`,
          params.ccpReference ? `- مرجع الوصل : ${params.ccpReference}` : '',
          ``,
          `مرفق صورة الوصل في هذا البريد. شكراً.`,
        ]
      : [
          `Bonjour,`,
          ``,
          `Veuillez trouver ci-joint ma preuve de paiement CCP / BaridiMob pour activer mon compte ChantierPro DZ :`,
          `- Identifiant : ${params.username} (${params.userId})`,
          `- Profil : ${params.role === 'artisan' ? 'Artisan' : 'Client / Particulier'}`,
          `- Nom : ${params.name || '—'}`,
          `- Téléphone : ${params.phone || '—'}`,
          params.email ? `- Email : ${params.email}` : '',
          `- Formule : ${planLabel} (${params.priceDzd} DA)`,
          params.ccpReference ? `- Référence reçu CCP : ${params.ccpReference}` : '',
          ``,
          `Merci de procéder à l'activation.`,
        ];

  return `mailto:${SAAS_ADMIN_PAYMENT_CONFIG.adminEmail}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(body.filter(Boolean).join('\n'))}`;
}

export function buildClientCustomQuoteWhatsAppUrl(params: {
  artisanName: string;
  artisanPhone: string;
  specialty: string;
  city: string;
  description: string;
  clientPhone: string;
  clientName?: string;
  lang: Language;
}): string {
  const targetDigits = params.artisanPhone
    ? formatPhoneForWhatsApp(params.artisanPhone)
    : '';
  const text =
    params.lang === 'ar'
      ? [
          `السلام عليكم ${params.artisanName || ''}،`,
          `أبحث عن حرفي عبر ChantierPro DZ وأود طلب كشف أسعار (Devis) :`,
          `• التخصص المطلوب : ${params.specialty}`,
          `• المدينة / المنطقة : ${params.city}`,
          `• وصف الأشغال : ${params.description}`,
          params.clientName ? `• اسم الزبون : ${params.clientName}` : '',
          `• هاتف التواصل : ${params.clientPhone}`,
          `شكراً مسبقاً على ردكم.`,
        ]
          .filter(Boolean)
          .join('\n')
      : [
          `Bonjour ${params.artisanName || ''},`,
          `Je vous contacte via ChantierPro DZ pour une demande de devis :`,
          `• Métier recherché : ${params.specialty}`,
          `• Ville / Zone : ${params.city}`,
          `• Besoin : ${params.description}`,
          params.clientName ? `• Client : ${params.clientName}` : '',
          `• Mon téléphone : ${params.clientPhone}`,
          `Merci de me recontacter pour convenir d'un devis.`,
        ]
          .filter(Boolean)
          .join('\n');

  return targetDigits
    ? `https://wa.me/${targetDigits}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export const DIRECTORY_SEED_ARTISANS: DirectoryArtisan[] = [
  {
    id: 'dir_art_2',
    businessName: 'Nabil Mansouri',
    specialty: 'Électricien Bâtiment & Domotique',
    category: 'electricity',
    city: 'Oran',
    phone: '0662 41 19 80',
    verified: true,
    items: [
      {
        id: 'dir_it_21',
        title: 'Tableau électrique triphasé villa — Canastel, Oran',
        category: 'electricity',
        stage: 'finished',
        description: 'Mise aux normes complète, différentiels 30mA et repérage circuits.',
      },
      {
        id: 'dir_it_22',
        title: 'Éclairage faux-plafond LED & spots — Akid Lotfi',
        category: 'electricity',
        stage: 'after',
        description: 'Bandeaux LED indirects, variateurs et appareillage encastré.',
      },
    ],
  },
  {
    id: 'dir_art_3',
    businessName: 'Yacine Rahmani',
    specialty: 'Peintre Décorateur & Placoplâtre',
    category: 'painting',
    city: 'Blida',
    phone: '0771 92 05 34',
    verified: true,
    items: [
      {
        id: 'dir_it_31',
        title: 'Peinture satinée & enduit lissé F4 — Ouled Yaïch, Blida',
        category: 'painting',
        stage: 'after',
        description: 'Grattage, deux couches enduit de lissage et peinture lavable mate.',
      },
      {
        id: 'dir_it_32',
        title: 'Décoration stucco salon — Centre Blida',
        category: 'painting',
        stage: 'finished',
        description: 'Mur d’accent effet marbre ciré et corniche éclairée.',
      },
    ],
  },
  {
    id: 'dir_art_4',
    businessName: 'Farid Bouzid',
    specialty: 'Carreleur & Pose Marbre',
    category: 'tiling',
    city: 'Constantine',
    phone: '0558 30 67 11',
    verified: true,
    items: [
      {
        id: 'dir_it_41',
        title: 'Pose grès cérame grand format 80×80 — Ali Mendjeli',
        category: 'tiling',
        stage: 'finished',
        description: 'Double encollage et croisillons autonivelants sur 75 m².',
      },
    ],
  },
  {
    id: 'dir_art_5',
    businessName: 'Salim Haddad',
    specialty: 'Maçonnerie & Rénovation Générale',
    category: 'masonry',
    city: 'Sétif',
    phone: '0551 64 88 29',
    verified: true,
    items: [
      {
        id: 'dir_it_51',
        title: 'Ouverture mur porteur & IPN — El Hidhab, Sétif',
        category: 'masonry',
        stage: 'after',
        description: 'Pose poutrelle métallique renforcée et reprise enduit ciment.',
      },
    ],
  },
];
