/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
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
} from 'lucide-react';
import type {
  AccountUser,
  AppState,
  ArtisanProfile,
  CatalogCategory,
  CatalogItem,
  Client,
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
  createBlankState,
  FREE_PORTFOLIO_LIMIT,
  FREE_QUOTE_LIMIT,
  loadAppState,
  saveAppState,
  SEED_STATE,
} from './data/seed';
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
  addDaysToIsoDate,
  getCurrentAccountUser,
  isSubscriptionActivePro,
} from './services/saas';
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
          name: businessName || u.name,
          phone: phone || u.phone,
          specialty: specialty || u.specialty,
          city: city || u.city,
          specialtyOrCity:
            [specialty || u.specialty, city || u.city]
              .filter(Boolean)
              .join(' · ') || u.specialtyOrCity,
          photo: photo || u.photo,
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

  const [state, setState] = useState<AppState>(() => loadAppState());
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

  // Persist to localStorage (only when operating in artisan app mode)
  useEffect(() => {
    if (publicRoute.isPublicMode) return;
    saveAppState(state);
  }, [state, publicRoute.isPublicMode]);

  // Sync HTML lang & dir (RTL for Arabic) in artisan app mode
  useEffect(() => {
    if (publicRoute.isPublicMode) return;
    document.documentElement.lang = state.language;
    document.documentElement.dir = state.language === 'ar' ? 'rtl' : 'ltr';
  }, [state.language, publicRoute.isPublicMode]);

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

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

  // Infer default category from artisan specialty string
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

  // Site handlers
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

  // Settings & Portfolio handlers (auto-publish to Artisan directory entry)
  const handleSaveProfile = (profile: ArtisanProfile) => {
    setState((prev) => {
      const updatedUsers = syncArtisanToSaasUsers(
        prev.saasUsers,
        prev.currentUserId,
        profile,
        prev.portfolio
      );
      const next: AppState = {
        ...prev,
        profile,
        saasUsers: updatedUsers,
        isBlankMode: profile.businessName.trim() ? false : prev.isBlankMode,
      };
      saveAppState(next);
      return next;
    });
  };

  const handleUpdateProfilePatch = (patch: Partial<ArtisanProfile>) => {
    setState((prev) => {
      const nextProfile = { ...prev.profile, ...patch };
      const updatedUsers = syncArtisanToSaasUsers(
        prev.saasUsers,
        prev.currentUserId,
        nextProfile,
        prev.portfolio
      );
      const next: AppState = {
        ...prev,
        profile: nextProfile,
        saasUsers: updatedUsers,
      };
      saveAppState(next);
      return next;
    });
  };

  const handleToggleAvatarOnPdf = (showAvatarOnPdf: boolean) => {
    handleUpdateProfilePatch({ showAvatarOnPdf });
  };

  const handleOpenPortfolio = () => {
    setPortfolioPrefill(null);
    setActiveTab('portfolio');
  };

  const handleAddPortfolioItem = (item: PortfolioItem): boolean => {
    if (!isProActive && userPortfolioCount >= FREE_PORTFOLIO_LIMIT) {
      openUpgradeModal('portfolio');
      return false;
    }
    setState((prev) => {
      const nextPortfolio = [item, ...prev.portfolio];
      const updatedUsers = syncArtisanToSaasUsers(
        prev.saasUsers,
        prev.currentUserId,
        prev.profile,
        nextPortfolio
      );
      return {
        ...prev,
        portfolio: nextPortfolio,
        saasUsers: updatedUsers,
      };
    });
    notify(
      item.sourceSiteId ? t.portfolio.addedFromSite : t.portfolio.addedSuccess
    );
    return true;
  };

  const handleUpdatePortfolioItem = (updated: PortfolioItem) => {
    setState((prev) => {
      const nextPortfolio = prev.portfolio.map((p) =>
        p.id === updated.id ? updated : p
      );
      const updatedUsers = syncArtisanToSaasUsers(
        prev.saasUsers,
        prev.currentUserId,
        prev.profile,
        nextPortfolio
      );
      return {
        ...prev,
        portfolio: nextPortfolio,
        saasUsers: updatedUsers,
      };
    });
    notify(t.portfolio.updatedSuccess);
  };

  const handleDeletePortfolioItem = (itemId: string) => {
    setState((prev) => {
      const nextPortfolio = prev.portfolio.filter((p) => p.id !== itemId);
      const updatedUsers = syncArtisanToSaasUsers(
        prev.saasUsers,
        prev.currentUserId,
        prev.profile,
        nextPortfolio
      );
      return {
        ...prev,
        portfolio: nextPortfolio,
        saasUsers: updatedUsers,
      };
    });
    notify(t.portfolio.deletedSuccess);
  };

  const handleAddSiteToPortfolio = (site: Site, preferredPhotoUrl?: string) => {
    if (!isProActive && userPortfolioCount >= FREE_PORTFOLIO_LIMIT) {
      openUpgradeModal('portfolio');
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
    const demo: AppState = {
      ...SEED_STATE,
      isAuthenticated: true,
      activeSpace: 'artisan',
      userRole: 'artisan',
      language: state.language,
      whatsappLang: state.whatsappLang,
      userQuotesCreated: 0,
      isBlankMode: false,
    };
    saveAppState(demo);
    setState(demo);
  };

  const handleResetAllBlank = () => {
    const blank = createBlankState(state.language, state.whatsappLang);
    saveAppState(blank);
    setState(blank);
    setActiveTab('dashboard');
    notify(t.settings.resetAllSuccess);
  };

  const handleResetTrial = () => {
    setState((prev) => ({ ...prev, userQuotesCreated: 0 }));
  };

  // Authentication & 3-Space Navigation
  const handleLoginSuperAdmin = () => {
    setState((prev) => ({
      ...prev,
      isAuthenticated: true,
      activeSpace: 'super_admin',
    }));
    setSettingsOpen(false);
    setUpgradeOpen(false);
    setGuideOpen(false);
    notify(t.auth.welcomeBack('Rabeh'));
  };

  const handleLoginUser = (user: AccountUser) => {
    setState((prev) => {
      const nextSpace = user.role === 'particulier' ? 'particulier' : 'artisan';
      const switchedArtisan =
        user.role === 'artisan' && user.id !== prev.currentUserId;

      if (!switchedArtisan) {
        return {
          ...prev,
          isAuthenticated: true,
          currentUserId: user.id,
          userRole: user.role,
          activeSpace: nextSpace,
        };
      }

      const isSeedKarim = user.id === SEED_STATE.currentUserId;
      const nextProfile: ArtisanProfile = isSeedKarim
        ? {
            ...SEED_STATE.profile,
            businessName: user.name || SEED_STATE.profile.businessName,
            specialty: user.specialty || SEED_STATE.profile.specialty,
            phone: user.phone || SEED_STATE.profile.phone,
            address: user.city || SEED_STATE.profile.address,
            photo: user.photo ?? SEED_STATE.profile.photo,
            avatarDataUrl: user.photo ?? SEED_STATE.profile.avatarDataUrl,
          }
        : {
            businessName: user.name,
            specialty: user.specialty || '',
            phone: user.phone,
            address: user.city || '',
            photo: user.photo,
            avatarDataUrl: user.photo,
            showAvatarOnPdf: true,
            defaultDepositPercent: 40,
          };

      const nextPortfolio: PortfolioItem[] =
        user.publishedItems && user.publishedItems.length > 0
          ? user.publishedItems.map((item) => ({
              id: item.id,
              title: item.title,
              category: item.category,
              description: item.description,
              stage: item.stage,
              imageUrl: item.imageUrl || '',
              createdAt: item.createdAt || formatTodayISO(),
              isDemo: isSeedKarim,
            }))
          : isSeedKarim
          ? SEED_STATE.portfolio
          : [];

      return {
        ...prev,
        isAuthenticated: true,
        currentUserId: user.id,
        userRole: user.role,
        activeSpace: nextSpace,
        profile: nextProfile,
        portfolio: nextPortfolio,
        clients: isSeedKarim ? SEED_STATE.clients : [],
        quotes: isSeedKarim ? SEED_STATE.quotes : [],
        sites: isSeedKarim ? SEED_STATE.sites : [],
        payments: isSeedKarim ? SEED_STATE.payments : [],
        userQuotesCreated: isSeedKarim ? 0 : 0,
        isBlankMode: false,
      };
    });
    setActiveTab('dashboard');
    setSettingsOpen(false);
    setUpgradeOpen(false);
    setGuideOpen(false);
    notify(t.auth.welcomeBack(user.name || user.username));
  };

  const handleRegisterUser = (newUser: AccountUser) => {
    setState((prev) => {
      const nextSpace =
        newUser.role === 'particulier' ? 'particulier' : 'artisan';
      const enrichedUser: AccountUser =
        newUser.role === 'artisan'
          ? { ...newUser, publishedItems: [] }
          : newUser;

      const baseUpdate: AppState = {
        ...prev,
        isAuthenticated: true,
        currentUserId: enrichedUser.id,
        userRole: enrichedUser.role,
        activeSpace: nextSpace,
        saasUsers: [enrichedUser, ...prev.saasUsers],
      };

      if (enrichedUser.role !== 'artisan') {
        return baseUpdate;
      }

      return {
        ...baseUpdate,
        profile: {
          businessName: enrichedUser.name,
          specialty: enrichedUser.specialty || '',
          phone: enrichedUser.phone,
          address: enrichedUser.city || '',
          showAvatarOnPdf: true,
          defaultDepositPercent: 40,
        },
        portfolio: [],
        clients: [],
        quotes: [],
        sites: [],
        payments: [],
        userQuotesCreated: 0,
        isBlankMode: false,
      };
    });
    setActiveTab('dashboard');
    setSettingsOpen(false);
    setUpgradeOpen(false);
    setGuideOpen(false);
    notify(t.auth.accountCreated);
  };

  const handleLogout = () => {
    setState((prev) => ({
      ...prev,
      isAuthenticated: false,
    }));
    setSettingsOpen(false);
    setUpgradeOpen(false);
    setGuideOpen(false);
    notify(t.auth.loggedOutToast);
  };

  const handleSubmitPaymentProof = (payload: {
    planDays: PlanDurationDays;
    email?: string;
    ccpReference?: string;
  }) => {
    const today = formatTodayISO();
    setState((prev) => {
      const exists = prev.saasUsers.some((u) => u.id === prev.currentUserId);
      const updatedUsers = exists
        ? prev.saasUsers.map((u) =>
            u.id === prev.currentUserId
              ? {
                  ...u,
                  status: 'pending_verification' as const,
                  planDays: payload.planDays,
                  email: payload.email || u.email,
                  ccpReference: payload.ccpReference || u.ccpReference,
                  proofSubmittedAt: today,
                }
              : u
          )
        : [
            {
              ...getCurrentAccountUser(prev),
              status: 'pending_verification' as const,
              planDays: payload.planDays,
              email: payload.email,
              ccpReference: payload.ccpReference,
              proofSubmittedAt: today,
            },
            ...prev.saasUsers,
          ];
      return { ...prev, saasUsers: updatedUsers };
    });
  };

  const handleAdminActivateUser = (
    userId: string,
    days: PlanDurationDays,
    ccpReference?: string
  ) => {
    const today = formatTodayISO();
    const expiresAt =
      days === 'unlimited' ? undefined : addDaysToIsoDate(today, days);
    setState((prev) => ({
      ...prev,
      saasUsers: prev.saasUsers.map((u) =>
        u.id === userId
          ? {
              ...u,
              status: 'active_pro',
              planDays: days,
              ccpReference: ccpReference || u.ccpReference,
              activatedAt: today,
              expiresAt,
            }
          : u
      ),
    }));
  };

  const handleAdminSetPendingUser = (userId: string, ccpReference?: string) => {
    const today = formatTodayISO();
    setState((prev) => ({
      ...prev,
      saasUsers: prev.saasUsers.map((u) =>
        u.id === userId
          ? {
              ...u,
              status: 'pending_verification',
              ccpReference: ccpReference || u.ccpReference,
              proofSubmittedAt: u.proofSubmittedAt || today,
            }
          : u
      ),
    }));
  };

  const handleAdminResetUserToTest = (userId: string) => {
    setState((prev) => ({
      ...prev,
      saasUsers: prev.saasUsers.map((u) =>
        u.id === userId
          ? {
              ...u,
              status: 'free_test',
              activatedAt: undefined,
              expiresAt: undefined,
            }
          : u
      ),
      userQuotesCreated:
        userId === prev.currentUserId ? 0 : prev.userQuotesCreated,
    }));
  };

  const handleAdminSuspendUser = (userId: string) => {
    setState((prev) => ({
      ...prev,
      saasUsers: prev.saasUsers.map((u) =>
        u.id === userId ? { ...u, status: 'expired' } : u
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

  // Standalone public client showcase mode (?view=portfolio / #/portfolio-public / ?p=...)
  if (publicRoute.isPublicMode) {
    return (
      <PublicPortfolioView
        data={publicData}
        isLoading={publicLoading}
        initialLanguage="fr"
      />
    );
  }

  // Unauthenticated gate: Login / Register (Artisan, Client, or exact Super Admin)
  if (!state.isAuthenticated) {
    return (
      <>
        <OfflineBanner lang={state.language} />
        <AuthScreen
          lang={state.language}
          users={state.saasUsers}
          onToggleLanguage={toggleLanguage}
          onLoginSuperAdmin={handleLoginSuperAdmin}
          onLoginUser={handleLoginUser}
          onRegisterUser={handleRegisterUser}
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
          currentUserId={state.currentUserId}
          onToggleLanguage={toggleLanguage}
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
          state={state}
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
            saveAppState(next);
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

      {/* Freemium / Pro Upgrade Modal (CCP / BaridiMob proof flow) */}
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
