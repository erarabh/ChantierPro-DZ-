import React, { useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Crown,
  Loader2,
  Mail,
  MessageCircle,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  AccountUser,
  ArtisanProfile,
  Language,
  PlanDurationDays,
} from '../types';
import { getTranslations } from '../i18n';
import { FREE_PORTFOLIO_LIMIT, FREE_QUOTE_LIMIT } from '../data/seed';
import {
  buildAdminProofEmailUrl,
  buildAdminProofWhatsAppUrl,
  isSubscriptionActivePro,
  SAAS_ADMIN_PAYMENT_CONFIG,
} from '../services/saas';
import { formatDZD } from '../utils/format';

export type UpgradeReason = 'manual' | 'quotes' | 'portfolio';

interface UpgradeModalProps {
  lang: Language;
  profile: ArtisanProfile;
  currentUser: AccountUser;
  usedQuotes: number;
  usedPortfolio: number;
  reason: UpgradeReason;
  onSubmitPaymentProof: (payload: {
    planDays: PlanDurationDays;
    amountDzd: number;
    email?: string;
    ccpReference?: string;
  }) => Promise<void> | void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

export const UpgradeModal: React.FC<UpgradeModalProps> = ({
  lang,
  profile,
  currentUser,
  usedQuotes,
  usedPortfolio,
  reason,
  onSubmitPaymentProof,
  onNotify,
  onClose,
}) => {
  const t = getTranslations(lang);
  const isProActive = isSubscriptionActivePro(currentUser);
  const isPending = currentUser.status === 'pending_verification';
  const isPortfolioLimit = reason === 'portfolio';
  const isQuotesLimit = reason === 'quotes';

  const [selectedPlanDays, setSelectedPlanDays] = useState<PlanDurationDays>(
    currentUser.planDays || 30
  );
  const [emailInput, setEmailInput] = useState(currentUser.email || '');
  const [ccpRefInput, setCcpRefInput] = useState(currentUser.ccpReference || '');
  const [copiedField, setCopiedField] = useState<'ccp' | 'rip' | 'id' | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedPlan =
    SAAS_ADMIN_PAYMENT_CONFIG.plans.find((p) => p.days === selectedPlanDays) ||
    SAAS_ADMIN_PAYMENT_CONFIG.plans[0];

  const activeUsed = isPortfolioLimit
    ? Math.min(usedPortfolio, FREE_PORTFOLIO_LIMIT)
    : Math.min(usedQuotes, FREE_QUOTE_LIMIT);
  const activeLimit = isPortfolioLimit ? FREE_PORTFOLIO_LIMIT : FREE_QUOTE_LIMIT;
  const pct = Math.min(100, Math.round((activeUsed / activeLimit) * 100));

  const titleText = isProActive
    ? t.paymentProof.activeTitle
    : isPortfolioLimit
    ? t.trial.portfolioLimitTitle
    : isQuotesLimit
    ? t.trial.limitTitle
    : t.trial.modalTitle;

  const subtitleText = isProActive
    ? t.paymentProof.activeDesc
    : isPortfolioLimit
    ? t.trial.portfolioLimitSubtitle(FREE_PORTFOLIO_LIMIT)
    : isQuotesLimit
    ? t.trial.limitSubtitle(FREE_QUOTE_LIMIT)
    : t.trial.manualSubtitle;

  const accountName =
    profile.businessName.trim() || currentUser.full_name || currentUser.username;
  const accountPhone = profile.phone.trim() || currentUser.phone || '';

  const proofRole = currentUser.role === 'artisan' ? 'artisan' : 'particulier';

  const proofWaUrl = buildAdminProofWhatsAppUrl({
    userId: currentUser.id,
    username: currentUser.username,
    role: proofRole,
    name: accountName,
    phone: accountPhone,
    email: emailInput.trim() || undefined,
    planDays: selectedPlan.days,
    priceDzd: selectedPlan.priceDzd,
    ccpReference: ccpRefInput.trim() || undefined,
    lang,
  });

  const proofEmailUrl = buildAdminProofEmailUrl({
    userId: currentUser.id,
    username: currentUser.username,
    role: proofRole,
    name: accountName,
    phone: accountPhone,
    email: emailInput.trim() || undefined,
    planDays: selectedPlan.days,
    priceDzd: selectedPlan.priceDzd,
    ccpReference: ccpRefInput.trim() || undefined,
    lang,
  });

  const handleCopy = async (field: 'ccp' | 'rip' | 'id', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      onNotify(t.saas.copySuccess);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      onNotify(t.saas.copySuccess);
    }
  };

  const handleDeclareProofSent = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onSubmitPaymentProof({
        planDays: selectedPlan.days,
        amountDzd: selectedPlan.priceDzd,
        email: emailInput.trim() || undefined,
        ccpReference: ccpRefInput.trim() || undefined,
      });
      onNotify(t.paymentProof.pendingToast);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t.auth.networkError);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-lg max-h-[92vh] flex flex-col bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
        {/* Dark slate header */}
        <div className="bg-[#1E293B] text-white px-6 py-5 relative shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3.5 end-3.5 min-h-[40px] min-w-[40px] rounded-xl text-slate-300 hover:bg-white/10 hover:text-white flex items-center justify-center cursor-pointer"
            aria-label={t.common.close}
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3 mb-2.5">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isProActive ? 'bg-emerald-500' : 'bg-[#F97316]'
              }`}
            >
              {isProActive ? (
                <ShieldCheck className="w-5 h-5 text-white" />
              ) : (
                <Crown className="w-5 h-5 text-white" />
              )}
            </div>
            <div className="text-xs text-slate-300 font-mono tabular-nums">
              <span className="font-bold text-white">{currentUser.username}</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              <span dir="ltr">{accountPhone}</span>
            </div>
          </div>

          <h2 className="text-lg sm:text-xl font-extrabold tracking-tight pe-8">
            {titleText}
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1 leading-relaxed">
            {subtitleText}
          </p>

          {!isProActive && (
            <div className="mt-3.5 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-300 tabular-nums">
                <span>{t.trial.badge}</span>
                <span className="font-semibold text-white">
                  {isPortfolioLimit
                    ? t.portfolio.limitBanner(activeUsed, FREE_PORTFOLIO_LIMIT)
                    : t.trial.counterLabel(activeUsed, FREE_QUOTE_LIMIT)}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    reason !== 'manual' ? 'bg-red-400' : 'bg-[#F97316]'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Scrollable body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {isProActive && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 space-y-2">
              <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
                <ShieldCheck className="w-5 h-5 shrink-0" />
                <span>
                  {currentUser.planDays === 'unlimited' || !currentUser.expiresAt
                    ? t.saas.proActiveLifetime
                    : t.saas.proActiveUntil(currentUser.expiresAt)}
                </span>
              </div>
              {currentUser.ccpReference && (
                <p className="text-xs text-emerald-700 font-mono tabular-nums">
                  {t.admin.ccpRefLabel} : {currentUser.ccpReference}
                </p>
              )}
            </div>
          )}

          {isPending && !isProActive && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
                <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                <span>{t.paymentProof.pendingTitle}</span>
              </div>
              <p className="text-xs text-amber-800 leading-relaxed">
                {t.paymentProof.pendingDesc}
              </p>
              {currentUser.ccpReference && (
                <p className="text-xs font-mono text-amber-900 pt-1 tabular-nums">
                  {t.admin.ccpRefLabel} : {currentUser.ccpReference}
                </p>
              )}
            </div>
          )}

          <ul className="space-y-2.5">
            {t.trial.benefits.map((benefit) => (
              <li
                key={benefit}
                className="flex items-start gap-2.5 text-xs sm:text-sm text-[#1E293B]"
              >
                <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                </span>
                <span className="leading-snug font-medium">{benefit}</span>
              </li>
            ))}
          </ul>

          {!isProActive && (
            <>
              {/* Step 1: Plan Selection */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <h3 className="text-xs sm:text-sm font-bold text-[#1E293B]">
                  {t.paymentProof.planSectionTitle}
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {SAAS_ADMIN_PAYMENT_CONFIG.plans.map((plan) => {
                    const active = selectedPlanDays === plan.days;
                    return (
                      <button
                        key={String(plan.days)}
                        type="button"
                        onClick={() => setSelectedPlanDays(plan.days)}
                        className={`p-2.5 rounded-xl border text-start transition-colors cursor-pointer ${
                          active
                            ? 'border-[#F97316] bg-orange-50'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <p className="text-[11px] font-semibold text-slate-600">
                          {t.paymentProof.planDurationLabel(plan.days)}
                        </p>
                        <p className="text-xs sm:text-sm font-extrabold text-[#1E293B] mt-0.5 tabular-nums">
                          {formatDZD(plan.priceDzd, lang)}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Admin CCP / BaridiMob coordinates + Account reminder */}
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                <h3 className="text-xs sm:text-sm font-bold text-[#1E293B]">
                  {t.paymentProof.ccpBoxTitle}
                </h3>

                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2 bg-white rounded-xl border border-slate-200 px-3 py-2">
                    <div className="min-w-0">
                      <span className="text-slate-500 block text-[11px]">
                        {t.paymentProof.ccpLabel}
                      </span>
                      <span
                        dir="ltr"
                        className="font-mono font-bold text-[#1E293B] tabular-nums"
                      >
                        {SAAS_ADMIN_PAYMENT_CONFIG.ccp}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy('ccp', SAAS_ADMIN_PAYMENT_CONFIG.ccp)}
                      className="min-h-[34px] px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#1E293B] text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {copiedField === 'ccp' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{t.paymentProof.copyCcpBtn}</span>
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 bg-white rounded-xl border border-slate-200 px-3 py-2">
                    <div className="min-w-0">
                      <span className="text-slate-500 block text-[11px]">
                        {t.paymentProof.ripLabel}
                      </span>
                      <span
                        dir="ltr"
                        className="font-mono font-bold text-[#1E293B] tabular-nums break-all"
                      >
                        {SAAS_ADMIN_PAYMENT_CONFIG.ripBaridiMob}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy('rip', SAAS_ADMIN_PAYMENT_CONFIG.ripBaridiMob)
                      }
                      className="min-h-[34px] px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#1E293B] text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {copiedField === 'rip' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{t.paymentProof.copyRipBtn}</span>
                    </button>
                  </div>

                  <p className="text-[11px] text-slate-600 px-1">
                    {t.paymentProof.holderLabel} :{' '}
                    <span className="font-semibold text-[#1E293B]">
                      {SAAS_ADMIN_PAYMENT_CONFIG.accountHolder}
                    </span>
                  </p>
                </div>

                <div className="rounded-xl bg-orange-50 border border-orange-200 px-3 py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] text-[#9A3412] font-medium">
                      {t.paymentProof.accountIdHint}
                    </p>
                    <p className="text-xs sm:text-sm font-extrabold font-mono text-[#1E293B] tabular-nums">
                      {currentUser.username} · {accountPhone} ({currentUser.id})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        'id',
                        `${currentUser.username} / ${accountPhone} (${currentUser.id})`
                      )
                    }
                    className="min-h-[34px] px-2.5 rounded-lg bg-white border border-orange-200 hover:bg-orange-100 text-[#9A3412] text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    {copiedField === 'id' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{t.paymentProof.copyIdBtn}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      {t.paymentProof.emailOptionalLabel}
                    </label>
                    <input
                      type="email"
                      dir="ltr"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder={t.paymentProof.emailPlaceholder}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:border-[#F97316]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      {t.paymentProof.refOptionalLabel}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={ccpRefInput}
                      onChange={(e) => setCcpRefInput(e.target.value)}
                      placeholder={t.paymentProof.refPlaceholder}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono focus:outline-none focus:border-[#F97316]"
                    />
                  </div>
                </div>
              </div>

              {/* Step 3: Send proof & mark pending */}
              <div className="space-y-2.5">
                <h3 className="text-xs sm:text-sm font-bold text-[#1E293B]">
                  {t.paymentProof.proofStepTitle}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <a
                    href={proofWaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[46px] px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors text-center"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>{t.paymentProof.sendWhatsAppProof}</span>
                  </a>

                  <a
                    href={proofEmailUrl}
                    className="min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#1E293B] hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors text-center"
                  >
                    <Mail className="w-4 h-4 shrink-0" />
                    <span>{t.paymentProof.sendEmailProof}</span>
                  </a>
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleDeclareProofSent()}
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <Clock className="w-4 h-4 shrink-0" />
                  )}
                  <span>{t.paymentProof.confirmSentBtn}</span>
                </button>
              </div>
            </>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] rounded-xl text-slate-500 hover:text-[#1E293B] hover:bg-slate-100 text-sm font-semibold transition-colors cursor-pointer"
          >
            {isProActive ? t.common.close : t.trial.later}
          </button>
        </div>
      </div>
    </div>
  );
};
