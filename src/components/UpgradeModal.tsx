import React from 'react';
import { Check, Crown, MessageCircle, X } from 'lucide-react';
import type { ArtisanProfile, Language } from '../types';
import { getTranslations } from '../i18n';
import { FREE_PORTFOLIO_LIMIT, FREE_QUOTE_LIMIT } from '../data/seed';

export type UpgradeReason = 'manual' | 'quotes' | 'portfolio';

interface UpgradeModalProps {
  lang: Language;
  profile: ArtisanProfile;
  usedQuotes: number;
  usedPortfolio: number;
  reason: UpgradeReason;
  onClose: () => void;
}

export const UpgradeModal: React.FC<UpgradeModalProps> = ({
  lang,
  profile,
  usedQuotes,
  usedPortfolio,
  reason,
  onClose,
}) => {
  const t = getTranslations(lang);
  const isPortfolioLimit = reason === 'portfolio';
  const isQuotesLimit = reason === 'quotes';

  const activeUsed = isPortfolioLimit
    ? Math.min(usedPortfolio, FREE_PORTFOLIO_LIMIT)
    : Math.min(usedQuotes, FREE_QUOTE_LIMIT);
  const activeLimit = isPortfolioLimit ? FREE_PORTFOLIO_LIMIT : FREE_QUOTE_LIMIT;
  const pct = Math.min(100, Math.round((activeUsed / activeLimit) * 100));

  const titleText = isPortfolioLimit
    ? t.trial.portfolioLimitTitle
    : isQuotesLimit
    ? t.trial.limitTitle
    : t.trial.modalTitle;

  const subtitleText = isPortfolioLimit
    ? t.trial.portfolioLimitSubtitle(FREE_PORTFOLIO_LIMIT)
    : isQuotesLimit
    ? t.trial.limitSubtitle(FREE_QUOTE_LIMIT)
    : t.trial.manualSubtitle;

  const waMessage =
    lang === 'ar'
      ? [
          `السلام عليكم، أرغب في تفعيل تطبيق ChantierPro DZ نسخة Pro / SaaS لنشاطي.`,
          `• الاسم / المؤسسة : ${profile.businessName}`,
          profile.specialty ? `• الحرفة : ${profile.specialty}` : '',
          profile.phone ? `• الهاتف : ${profile.phone}` : '',
          `يرجى إرسال تفاصيل التفعيل والاشتراك. شكراً.`,
        ]
          .filter(Boolean)
          .join('\n')
      : [
          `Bonjour, je souhaite activer ChantierPro DZ version Pro / SaaS pour mon activité.`,
          `• Nom / Entreprise : ${profile.businessName}`,
          profile.specialty ? `• Métier : ${profile.specialty}` : '',
          profile.phone ? `• Téléphone : ${profile.phone}` : '',
          `Merci de m'envoyer les modalités d'activation et le tarif.`,
        ]
          .filter(Boolean)
          .join('\n');

  const waUrl = `https://wa.me/?text=${encodeURIComponent(waMessage)}`;

  return (
    <div className="fixed inset-0 z-[70] bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
        {/* Dark slate header */}
        <div className="bg-[#1E293B] text-white px-6 py-5 relative">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3.5 end-3.5 min-h-[40px] min-w-[40px] rounded-xl text-slate-300 hover:bg-white/10 hover:text-white flex items-center justify-center cursor-pointer"
            aria-label={t.common.close}
          >
            <X className="w-5 h-5" />
          </button>

          <div className="w-11 h-11 rounded-2xl bg-[#F97316] flex items-center justify-center mb-3">
            <Crown className="w-5 h-5 text-white" />
          </div>

          <h2 className="text-xl font-extrabold tracking-tight pe-8">
            {titleText}
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1.5 leading-relaxed">
            {subtitleText}
          </p>

          {/* Usage bar */}
          <div className="mt-4 space-y-1.5">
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
        </div>

        {/* Benefits + CTA */}
        <div className="p-6 space-y-5">
          <ul className="space-y-3">
            {t.trial.benefits.map((benefit) => (
              <li
                key={benefit}
                className="flex items-start gap-3 text-sm text-[#1E293B]"
              >
                <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                </span>
                <span className="leading-snug font-medium">{benefit}</span>
              </li>
            ))}
          </ul>

          <div className="space-y-2.5 pt-1">
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[50px] px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors text-center"
            >
              <MessageCircle className="w-5 h-5 shrink-0" />
              <span>{t.trial.whatsappCta}</span>
            </a>

            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[44px] rounded-xl text-slate-500 hover:text-[#1E293B] hover:bg-slate-100 text-sm font-semibold transition-colors cursor-pointer"
            >
              {t.trial.later}
            </button>
          </div>

          <p className="text-[11px] text-center text-slate-400">{t.trial.note}</p>
        </div>
      </div>
    </div>
  );
};
