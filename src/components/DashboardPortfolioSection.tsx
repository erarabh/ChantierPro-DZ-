import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Edit3,
  Images,
  Loader2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppState,
  CatalogCategory,
  PortfolioItem,
  PortfolioStage,
} from '../types';
import { getTranslations } from '../i18n';
import { FREE_PORTFOLIO_LIMIT, PRO_PORTFOLIO_LIMIT } from '../data/seed';
import { isStateProActive } from '../services/saas';
import {
  formatTodayISO,
} from '../utils/format';
import {
  compressImage,
  InvalidImageFileError,
  PORTFOLIO_MAX_SIZE,
  PORTFOLIO_QUALITY,
} from '../utils/imageCompression';

interface DashboardPortfolioSectionProps {
  state: AppState;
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
}

const CATEGORIES: CatalogCategory[] = [
  'plumbing',
  'electricity',
  'painting',
  'tiling',
  'masonry',
];

const STAGES: PortfolioStage[] = ['finished', 'before', 'after'];

export const DashboardPortfolioSection: React.FC<
  DashboardPortfolioSectionProps
> = ({
  state,
  prefillFromSite,
  onConsumePrefill,
  onAddPortfolioItem,
  onUpdatePortfolioItem,
  onDeletePortfolioItem,
  onQuotaExceeded,
  onNotify,
}) => {
  const t = getTranslations(state.language);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PortfolioItem | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<CatalogCategory>('plumbing');
  const [stage, setStage] = useState<PortfolioStage>('finished');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [isCompressing, setIsCompressing] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const userCreatedCount = useMemo(
    () => state.portfolio.filter((p) => !p.isDemo).length,
    [state.portfolio]
  );

  useEffect(() => {
    if (!prefillFromSite) return;
    setEditingItem(null);
    setTitle(prefillFromSite.title || '');
    setCategory(prefillFromSite.category || 'plumbing');
    setStage(prefillFromSite.stage || 'finished');
    setDescription(prefillFromSite.description || '');
    setImageUrl(prefillFromSite.imageUrl || '');
    setFormOpen(true);
    onConsumePrefill?.();
  }, [prefillFromSite, onConsumePrefill]);

  const isProActive = isStateProActive(state);
  const portfolioLimit = isProActive ? PRO_PORTFOLIO_LIMIT : FREE_PORTFOLIO_LIMIT;
  const clampedCount = Math.min(userCreatedCount, portfolioLimit);
  const isAtQuota = userCreatedCount >= portfolioLimit;

  const handleOpenAdd = () => {
    if (!isProActive && userCreatedCount >= FREE_PORTFOLIO_LIMIT) {
      onQuotaExceeded();
      return;
    }
    if (isProActive && userCreatedCount >= PRO_PORTFOLIO_LIMIT) {
      onNotify(t.portfolio.proLimitReached(PRO_PORTFOLIO_LIMIT));
      return;
    }
    setEditingItem(null);
    setTitle('');
    setCategory('plumbing');
    setStage('finished');
    setDescription('');
    setImageUrl('');
    setFormOpen(true);
  };

  const handleOpenEdit = (item: PortfolioItem) => {
    setEditingItem(item);
    setTitle(item.title);
    setCategory(item.category);
    setStage(item.stage);
    setDescription(item.description);
    setImageUrl(item.imageUrl);
    setFormOpen(true);
  };

  const handlePickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsCompressing(true);
    try {
      const compressed = await compressImage(
        file,
        PORTFOLIO_MAX_SIZE,
        PORTFOLIO_QUALITY
      );
      setImageUrl(compressed);
    } catch (err) {
      onNotify(
        err instanceof InvalidImageFileError
          ? t.settings.notAnImageError
          : t.settings.avatarError
      );
    } finally {
      setIsCompressing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !imageUrl) return;

    const wilaya = state.profile.address.trim() || undefined;

    if (editingItem) {
      onUpdatePortfolioItem({
        ...editingItem,
        title: title.trim(),
        category,
        wilaya: editingItem.wilaya || wilaya,
        stage,
        description: description.trim(),
        imageUrl,
        sortOrder: editingItem.sortOrder ?? 0,
        isPublished: editingItem.isPublished !== false,
      });
      setFormOpen(false);
      setEditingItem(null);
      return;
    }

    const localTempId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `00000000-0000-4000-8000-${Date.now().toString(16).padStart(12, '0').slice(-12)}`;

    const item: PortfolioItem = {
      id: localTempId,
      title: title.trim(),
      category,
      wilaya,
      stage,
      description: description.trim(),
      imageUrl,
      sortOrder: state.portfolio.length,
      isPublished: true,
      createdAt: formatTodayISO(),
      isDemo: false,
    };
    const ok = onAddPortfolioItem(item);
    if (ok) {
      setFormOpen(false);
    }
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      {/* Header: Title, Freemium realization counter, Add button (NO share links) */}
      <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#F97316] flex items-center justify-center shrink-0">
            <Images className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
              <h2 className="text-base font-bold text-[#1E293B]">
                {t.portfolio.title}
              </h2>
              <span
                className={`text-xs font-bold tabular-nums ${
                  isAtQuota ? 'text-amber-700' : 'text-[#C2410C]'
                }`}
              >
                {t.portfolio.photoCounter(clampedCount, portfolioLimit)}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {isProActive
                ? t.portfolio.proLimitBanner(clampedCount, PRO_PORTFOLIO_LIMIT)
                : t.portfolio.limitBanner(clampedCount, FREE_PORTFOLIO_LIMIT)}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className={`min-h-[44px] px-4 py-2 rounded-xl text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
            isProActive && isAtQuota
              ? 'bg-slate-400 hover:bg-slate-500'
              : 'bg-[#F97316] hover:bg-[#EA580C]'
          }`}
        >
          <Plus className="w-4 h-4 stroke-[2.5] shrink-0" />
          <span>{t.portfolio.addButton}</span>
        </button>
      </div>

      {/* Realizations thumbnails & quick edit/delete list */}
      {state.portfolio.length === 0 ? (
        <div className="p-6 text-sm text-slate-500">
          {t.portfolio.emptyLocalList}
        </div>
      ) : (
        <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {state.portfolio.map((item) => (
            <article
              key={item.id}
              className="rounded-xl border border-slate-200 bg-slate-50/40 overflow-hidden flex flex-col"
            >
              <div className="relative aspect-[16/10] bg-slate-100 overflow-hidden">
                <img
                  src={item.imageUrl}
                  alt={item.title}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onClick={() => setLightboxUrl(item.imageUrl)}
                  className="w-full h-full object-cover cursor-pointer"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent px-3 py-2 text-[11px] font-medium text-white">
                  {t.portfolio.stages[item.stage]}
                  {item.isDemo ? ` · ${t.portfolio.demoTag}` : ''}
                </div>
              </div>

              <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-[11px] font-medium text-slate-500">
                    {t.quotes.categories[item.category]}
                  </p>
                  <h3 className="text-sm font-bold text-[#1E293B] leading-snug line-clamp-2">
                    {item.title}
                  </h3>
                  {item.description && (
                    <p className="text-xs text-slate-600 line-clamp-2">
                      {item.description}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-slate-200/70">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(item)}
                    className="flex-1 min-h-[38px] px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[#1E293B] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.common.edit}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(item.id)}
                    className="min-h-[38px] min-w-[38px] px-2.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-600 flex items-center justify-center cursor-pointer"
                    aria-label={t.common.delete}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Add / Edit Realization Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSave}
            className="w-full sm:max-w-md max-h-[90vh] flex flex-col bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <h3 className="text-base font-bold text-[#1E293B]">
                {editingItem ? t.portfolio.editTitle : t.portfolio.addButton}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="min-h-[40px] min-w-[40px] rounded-xl text-slate-500 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                aria-label={t.common.close}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3.5 flex-1">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {t.portfolio.fieldPhoto} *
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePickPhoto}
                  className="hidden"
                />
                {imageUrl ? (
                  <div className="relative aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                    <img
                      src={imageUrl}
                      alt={title || 'Aperçu'}
                      className="w-full h-full object-cover"
                    />
                    {isCompressing && (
                      <div
                        role="status"
                        aria-live="polite"
                        className="absolute inset-0 bg-slate-900/65 backdrop-blur-[1px] flex flex-col items-center justify-center gap-2 text-white text-xs font-semibold"
                      >
                        <Loader2 className="w-6 h-6 animate-spin text-[#F97316]" />
                        <span>{t.common.optimizingPhoto}</span>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isCompressing}
                      className="absolute bottom-2.5 end-2.5 min-h-[36px] px-3 rounded-lg bg-slate-900/80 disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      {isCompressing ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Camera className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {isCompressing
                          ? t.common.optimizingPhoto
                          : t.settings.changeAvatar}
                      </span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isCompressing}
                    className="w-full min-h-[112px] rounded-xl border-2 border-dashed border-slate-300 hover:border-[#F97316] disabled:opacity-80 bg-slate-50 text-slate-600 flex flex-col items-center justify-center gap-2 text-xs font-semibold cursor-pointer transition-colors"
                  >
                    {isCompressing ? (
                      <Loader2 className="w-6 h-6 animate-spin text-[#F97316]" />
                    ) : (
                      <Camera className="w-6 h-6 text-[#F97316]" />
                    )}
                    <span>
                      {isCompressing
                        ? t.common.optimizingPhoto
                        : t.portfolio.pickPhoto}
                    </span>
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.portfolio.fieldTitle} *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t.portfolio.fieldTitlePlaceholder}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#F97316]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.portfolio.fieldCategory}
                  </label>
                  <select
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as CatalogCategory)
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-sm"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {t.quotes.categories[c]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.portfolio.fieldStage}
                  </label>
                  <select
                    value={stage}
                    onChange={(e) => setStage(e.target.value as PortfolioStage)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-sm"
                  >
                    {STAGES.map((st) => (
                      <option key={st} value={st}>
                        {t.portfolio.stages[st]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.portfolio.fieldDescription} ({t.common.optional})
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={t.portfolio.fieldDescPlaceholder}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#F97316]"
                />
              </div>
            </div>

            <div className="px-5 py-4 border-t border-slate-100 bg-slate-50 flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="flex-1 min-h-[46px] rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={!title.trim() || !imageUrl || isCompressing}
                className="flex-1 min-h-[46px] rounded-xl bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
              >
                {t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm delete realization */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-xl">
            <p className="text-sm text-slate-700">{t.portfolio.deleteConfirm}</p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeletePortfolioItem(confirmDeleteId);
                  setConfirmDeleteId(null);
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold cursor-pointer"
              >
                {t.common.delete}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Photo zoom lightbox */}
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4 cursor-pointer"
        >
          <img
            src={lightboxUrl}
            alt="Réalisation"
            className="max-w-full max-h-[88vh] rounded-xl object-contain"
          />
        </div>
      )}
    </section>
  );
};
