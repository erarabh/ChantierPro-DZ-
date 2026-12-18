import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Hammer,
  HardHat,
  MapPin,
  MessageCircle,
  Paintbrush,
  Phone,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
  Zap,
  ZoomIn,
} from 'lucide-react';
import type {
  CatalogCategory,
  Language,
  PublicPortfolioData,
  PublicPortfolioItem,
} from '../types';
import { getTranslations } from '../i18n';
import {
  buildDirectQuoteRequestUrl,
  formatPhoneForTel,
} from '../utils/format';
import { ArtisanAvatar } from './ArtisanAvatar';

interface PublicPortfolioViewProps {
  data: PublicPortfolioData | null;
  isLoading?: boolean;
  initialLanguage?: Language;
  isPreviewMode?: boolean;
  embedded?: boolean;
  onExitPreview?: () => void;
}

const ALL_CATEGORIES: CatalogCategory[] = [
  'plumbing',
  'electricity',
  'painting',
  'tiling',
  'masonry',
];

function CategoryCraftIcon({
  category,
  className = 'w-8 h-8',
}: {
  category: CatalogCategory;
  className?: string;
}) {
  switch (category) {
    case 'plumbing':
      return <Wrench className={className} />;
    case 'electricity':
      return <Zap className={className} />;
    case 'painting':
      return <Paintbrush className={className} />;
    case 'tiling':
      return <Sparkles className={className} />;
    case 'masonry':
      return <Hammer className={className} />;
    default:
      return <HardHat className={className} />;
  }
}

export const PublicPortfolioView: React.FC<PublicPortfolioViewProps> = ({
  data,
  isLoading = false,
  initialLanguage = 'fr',
  isPreviewMode = false,
  embedded = false,
  onExitPreview,
}) => {
  const [lang, setLang] = useState<Language>(initialLanguage);
  const [categoryFilter, setCategoryFilter] = useState<'all' | CatalogCategory>(
    'all'
  );
  const [lightboxItem, setLightboxItem] = useState<PublicPortfolioItem | null>(
    null
  );
  const [brokenIds, setBrokenIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setLang(initialLanguage);
  }, [initialLanguage]);

  const t = getTranslations(lang);

  // Sync HTML dir/lang cleanly when viewed standalone (not when embedded inside Mon Portfolio tab)
  useEffect(() => {
    if (embedded) return;
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang, embedded]);

  // Close lightbox on Escape
  useEffect(() => {
    if (!lightboxItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxItem(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxItem]);

  const availableCategories = useMemo(() => {
    if (!data) return [];
    const present = new Set(data.items.map((i) => i.category));
    return ALL_CATEGORIES.filter((c) => present.has(c));
  }, [data]);

  const filteredItems = useMemo(() => {
    if (!data) return [];
    if (categoryFilter === 'all') return data.items;
    return data.items.filter((item) => item.category === categoryFilter);
  }, [data, categoryFilter]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="w-10 h-10 rounded-full border-4 border-slate-200 border-t-[#F97316] animate-spin" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
        {isPreviewMode && onExitPreview && (
          <div className="bg-[#1E293B] text-white px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-slate-200">
              {t.portfolio.publicPreviewNotice}
            </span>
            <button
              type="button"
              onClick={onExitPreview}
              className="min-h-[38px] px-3 rounded-lg bg-[#F97316] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{t.portfolio.publicExitPreview}</span>
            </button>
          </div>
        )}
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center">
              <HardHat className="w-7 h-7" />
            </div>
            <h1 className="text-lg font-bold text-[#1E293B]">
              {t.portfolio.publicNotFoundTitle}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {t.portfolio.publicNotFoundDesc}
            </p>
          </div>
        </main>
        <footer className="py-6 text-center text-xs text-slate-500">
          {t.portfolio.publicPoweredBy}
        </footer>
      </div>
    );
  }

  const artisanName =
    data.artisan.businessName.trim() || t.settings.newArtisanDisplayName;
  const whatsappUrl = buildDirectQuoteRequestUrl(
    {
      businessName: artisanName,
      phone: data.artisan.phone,
    },
    lang
  );
  const telHref = data.artisan.phone
    ? `tel:${formatPhoneForTel(data.artisan.phone)}`
    : '';

  return (
    <div
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className={
        embedded
          ? 'bg-[#F8FAFC] text-[#1E293B] flex flex-col rounded-2xl border border-slate-200 overflow-hidden'
          : 'min-h-screen bg-[#F8FAFC] text-[#1E293B] flex flex-col'
      }
    >
      {/* Preview-only bar for the artisan inspecting their public page */}
      {isPreviewMode && onExitPreview && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5">
          <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
            <p className="text-xs font-medium text-amber-900">
              {t.portfolio.publicPreviewNotice}
            </p>
            <button
              type="button"
              onClick={onExitPreview}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#1E293B] hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{t.portfolio.publicExitPreview}</span>
            </button>
          </div>
        </div>
      )}

      {/* Pro Header Showcase */}
      <header className="bg-[#1E293B] text-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-8 sm:pb-10">
          {/* Top quiet utility row */}
          <div className="flex items-center justify-between gap-4 pb-5 border-b border-white/10">
            <span className="text-xs font-semibold tracking-tight text-slate-300">
              ChantierPro DZ
            </span>
            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'fr' ? 'ar' : 'fr'))}
              className="min-h-[38px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              {lang === 'fr' ? 'العربية' : 'Français'}
            </button>
          </div>

          {/* Artisan Profile Identity + Primary CTAs */}
          <div className="pt-6 sm:pt-8 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="flex items-start sm:items-center gap-4 sm:gap-5 min-w-0">
              <ArtisanAvatar
                photo={data.artisan.photo}
                name={artisanName}
                sizeClass="w-20 h-20 sm:w-24 sm:h-24"
                textClass="text-2xl sm:text-3xl"
                className="border-2 border-[#F97316] shadow-md"
              />
              <div className="min-w-0 space-y-1.5">
                {data.verified && (
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>{t.portfolio.publicVerifiedBadge}</span>
                  </div>
                )}
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white text-balance leading-tight">
                  {artisanName}
                </h1>
                {data.artisan.specialty && (
                  <p className="text-sm sm:text-base font-semibold text-[#F97316]">
                    {data.artisan.specialty}
                  </p>
                )}
                <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-sm text-slate-300">
                  {data.artisan.address && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>{data.artisan.address}</span>
                    </span>
                  )}
                  {data.artisan.phone && (
                    <span
                      className="inline-flex items-center gap-1.5 tabular-nums"
                      dir="ltr"
                    >
                      <Phone className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>{data.artisan.phone}</span>
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Client Primary Action Buttons */}
            <div className="flex flex-col sm:flex-row md:flex-col lg:flex-row gap-3 shrink-0">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[50px] px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shadow-sm"
              >
                <MessageCircle className="w-5 h-5 shrink-0" />
                <span>{t.portfolio.publicRequestQuoteWa}</span>
              </a>
              {telHref && (
                <a
                  href={telHref}
                  className="min-h-[50px] px-5 py-3 rounded-xl bg-white hover:bg-slate-100 text-[#1E293B] text-sm font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Phone className="w-4 h-4 text-[#F97316] shrink-0" />
                  <span>{t.portfolio.publicCallDirect}</span>
                </a>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Gallery Section */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-10 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#1E293B] tracking-tight">
              {t.portfolio.publicGalleryTitle}
            </h2>
            {data.items.length > 0 && (
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                {t.portfolio.publicZoomHint}
              </p>
            )}
          </div>

          {availableCategories.length > 1 && (
            <div className="flex items-center gap-1 p-1 bg-slate-200/75 rounded-xl overflow-x-auto no-scrollbar max-w-full">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  categoryFilter === 'all'
                    ? 'bg-white text-[#1E293B] shadow-sm'
                    : 'text-slate-600 hover:text-[#1E293B]'
                }`}
              >
                {t.common.all} ({data.items.length})
              </button>
              {availableCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    categoryFilter === cat
                      ? 'bg-white text-[#1E293B] shadow-sm'
                      : 'text-slate-600 hover:text-[#1E293B]'
                  }`}
                >
                  {t.quotes.categories[cat]}
                </button>
              ))}
            </div>
          )}
        </div>

        {filteredItems.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-500">
              {t.portfolio.publicEmptyGallery}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredItems.map((item) => {
              const hasRenderablePhoto =
                Boolean(item.imageUrl) && !brokenIds[item.id];
              return (
                <article
                  key={item.id}
                  className="bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col"
                >
                  {hasRenderablePhoto ? (
                    <button
                      type="button"
                      onClick={() => setLightboxItem(item)}
                      className="group relative aspect-[4/3] w-full bg-slate-100 overflow-hidden cursor-zoom-in block text-start"
                      aria-label={item.title}
                    >
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenIds((prev) => ({
                            ...prev,
                            [item.id]: true,
                          }))
                        }
                        className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent px-3.5 py-2.5 flex items-center justify-between">
                        <span className="px-2 py-0.5 rounded-md bg-slate-900/80 text-white text-[11px] font-semibold">
                          {t.portfolio.stages[item.stage]}
                        </span>
                        <span className="w-7 h-7 rounded-lg bg-black/40 text-white flex items-center justify-center">
                          <ZoomIn className="w-4 h-4" />
                        </span>
                      </div>
                    </button>
                  ) : (
                    <div className="relative aspect-[4/3] w-full bg-gradient-to-br from-slate-800 via-slate-900 to-slate-800 text-white p-5 flex flex-col justify-between">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2.5 py-1 rounded-md bg-white/15 text-white text-[11px] font-semibold">
                          {t.portfolio.stages[item.stage]}
                        </span>
                        <CategoryCraftIcon
                          category={item.category}
                          className="w-6 h-6 text-[#F97316]"
                        />
                      </div>
                      <p className="text-sm font-bold text-slate-100 line-clamp-2 leading-snug">
                        {item.title}
                      </p>
                    </div>
                  )}

                  <div className="p-4 sm:p-5 space-y-1.5 flex-1">
                    <p className="text-xs font-medium text-slate-500">
                      {t.quotes.categories[item.category]}
                      <span aria-hidden="true"> · </span>
                      {t.portfolio.stages[item.stage]}
                    </p>
                    <h3 className="text-base font-bold text-[#1E293B] leading-snug">
                      {item.title}
                    </h3>
                    {item.description && (
                      <p className="text-sm text-slate-600 leading-relaxed">
                        {item.description}
                      </p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Discreet SaaS attribution footer */}
      <footer className="border-t border-slate-200 bg-white py-5 px-4 text-center">
        <p className="text-xs font-medium text-slate-500">
          {t.portfolio.publicPoweredBy}
        </p>
      </footer>

      {/* Zoom Lightbox Modal */}
      {lightboxItem && lightboxItem.imageUrl && (
        <div
          onClick={() => setLightboxItem(null)}
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-3xl w-full bg-slate-900 rounded-2xl overflow-hidden border border-white/10 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setLightboxItem(null)}
              className="absolute top-3 end-3 z-10 min-h-[44px] min-w-[44px] rounded-xl bg-black/65 hover:bg-black/85 text-white flex items-center justify-center cursor-pointer"
              aria-label={t.common.close}
            >
              <X className="w-5 h-5" />
            </button>
            <div className="bg-black flex items-center justify-center max-h-[72vh]">
              <img
                src={lightboxItem.imageUrl}
                alt={lightboxItem.title}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-[72vh] object-contain"
              />
            </div>
            <div className="p-4 sm:p-5 bg-slate-900 text-white space-y-1">
              <p className="text-xs text-slate-400">
                {t.quotes.categories[lightboxItem.category]}
                <span aria-hidden="true"> · </span>
                {t.portfolio.stages[lightboxItem.stage]}
              </p>
              <h3 className="text-base font-bold">{lightboxItem.title}</h3>
              {lightboxItem.description && (
                <p className="text-sm text-slate-300 leading-relaxed">
                  {lightboxItem.description}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
