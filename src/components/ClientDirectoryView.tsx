import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  FilePlus2,
  Hammer,
  HardHat,
  Images,
  Languages,
  Loader2,
  LogOut,
  MapPin,
  MessageCircle,
  Paintbrush,
  Phone,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Wrench,
  Zap,
} from 'lucide-react';
import type {
  AccountUser,
  CatalogCategory,
  DirectoryArtisan,
  Language,
  PublicPortfolioData,
} from '../types';
import { getTranslations } from '../i18n';
import {
  buildSupabaseDebugError,
  clearLastSupabaseError,
  isSupabaseConfigured,
  type SupabaseDebugError,
} from '../lib/supabase';
import { SupabaseErrorDebug } from './SupabaseErrorDebug';
import { buildClientCustomQuoteWhatsAppUrl } from '../services/saas';
import {
  createLeadRequest,
  fetchDirectoryArtisansFromSupabase,
} from '../services/supabaseService';
import { formatPhoneForTel } from '../utils/format';
import { ArtisanAvatar } from './ArtisanAvatar';
import { PublicPortfolioView } from './PublicPortfolioView';

type ClientTabId = 'find' | 'portfolio_detail' | 'request_quote';

interface ClientDirectoryViewProps {
  lang: Language;
  currentUser: AccountUser;
  onToggleLanguage: () => void;
  onLogout: () => void;
  onNotify: (msg: string) => void;
}

const CATEGORIES: CatalogCategory[] = [
  'plumbing',
  'electricity',
  'painting',
  'tiling',
  'masonry',
];

function CraftBadgeIcon({ category }: { category: CatalogCategory }) {
  const cls = 'w-4 h-4 text-[#F97316] shrink-0';
  switch (category) {
    case 'plumbing':
      return <Wrench className={cls} />;
    case 'electricity':
      return <Zap className={cls} />;
    case 'painting':
      return <Paintbrush className={cls} />;
    case 'tiling':
      return <Sparkles className={cls} />;
    case 'masonry':
      return <Hammer className={cls} />;
    default:
      return <HardHat className={cls} />;
  }
}

export const ClientDirectoryView: React.FC<ClientDirectoryViewProps> = ({
  lang,
  currentUser,
  onToggleLanguage,
  onLogout,
  onNotify,
}) => {
  const t = getTranslations(lang);

  const [activeTab, setActiveTab] = useState<ClientTabId>('find');
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | CatalogCategory>('all');
  const [cityFilter, setCityFilter] = useState<string>('all');
  const [selectedArtisanId, setSelectedArtisanId] = useState<string | null>(null);
  const [brokenPreviewIds, setBrokenPreviewIds] = useState<Record<string, boolean>>({});

  // Live directory from Supabase
  const [artisans, setArtisans] = useState<DirectoryArtisan[]>([]);
  const [dirLoading, setDirLoading] = useState(true);
  const [dirError, setDirError] = useState<string | null>(null);
  const [dirErrorDebug, setDirErrorDebug] = useState<SupabaseDebugError | null>(null);

  const loadDirectory = useCallback(async () => {
    clearLastSupabaseError();
    if (!isSupabaseConfigured) {
      setDirErrorDebug(
        buildSupabaseDebugError(
          new Error('VITE_SUPABASE_URL ou VITE_SUPABASE_ANON_KEY manquante / invalide.')
        )
      );
      setDirError(t.auth.supabaseMissingDesc);
      setDirLoading(false);
      return;
    }
    setDirLoading(true);
    setDirError(null);
    setDirErrorDebug(null);
    try {
      const rows = await fetchDirectoryArtisansFromSupabase();
      setArtisans(rows);
    } catch (err) {
      setDirErrorDebug(buildSupabaseDebugError(err));
      setDirError(err instanceof Error ? err.message : t.auth.networkError);
    } finally {
      setDirLoading(false);
    }
  }, [t.auth.networkError, t.auth.supabaseMissingDesc]);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  // Request quote form state
  const [formArtisanId, setFormArtisanId] = useState<string>('');
  const [formSpecialty, setFormSpecialty] = useState<string>(
    t.quotes.categories.plumbing
  );
  const [formCity, setFormCity] = useState<string>(currentUser.city || '');
  const [formDesc, setFormDesc] = useState<string>('');
  const [formPhone, setFormPhone] = useState<string>(currentUser.phone || '');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [savedLeadInfo, setSavedLeadInfo] = useState<{
    id: string;
    waUrl: string;
  } | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const availableCities = useMemo(() => {
    const cities = new Set<string>();
    for (const a of artisans) {
      const city = a.city.trim();
      if (city) cities.add(city);
    }
    return Array.from(cities);
  }, [artisans]);

  const filteredArtisans = useMemo(() => {
    const q = query.trim().toLowerCase();
    return artisans.filter((a) => {
      if (categoryFilter !== 'all') {
        const matchesCat =
          a.category === categoryFilter ||
          a.items.some((it) => it.category === categoryFilter);
        if (!matchesCat) return false;
      }
      if (cityFilter !== 'all' && a.city.trim() !== cityFilter) {
        return false;
      }
      if (!q) return true;
      return (
        a.businessName.toLowerCase().includes(q) ||
        a.specialty.toLowerCase().includes(q) ||
        a.city.toLowerCase().includes(q) ||
        a.items.some(
          (it) =>
            it.title.toLowerCase().includes(q) ||
            it.description.toLowerCase().includes(q)
        )
      );
    });
  }, [artisans, query, categoryFilter, cityFilter]);

  const activePortfolioArtisan = useMemo(() => {
    if (selectedArtisanId) {
      const found = artisans.find((a) => a.id === selectedArtisanId);
      if (found) return found;
    }
    return artisans[0] || null;
  }, [artisans, selectedArtisanId]);

  const selectedPublicData: PublicPortfolioData | null = useMemo(() => {
    if (!activePortfolioArtisan) return null;
    return {
      id: activePortfolioArtisan.id,
      source: 'cloud',
      verified: activePortfolioArtisan.verified,
      artisan: {
        businessName: activePortfolioArtisan.businessName,
        specialty: activePortfolioArtisan.specialty,
        phone: activePortfolioArtisan.phone,
        address: activePortfolioArtisan.city,
        photo: activePortfolioArtisan.photo,
      },
      items: activePortfolioArtisan.items,
    };
  }, [activePortfolioArtisan]);

  const openArtisanPortfolio = (artisan: DirectoryArtisan) => {
    setSelectedArtisanId(artisan.id);
    setActiveTab('portfolio_detail');
  };

  const openQuoteFormForArtisan = (artisan?: DirectoryArtisan) => {
    if (artisan) {
      setFormArtisanId(artisan.id);
      setFormSpecialty(artisan.specialty || t.quotes.categories[artisan.category]);
      if (!formCity.trim()) setFormCity(artisan.city);
    } else {
      setFormArtisanId('');
    }
    setFormError(null);
    setActiveTab('request_quote');
  };

  const chosenFormArtisan = useMemo(
    () => artisans.find((a) => a.id === formArtisanId) || null,
    [artisans, formArtisanId]
  );

  const handleSendQuoteForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSavedLeadInfo(null);
    if (
      !formSpecialty.trim() ||
      !formCity.trim() ||
      !formDesc.trim() ||
      !formPhone.trim()
    ) {
      setFormError(t.directory.quoteFormValidation);
      return;
    }

    const waUrl = buildClientCustomQuoteWhatsAppUrl({
      artisanName: chosenFormArtisan?.businessName || '',
      artisanPhone: chosenFormArtisan?.phone || '',
      specialty: formSpecialty.trim(),
      city: formCity.trim(),
      description: formDesc.trim(),
      clientPhone: formPhone.trim(),
      clientName: currentUser.full_name || currentUser.username,
      lang,
    });

    setFormSubmitting(true);
    try {
      const saved = await createLeadRequest({
        artisanId: chosenFormArtisan?.id,
        artisanName: chosenFormArtisan?.businessName,
        clientUserId: currentUser.id,
        clientName: currentUser.full_name || currentUser.username,
        clientPhone: formPhone.trim(),
        specialty: formSpecialty.trim(),
        city: formCity.trim(),
        description: formDesc.trim(),
      });
      setSavedLeadInfo({ id: saved.id, waUrl });
      setFormDesc('');
      onNotify(t.directory.leadSavedToast);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t.auth.networkError);
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleCopyQuoteSummary = async () => {
    if (
      !formSpecialty.trim() ||
      !formCity.trim() ||
      !formDesc.trim() ||
      !formPhone.trim()
    ) {
      setFormError(t.directory.quoteFormValidation);
      return;
    }
    const summary = [
      chosenFormArtisan ? `Artisan : ${chosenFormArtisan.businessName}` : '',
      `Métier : ${formSpecialty.trim()}`,
      `Ville / Zone : ${formCity.trim()}`,
      `Besoin : ${formDesc.trim()}`,
      `Téléphone : ${formPhone.trim()}`,
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(summary);
      setCopiedSummary(true);
      onNotify(t.saas.copySuccess);
      window.setTimeout(() => setCopiedSummary(false), 1800);
    } catch {
      onNotify(t.saas.copySuccess);
    }
  };

  const navTabs: Array<{
    id: ClientTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'find', label: t.directory.navFind, icon: Search },
    { id: 'portfolio_detail', label: t.directory.navPortfolio, icon: Images },
    { id: 'request_quote', label: t.directory.navRequestQuote, icon: FilePlus2 },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] flex flex-col">
      {/* Top Header */}
      <header className="no-print sticky top-0 z-30 bg-[#1E293B] text-white border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#F97316] flex items-center justify-center shrink-0">
              <HardHat className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-sm sm:text-base font-extrabold tracking-tight truncate leading-tight">
                ChantierPro DZ
              </p>
              <p className="text-[11px] text-slate-300 truncate leading-tight">
                {currentUser.username} · {t.saas.roleParticulierLong}
              </p>
            </div>
          </div>

          {/* Desktop 3-page navigation */}
          <nav className="hidden md:flex items-center gap-1 bg-white/10 p-1 rounded-xl">
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#F97316] text-white'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleLanguage}
              className="min-h-[40px] px-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Languages className="w-4 h-4 shrink-0" />
              <span>{lang === 'fr' ? 'عربي' : 'FR'}</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-4 h-4 text-[#F97316] shrink-0" />
              <span className="hidden sm:inline">{t.auth.logout}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 md:pb-10">
        {/* PAGE 1: TROUVER UN ARTISAN */}
        {activeTab === 'find' && (
          <div className="space-y-6">
            <div className="bg-[#1E293B] text-white rounded-2xl p-5 sm:p-7 space-y-4">
              <div className="max-w-2xl space-y-1.5">
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                  {t.directory.title}
                </h1>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {t.directory.subtitle}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="relative sm:col-span-2">
                  <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t.directory.searchPlaceholder}
                    className="w-full min-h-[46px] ps-10 pe-3.5 rounded-xl bg-white text-[#1E293B] placeholder:text-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                  />
                </div>

                <select
                  value={cityFilter}
                  onChange={(e) => setCityFilter(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-white text-[#1E293B] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                  aria-label={t.directory.allCities}
                >
                  <option value="all">{t.directory.allCities}</option>
                  {availableCities.map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-1.5 p-1 bg-slate-200/75 rounded-xl overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  categoryFilter === 'all'
                    ? 'bg-white text-[#1E293B] shadow-xs'
                    : 'text-slate-600 hover:text-[#1E293B]'
                }`}
              >
                {t.common.all} ({artisans.length})
              </button>
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    categoryFilter === cat
                      ? 'bg-white text-[#1E293B] shadow-xs'
                      : 'text-slate-600 hover:text-[#1E293B]'
                  }`}
                >
                  {t.quotes.categories[cat]}
                </button>
              ))}
            </div>

            {dirError && (
              <div className="rounded-2xl bg-red-50 border border-red-200 p-4 space-y-2 text-xs sm:text-sm text-red-700">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span>{dirError}</span>
                  <button
                    type="button"
                    onClick={() => void loadDirectory()}
                    className="min-h-[38px] px-3 rounded-lg bg-white border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{t.admin.refreshBtn}</span>
                  </button>
                </div>
                <SupabaseErrorDebug debug={dirErrorDebug} />
              </div>
            )}

            {dirLoading ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 flex items-center justify-center gap-2 text-sm text-slate-500">
                <Loader2 className="w-5 h-5 animate-spin text-[#F97316]" />
                <span>{t.admin.loadingLabel}</span>
              </div>
            ) : filteredArtisans.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                {t.directory.noResults}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {filteredArtisans.map((artisan) => {
                  const telHref = artisan.phone
                    ? `tel:${formatPhoneForTel(artisan.phone)}`
                    : '';
                  const previews = artisan.items.slice(0, 2);

                  return (
                    <article
                      key={artisan.id}
                      className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
                    >
                      <div className="space-y-4">
                        <div className="flex items-start gap-3.5">
                          <ArtisanAvatar
                            photo={artisan.photo}
                            name={artisan.businessName}
                            sizeClass="w-14 h-14"
                            textClass="text-base"
                            className="border border-slate-200 shrink-0"
                            lazy
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <h2 className="text-base font-bold text-[#1E293B] truncate">
                                {artisan.businessName}
                              </h2>
                              {artisan.verified && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 shrink-0">
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  <span>{t.directory.verifiedBadge}</span>
                                </span>
                              )}
                            </div>
                            <p className="text-xs sm:text-sm font-semibold text-[#F97316] truncate">
                              {artisan.specialty}
                            </p>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3.5 h-3.5 shrink-0" />
                                <span>{artisan.city}</span>
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums font-medium text-slate-600">
                                {t.directory.realizationsCount(artisan.items.length)}
                              </span>
                            </div>
                          </div>
                        </div>

                        {previews.length > 0 && (
                          <div className="grid grid-cols-2 gap-2.5">
                            {previews.map((item) => {
                              const hasPhoto =
                                Boolean(item.imageUrl) && !brokenPreviewIds[item.id];
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => openArtisanPortfolio(artisan)}
                                  className="text-start rounded-xl border border-slate-200 bg-slate-50 overflow-hidden hover:border-[#F97316]/50 transition-colors cursor-pointer"
                                >
                                  {hasPhoto ? (
                                    <div className="aspect-[16/10] w-full bg-slate-100 overflow-hidden">
                                      <img
                                        src={item.imageUrl}
                                        alt={item.title}
                                        loading="lazy"
                                        decoding="async"
                                        referrerPolicy="no-referrer"
                                        onError={() =>
                                          setBrokenPreviewIds((prev) => ({
                                            ...prev,
                                            [item.id]: true,
                                          }))
                                        }
                                        className="w-full h-full object-cover"
                                      />
                                    </div>
                                  ) : (
                                    <div className="aspect-[16/10] w-full bg-slate-900 text-white p-2.5 flex flex-col justify-between">
                                      <CraftBadgeIcon category={item.category} />
                                      <span className="text-[11px] font-semibold text-slate-200 line-clamp-1">
                                        {t.quotes.categories[item.category]}
                                      </span>
                                    </div>
                                  )}
                                  <p className="px-2.5 py-2 text-xs font-semibold text-[#1E293B] truncate">
                                    {item.title}
                                  </p>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => openArtisanPortfolio(artisan)}
                          className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#1E293B] hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Eye className="w-4 h-4 shrink-0" />
                          <span>{t.directory.viewPortfolio}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openQuoteFormForArtisan(artisan)}
                          className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <MessageCircle className="w-4 h-4 shrink-0" />
                          <span>{t.directory.requestQuoteWa}</span>
                        </button>

                        {telHref && (
                          <a
                            href={telHref}
                            className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-[#1E293B] text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
                            aria-label={t.directory.callArtisan}
                          >
                            <Phone className="w-4 h-4 text-[#F97316] shrink-0" />
                            <span className="hidden sm:inline">
                              {t.directory.callArtisan}
                            </span>
                          </a>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-[#1E293B]">
                  {t.directory.artisanCtaBannerTitle}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {t.directory.artisanCtaBannerDesc}
                </p>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="min-h-[44px] px-4 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                {t.directory.artisanCtaBannerBtn}
              </button>
            </div>
          </div>
        )}

        {/* PAGE 2: PORTFOLIO DÉTAILLÉ ARTISAN */}
        {activeTab === 'portfolio_detail' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setActiveTab('find')}
                className="min-h-[44px] px-4 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-[#1E293B] text-sm font-semibold flex items-center gap-2 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>{t.directory.backToDirectory}</span>
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={activePortfolioArtisan?.id || ''}
                  onChange={(e) => setSelectedArtisanId(e.target.value)}
                  aria-label={t.directory.selectAnotherArtisan}
                  className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-[#1E293B] focus:outline-none focus:border-[#F97316]"
                >
                  {artisans.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.businessName} — {a.city}
                    </option>
                  ))}
                </select>

                {activePortfolioArtisan && (
                  <button
                    type="button"
                    onClick={() => openQuoteFormForArtisan(activePortfolioArtisan)}
                    className="min-h-[44px] px-4 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <FilePlus2 className="w-4 h-4 shrink-0" />
                    <span>{t.directory.navRequestQuote}</span>
                  </button>
                )}
              </div>
            </div>

            <PublicPortfolioView
              data={selectedPublicData}
              initialLanguage={lang}
              embedded
            />
          </div>
        )}

        {/* PAGE 3: DEMANDER UN DEVIS */}
        {activeTab === 'request_quote' && (
          <div className="max-w-2xl mx-auto">
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="bg-[#1E293B] text-white px-6 py-5">
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
                  {t.directory.quoteFormTitle}
                </h1>
                <p className="text-xs sm:text-sm text-slate-300 mt-1 leading-relaxed">
                  {t.directory.quoteFormSubtitle}
                </p>
              </div>

              <form onSubmit={(e) => void handleSendQuoteForm(e)} className="p-5 sm:p-6 space-y-4">
                {formError && (
                  <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                    {formError}
                  </div>
                )}

                {savedLeadInfo && (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 space-y-2.5">
                    <div className="flex items-start gap-2 text-emerald-800 text-xs sm:text-sm font-bold">
                      <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                      <div>
                        <p>{t.directory.leadSavedToast}</p>
                        <p className="text-xs font-mono font-normal text-emerald-700 mt-0.5">
                          Réf. {savedLeadInfo.id}
                        </p>
                      </div>
                    </div>
                    <a
                      href={savedLeadInfo.waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>{t.directory.openWaAfterLead}</span>
                    </a>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.directory.selectArtisanLabel}
                  </label>
                  <select
                    value={formArtisanId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setFormArtisanId(id);
                      const found = artisans.find((a) => a.id === id);
                      if (found) {
                        setFormSpecialty(found.specialty);
                      }
                    }}
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm font-medium focus:outline-none focus:border-[#F97316]"
                  >
                    <option value="">{t.directory.anyArtisanOption}</option>
                    {artisans.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.businessName} — {a.specialty} ({a.city})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {t.directory.neededSpecialtyLabel}
                    </label>
                    <input
                      type="text"
                      required
                      value={formSpecialty}
                      onChange={(e) => setFormSpecialty(e.target.value)}
                      placeholder={t.auth.specialtyPlaceholder}
                      className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#F97316]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {t.directory.neededCityLabel}
                    </label>
                    <input
                      type="text"
                      required
                      value={formCity}
                      onChange={(e) => setFormCity(e.target.value)}
                      placeholder={t.directory.neededCityPlaceholder}
                      className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#F97316]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.directory.clientPhoneLabel}
                  </label>
                  <input
                    type="tel"
                    dir="ltr"
                    required
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder={t.auth.phonePlaceholder}
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-[#F97316]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.directory.neededDescLabel}
                  </label>
                  <textarea
                    required
                    rows={4}
                    value={formDesc}
                    onChange={(e) => setFormDesc(e.target.value)}
                    placeholder={t.directory.neededDescPlaceholder}
                    className="w-full p-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#F97316]"
                  />
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                  <button
                    type="submit"
                    disabled={formSubmitting}
                    className="flex-1 min-h-[50px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {formSubmitting ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <Send className="w-4 h-4 shrink-0" />
                    )}
                    <span>{t.directory.saveLeadSubmitBtn}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyQuoteSummary}
                    className="min-h-[50px] px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-[#1E293B] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {copiedSummary ? (
                      <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <Copy className="w-4 h-4 shrink-0" />
                    )}
                    <span>{t.directory.copyQuoteSummary}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>

      {/* Mobile Fixed 3-Tab Bottom Navigation */}
      <nav
        aria-label="Navigation client"
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-3 h-16 items-center">
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[48px] px-1 flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  active ? 'text-[#F97316]' : 'text-slate-500 hover:text-[#1E293B]'
                }`}
              >
                <Icon
                  className={`w-5 h-5 ${active ? 'stroke-[2.4]' : 'stroke-[1.9]'}`}
                />
                <span className="text-[11px] font-semibold tracking-tight leading-tight text-center max-w-full truncate">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
