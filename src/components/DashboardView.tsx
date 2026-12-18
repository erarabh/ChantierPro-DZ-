import React, { useMemo } from 'react';
import {
  Plus,
  ChevronRight,
  ChevronLeft,
  HardHat,
  AlertCircle,
  MessageCircle,
  FileText,
  HelpCircle,
  Crown,
} from 'lucide-react';
import type {
  AppState,
  CatalogCategory,
  LeadRequest,
  PortfolioItem,
  PortfolioStage,
  Quote,
  Site,
  TabId,
} from '../types';
import { getTranslations } from '../i18n';
import { FREE_QUOTE_LIMIT } from '../data/seed';
import {
  getCurrentAccountUser,
  isSubscriptionActivePro,
} from '../services/saas';
import {
  buildQuoteFollowUpWhatsAppUrl,
  buildReminderWhatsAppUrl,
  calcQuoteTotals,
  daysSince,
  formatDate,
  formatDZD,
  getProfilePhoto,
  isQuoteOverdue,
} from '../utils/format';
import { ArtisanAvatar } from './ArtisanAvatar';
import { DashboardPortfolioSection } from './DashboardPortfolioSection';

interface DashboardViewProps {
  state: AppState;
  leads?: LeadRequest[];
  onUpdateLeadStatus?: (
    leadId: string,
    status: 'new' | 'contacted' | 'closed'
  ) => void;
  prefillFromSite?: {
    siteId: string;
    title: string;
    category: CatalogCategory;
    description: string;
    imageUrl?: string;
    stage?: PortfolioStage;
  } | null;
  onConsumePrefill?: () => void;
  onAddPortfolioItem: (item: PortfolioItem) => boolean;
  onUpdatePortfolioItem: (item: PortfolioItem) => void;
  onDeletePortfolioItem: (itemId: string) => void;
  onQuotaExceeded: () => void;
  onNotify: (msg: string) => void;
  onNewQuote: () => void;
  onNavigate: (tab: TabId) => void;
  onOpenSite: (siteId: string) => void;
  onOpenQuote: (quoteId: string) => void;
  onRemindQuote: (quoteId: string) => void;
  onOpenGuide: () => void;
  onOpenUpgrade: () => void;
  onOpenSettings: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  state,
  leads = [],
  onUpdateLeadStatus,
  prefillFromSite,
  onConsumePrefill,
  onAddPortfolioItem,
  onUpdatePortfolioItem,
  onDeletePortfolioItem,
  onQuotaExceeded,
  onNotify,
  onNewQuote,
  onNavigate,
  onOpenSite,
  onOpenQuote,
  onRemindQuote,
  onOpenGuide,
  onOpenUpgrade,
  onOpenSettings,
}) => {
  const t = getTranslations(state.language);
  const isRTL = state.language === 'ar';
  const Chevron = isRTL ? ChevronLeft : ChevronRight;

  const clientMap = useMemo(() => {
    const map = new Map<string, (typeof state.clients)[number]>();
    for (const c of state.clients) map.set(c.id, c);
    return map;
  }, [state.clients]);

  const paidByQuote = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of state.payments) {
      map.set(p.quoteId, (map.get(p.quoteId) || 0) + p.amount);
    }
    return map;
  }, [state.payments]);

  const metrics = useMemo(() => {
    // Active quotes = draft + sent + accepted (or draft + sent in pipeline? Let's show all non-invoiced active quotes OR sent+draft+accepted with count & total)
    const activeQuotesList = state.quotes.filter(
      (q) => q.status === 'draft' || q.status === 'sent' || q.status === 'accepted'
    );
    const activeQuotesTotal = activeQuotesList.reduce(
      (sum, q) => sum + calcQuoteTotals(q).totalTTC,
      0
    );

    // Accepted / Invoiced quotes represent confirmed receivables
    const confirmedQuotes = state.quotes.filter(
      (q) => q.status === 'accepted' || q.status === 'invoiced'
    );
    const totalConfirmed = confirmedQuotes.reduce(
      (sum, q) => sum + calcQuoteTotals(q).totalTTC,
      0
    );
    const totalCollected = state.payments.reduce((sum, p) => sum + p.amount, 0);
    const totalRemaining = Math.max(0, totalConfirmed - totalCollected);

    return {
      activeCount: activeQuotesList.length,
      activeQuotesTotal,
      totalCollected,
      totalRemaining,
    };
  }, [state.quotes, state.payments]);

  const unpaidAlerts = useMemo(() => {
    return state.quotes
      .filter((q) => q.status === 'accepted' || q.status === 'invoiced')
      .map((q) => {
        const { totalTTC } = calcQuoteTotals(q);
        const paid = paidByQuote.get(q.id) || 0;
        const remaining = Math.max(0, totalTTC - paid);
        return {
          quote: q,
          client: clientMap.get(q.clientId),
          totalTTC,
          paid,
          remaining,
          overdue: isQuoteOverdue(q, remaining),
        };
      })
      .filter((item) => item.remaining > 0)
      .sort((a, b) => Number(b.overdue) - Number(a.overdue) || b.remaining - a.remaining);
  }, [state.quotes, paidByQuote, clientMap]);

  const staleSentQuotes = useMemo(() => {
    return state.quotes
      .filter((q) => q.status === 'sent')
      .map((q) => {
        const ageDays = daysSince(q.sentAt || q.createdAt);
        return {
          quote: q,
          client: clientMap.get(q.clientId),
          totalTTC: calcQuoteTotals(q).totalTTC,
          ageDays,
        };
      })
      .filter((item) => item.ageDays >= 3)
      .sort((a, b) => b.ageDays - a.ageDays);
  }, [state.quotes, clientMap]);

  const activeSites = useMemo(() => {
    return state.sites.filter((s) => s.status !== 'done');
  }, [state.sites]);

  const recentQuotes = useMemo(() => {
    return [...state.quotes]
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .slice(0, 4);
  }, [state.quotes]);

  const statusColor = (status: Quote['status']) => {
    switch (status) {
      case 'accepted':
        return 'text-emerald-700';
      case 'invoiced':
        return 'text-[#1E293B]';
      case 'sent':
        return 'text-orange-700';
      default:
        return 'text-slate-500';
    }
  };

  const siteStatusColor = (status: Site['status']) => {
    switch (status) {
      case 'in_progress':
        return 'text-orange-700';
      case 'done':
        return 'text-emerald-700';
      default:
        return 'text-slate-600';
    }
  };

  const hasProfileName = Boolean(state.profile.businessName.trim());
  const displayName = hasProfileName
    ? state.profile.businessName
    : t.settings.newArtisanDisplayName;
  const sublineParts = [state.profile.specialty.trim(), state.profile.address.trim()].filter(
    Boolean
  );

  return (
    <div className="space-y-6">
      {!hasProfileName && (
        <div className="rounded-2xl bg-orange-50 border border-orange-200 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs sm:text-sm font-medium text-[#9A3412] leading-relaxed">
            {t.settings.newArtisanWelcome}
          </p>
          <button
            type="button"
            onClick={onOpenSettings}
            className="min-h-[42px] px-4 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            {t.settings.completeProfileCta}
          </button>
        </div>
      )}

      {/* Intro row + Portfolio, Guide & Primary CTA */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <ArtisanAvatar
            photo={getProfilePhoto(state.profile)}
            name={displayName}
            sizeClass="w-12 h-12 sm:w-14 sm:h-14"
            textClass="text-base sm:text-lg"
            className="border border-slate-200 shadow-xs"
          />
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1E293B] truncate">
              {hasProfileName
                ? `${t.dashboard.greeting}, ${state.profile.businessName.split(' ')[0]}`
                : t.dashboard.greeting}
            </h1>
            <p className="text-sm text-slate-500 mt-1 truncate">
              {sublineParts.length > 0 ? sublineParts.join(' · ') : t.dashboard.subtitle}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={onOpenGuide}
            className="min-h-[52px] px-3.5 py-3 rounded-2xl bg-white border border-slate-200 hover:bg-slate-50 text-[#1E293B] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <HelpCircle className="w-4 h-4 text-[#F97316] shrink-0" />
            <span>{t.guide.button}</span>
          </button>
          <button
            type="button"
            onClick={onNewQuote}
            className="flex-1 sm:flex-initial min-h-[52px] px-5 py-3 rounded-2xl bg-[#F97316] hover:bg-[#EA580C] active:scale-[0.98] text-white font-semibold text-base flex items-center justify-center gap-2 transition-all shadow-sm cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-5 h-5 stroke-[2.5]" />
            <span>{t.dashboard.newQuote}</span>
          </button>
        </div>
      </div>

      {/* SaaS Status / Freemium bar */}
      {(() => {
        const currentUser = getCurrentAccountUser(state);
        const isPro = isSubscriptionActivePro(currentUser);
        const isPending = currentUser.status === 'pending_verification';
        const isExpired = currentUser.status === 'expired';
        return (
          <div
            className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
              isPro
                ? 'bg-emerald-50/70 border-emerald-200'
                : isPending
                ? 'bg-amber-50/70 border-amber-200'
                : 'bg-white border-slate-200'
            }`}
          >
            <div className="text-xs sm:text-sm text-slate-600 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="font-mono text-[11px] font-bold text-[#1E293B] bg-slate-100 px-2 py-0.5 rounded-md">
                {currentUser.id}
              </span>
              {isPro ? (
                <span className="font-bold text-emerald-800">
                  {currentUser.expiresAt
                    ? t.saas.proActiveUntil(currentUser.expiresAt)
                    : t.saas.proActiveLifetime}
                </span>
              ) : isPending ? (
                <span className="font-semibold text-amber-900">
                  {t.saas.pendingBanner}
                </span>
              ) : isExpired ? (
                <span className="font-semibold text-red-700">
                  {t.saas.expiredBanner}
                </span>
              ) : (
                <>
                  <span className="font-bold text-[#1E293B]">{t.trial.badge}</span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      state.userQuotesCreated >= FREE_QUOTE_LIMIT
                        ? 'text-red-600 font-semibold'
                        : 'text-slate-600'
                    }
                  >
                    {t.trial.counterLabel(
                      Math.min(state.userQuotesCreated, FREE_QUOTE_LIMIT),
                      FREE_QUOTE_LIMIT
                    )}
                  </span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={onOpenUpgrade}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isPro
                  ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                  : 'bg-slate-900 hover:bg-slate-800 text-white'
              }`}
            >
              <Crown className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
              <span>
                {isPro
                  ? t.saas.statuses.active_pro
                  : isPending
                  ? t.saas.statuses.pending_verification
                  : t.trial.upgradeCta}
              </span>
            </button>
          </div>
        );
      })()}

      {/* 3 KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* 1. Devis en cours */}
        <button
          type="button"
          onClick={() => onNavigate('quotes')}
          className="text-start bg-white rounded-2xl border border-slate-200 p-5 hover:border-slate-300 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-sm text-slate-500">
            <span>{t.dashboard.activeQuotes}</span>
            <span className="font-semibold text-[#1E293B] tabular-nums">
              {t.dashboard.quotesCount(metrics.activeCount)}
            </span>
          </div>
          <p className="mt-2.5 text-2xl sm:text-3xl font-bold tracking-tight text-[#1E293B] tabular-nums">
            {formatDZD(metrics.activeQuotesTotal, state.language)}
          </p>
        </button>

        {/* 2. Montant encaissé (en vert) */}
        <button
          type="button"
          onClick={() => onNavigate('payments')}
          className="text-start bg-white rounded-2xl border border-slate-200 p-5 hover:border-emerald-300 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-sm text-slate-500">
            <span>{t.dashboard.collected}</span>
            <span className="text-xs font-medium text-emerald-700">
              {state.payments.length} {state.language === 'ar' ? 'دفعات' : 'reçus'}
            </span>
          </div>
          <p className="mt-2.5 text-2xl sm:text-3xl font-bold tracking-tight text-emerald-700 tabular-nums">
            {formatDZD(metrics.totalCollected, state.language)}
          </p>
        </button>

        {/* 3. Reste à encaisser (en orange/rouge) */}
        <button
          type="button"
          onClick={() => onNavigate('payments')}
          className="text-start bg-white rounded-2xl border border-slate-200 p-5 hover:border-orange-300 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-sm text-slate-500">
            <span>{t.dashboard.remaining}</span>
            {unpaidAlerts.some((a) => a.overdue) && (
              <span className="text-xs font-semibold text-red-600 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                {t.dashboard.overdueLabel}
              </span>
            )}
          </div>
          <p
            className={`mt-2.5 text-2xl sm:text-3xl font-bold tracking-tight tabular-nums ${
              unpaidAlerts.some((a) => a.overdue) ? 'text-red-600' : 'text-orange-600'
            }`}
          >
            {formatDZD(metrics.totalRemaining, state.language)}
          </p>
        </button>
      </div>

      {/* Quick Actions / Alerts: 2 columns on desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Smart reminders: À relancer aujourd'hui (sent quotes >3d + pending payments) */}
        <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-base font-bold text-[#1E293B]">
              {t.dashboard.toFollowUpToday}
              {staleSentQuotes.length + unpaidAlerts.length > 0 && (
                <span className="ms-2 text-xs font-semibold text-orange-600 tabular-nums">
                  ({staleSentQuotes.length + unpaidAlerts.length})
                </span>
              )}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('payments')}
              className="text-xs font-semibold text-[#F97316] hover:text-[#EA580C] cursor-pointer whitespace-nowrap"
            >
              {t.dashboard.seeAll}
            </button>
          </div>
          {staleSentQuotes.length === 0 && unpaidAlerts.length === 0 ? (
            <div className="p-6 text-sm text-slate-500">{t.dashboard.noAlerts}</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {staleSentQuotes.map(({ quote, client, totalTTC, ageDays }) => {
                const waUrl = client
                  ? buildQuoteFollowUpWhatsAppUrl(
                      quote,
                      client,
                      state.profile,
                      state.whatsappLang
                    )
                  : '#';
                return (
                  <div
                    key={`stale_${quote.id}`}
                    className="px-5 py-4 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenQuote(quote.id)}
                      className="min-w-0 text-start cursor-pointer"
                    >
                      <p className="text-sm font-semibold text-[#1E293B] truncate">
                        {client?.name || '—'}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        <span className="tabular-nums">{quote.number}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span className="text-amber-700 font-semibold">
                          {t.dashboard.quoteNoReply(ageDays)}
                        </span>
                      </p>
                      <p className="text-sm font-bold text-[#1E293B] mt-1 tabular-nums">
                        {formatDZD(totalTTC, state.language)}
                      </p>
                    </button>
                    {client?.phone ? (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[44px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                      >
                        <MessageCircle className="w-4 h-4 shrink-0" />
                        <span>{t.dashboard.remind}</span>
                      </a>
                    ) : null}
                  </div>
                );
              })}

              {unpaidAlerts.map(({ quote, client, paid, remaining, overdue }) => {
                const directWaUrl = client
                  ? buildReminderWhatsAppUrl(
                      quote,
                      client,
                      state.profile,
                      paid,
                      remaining,
                      state.whatsappLang
                    )
                  : '';
                return (
                  <div
                    key={quote.id}
                    className="px-5 py-4 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => onRemindQuote(quote.id)}
                      className="min-w-0 text-start cursor-pointer"
                    >
                      <p className="text-sm font-semibold text-[#1E293B] truncate">
                        {client?.name || '—'}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        <span className="tabular-nums">
                          {quote.invoiceNumber || quote.number}
                        </span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span
                          className={
                            overdue
                              ? 'text-red-600 font-semibold'
                              : 'text-orange-700 font-medium'
                          }
                        >
                          {overdue ? t.dashboard.overdueLabel : t.dashboard.dueLabel}
                        </span>
                        {quote.dueDate && (
                          <>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {formatDate(quote.dueDate, state.language)}
                            </span>
                          </>
                        )}
                      </p>
                      <p
                        className={`text-sm font-bold mt-1 tabular-nums ${
                          overdue ? 'text-red-600' : 'text-orange-600'
                        }`}
                      >
                        {formatDZD(remaining, state.language)}
                      </p>
                    </button>
                    {directWaUrl ? (
                      <a
                        href={directWaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[44px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                      >
                        <MessageCircle className="w-4 h-4 shrink-0" />
                        <span>{t.dashboard.remind}</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onRemindQuote(quote.id)}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <MessageCircle className="w-4 h-4 shrink-0" />
                        <span>{t.dashboard.remind}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Active sites */}
        <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-base font-bold text-[#1E293B]">
              {t.dashboard.activeSites}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('sites')}
              className="text-xs font-semibold text-[#F97316] hover:text-[#EA580C] cursor-pointer whitespace-nowrap"
            >
              {t.dashboard.seeAll}
            </button>
          </div>
          {activeSites.length === 0 ? (
            <div className="p-6 text-sm text-slate-500">{t.dashboard.noActiveSites}</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {activeSites.map((site) => {
                const client = clientMap.get(site.clientId);
                const quote = state.quotes.find((q) => q.id === site.quoteId);
                const quoteTotal = quote ? calcQuoteTotals(quote).totalTTC : 0;
                const expensesTotal = site.expenses.reduce((s, e) => s + e.amount, 0);
                const margin = quoteTotal - expensesTotal;

                return (
                  <button
                    key={site.id}
                    type="button"
                    onClick={() => onOpenSite(site.id)}
                    className="w-full text-start px-5 py-4 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-slate-100 text-[#1E293B] flex items-center justify-center shrink-0 mt-0.5">
                        <HardHat className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#1E293B] truncate">
                          {site.title}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">
                          <span>{client?.name || '—'}</span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span className={`font-semibold ${siteStatusColor(site.status)}`}>
                            {t.sites.statuses[site.status]}
                          </span>
                        </p>
                        <p className="text-xs text-slate-600 mt-1 tabular-nums">
                          {t.sites.netMargin} :{' '}
                          <span className="font-semibold text-emerald-700">
                            {formatDZD(margin, state.language)}
                          </span>
                        </p>
                      </div>
                    </div>
                    <Chevron className="w-5 h-5 text-slate-400 shrink-0" />
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Recent Quotes compact list */}
      <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-base font-bold text-[#1E293B]">{t.dashboard.recentQuotes}</h2>
          <button
            type="button"
            onClick={() => onNavigate('quotes')}
            className="text-xs font-semibold text-[#F97316] hover:text-[#EA580C] cursor-pointer whitespace-nowrap"
          >
            {t.dashboard.seeAll}
          </button>
        </div>
        <div className="divide-y divide-slate-100">
          {recentQuotes.map((quote) => {
            const client = clientMap.get(quote.clientId);
            const { totalTTC } = calcQuoteTotals(quote);
            return (
              <button
                key={quote.id}
                type="button"
                onClick={() => onOpenQuote(quote.id)}
                className="w-full text-start px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#1E293B] truncate">
                      {quote.title}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      <span className="tabular-nums">{quote.invoiceNumber || quote.number}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{client?.name || '—'}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className={`font-semibold ${statusColor(quote.status)}`}>
                        {t.quotes.statuses[quote.status]}
                      </span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-sm font-bold text-[#1E293B] tabular-nums">
                    {formatDZD(totalTTC, state.language)}
                  </span>
                  <Chevron className="w-4 h-4 text-slate-400" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Incoming client quote requests (Supabase lead_requests) */}
      {leads.length > 0 && (
        <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#1E293B]">
              {t.dashboard.incomingLeadsTitle}
              <span className="ms-2 text-xs font-semibold text-[#F97316] tabular-nums">
                ({leads.filter((l) => l.status === 'new').length})
              </span>
            </h2>
          </div>
          <div className="divide-y divide-slate-100">
            {leads.map((lead) => (
              <div
                key={lead.id}
                className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-[#1E293B]">
                      {lead.clientName}
                    </p>
                    <span dir="ltr" className="text-xs font-mono font-semibold text-slate-600 tabular-nums">
                      {lead.clientPhone}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {lead.specialty} · {lead.city}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {lead.description}
                  </p>
                </div>

                {onUpdateLeadStatus && (
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={lead.status}
                      onChange={(e) =>
                        onUpdateLeadStatus(
                          lead.id,
                          e.target.value as 'new' | 'contacted' | 'closed'
                        )
                      }
                      className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-[#1E293B]"
                    >
                      <option value="new">{t.dashboard.leadStatuses.new}</option>
                      <option value="contacted">{t.dashboard.leadStatuses.contacted}</option>
                      <option value="closed">{t.dashboard.leadStatuses.closed}</option>
                    </select>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Portfolio & Réalisations quick management (without public link or sharing controls) */}
      <DashboardPortfolioSection
        state={state}
        prefillFromSite={prefillFromSite}
        onConsumePrefill={onConsumePrefill}
        onAddPortfolioItem={onAddPortfolioItem}
        onUpdatePortfolioItem={onUpdatePortfolioItem}
        onDeletePortfolioItem={onDeletePortfolioItem}
        onQuotaExceeded={onQuotaExceeded}
        onNotify={onNotify}
      />
    </div>
  );
};
