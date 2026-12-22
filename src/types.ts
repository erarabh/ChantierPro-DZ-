export type Language = 'fr' | 'ar';
export type WhatsAppLang = 'fr' | 'darija';

export type TabId = 'dashboard' | 'portfolio' | 'clients' | 'quotes' | 'sites' | 'payments';

export type QuoteUnit = 'm²' | 'ml' | 'u' | 'forfait';
export type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'invoiced';
export type SiteStatus = 'todo' | 'in_progress' | 'done';
export type PaymentMethod = 'cash' | 'baridimob' | 'transfer';

export type CatalogCategory =
  | 'plumbing'
  | 'electricity'
  | 'painting'
  | 'tiling'
  | 'masonry';

export interface CatalogItem {
  id: string;
  category: CatalogCategory;
  description: string;
  unit: QuoteUnit;
  unitPrice: number;
  isFavorite?: boolean;
  isCustom?: boolean;
}

export interface Client {
  id: string;
  name: string;
  phone: string;
  city: string;
  note: string;
  createdAt: string;
}

export interface QuoteLine {
  id: string;
  description: string;
  quantity: number;
  unit: QuoteUnit;
  unitPrice: number;
}

export interface Quote {
  id: string;
  number: string; // e.g. DEV-2026-001
  invoiceNumber?: string; // e.g. FAC-2026-001
  clientId: string;
  title: string;
  status: QuoteStatus;
  lines: QuoteLine[];
  tvaEnabled: boolean; // 0% default (forfait/IFU) or 19%
  tvaRate: number; // 19
  depositPercent: number; // e.g. 40
  createdAt: string; // YYYY-MM-DD
  sentAt?: string; // YYYY-MM-DD
  dueDate?: string; // YYYY-MM-DD
  notes?: string;
}

export interface MaterialExpense {
  id: string;
  label: string;
  amount: number;
  date: string; // YYYY-MM-DD
}

export interface ShoppingItem {
  id: string;
  label: string;
  quantity: string;
  checked: boolean;
}

export interface SitePhoto {
  id: string;
  dataUrl: string;
  caption: string;
  stage: 'before' | 'during' | 'after';
  createdAt: string;
}

export interface Site {
  id: string;
  quoteId: string;
  clientId: string;
  title: string;
  address: string;
  status: SiteStatus;
  startDate: string;
  notes: string;
  expenses: MaterialExpense[];
  shoppingList: ShoppingItem[];
  photos: SitePhoto[];
}

export interface Payment {
  id: string;
  quoteId: string;
  clientId: string;
  amount: number;
  method: PaymentMethod;
  date: string; // YYYY-MM-DD
  note?: string;
}

export type PortfolioStage = 'finished' | 'before' | 'after';

export interface PortfolioItem {
  id: string;
  title: string;
  category: CatalogCategory;
  wilaya?: string;
  description: string;
  stage: PortfolioStage;
  imageUrl: string;
  storagePath?: string;
  sortOrder?: number;
  isPublished?: boolean;
  createdAt: string;
  isDemo?: boolean;
  sourceSiteId?: string;
}

export interface ArtisanProfile {
  businessName: string;
  specialty: string;
  phone: string;
  address: string;
  nif?: string;
  nis?: string;
  ccpRip?: string;
  accountHolder?: string;
  photo?: string;
  avatarDataUrl?: string;
  showAvatarOnPdf?: boolean;
  defaultDepositPercent: number;
}

export type UserRole = 'artisan' | 'particulier';
export type AccountRole = UserRole | 'super_admin';
export type AppSpace = 'artisan' | 'particulier' | 'super_admin';
export type SubscriptionStatus =
  | 'free_test'
  | 'pending_verification'
  | 'active_pro'
  | 'expired';
export type PlanDurationDays = 30 | 90 | 365 | 'unlimited';
export type CcpPaymentStatus = 'pending' | 'approved' | 'rejected';

export interface AccountUser {
  id: string; // e.g. USR-DZ-1001
  username: string; // Identifiant de connexion (ex: karim, amine, Rabeh)
  password?: string; // Jamais stocké en clair côté client
  role: AccountRole;
  name: string;
  full_name?: string;
  specialtyOrCity: string;
  specialty?: string;
  city?: string;
  bio?: string;
  phone: string;
  email?: string;
  photo?: string;
  status: SubscriptionStatus;
  planDays?: PlanDurationDays;
  ccpReference?: string;
  proofSubmittedAt?: string;
  activatedAt?: string;
  activatedBy?: string;
  expiresAt?: string; // undefined when unlimited
  createdAt: string;
  publishedItems?: PublicPortfolioItem[];
}

export interface CcpPaymentRequest {
  id: string;
  userId: string;
  username: string;
  userName?: string;
  userPhone: string;
  userEmail?: string;
  planDays: PlanDurationDays;
  amountDzd: number;
  ccpReference?: string;
  status: CcpPaymentStatus;
  adminNote?: string;
  submittedAt: string;
  reviewedAt?: string;
}

export interface LeadRequest {
  id: string;
  artisanId?: string;
  artisanName?: string;
  clientUserId?: string;
  clientName: string;
  clientPhone: string;
  specialty: string;
  city: string;
  description: string;
  status: 'new' | 'contacted' | 'closed';
  createdAt: string;
}

export interface DirectoryArtisan {
  id: string;
  businessName: string;
  specialty: string;
  category: CatalogCategory;
  city: string;
  phone: string;
  photo?: string;
  verified: boolean;
  items: PublicPortfolioItem[];
}

export interface AppState {
  isAuthenticated: boolean;
  activeSpace: AppSpace;
  userRole: UserRole;
  currentUserId: string;
  saasUsers: AccountUser[];
  profile: ArtisanProfile;
  clients: Client[];
  quotes: Quote[];
  sites: Site[];
  payments: Payment[];
  catalog: CatalogItem[];
  portfolio: PortfolioItem[];
  userQuotesCreated: number;
  isBlankMode?: boolean;
  language: Language;
  whatsappLang: WhatsAppLang;
}

export interface PublicPortfolioItem {
  id: string;
  title: string;
  category: CatalogCategory;
  description: string;
  stage: PortfolioStage;
  imageUrl?: string;
  createdAt?: string;
}

export interface PublicPortfolioData {
  id?: string;
  source: 'cloud' | 'payload' | 'local';
  verified: boolean;
  artisan: {
    businessName: string;
    specialty: string;
    phone: string;
    address: string;
    photo?: string;
  };
  items: PublicPortfolioItem[];
}


