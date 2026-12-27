/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  FileText,
  HardHat,
  Wallet,
  Settings,
  Languages,
  Crown,
  Images,
  LogOut,
  Loader2,
} from 'lucide-react';
import type {
  AccountRole,
  AccountUser,
  AppState,
  ArtisanProfile,
  CatalogCategory,
  CatalogItem,
  CcpPaymentRequest,
  Client,
  LeadRequest,
  Payment,
  PlanDurationDays,
  PortfolioItem,
  PortfolioStage,
  PublicPortfolioData,
  PublicPortfolioItem,
  Quote,
  QuoteLine,
  QuoteStatus,
  Site,
  TabId,
  WhatsAppLang,
} from './types';
import {
  FREE_PORTFOLIO_LIMIT,
  FREE_QUOTE_LIMIT,
  PRO_PORTFOLIO_LIMIT,
  SEED_STATE,
} from './data/seed';
import { DEFAULT_CATALOG } from './data/catalog';
import { getTranslations } from './i18n';
import {
  formatTodayISO,
  generateId,
  getProfilePhoto,
  nextDocumentNumber,
} from './utils/format';
import {
  loadPublicPortfolio,
  parsePublicPortfolioRoute,
} from './services/publicPortfolio';
import {
  getCurrentAccountUser,
  isClientRole,
  isSubscriptionActivePro,
  normalizeAccountRole,
} from './services/saas';
import { isSupabaseConfigured } from './lib/supabase';
import {
  deletePortfolioItemInDb,
  fetchAllAppUsers,
  fetchAllCcpPayments,
  fetchAppUserById,
  fetchArtisanLeads,
  fetchArtisanWorkspace,
  fetchPortfolioItems,
  reviewCcpPayment,
  saveArtisanWorkspace,
  submitCcpPaymentProof,
  updateAppUserProfile,
  updateAppUserSubscription,
  updateLeadRequestStatus,
  uploadImageToPortfoliosBucket,
  upsertPortfolioItemInDb,
} from './services/supabaseService';
import { ArtisanAvatar } from './components/ArtisanAvatar';
import { DashboardView } from './components/DashboardView';
import { ClientsView } from './components/ClientsView';
import { QuotesView } from './components/QuotesView';
import { SitesView } from './components/SitesView';
import { PaymentsView } from './components/PaymentsView';
import { SettingsModal } from './components/SettingsModal';
import { GuideModal } from './components/GuideModal';
import { UpgradeModal, type UpgradeReason } from './components/UpgradeModal';
import { MonPortfolioView } from './components/MonPortfolioView';
import { PublicPortfolioView } from './components/PublicPortfolioView';
import { ClientDirectoryView } from './components/ClientDirectoryView';
import { SuperAdminView } from './components/SuperAdminView';
import { AuthScreen } from './components/AuthScreen';
import { OfflineBanner, PWAInstallButton } from './components/PWAInstallButton';
import { Toast } from './components/Toast';

const SESSION_STORAGE_KEY = 'chantierpro_session_v1';

interface SavedSession {
  id: string;
  username: string;
  role: AccountRole;
  full_name?: string;
  phone: string;
  status: AccountUser['status'];
  savedAt: string;
}

function saveSession(user: AccountUser): void {
  try {
    const payload: SavedSession = {
      id: user.id,
      username: user.username,
      role: user.role,
      full_name: user.full_name || user.username,
      phone: user.phone,
      status: user.status,
      savedAt: new Date().toISOString(),
    };
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota/privacy errors
  }
}

function clearSession(): void {
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function readSavedSession(): SavedSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedSession>;
    const rawRole = String(parsed.role || '').trim().toLowerCase();
    if (
      !parsed ||
      typeof parsed.id !== 'string' ||
      !parsed.id.trim() ||
      typeof parsed.username !== 'string' ||
      (rawRole !== 'artisan' &&
        rawRole !== 'particulier' &&
        rawRole !== 'client' &&
        rawRole !== 'super_admin')
    ) {
      clearSession();
      return null;
    }
    return {
      id: parsed.id,
      username: parsed.username,
      role: normalizeAccountRole(rawRole),
      full_name: typeof parsed.full_name === 'string' ? parsed.full_name : parsed.username,
      phone: typeof parsed.phone === 'string' ? parsed.phone : '',
      status: parsed.status || 'free_test',
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : '',
    };
  } catch {
    clearSession();
    return null;
  }
}

function createInitialMemoryState(): AppState {
  return {
    isAuthenticated: false,
    activeSpace: 'artisan',
    userRole: 'artisan',
    currentUserId: '',
    saasUsers: [],
    language: 'fr',
    whatsappLang: 'fr',
    userQuotesCreated: 0,
    catalog: DEFAULT_CATALOG,
    profile: {
      businessName: '',
      specialty: '',
      phone: '',
      address: '',
      showAvatarOnPdf: true,
      defaultDepositPercent: 40,
    },
    portfolio: [],
    clients: [],
    quotes: [],
    sites: [],
    payments: [],
  };
}

function mapPortfolioToPublic(items: PortfolioItem[]): PublicPortfolioItem[] {
  return items.map((p) => ({
    id: p.id,
    title: p.title,
    category: p.category,
    description: p.description,
    stage: p.stage,
    imageUrl: p.imageUrl,
    createdAt: p.createdAt,
  }));
}

function syncArtisanToSaasUsers(
  users: AccountUser[],
  userId: string,
  profile: ArtisanProfile,
  portfolio: PortfolioItem[]
): AccountUser[] {
  const photo = getProfilePhoto(profile);
  const specialty = profile.specialty.trim();
  const city = profile.address.trim();
  const businessName = profile.businessName.trim();
  const phone = profile.phone.trim();
  const publishedItems = mapPortfolioToPublic(portfolio);

  return users.map((u) =>
    u.id === userId && u.role === 'artisan'
      ? {
          ...u,
          name: businessName || u.full_name || u.username,
          full_name: businessName || u.full_name || u.username,
          phone: phone || u.phone,
          specialty: specialty || u.specialty,
          city: city || u.city,
          specialtyOrCity:
            [specialty || u.specialty, city || u.city]
              .filter(Boolean)
              .join(' · ') || u.specialtyOrCity,
          photo,
          publishedItems,
        }
      : u
  );
}

export default function App() {
  const [publicRoute, setPublicRoute] = useState(() =>
    parsePublicPortfolioRoute({
      search: window.location.search,
      hash: window.location.hash,
    })
  );
  const [publicData, setPublicData] = useState<PublicPortfolioData | null>(
    null
  );
  const [publicLoading, setPublicLoading] = useState<boolean>(
    () =>
      parsePublicPortfolioRoute({
        search: window.location.search,
        hash: window.location.hash,
      }).isPublicMode
  );

  // In-memory state synced with Supabase (only non-sensitive session pointer kept in localStorage)
  const [state, setState] = useState<AppState>(() => createInitialMemoryState());
  const [ccpPayments, setCcpPayments] = useState<CcpPaymentRequest[]>([]);
  const [artisanLeads, setArtisanLeads] = useState<LeadRequest[]>([]);
  const [adminLoading, setAdminLoading] = useState(false);
  const [sessionRestoring, setSessionRestoring] = useState<boolean>(() => {
    const initialRoute = parsePublicPortfolioRoute({
      search: window.location.search,
      hash: window.location.hash,
    });
    return !initialRoute.isPublicMode && isSupabaseConfigured && Boolean(readSavedSession());
  });

  const hydratedArtisanIdRef = useRef<string | null>(null);
  const skipNextWorkspaceSaveRef = useRef<boolean>(false);

  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [upgradeReason, setUpgradeReason] = useState<UpgradeReason>('manual');
  const [portfolioPrefill, setPortfolioPrefill] = useState<{
    siteId: string;
    title: string;
    category: CatalogCategory;
    description: string;
    imageUrl?: string;
    stage?: PortfolioStage;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const currentUser = getCurrentAccountUser(state);
  const isProActive = isSubscriptionActivePro(currentUser);
  const userPortfolioCount = state.portfolio.filter((p) => !p.isDemo).length;

  const openUpgradeModal = useCallback((reason: UpgradeReason) => {
    setUpgradeReason(reason);
    setUpgradeOpen(true);
  }, []);

  // Cross-tab navigation intents
  const [quoteNewIntent, setQuoteNewIntent] = useState(false);
  const [quoteClientIntent, setQuoteClientIntent] = useState<string | null>(null);
  const [quoteSelectIntent, setQuoteSelectIntent] = useState<string | null>(null);
  const [siteSelectIntent, setSiteSelectIntent] = useState<string | null>(null);
  const [remindQuoteIntent, setRemindQuoteIntent] = useState<string | null>(null);

  const t = getTranslations(state.language);

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  // Listen to browser navigation changes for public portfolio route
  useEffect(() => {
    const syncRoute = () => {
      setPublicRoute(
        parsePublicPortfolioRoute({
          search: window.location.search,
          hash: window.location.hash,
        })
      );
    };
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  // Load standalone public portfolio when in public route mode
  useEffect(() => {
    if (!publicRoute.isPublicMode) {
      setPublicLoading(false);
      return;
    }
    let cancelled = false;
    setPublicLoading(true);
    loadPublicPortfolio(publicRoute.idOrPayload || 'local')
      .then((res) => {
        if (!cancelled) {
          setPublicData(res);
          setPublicLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPublicData(null);
          setPublicLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [publicRoute]);

  // Sync HTML lang & dir (RTL for Arabic)
  useEffect(() => {
    if (publicRoute.isPublicMode) return;
    document.documentElement.lang = state.language;
    document.documentElement.dir = state.language === 'ar' ? 'rtl' : 'ltr';
  }, [state.language, publicRoute.isPublicMode]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Debounced sync of authenticated Artisan workspace -> Supabase artisan_workspaces
  useEffect(() => {
    if (
      publicRoute.isPublicMode ||
      !isSupabaseConfigured ||
      !state.isAuthenticated ||
      state.activeSpace !== 'artisan' ||
      !state.currentUserId ||
      hydratedArtisanIdRef.current !== state.currentUserId
    ) {
      return;
    }
    if (skipNextWorkspaceSaveRef.current) {
      skipNextWorkspaceSaveRef.current = false;
      return;
    }

    const artisanId = state.currentUserId;
    const timer = window.setTimeout(() => {
      saveArtisanWorkspace(artisanId, state).catch(() => {
        // Silent retry on next mutation; explicit actions also surface errors
      });
    }, 900);

    return () => window.clearTimeout(timer);
  }, [
    publicRoute.isPublicMode,
    state.isAuthenticated,
    state.activeSpace,
    state.currentUserId,
    state.profile,
    state.clients,
    state.quotes,
    state.sites,
    state.payments,
    state.catalog,
    state.userQuotesCreated,
    state.isBlankMode,
    state.language,
    state.whatsappLang,
  ]);

  const toggleLanguage = () => {
    setState((prev) => ({
      ...prev,
      language: prev.language === 'fr' ? 'ar' : 'fr',
      whatsappLang: prev.language === 'fr' ? 'darija' : 'fr',
    }));
  };

  const handleChangeWhatsappLang = (whatsappLang: WhatsAppLang) => {
    setState((prev) => ({ ...prev, whatsappLang }));
  };

  // Super Admin loader — app_users and ccp_payments load independently
  const refreshAdminData = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    setAdminLoading(true);
    try {
      const [usersRes, paymentsRes] = await Promise.allSettled([
        fetchAllAppUsers(),
        fetchAllCcpPayments(),
      ]);

      const errors: string[] = [];
      if (usersRes.status === 'fulfilled') {
        setState((prev) => ({ ...prev, saasUsers: usersRes.value }));
      } else {
        errors.push(
          usersRes.reason instanceof Error
            ? `app_users: ${usersRes.reason.message}`
            : t.auth.networkError
        );
      }

      if (paymentsRes.status === 'fulfilled') {
        setCcpPayments(paymentsRes.value);
      } else {
        setCcpPayments([]);
        errors.push(
          paymentsRes.reason instanceof Error
            ? `ccp_payments: ${paymentsRes.reason.message}`
            : t.auth.networkError
        );
      }

      if (errors.length > 0) {
        notify(errors.join(' · '));
      }
    } finally {
      setAdminLoading(false);
    }
  }, [notify, t.auth.networkError]);

  // Unified Supabase Authentication handler
  const handleAuthenticated = useCallback(
    async (user: AccountUser, options?: { silent?: boolean }) => {
      saveSession(user);
      setSettingsOpen(false);
      setUpgradeOpen(false);
      setGuideOpen(false);

      if (user.role === 'super_admin') {
        hydratedArtisanIdRef.current = null;
        setArtisanLeads([]);
        setState((prev) => ({
          ...prev,
          isAuthenticated: true,
          activeSpace: 'super_admin',
          currentUserId: user.id,
          saasUsers: [user],
        }));
        if (!options?.silent) {
          notify(t.auth.welcomeBack(user.full_name || user.username));
        }
        await refreshAdminData();
        return;
      }

      if (isClientRole(user.role)) {
        hydratedArtisanIdRef.current = null;
        setCcpPayments([]);
        setArtisanLeads([]);
        setState((prev) => ({
          ...prev,
          isAuthenticated: true,
          activeSpace: 'particulier',
          userRole: 'particulier',
          currentUserId: user.id,
          saasUsers: [user],
        }));
        if (!options?.silent) {
          notify(t.auth.welcomeBack(user.full_name || user.username));
        }
        return;
      }

      // Artisan space: hydrate workspace, portfolio_items & incoming lead_requests
      hydratedArtisanIdRef.current = null;
      skipNextWorkspaceSaveRef.current = true;
      setCcpPayments([]);

      let remoteWorkspace = null;
      let remotePortfolio: PortfolioItem[] = [];
      let remoteLeads: LeadRequest[] = [];

      if (isSupabaseConfigured) {
        const [wsRes, itemsRes, leadsRes] = await Promise.allSettled([
          fetchArtisanWorkspace(user.id),
          fetchPortfolioItems(user.id),
          fetchArtisanLeads(user.id),
        ]);

        if (wsRes.status === 'fulfilled') {
          remoteWorkspace = wsRes.value;
        }
        if (itemsRes.status === 'fulfilled') {
          remotePortfolio = itemsRes.value;
        } else {
          notify(
            itemsRes.reason instanceof Error
              ? itemsRes.reason.message
              : t.auth.networkError
          );
        }
        if (leadsRes.status === 'fulfilled') {
          remoteLeads = leadsRes.value;
        }
      }

      const fallbackProfile: ArtisanProfile = {
        businessName: user.full_name || user.username,
        specialty: user.specialty || '',
        phone: user.phone || '',
        address: user.city || '',
        photo: user.photo,
        avatarDataUrl: user.photo,
        showAvatarOnPdf: true,
        defaultDepositPercent: 40,
      };

      const mergedProfile: ArtisanProfile = remoteWorkspace?.profile
        ? {
            ...fallbackProfile,
            ...remoteWorkspace.profile,
            photo:
              user.photo ||
              remoteWorkspace.profile.photo ||
              remoteWorkspace.profile.avatarDataUrl ||
              undefined,
            avatarDataUrl:
              user.photo ||
              remoteWorkspace.profile.photo ||
              remoteWorkspace.profile.avatarDataUrl ||
              undefined,
          }
        : fallbackProfile;

      const enrichedUser: AccountUser = {
        ...user,
        publishedItems: mapPortfolioToPublic(remotePortfolio),
      };

      setArtisanLeads(remoteLeads);
      setState((prev) => ({
        ...prev,
        isAuthenticated: true,
        activeSpace: 'artisan',
        userRole: 'artisan',
        currentUserId: user.id,
        saasUsers: [enrichedUser],
        profile: mergedProfile,
        portfolio: remotePortfolio,
        clients: Array.isArray(remoteWorkspace?.clients)
          ? remoteWorkspace.clients
          : [],
        quotes: Array.isArray(remoteWorkspace?.quotes)
          ? remoteWorkspace.quotes
          : [],
        sites: Array.isArray(remoteWorkspace?.sites)
          ? remoteWorkspace.sites.map((s) => ({
              ...s,
              expenses: Array.isArray(s.expenses) ? s.expenses : [],
              shoppingList: Array.isArray(s.shoppingList) ? s.shoppingList : [],
              photos: Array.isArray(s.photos) ? s.photos : [],
            }))
          : [],
        payments: Array.isArray(remoteWorkspace?.payments)
          ? remoteWorkspace.payments
          : [],
        catalog:
          Array.isArray(remoteWorkspace?.catalog) &&
          remoteWorkspace.catalog.length > 0
            ? remoteWorkspace.catalog
            : DEFAULT_CATALOG,
        userQuotesCreated:
          typeof remoteWorkspace?.userQuotesCreated === 'number'
            ? remoteWorkspace.userQuotesCreated
            : 0,
        isBlankMode: Boolean(remoteWorkspace?.isBlankMode),
        language:
          remoteWorkspace?.language === 'ar' ||
          remoteWorkspace?.language === 'fr'
            ? remoteWorkspace.language
            : prev.language,
        whatsappLang:
          remoteWorkspace?.whatsappLang === 'darija' ||
          remoteWorkspace?.whatsappLang === 'fr'
            ? remoteWorkspace.whatsappLang
            : prev.whatsappLang,
      }));

      hydratedArtisanIdRef.current = user.id;
      setActiveTab('dashboard');
      if (!options?.silent) {
        notify(t.auth.welcomeBack(user.full_name || user.username));
      }
    },
    [notify, refreshAdminData, t.auth.networkError, t.auth.welcomeBack]
  );

  // Keep latest callbacks accessible from mount-only session restoration effect
  const sessionRestoreDepsRef = useRef({
    handleAuthenticated,
    notify,
    isPublicMode: publicRoute.isPublicMode,
    networkError: t.auth.networkError,
  });
  sessionRestoreDepsRef.current = {
    handleAuthenticated,
    notify,
    isPublicMode: publicRoute.isPublicMode,
    networkError: t.auth.networkError,
  };

  // Restore & revalidate saved session on startup before displaying AuthScreen
  useEffect(() => {
    const { isPublicMode, notify: notifyFn, handleAuthenticated: authFn, networkError } =
      sessionRestoreDepsRef.current;

    if (isPublicMode || !isSupabaseConfigured) {
      setSessionRestoring(false);
      return;
    }

    const saved = readSavedSession();
    if (!saved) {
      setSessionRestoring(false);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const freshUser = await fetchAppUserById(saved.id);
        if (cancelled) return;
        if (!freshUser) {
          clearSession();
          return;
        }
        await authFn(freshUser, { silent: true });
      } catch (err) {
        if (!cancelled) {
          clearSession();
          notifyFn(err instanceof Error ? err.message : networkError);
        }
      } finally {
        if (!cancelled) {
          setSessionRestoring(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Client handlers
  const handleSaveClient = (client: Client, isNew: boolean) => {
    setState((prev) => ({
      ...prev,
      clients: isNew
        ? [client, ...prev.clients]
        : prev.clients.map((c) => (c.id === client.id ? client : c)),
    }));
    notify(
      state.language === 'ar'
        ? isNew
          ? 'تمت إضافة الزبون.'
          : 'تم تحديث الزبون.'
        : isNew
        ? 'Client ajouté.'
        : 'Client mis à jour.'
    );
  };

  const handleDeleteClient = (clientId: string) => {
    setState((prev) => ({
      ...prev,
      clients: prev.clients.filter((c) => c.id !== clientId),
    }));
    notify(state.language === 'ar' ? 'تم حذف الزبون.' : 'Client supprimé.');
  };

  // Quote handlers
  const handleSaveQuote = (quote: Quote, isNew: boolean) => {
    if (isNew && !isProActive && state.userQuotesCreated >= FREE_QUOTE_LIMIT) {
      openUpgradeModal('quotes');
      return;
    }
    setState((prev) => ({
      ...prev,
      quotes: isNew
        ? [quote, ...prev.quotes]
        : prev.quotes.map((q) => (q.id === quote.id ? quote : q)),
      userQuotesCreated: isNew ? prev.userQuotesCreated + 1 : prev.userQuotesCreated,
    }));
    notify(
      state.language === 'ar'
        ? isNew
          ? 'تم إنشاء الكشف.'
          : 'تم تحديث الكشف.'
        : isNew
        ? 'Devis créé.'
        : 'Devis enregistré.'
    );
  };

  const handleDeleteQuote = (quoteId: string) => {
    setState((prev) => ({
      ...prev,
      quotes: prev.quotes.filter((q) => q.id !== quoteId),
      sites: prev.sites.filter((s) => s.quoteId !== quoteId),
      payments: prev.payments.filter((p) => p.quoteId !== quoteId),
    }));
    notify(state.language === 'ar' ? 'تم حذف الكشف.' : 'Devis supprimé.');
  };

  const handleUpdateQuoteStatus = (quoteId: string, status: QuoteStatus) => {
    setState((prev) => ({
      ...prev,
      quotes: prev.quotes.map((q) =>
        q.id === quoteId
          ? {
              ...q,
              status,
              sentAt: status === 'sent' ? formatTodayISO() : q.sentAt,
            }
          : q
      ),
    }));
    notify(
      state.language === 'ar'
        ? `تم التحديث إلى: ${t.quotes.statuses[status]}`
        : `Statut mis à jour : ${t.quotes.statuses[status]}`
    );
  };

  const handleDuplicateQuote = (quoteId: string): Quote | null => {
    if (!isProActive && state.userQuotesCreated >= FREE_QUOTE_LIMIT) {
      openUpgradeModal('quotes');
      return null;
    }
    const source = state.quotes.find((q) => q.id === quoteId);
    if (!source) return null;
    const copy: Quote = {
      ...source,
      id: generateId('quo'),
      number: nextDocumentNumber(
        state.quotes.map((q) => q.number),
        'DEV'
      ),
      invoiceNumber: undefined,
      status: 'draft',
      createdAt: formatTodayISO(),
      sentAt: undefined,
      lines: source.lines.map((l) => ({ ...l, id: generateId('ln') })),
    };
    setState((prev) => ({
      ...prev,
      quotes: [copy, ...prev.quotes],
      userQuotesCreated: prev.userQuotesCreated + 1,
    }));
    notify(t.quotes.duplicatedToast);
    return copy;
  };

  const inferDefaultCategory = (): CatalogCategory => {
    const spec = state.profile.specialty.toLowerCase();
    if (spec.includes('électr') || spec.includes('electr')) return 'electricity';
    if (spec.includes('peint')) return 'painting';
    if (spec.includes('carrel') || spec.includes('faïen')) return 'tiling';
    if (spec.includes('maçon') || spec.includes('macon')) return 'masonry';
    return 'plumbing';
  };

  const handleAddFavoriteLine = (line: QuoteLine) => {
    const norm = line.description.trim().toLowerCase();
    if (!norm) return;
    const existing = state.catalog.find(
      (c) => c.description.trim().toLowerCase() === norm
    );
    if (existing) {
      if (existing.isFavorite) {
        notify(t.quotes.alreadyFavorite);
        return;
      }
      setState((prev) => ({
        ...prev,
        catalog: prev.catalog.map((c) =>
          c.id === existing.id
            ? { ...c, isFavorite: true, unit: line.unit, unitPrice: line.unitPrice }
            : c
        ),
      }));
      notify(t.quotes.savedFavorite);
      return;
    }

    const item: CatalogItem = {
      id: generateId('cat'),
      category: inferDefaultCategory(),
      description: line.description.trim(),
      unit: line.unit,
      unitPrice: Math.max(0, Number(line.unitPrice) || 0),
      isFavorite: true,
      isCustom: true,
    };
    setState((prev) => ({
      ...prev,
      catalog: [item, ...prev.catalog],
    }));
    notify(t.quotes.savedFavorite);
  };

  const handleToggleCatalogFavorite = (itemId: string) => {
    setState((prev) => ({
      ...prev,
      catalog: prev.catalog.map((c) =>
        c.id === itemId ? { ...c, isFavorite: !c.isFavorite } : c
      ),
    }));
  };

  const handleDeleteCustomCatalogItem = (itemId: string) => {
    setState((prev) => ({
      ...prev,
      catalog: prev.catalog.filter((c) => c.id !== itemId),
    }));
  };

  const handleConvertToInvoice = (quoteId: string) => {
    const existingInvoices = state.quotes
      .map((q) => q.invoiceNumber)
      .filter((n): n is string => Boolean(n));
    const invoiceNumber = nextDocumentNumber(existingInvoices, 'FAC');
    setState((prev) => ({
      ...prev,
      quotes: prev.quotes.map((q) =>
        q.id === quoteId ? { ...q, status: 'invoiced', invoiceNumber } : q
      ),
    }));
    notify(
      state.language === 'ar'
        ? `تم التحويل إلى فاتورة ${invoiceNumber}`
        : `Converti en facture ${invoiceNumber}`
    );
  };

  // Site handlers (auto-upload compressed site photos to Storage bucket "portfolios")
  const createOrOpenSiteForQuote = (quoteId: string) => {
    const existing = state.sites.find((s) => s.quoteId === quoteId);
    if (existing) {
      setSiteSelectIntent(existing.id);
      setActiveTab('sites');
      return;
    }
    const quote = state.quotes.find((q) => q.id === quoteId);
    if (!quote) return;
    const client = state.clients.find((c) => c.id === quote.clientId);
    const newSite: Site = {
      id: generateId('site'),
      quoteId: quote.id,
      clientId: quote.clientId,
      title: quote.title,
      address: client?.city || '',
      status: 'todo',
      startDate: formatTodayISO(),
      notes: '',
      expenses: [],
      shoppingList: [],
      photos: [],
    };
    setState((prev) => ({ ...prev, sites: [newSite, ...prev.sites] }));
    setSiteSelectIntent(newSite.id);
    setActiveTab('sites');
    notify(state.language === 'ar' ? 'تم إنشاء الورشة.' : 'Chantier créé.');
  };

  const handleUpdateSite = (updated: Site) => {
    setState((prev) => ({
      ...prev,
      sites: prev.sites.map((s) => (s.id === updated.id ? updated : s)),
    }));

    const userId = state.currentUserId;
    if (!isSupabaseConfigured || !userId) return;

    const pendingDataPhotos = updated.photos.filter((p) =>
      p.dataUrl.startsWith('data:')
    );
    if (pendingDataPhotos.length === 0) return;

    Promise.all(
      pendingDataPhotos.map(async (photo) => {
        const uploaded = await uploadImageToPortfoliosBucket(
          userId,
          'sites',
          photo.dataUrl
        );
        return { id: photo.id, url: uploaded.publicUrl };
      })
    )
      .then((results) => {
        const urlMap = new Map(results.map((r) => [r.id, r.url]));
        setState((prev) => ({
          ...prev,
          sites: prev.sites.map((s) =>
            s.id === updated.id
              ? {
                  ...s,
                  photos: s.photos.map((p) =>
                    urlMap.has(p.id) ? { ...p, dataUrl: urlMap.get(p.id)! } : p
                  ),
                }
              : s
          ),
        }));
      })
      .catch((err) => {
        notify(err instanceof Error ? err.message : t.auth.networkError);
      });
  };

  const handleDeleteSite = (siteId: string) => {
    setState((prev) => ({
      ...prev,
      sites: prev.sites.filter((s) => s.id !== siteId),
    }));
    notify(state.language === 'ar' ? 'تم حذف الورشة.' : 'Chantier supprimé.');
  };

  // Payment handlers
  const handleAddPayment = (payment: Payment) => {
    setState((prev) => ({
      ...prev,
      payments: [payment, ...prev.payments],
    }));
    notify(state.language === 'ar' ? 'تم تسجيل الدفعة.' : 'Paiement enregistré.');
  };

  const handleDeletePayment = (paymentId: string) => {
    setState((prev) => ({
      ...prev,
      payments: prev.payments.filter((p) => p.id !== paymentId),
    }));
    notify(state.language === 'ar' ? 'تم حذف الدفعة.' : 'Versement supprimé.');
  };

  // Lead status update
  const handleUpdateLeadStatus = (
    leadId: string,
    status: 'new' | 'contacted' | 'closed'
  ) => {
    setArtisanLeads((prev) =>
      prev.map((l) => (l.id === leadId ? { ...l, status } : l))
    );
    if (isSupabaseConfigured) {
      updateLeadRequestStatus(leadId, status).catch((err) => {
        notify(err instanceof Error ? err.message : t.auth.networkError);
      });
    }
  };

  // Profile & Avatar sync to Supabase Storage "portfolios" + app_users
  const syncProfileToCloud = useCallback(
    async (userId: string, nextProfile: ArtisanProfile) => {
      if (!isSupabaseConfigured || !userId) return;
      try {
        let finalProfile = nextProfile;
        const currentPhoto = getProfilePhoto(nextProfile);
        if (currentPhoto && currentPhoto.startsWith('data:')) {
          const uploaded = await uploadImageToPortfoliosBucket(
            userId,
            'avatar',
            currentPhoto
          );
          finalProfile = {
            ...nextProfile,
            photo: uploaded.publicUrl,
            avatarDataUrl: uploaded.publicUrl,
          };
          setState((prev) => ({
            ...prev,
            profile: {
              ...prev.profile,
              photo: uploaded.publicUrl,
              avatarDataUrl: uploaded.publicUrl,
            },
            saasUsers: syncArtisanToSaasUsers(
              prev.saasUsers,
              userId,
              finalProfile,
              prev.portfolio
            ),
          }));
        }
        const updatedUser = await updateAppUserProfile(userId, finalProfile);
        setState((prev) => ({
          ...prev,
          saasUsers: prev.saasUsers.map((u) =>
            u.id === updatedUser.id
              ? { ...updatedUser, publishedItems: u.publishedItems }
              : u
          ),
        }));
      } catch (err) {
        notify(err instanceof Error ? err.message : t.auth.networkError);
      }
    },
    [notify, t.auth.networkError]
  );

  const handleSaveProfile = (profile: ArtisanProfile) => {
    const userId = state.currentUserId;
    setState((prev) => ({
      ...prev,
      profile,
      saasUsers: syncArtisanToSaasUsers(
        prev.saasUsers,
        prev.currentUserId,
        profile,
        prev.portfolio
      ),
      isBlankMode: profile.businessName.trim() ? false : prev.isBlankMode,
    }));
    void syncProfileToCloud(userId, profile);
  };

  const handleUpdateProfilePatch = (patch: Partial<ArtisanProfile>) => {
    const userId = state.currentUserId;
    const nextProfile = { ...state.profile, ...patch };
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, ...patch },
      saasUsers: syncArtisanToSaasUsers(
        prev.saasUsers,
        prev.currentUserId,
        { ...prev.profile, ...patch },
        prev.portfolio
      ),
    }));
    void syncProfileToCloud(userId, nextProfile);
  };

  const handleToggleAvatarOnPdf = (showAvatarOnPdf: boolean) => {
    handleUpdateProfilePatch({ showAvatarOnPdf });
  };

  const handleOpenPortfolio = () => {
    setPortfolioPrefill(null);
    setActiveTab('portfolio');
  };

  // Portfolio CRUD synced with Supabase Storage "portfolios" + portfolio_items
  const handleAddPortfolioItem = (item: PortfolioItem): boolean => {
    if (!isProActive && userPortfolioCount >= FREE_PORTFOLIO_LIMIT) {
      openUpgradeModal('portfolio');
      return false;
    }
    if (isProActive && userPortfolioCount >= PRO_PORTFOLIO_LIMIT) {
      notify(t.portfolio.proLimitReached(PRO_PORTFOLIO_LIMIT));
      return false;
    }

    const userId = state.currentUserId;
    setState((prev) => {
      const nextPortfolio = [item, ...prev.portfolio];
      return {
        ...prev,
        portfolio: nextPortfolio,
        saasUsers: syncArtisanToSaasUsers(
          prev.saasUsers,
          prev.currentUserId,
          prev.profile,
          nextPortfolio
        ),
      };
    });
    notify(
      item.sourceSiteId ? t.portfolio.addedFromSite : t.portfolio.addedSuccess
    );

    if (isSupabaseConfigured && userId) {
      (async () => {
        try {
          let finalItem: PortfolioItem = {
            ...item,
            wilaya: item.wilaya || state.profile.address.trim() || undefined,
            sortOrder: typeof item.sortOrder === 'number' ? item.sortOrder : 0,
            isPublished: item.isPublished !== false,
            isDemo: false,
          };
          if (finalItem.imageUrl && finalItem.imageUrl.startsWith('data:')) {
            const uploaded = await uploadImageToPortfoliosBucket(
              userId,
              'items',
              finalItem.imageUrl
            );
            finalItem = {
              ...finalItem,
              imageUrl: uploaded.publicUrl,
              storagePath: uploaded.storagePath,
            };
          }
          const persisted = await upsertPortfolioItemInDb(userId, finalItem, 'insert');
          const mergedItem: PortfolioItem = { ...persisted, stage: finalItem.stage };
          setState((prev) => {
            const nextPortfolio = prev.portfolio.map((p) =>
              p.id === item.id ? mergedItem : p
            );
            return {
              ...prev,
              portfolio: nextPortfolio,
              saasUsers: syncArtisanToSaasUsers(
                prev.saasUsers,
                prev.currentUserId,
                prev.profile,
                nextPortfolio
              ),
            };
          });
        } catch (err) {
          setState((prev) => {
            const nextPortfolio = prev.portfolio.filter((p) => p.id !== item.id);
            return {
              ...prev,
              portfolio: nextPortfolio,
              saasUsers: syncArtisanToSaasUsers(
                prev.saasUsers,
                prev.currentUserId,
                prev.profile,
                nextPortfolio
              ),
            };
          });
          notify(err instanceof Error ? err.message : t.auth.networkError);
        }
      })();
    }

    return true;
  };

  const handleUpdatePortfolioItem = (updated: PortfolioItem) => {
    const userId = state.currentUserId;
    setState((prev) => {
      const nextPortfolio = prev.portfolio.map((p) =>
        p.id === updated.id ? updated : p
      );
      return {
        ...prev,
        portfolio: nextPortfolio,
        saasUsers: syncArtisanToSaasUsers(
          prev.saasUsers,
          prev.currentUserId,
          prev.profile,
          nextPortfolio
        ),
      };
    });
    notify(t.portfolio.updatedSuccess);

    if (isSupabaseConfigured && userId) {
      (async () => {
        try {
          let finalItem: PortfolioItem = {
            ...updated,
            wilaya: updated.wilaya || state.profile.address.trim() || undefined,
            sortOrder: typeof updated.sortOrder === 'number' ? updated.sortOrder : 0,
            isPublished: updated.isPublished !== false,
            isDemo: false,
          };
          if (finalItem.imageUrl && finalItem.imageUrl.startsWith('data:')) {
            const uploaded = await uploadImageToPortfoliosBucket(
              userId,
              'items',
              finalItem.imageUrl
            );
            finalItem = {
              ...finalItem,
              imageUrl: uploaded.publicUrl,
              storagePath: uploaded.storagePath,
            };
          }
          const persisted = await upsertPortfolioItemInDb(userId, finalItem, 'update');
          const mergedItem: PortfolioItem = { ...persisted, stage: finalItem.stage };
          setState((prev) => {
            const nextPortfolio = prev.portfolio.map((p) =>
              p.id === updated.id ? mergedItem : p
            );
            return {
              ...prev,
              portfolio: nextPortfolio,
              saasUsers: syncArtisanToSaasUsers(
                prev.saasUsers,
                prev.currentUserId,
                prev.profile,
                nextPortfolio
              ),
            };
          });
        } catch (err) {
          notify(err instanceof Error ? err.message : t.auth.networkError);
        }
      })();
    }
  };

  const handleDeletePortfolioItem = (itemId: string) => {
    const target = state.portfolio.find((p) => p.id === itemId);
    setState((prev) => {
      const nextPortfolio = prev.portfolio.filter((p) => p.id !== itemId);
      return {
        ...prev,
        portfolio: nextPortfolio,
        saasUsers: syncArtisanToSaasUsers(
          prev.saasUsers,
          prev.currentUserId,
          prev.profile,
          nextPortfolio
        ),
      };
    });
    notify(t.portfolio.deletedSuccess);

    if (isSupabaseConfigured && target) {
      deletePortfolioItemInDb(itemId, target.storagePath, target.imageUrl).catch((err) => {
        notify(err instanceof Error ? err.message : t.auth.networkError);
      });
    }
  };

  const handleAddSiteToPortfolio = (site: Site, preferredPhotoUrl?: string) => {
    if (!isProActive && userPortfolioCount >= FREE_PORTFOLIO_LIMIT) {
      openUpgradeModal('portfolio');
      return;
    }
    if (isProActive && userPortfolioCount >= PRO_PORTFOLIO_LIMIT) {
      notify(t.portfolio.proLimitReached(PRO_PORTFOLIO_LIMIT));
      return;
    }
    const chosenPhoto = preferredPhotoUrl
      ? site.photos.find((p) => p.dataUrl === preferredPhotoUrl)
      : site.photos.find((p) => p.stage === 'after') || site.photos[0];
    const client = state.clients.find((c) => c.id === site.clientId);
    const titleWithCity = site.address
      ? `${site.title} — ${site.address}`
      : client?.city
      ? `${site.title} — ${client.city}`
      : site.title;
    setPortfolioPrefill({
      siteId: site.id,
      title: titleWithCity,
      category: inferDefaultCategory(),
      description: site.notes.trim(),
      imageUrl: preferredPhotoUrl || chosenPhoto?.dataUrl,
      stage: chosenPhoto?.stage === 'before' ? 'before' : 'after',
    });
    setActiveTab('dashboard');
  };

  const handleResetDemo = () => {
    setState((prev) => ({
      ...prev,
      profile: {
        ...SEED_STATE.profile,
        photo: prev.profile.photo,
        avatarDataUrl: prev.profile.avatarDataUrl,
      },
      clients: SEED_STATE.clients,
      quotes: SEED_STATE.quotes,
      sites: SEED_STATE.sites,
      payments: SEED_STATE.payments,
      catalog: DEFAULT_CATALOG,
      userQuotesCreated: 0,
      isBlankMode: false,
    }));
  };

  const handleResetAllBlank = () => {
    const existingItems = [...state.portfolio];
    const emptyProfile: ArtisanProfile = {
      businessName: '',
      specialty: '',
      phone: '',
      address: '',
      nif: undefined,
      nis: undefined,
      ccpRip: undefined,
      accountHolder: undefined,
      photo: undefined,
      avatarDataUrl: undefined,
      showAvatarOnPdf: true,
      defaultDepositPercent: 40,
    };

    setState((prev) => ({
      ...prev,
      profile: emptyProfile,
      clients: [],
      quotes: [],
      sites: [],
      payments: [],
      portfolio: [],
      userQuotesCreated: 0,
      isBlankMode: true,
      saasUsers: syncArtisanToSaasUsers(
        prev.saasUsers,
        prev.currentUserId,
        emptyProfile,
        []
      ),
    }));

    if (isSupabaseConfigured && state.currentUserId) {
      void updateAppUserProfile(state.currentUserId, emptyProfile).catch(() => {});
      for (const item of existingItems) {
        void deletePortfolioItemInDb(item.id, item.storagePath, item.imageUrl).catch(() => {});
      }
    }

    setActiveTab('dashboard');
    notify(t.settings.resetAllSuccess);
  };

  const handleResetTrial = () => {
    setState((prev) => ({ ...prev, userQuotesCreated: 0 }));
  };

  const handleLogout = () => {
    clearSession();
    hydratedArtisanIdRef.current = null;
    setCcpPayments([]);
    setArtisanLeads([]);
    setState((prev) => ({
      ...createInitialMemoryState(),
      language: prev.language,
      whatsappLang: prev.whatsappLang,
    }));
    setSettingsOpen(false);
    setUpgradeOpen(false);
    setGuideOpen(false);
    notify(t.auth.loggedOutToast);
  };

  // CCP Payment Proof submission -> Supabase ccp_payments + app_users
  const handleSubmitPaymentProof = async (payload: {
    planDays: PlanDurationDays;
    amountDzd: number;
    email?: string;
    ccpReference?: string;
  }) => {
    const { user: updatedUser } = await submitCcpPaymentProof({
      user: currentUser,
      planDays: payload.planDays,
      amountDzd: payload.amountDzd,
      email: payload.email,
      ccpReference: payload.ccpReference,
    });
    setState((prev) => ({
      ...prev,
      saasUsers: prev.saasUsers.map((u) =>
        u.id === updatedUser.id
          ? { ...updatedUser, publishedItems: u.publishedItems }
          : u
      ),
    }));
  };

  // Super Admin review & subscription controls -> Supabase
  const handleReviewCcpPayment = async (
    payment: CcpPaymentRequest,
    decision: 'approved' | 'rejected',
    days: PlanDurationDays,
    adminNote?: string
  ) => {
    const result = await reviewCcpPayment({
      payment,
      decision,
      days,
      adminNote,
      activatedBy: currentUser?.username,
    });
    setCcpPayments((prev) =>
      prev.map((p) => (p.id === result.payment.id ? result.payment : p))
    );
    setState((prev) => ({
      ...prev,
      saasUsers: prev.saasUsers.map((u) =>
        u.id === result.user.id ? result.user : u
      ),
    }));
  };

  const handleAdminActivateUser = async (
    userId: string,
    days: PlanDurationDays,
    ccpReference?: string
  ) => {
    const updatedUser = await updateAppUserSubscription({
      userId,
      status: 'active_pro',
      planDays: days,
      ccpReference,
      activatedBy: currentUser?.username,
    });
    setState((prev) => ({
      ...prev,
      saasUsers: prev.saasUsers.map((u) =>
        u.id === updatedUser.id ? updatedUser : u
      ),
    }));
  };

  const handleAdminSetPendingUser = async (
    userId: string,
    ccpReference?: string
  ) => {
    const updatedUser = await updateAppUserSubscription({
      userId,
      status: 'pending_verification',
      ccpReference,
    });
    setState((prev) => ({
      ...prev,
      saasUsers: prev.saasUsers.map((u) =>
        u.id === updatedUser.id ? updatedUser : u
      ),
    }));
  };

  const handleAdminResetUserToTest = async (userId: string) => {
    const updatedUser = await updateAppUserSubscription({
      userId,
      status: 'free_test',
    });
    setState((prev) => ({
      ...prev,
      saasUsers: prev.saasUsers.map((u) =>
        u.id === updatedUser.id ? updatedUser : u
      ),
    }));
  };

  const handleAdminSuspendUser = async (userId: string) => {
    const updatedUser = await updateAppUserSubscription({
      userId,
      status: 'expired',
    });
    setState((prev) => ({
      ...prev,
      saasUsers: prev.saasUsers.map((u) =>
        u.id === updatedUser.id ? updatedUser : u
      ),
    }));
  };

  const handleRequestNewQuote = (presetClientId: string | null = null) => {
    if (!isProActive && state.userQuotesCreated >= FREE_QUOTE_LIMIT) {
      openUpgradeModal('quotes');
      return;
    }
    setQuoteClientIntent(presetClientId);
    setQuoteNewIntent(true);
    setActiveTab('quotes');
  };

  const navItems: Array<{
    id: TabId;
    label: string;
    sidebarLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'dashboard', label: t.nav.dashboard, sidebarLabel: t.nav.dashboard, icon: LayoutDashboard },
    { id: 'portfolio', label: t.nav.portfolio, sidebarLabel: t.nav.portfolio, icon: Images },
    { id: 'clients', label: t.nav.clients, sidebarLabel: t.nav.clients, icon: Users },
    { id: 'quotes', label: t.nav.quotes, sidebarLabel: t.nav.quotesLong, icon: FileText },
    { id: 'sites', label: t.nav.sites, sidebarLabel: t.nav.sites, icon: HardHat },
    { id: 'payments', label: t.nav.payments, sidebarLabel: t.nav.paymentsLong, icon: Wallet },
  ];

  const consumePortfolioPrefill = useCallback(() => {
    setPortfolioPrefill(null);
  }, []);

  const consumeQuoteIntent = useCallback(() => {
    setQuoteNewIntent(false);
    setQuoteClientIntent(null);
    setQuoteSelectIntent(null);
  }, []);

  const consumeSiteIntent = useCallback(() => {
    setSiteSelectIntent(null);
  }, []);

  const consumeRemindIntent = useCallback(() => {
    setRemindQuoteIntent(null);
  }, []);

  const profilePhoto = getProfilePhoto(state.profile);
  const displayArtisanName =
    state.profile.businessName.trim() || t.settings.newArtisanDisplayName;
  const displaySpecialty = state.profile.specialty.trim() || t.dashboard.subtitle;

  // Standalone public client showcase mode (?view=portfolio&id=... / ?p=...)
  if (publicRoute.isPublicMode) {
    return (
      <PublicPortfolioView
        data={publicData}
        isLoading={publicLoading}
        initialLanguage="fr"
      />
    );
  }

  // Session revalidation gate before showing login screen
  if (sessionRestoring) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-slate-600">
          <Loader2 className="w-7 h-7 animate-spin text-[#F97316]" />
          <p className="text-sm font-semibold text-[#1E293B]">ChantierPro DZ</p>
        </div>
      </div>
    );
  }

  // Unauthenticated gate: Supabase app_users login / register
  if (!state.isAuthenticated) {
    return (
      <>
        <OfflineBanner lang={state.language} />
        <AuthScreen
          lang={state.language}
          onToggleLanguage={toggleLanguage}
          onAuthenticated={handleAuthenticated}
        />
        <Toast message={toast} />
      </>
    );
  }

  // Dedicated Space 1: Super Admin Dashboard
  if (state.activeSpace === 'super_admin') {
    return (
      <>
        <OfflineBanner lang={state.language} />
        <SuperAdminView
          lang={state.language}
          users={state.saasUsers}
          ccpPayments={ccpPayments}
          currentUserId={state.currentUserId}
          isLoading={adminLoading}
          onRefresh={refreshAdminData}
          onToggleLanguage={toggleLanguage}
          onReviewPayment={handleReviewCcpPayment}
          onActivateUser={handleAdminActivateUser}
          onSetPendingUser={handleAdminSetPendingUser}
          onResetUserToTest={handleAdminResetUserToTest}
          onSuspendUser={handleAdminSuspendUser}
          onLogout={handleLogout}
          onNotify={notify}
        />
        <Toast message={toast} />
      </>
    );
  }

  // Dedicated Space 2: Client / Particulier 3-tab Workspace
  if (state.activeSpace === 'particulier') {
    return (
      <>
        <OfflineBanner lang={state.language} />
        <ClientDirectoryView
          lang={state.language}
          currentUser={currentUser}
          onToggleLanguage={toggleLanguage}
          onLogout={handleLogout}
          onNotify={notify}
        />
        <Toast message={toast} />
      </>
    );
  }

  // Dedicated Space 3: Artisan SaaS Workspace
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] flex flex-col lg:flex-row">
      {/* Desktop Sidebar Rail */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:start-0 bg-[#1E293B] text-white z-30">
        <div className="px-6 py-5 border-b border-white/10 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#F97316] flex items-center justify-center shrink-0">
            <HardHat className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0">
            <span className="block text-base font-extrabold tracking-tight whitespace-nowrap truncate leading-tight">
              ChantierPro DZ
            </span>
            <span className="block text-[11px] text-slate-300 truncate leading-tight">
              {t.saas.roleArtisan} · @{currentUser.username}
            </span>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full min-h-[46px] px-4 py-2.5 rounded-xl flex items-center gap-3 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#F97316] text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span>{item.sidebarLabel}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-2.5">
          {/* SaaS Subscription / Version Test Card */}
          <button
            type="button"
            onClick={() =>
              openUpgradeModal(
                !isProActive && state.userQuotesCreated >= FREE_QUOTE_LIMIT
                  ? 'quotes'
                  : 'manual'
              )
            }
            className="w-full text-start px-3 py-2.5 rounded-xl bg-white/8 hover:bg-white/12 transition-colors cursor-pointer space-y-1.5"
          >
            <div className="flex items-center justify-between text-[11px] font-semibold">
              <span
                className={`flex items-center gap-1 ${
                  isProActive ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                <Crown className="w-3.5 h-3.5 shrink-0" />
                {isProActive
                  ? t.saas.statuses.active_pro
                  : currentUser.status === 'pending_verification'
                  ? t.saas.statuses.pending_verification
                  : t.trial.badge}
              </span>
              <span className="text-slate-300 tabular-nums">
                {isProActive
                  ? '∞'
                  : `${Math.min(state.userQuotesCreated, FREE_QUOTE_LIMIT)} / ${FREE_QUOTE_LIMIT}`}
              </span>
            </div>
            {!isProActive && (
              <div className="w-full h-1 rounded-full bg-white/15 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    state.userQuotesCreated >= FREE_QUOTE_LIMIT
                      ? 'bg-red-400'
                      : 'bg-[#F97316]'
                  }`}
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round((state.userQuotesCreated / FREE_QUOTE_LIMIT) * 100)
                    )}%`,
                  }}
                />
              </div>
            )}
            <p className="text-[11px] text-slate-300 truncate">
              {isProActive
                ? currentUser.expiresAt || t.saas.proActiveLifetime
                : t.trial.upgradeCta}
            </p>
          </button>

          <PWAInstallButton lang={state.language} variant="sidebar" />
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={toggleLanguage}
              className="min-h-[42px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Languages className="w-4 h-4 shrink-0" />
              <span>{state.language === 'fr' ? 'العربية' : 'FR'}</span>
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="min-h-[42px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Settings className="w-4 h-4 shrink-0" />
              <span>{t.settings.title}</span>
            </button>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full min-h-[40px] px-3 rounded-xl bg-white/8 hover:bg-white/15 text-xs font-semibold text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
            <span>{t.auth.logout}</span>
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="w-full text-start pt-2 px-1 flex items-center gap-2.5 hover:opacity-90 cursor-pointer"
          >
            <ArtisanAvatar
              photo={profilePhoto}
              name={displayArtisanName}
              sizeClass="w-9 h-9"
              textClass="text-xs"
              className="border border-white/25"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">
                {displayArtisanName}
              </p>
              <p className="text-[11px] text-slate-400 truncate">
                {displaySpecialty}
              </p>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0 lg:ps-64">
        <OfflineBanner lang={state.language} />

        {/* Desktop Main Header Bar */}
        <header className="no-print hidden lg:flex sticky top-0 z-20 h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-8 items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="flex items-center gap-3 min-w-0 text-start hover:opacity-90 cursor-pointer"
              title={t.settings.title}
            >
              <ArtisanAvatar
                photo={profilePhoto}
                name={displayArtisanName}
                sizeClass="w-10 h-10"
                textClass="text-sm"
                className="border border-slate-200"
              />
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#1E293B] truncate leading-tight">
                  {displayArtisanName}
                </p>
                <p className="text-xs text-slate-500 truncate leading-tight">
                  {displaySpecialty}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                openUpgradeModal(
                  !isProActive && state.userQuotesCreated >= FREE_QUOTE_LIMIT
                    ? 'quotes'
                    : 'manual'
                )
              }
              className={`ms-2 min-h-[34px] px-3 rounded-lg border text-xs font-semibold flex items-center gap-1.5 tabular-nums transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isProActive
                  ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-900'
              }`}
            >
              <Crown
                className={`w-3.5 h-3.5 shrink-0 ${
                  isProActive ? 'text-emerald-600' : 'text-[#F97316]'
                }`}
              />
              {isProActive ? (
                <span>{t.saas.statuses.active_pro}</span>
              ) : currentUser.status === 'pending_verification' ? (
                <span>{t.saas.statuses.pending_verification}</span>
              ) : (
                <>
                  <span>{t.trial.badge}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {Math.min(state.userQuotesCreated, FREE_QUOTE_LIMIT)} /{' '}
                    {FREE_QUOTE_LIMIT}
                  </span>
                </>
              )}
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="min-h-[38px] px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-[#1E293B] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Settings className="w-3.5 h-3.5 shrink-0" />
              <span>{t.settings.title}</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[38px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
              <span>{t.auth.logout}</span>
            </button>
          </div>
        </header>

        {/* Mobile Compact Top Bar */}
        <header className="no-print lg:hidden sticky top-0 z-30 h-14 bg-[#1E293B] text-white px-3.5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className="flex items-center gap-2 min-w-0 cursor-pointer text-start"
          >
            <ArtisanAvatar
              photo={profilePhoto}
              name={displayArtisanName}
              sizeClass="w-9 h-9"
              textClass="text-xs"
              className="border border-[#F97316]"
            />
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-extrabold tracking-tight truncate leading-tight">
                {displayArtisanName}
              </p>
              <p className="text-[10px] text-slate-300 truncate leading-tight">
                ChantierPro DZ
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() =>
                openUpgradeModal(
                  !isProActive && state.userQuotesCreated >= FREE_QUOTE_LIMIT
                    ? 'quotes'
                    : 'manual'
                )
              }
              className={`min-h-[36px] px-2 rounded-lg text-[11px] font-bold tabular-nums transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isProActive
                  ? 'bg-emerald-500/25 text-emerald-200'
                  : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-200'
              }`}
              aria-label={t.trial.upgradeCta}
            >
              {isProActive
                ? 'Pro'
                : currentUser.status === 'pending_verification'
                ? '⏳'
                : t.trial.shortCounter(
                    Math.min(state.userQuotesCreated, FREE_QUOTE_LIMIT),
                    FREE_QUOTE_LIMIT
                  )}
            </button>
            <button
              type="button"
              onClick={toggleLanguage}
              className="min-h-[38px] px-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
              aria-label="Changer de langue"
            >
              {state.language === 'fr' ? 'عربي' : 'FR'}
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="min-h-[42px] min-w-[42px] rounded-lg hover:bg-white/15 text-white flex items-center justify-center transition-colors cursor-pointer"
              aria-label={t.settings.title}
            >
              <Settings className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[42px] min-w-[42px] rounded-lg hover:bg-white/15 text-white flex items-center justify-center transition-colors cursor-pointer"
              aria-label={t.auth.logout}
              title={t.auth.logout}
            >
              <LogOut className="w-5 h-5 text-[#F97316]" />
            </button>
          </div>
        </header>

        {/* Scrollable Screen Container */}
        <main className="no-print flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-24 lg:pb-10">
          {activeTab === 'dashboard' && (
            <DashboardView
              state={state}
              leads={artisanLeads}
              onUpdateLeadStatus={handleUpdateLeadStatus}
              prefillFromSite={portfolioPrefill}
              onConsumePrefill={consumePortfolioPrefill}
              onAddPortfolioItem={handleAddPortfolioItem}
              onUpdatePortfolioItem={handleUpdatePortfolioItem}
              onDeletePortfolioItem={handleDeletePortfolioItem}
              onQuotaExceeded={() => openUpgradeModal('portfolio')}
              onNotify={notify}
              onNewQuote={() => handleRequestNewQuote(null)}
              onNavigate={setActiveTab}
              onOpenSite={(siteId) => {
                setSiteSelectIntent(siteId);
                setActiveTab('sites');
              }}
              onOpenQuote={(quoteId) => {
                setQuoteSelectIntent(quoteId);
                setActiveTab('quotes');
              }}
              onRemindQuote={(quoteId) => {
                setRemindQuoteIntent(quoteId);
                setActiveTab('payments');
              }}
              onOpenGuide={() => setGuideOpen(true)}
              onOpenUpgrade={() =>
                openUpgradeModal(
                  !isProActive && state.userQuotesCreated >= FREE_QUOTE_LIMIT
                    ? 'quotes'
                    : 'manual'
                )
              }
              onOpenSettings={() => setSettingsOpen(true)}
            />
          )}

          {activeTab === 'portfolio' && <MonPortfolioView state={state} />}

          {activeTab === 'clients' && (
            <ClientsView
              state={state}
              onSaveClient={handleSaveClient}
              onDeleteClient={handleDeleteClient}
              onCreateQuoteForClient={(clientId) => handleRequestNewQuote(clientId)}
              onOpenQuote={(quoteId) => {
                setQuoteSelectIntent(quoteId);
                setActiveTab('quotes');
              }}
            />
          )}

          {activeTab === 'quotes' && (
            <QuotesView
              state={state}
              initialOpenNew={quoteNewIntent}
              initialClientId={quoteClientIntent}
              initialSelectedQuoteId={quoteSelectIntent}
              onConsumeInitialIntent={consumeQuoteIntent}
              onSaveQuote={handleSaveQuote}
              onDeleteQuote={handleDeleteQuote}
              onDuplicateQuote={handleDuplicateQuote}
              onSaveClient={handleSaveClient}
              onConvertToInvoice={handleConvertToInvoice}
              onUpdateQuoteStatus={handleUpdateQuoteStatus}
              onOpenOrCreateSite={createOrOpenSiteForQuote}
              onChangeWhatsappLang={handleChangeWhatsappLang}
              onAddFavoriteLine={handleAddFavoriteLine}
              onToggleCatalogFavorite={handleToggleCatalogFavorite}
              onDeleteCustomCatalogItem={handleDeleteCustomCatalogItem}
              onToggleAvatarOnPdf={handleToggleAvatarOnPdf}
              onQuotaExceeded={() => openUpgradeModal('quotes')}
              onNotify={notify}
            />
          )}

          {activeTab === 'sites' && (
            <SitesView
              state={state}
              initialSelectedSiteId={siteSelectIntent}
              onConsumeInitialSite={consumeSiteIntent}
              onCreateSiteFromQuote={createOrOpenSiteForQuote}
              onUpdateSite={handleUpdateSite}
              onDeleteSite={handleDeleteSite}
              onAddSiteToPortfolio={handleAddSiteToPortfolio}
              onNotify={notify}
            />
          )}

          {activeTab === 'payments' && (
            <PaymentsView
              state={state}
              initialRemindQuoteId={remindQuoteIntent}
              onConsumeInitialRemind={consumeRemindIntent}
              onAddPayment={handleAddPayment}
              onDeletePayment={handleDeletePayment}
              onChangeWhatsappLang={handleChangeWhatsappLang}
              onNotify={notify}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          )}
        </main>

        {/* Mobile Fixed 6-Tab Bottom Navigation */}
        <nav
          aria-label="Navigation principale"
          className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
        >
          <div className="grid grid-cols-6 h-16 items-center">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`min-h-[48px] px-0.5 flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                    active ? 'text-[#F97316]' : 'text-slate-500 hover:text-[#1E293B]'
                  }`}
                >
                  <Icon
                    className={`w-[19px] h-[19px] ${active ? 'stroke-[2.4]' : 'stroke-[1.9]'}`}
                  />
                  <span className="text-[9.5px] sm:text-[10px] font-semibold tracking-tight leading-[1.1] text-center max-w-full truncate">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* Settings Modal */}
      {settingsOpen && (
        <SettingsModal
          state={state}
          onSaveProfile={handleSaveProfile}
          onUpdateProfilePatch={handleUpdateProfilePatch}
          onImportState={(next) => {
            setState(next);
          }}
          onResetDemo={handleResetDemo}
          onResetAllBlank={handleResetAllBlank}
          onResetTrial={handleResetTrial}
          onOpenGuide={() => setGuideOpen(true)}
          onOpenPortfolio={() => handleOpenPortfolio()}
          onOpenUpgrade={() =>
            openUpgradeModal(
              !isProActive && state.userQuotesCreated >= FREE_QUOTE_LIMIT
                ? 'quotes'
                : 'manual'
            )
          }
          onLogout={handleLogout}
          onNotify={notify}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {/* User Guide Modal */}
      {guideOpen && (
        <GuideModal
          lang={state.language}
          onOpenSettings={() => setSettingsOpen(true)}
          onClose={() => setGuideOpen(false)}
        />
      )}

      {/* Freemium / Pro Upgrade Modal (Supabase ccp_payments proof flow) */}
      {upgradeOpen && (
        <UpgradeModal
          lang={state.language}
          profile={state.profile}
          currentUser={currentUser}
          usedQuotes={state.userQuotesCreated}
          usedPortfolio={userPortfolioCount}
          reason={upgradeReason}
          onSubmitPaymentProof={handleSubmitPaymentProof}
          onNotify={notify}
          onClose={() => setUpgradeOpen(false)}
        />
      )}

      {/* Toast Feedback */}
      <Toast message={toast} />
    </div>
  );
}
