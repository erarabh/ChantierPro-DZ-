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
} from 'lucide-react';
import type {
  AppState,
  ArtisanProfile,
  CatalogCategory,
  CatalogItem,
  Client,
  Payment,
  PortfolioItem,
  PortfolioStage,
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
  loadAppState,
  saveAppState,
  SEED_STATE,
} from './data/seed';
import { getTranslations } from './i18n';
import { formatTodayISO, generateId, nextDocumentNumber } from './utils/format';
import { DashboardView } from './components/DashboardView';
import { ClientsView } from './components/ClientsView';
import { QuotesView } from './components/QuotesView';
import { SitesView } from './components/SitesView';
import { PaymentsView } from './components/PaymentsView';
import { SettingsModal } from './components/SettingsModal';
import { GuideModal } from './components/GuideModal';
import { UpgradeModal, type UpgradeReason } from './components/UpgradeModal';
import { PortfolioModal } from './components/PortfolioModal';
import { OfflineBanner, PWAInstallButton } from './components/PWAInstallButton';
import { Toast } from './components/Toast';

export default function App() {
  const [state, setState] = useState<AppState>(() => loadAppState());
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [upgradeReason, setUpgradeReason] = useState<UpgradeReason>('manual');
  const [portfolioOpen, setPortfolioOpen] = useState(false);
  const [portfolioTab, setPortfolioTab] = useState<'gallery' | 'pro_card'>('gallery');
  const [portfolioPrefill, setPortfolioPrefill] = useState<{
    siteId: string;
    title: string;
    category: CatalogCategory;
    description: string;
    imageUrl?: string;
    stage?: PortfolioStage;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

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

  // Persist to localStorage
  useEffect(() => {
    saveAppState(state);
  }, [state]);

  // Sync HTML lang & dir (RTL for Arabic)
  useEffect(() => {
    document.documentElement.lang = state.language;
    document.documentElement.dir = state.language === 'ar' ? 'rtl' : 'ltr';
  }, [state.language]);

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
    if (isNew && state.userQuotesCreated >= FREE_QUOTE_LIMIT) {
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
    if (state.userQuotesCreated >= FREE_QUOTE_LIMIT) {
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

  // Settings & Portfolio handlers
  const handleSaveProfile = (profile: ArtisanProfile) => {
    setState((prev) => ({ ...prev, profile }));
  };

  const handleToggleAvatarOnPdf = (showAvatarOnPdf: boolean) => {
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, showAvatarOnPdf },
    }));
  };

  const handleOpenPortfolio = (tab: 'gallery' | 'pro_card' = 'gallery') => {
    setPortfolioPrefill(null);
    setPortfolioTab(tab);
    setPortfolioOpen(true);
  };

  const handleAddPortfolioItem = (item: PortfolioItem): boolean => {
    if (userPortfolioCount >= FREE_PORTFOLIO_LIMIT) {
      openUpgradeModal('portfolio');
      return false;
    }
    setState((prev) => ({
      ...prev,
      portfolio: [item, ...prev.portfolio],
    }));
    notify(
      item.sourceSiteId ? t.portfolio.addedFromSite : t.portfolio.addedSuccess
    );
    return true;
  };

  const handleDeletePortfolioItem = (itemId: string) => {
    setState((prev) => ({
      ...prev,
      portfolio: prev.portfolio.filter((p) => p.id !== itemId),
    }));
    notify(t.portfolio.deletedSuccess);
  };

  const handleAddSiteToPortfolio = (site: Site, preferredPhotoUrl?: string) => {
    if (userPortfolioCount >= FREE_PORTFOLIO_LIMIT) {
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
    setPortfolioTab('gallery');
    setPortfolioOpen(true);
  };

  const handleResetDemo = () => {
    setState({ ...SEED_STATE, language: state.language, userQuotesCreated: 0 });
  };

  const handleResetTrial = () => {
    setState((prev) => ({ ...prev, userQuotesCreated: 0 }));
  };

  const handleRequestNewQuote = (presetClientId: string | null = null) => {
    if (state.userQuotesCreated >= FREE_QUOTE_LIMIT) {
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
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    { id: 'clients', label: t.nav.clients, icon: Users },
    { id: 'quotes', label: t.nav.quotes, icon: FileText },
    { id: 'sites', label: t.nav.sites, icon: HardHat },
    { id: 'payments', label: t.nav.payments, icon: Wallet },
  ];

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

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] flex flex-col lg:flex-row">
      {/* Desktop Sidebar Rail */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:start-0 bg-[#1E293B] text-white z-30">
        <div className="px-6 py-5 border-b border-white/10 flex items-center gap-3">
          {state.profile.avatarDataUrl ? (
            <img
              src={state.profile.avatarDataUrl}
              alt={state.profile.businessName}
              className="w-9 h-9 rounded-xl object-cover border border-[#F97316] shrink-0 bg-white"
            />
          ) : (
            <div className="w-9 h-9 rounded-xl bg-[#F97316] flex items-center justify-center shrink-0">
              <HardHat className="w-5 h-5 text-white" />
            </div>
          )}
          <span className="text-lg font-extrabold tracking-tight whitespace-nowrap truncate">
            ChantierPro DZ
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1">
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
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-2.5">
          {/* Discreet Version Test counter & Pro CTA */}
          <button
            type="button"
            onClick={() =>
              openUpgradeModal(
                state.userQuotesCreated >= FREE_QUOTE_LIMIT ? 'quotes' : 'manual'
              )
            }
            className="w-full text-start px-3 py-2.5 rounded-xl bg-white/8 hover:bg-white/12 transition-colors cursor-pointer space-y-1.5"
          >
            <div className="flex items-center justify-between text-[11px] font-semibold">
              <span className="text-amber-300 flex items-center gap-1">
                <Crown className="w-3.5 h-3.5 shrink-0" />
                {t.trial.badge}
              </span>
              <span className="text-slate-300 tabular-nums">
                {Math.min(state.userQuotesCreated, FREE_QUOTE_LIMIT)} / {FREE_QUOTE_LIMIT}
              </span>
            </div>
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
            <p className="text-[11px] text-slate-300">{t.trial.upgradeCta}</p>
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
          <div className="pt-2 px-1 flex items-center gap-2.5">
            {state.profile.avatarDataUrl && (
              <img
                src={state.profile.avatarDataUrl}
                alt={state.profile.businessName}
                className="w-8 h-8 rounded-lg object-cover border border-white/20 shrink-0 bg-white"
              />
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">
                {state.profile.businessName}
              </p>
              <p className="text-[11px] text-slate-400 truncate">
                {state.profile.specialty}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0 lg:ps-64">
        <OfflineBanner lang={state.language} />

        {/* Mobile Compact Top Bar (52px height) */}
        <header className="no-print lg:hidden sticky top-0 z-30 h-13 bg-[#1E293B] text-white px-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className="flex items-center gap-2 text-base font-extrabold tracking-tight whitespace-nowrap min-w-0 cursor-pointer"
          >
            {state.profile.avatarDataUrl ? (
              <img
                src={state.profile.avatarDataUrl}
                alt={state.profile.businessName}
                className="w-7 h-7 rounded-lg object-cover border border-[#F97316] shrink-0 bg-white"
              />
            ) : (
              <span className="w-7 h-7 rounded-lg bg-[#F97316] flex items-center justify-center shrink-0">
                <HardHat className="w-4 h-4 text-white" />
              </span>
            )}
            <span className="truncate">ChantierPro DZ</span>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() =>
                openUpgradeModal(
                  state.userQuotesCreated >= FREE_QUOTE_LIMIT ? 'quotes' : 'manual'
                )
              }
              className="min-h-[36px] px-2.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 text-[11px] font-bold tabular-nums transition-colors cursor-pointer whitespace-nowrap shrink-0"
              aria-label={t.trial.upgradeCta}
            >
              {t.trial.shortCounter(
                Math.min(state.userQuotesCreated, FREE_QUOTE_LIMIT),
                FREE_QUOTE_LIMIT
              )}
            </button>
            <button
              type="button"
              onClick={toggleLanguage}
              className="min-h-[40px] px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
              aria-label="Changer de langue"
            >
              {state.language === 'fr' ? 'عربي' : 'FR'}
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="min-h-[44px] min-w-[44px] rounded-lg hover:bg-white/15 text-white flex items-center justify-center transition-colors cursor-pointer"
              aria-label={t.settings.title}
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Scrollable Screen Container */}
        <main className="no-print flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-24 lg:pb-10">
          {activeTab === 'dashboard' && (
            <DashboardView
              state={state}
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
              onOpenPortfolio={() => handleOpenPortfolio('gallery')}
              onOpenUpgrade={() =>
                openUpgradeModal(
                  state.userQuotesCreated >= FREE_QUOTE_LIMIT ? 'quotes' : 'manual'
                )
              }
            />
          )}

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

        {/* Mobile Fixed 5-Tab Bottom Navigation */}
        <nav
          aria-label="Navigation principale"
          className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
        >
          <div className="grid grid-cols-5 h-16 items-center">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                    active ? 'text-[#F97316]' : 'text-slate-500 hover:text-[#1E293B]'
                  }`}
                >
                  <Icon
                    className={`w-5 h-5 ${active ? 'stroke-[2.4]' : 'stroke-[1.9]'}`}
                  />
                  <span className="text-[10px] font-semibold tracking-tight leading-none whitespace-nowrap">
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
          onImportState={(next) => setState(next)}
          onResetDemo={handleResetDemo}
          onResetTrial={handleResetTrial}
          onOpenGuide={() => setGuideOpen(true)}
          onOpenPortfolio={() => handleOpenPortfolio('gallery')}
          onOpenUpgrade={() =>
            openUpgradeModal(
              state.userQuotesCreated >= FREE_QUOTE_LIMIT ? 'quotes' : 'manual'
            )
          }
          onNotify={notify}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {/* Portfolio & Carte Pro Modal */}
      {portfolioOpen && (
        <PortfolioModal
          state={state}
          initialTab={portfolioTab}
          prefillFromSite={portfolioPrefill}
          onAddPortfolioItem={handleAddPortfolioItem}
          onDeletePortfolioItem={handleDeletePortfolioItem}
          onQuotaExceeded={() => openUpgradeModal('portfolio')}
          onChangeWhatsappLang={handleChangeWhatsappLang}
          onNotify={notify}
          onClose={() => {
            setPortfolioOpen(false);
            setPortfolioPrefill(null);
          }}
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

      {/* Freemium / Pro Upgrade Modal */}
      {upgradeOpen && (
        <UpgradeModal
          lang={state.language}
          profile={state.profile}
          usedQuotes={state.userQuotesCreated}
          usedPortfolio={userPortfolioCount}
          reason={upgradeReason}
          onClose={() => setUpgradeOpen(false)}
        />
      )}

      {/* Toast Feedback */}
      <Toast message={toast} />
    </div>
  );
}
