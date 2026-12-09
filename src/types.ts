export type Language = 'fr' | 'ar';
export type WhatsAppLang = 'fr' | 'darija';

export type TabId = 'dashboard' | 'clients' | 'quotes' | 'sites' | 'payments';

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
  description: string;
  stage: PortfolioStage;
  imageUrl: string;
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
  avatarDataUrl?: string;
  showAvatarOnPdf?: boolean;
  defaultDepositPercent: number;
}

export interface AppState {
  profile: ArtisanProfile;
  clients: Client[];
  quotes: Quote[];
  sites: Site[];
  payments: Payment[];
  catalog: CatalogItem[];
  portfolio: PortfolioItem[];
  userQuotesCreated: number;
  language: Language;
  whatsappLang: WhatsAppLang;
}
