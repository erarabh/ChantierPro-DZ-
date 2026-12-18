import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Trash2,
  Camera,
  MapPin,
  X,
  HardHat,
  MessageCircle,
  CheckSquare,
  Square,
  ShoppingCart,
  Images,
  Loader2,
} from 'lucide-react';
import type {
  AppState,
  MaterialExpense,
  ShoppingItem,
  Site,
  SitePhoto,
  SiteStatus,
} from '../types';
import { getTranslations } from '../i18n';
import {
  buildShoppingListWhatsAppUrl,
  calcQuoteTotals,
  formatDate,
  formatDZD,
  formatTodayISO,
  generateId,
} from '../utils/format';
import {
  compressImage,
  InvalidImageFileError,
  PORTFOLIO_MAX_SIZE,
  PORTFOLIO_QUALITY,
} from '../utils/imageCompression';
import { VoiceInputButton } from './VoiceInputButton';

interface SitesViewProps {
  state: AppState;
  initialSelectedSiteId?: string | null;
  onConsumeInitialSite: () => void;
  onCreateSiteFromQuote: (quoteId: string) => void;
  onUpdateSite: (site: Site) => void;
  onDeleteSite: (siteId: string) => void;
  onAddSiteToPortfolio: (site: Site, preferredPhotoUrl?: string) => void;
  onNotify: (msg: string) => void;
}

const SITE_FILTERS: Array<'all' | SiteStatus> = ['all', 'todo', 'in_progress', 'done'];
const STATUS_OPTIONS: SiteStatus[] = ['todo', 'in_progress', 'done'];

export const SitesView: React.FC<SitesViewProps> = ({
  state,
  initialSelectedSiteId,
  onConsumeInitialSite,
  onCreateSiteFromQuote,
  onUpdateSite,
  onDeleteSite,
  onAddSiteToPortfolio,
  onNotify,
}) => {
  const t = getTranslations(state.language);
  const [filter, setFilter] = useState<'all' | SiteStatus>('all');
  const [selectedSiteId, setSelectedSiteId] = useState<string | null>(
    state.sites[0]?.id || null
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Add expense inline inputs
  const [innerTab, setInnerTab] = useState<'expenses' | 'shopping'>('expenses');
  const [expLabel, setExpLabel] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(formatTodayISO());

  // Add shopping item inline inputs
  const [shopLabel, setShopLabel] = useState('');
  const [shopQty, setShopQty] = useState('');

  // Photo upload stage
  const [photoStage, setPhotoStage] = useState<SitePhoto['stage']>('before');
  const [isCompressingPhoto, setIsCompressingPhoto] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (initialSelectedSiteId) {
      setSelectedSiteId(initialSelectedSiteId);
      onConsumeInitialSite();
    }
  }, [initialSelectedSiteId, onConsumeInitialSite]);

  const untrackedAcceptedQuotes = useMemo(() => {
    const trackedIds = new Set(state.sites.map((s) => s.quoteId));
    return state.quotes.filter(
      (q) =>
        (q.status === 'accepted' || q.status === 'invoiced') &&
        !trackedIds.has(q.id)
    );
  }, [state.quotes, state.sites]);

  const filteredSites = useMemo(() => {
    return state.sites.filter((s) => (filter === 'all' ? true : s.status === filter));
  }, [state.sites, filter]);

  const selectedSite = useMemo(
    () => state.sites.find((s) => s.id === selectedSiteId) || null,
    [state.sites, selectedSiteId]
  );

  const statusColor = (status: SiteStatus) => {
    switch (status) {
      case 'in_progress':
        return 'text-orange-700';
      case 'done':
        return 'text-emerald-700';
      default:
        return 'text-slate-600';
    }
  };

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSite || !expLabel.trim()) return;
    const amountNum = parseFloat(expAmount) || 0;
    if (amountNum <= 0) return;

    const expense: MaterialExpense = {
      id: generateId('exp'),
      label: expLabel.trim(),
      amount: Math.round(amountNum),
      date: expDate || formatTodayISO(),
    };
    onUpdateSite({
      ...selectedSite,
      expenses: [expense, ...selectedSite.expenses],
    });
    setExpLabel('');
    setExpAmount('');
    setExpDate(formatTodayISO());
  };

  const handleRemoveExpense = (expenseId: string) => {
    if (!selectedSite) return;
    onUpdateSite({
      ...selectedSite,
      expenses: selectedSite.expenses.filter((e) => e.id !== expenseId),
    });
  };

  const handleAddShoppingItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSite || !shopLabel.trim()) return;
    const item: ShoppingItem = {
      id: generateId('shp'),
      label: shopLabel.trim(),
      quantity: shopQty.trim(),
      checked: false,
    };
    const current = selectedSite.shoppingList || [];
    onUpdateSite({
      ...selectedSite,
      shoppingList: [item, ...current],
    });
    setShopLabel('');
    setShopQty('');
  };

  const handleToggleShoppingItem = (itemId: string) => {
    if (!selectedSite) return;
    const current = selectedSite.shoppingList || [];
    onUpdateSite({
      ...selectedSite,
      shoppingList: current.map((i) =>
        i.id === itemId ? { ...i, checked: !i.checked } : i
      ),
    });
  };

  const handleRemoveShoppingItem = (itemId: string) => {
    if (!selectedSite) return;
    const current = selectedSite.shoppingList || [];
    onUpdateSite({
      ...selectedSite,
      shoppingList: current.filter((i) => i.id !== itemId),
    });
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedSite) return;
    setIsCompressingPhoto(true);
    try {
      const dataUrl = await compressImage(
        file,
        PORTFOLIO_MAX_SIZE,
        PORTFOLIO_QUALITY
      );
      const photo: SitePhoto = {
        id: generateId('pho'),
        dataUrl,
        caption: file.name.replace(/\.[^/.]+$/, ''),
        stage: photoStage,
        createdAt: formatTodayISO(),
      };
      onUpdateSite({
        ...selectedSite,
        photos: [photo, ...selectedSite.photos],
      });
      onNotify(state.language === 'ar' ? 'تمت إضافة الصورة.' : 'Photo ajoutée.');
    } catch (err) {
      onNotify(
        err instanceof InvalidImageFileError
          ? t.settings.notAnImageError
          : state.language === 'ar'
          ? 'تعذر تحميل الصورة.'
          : 'Impossible de charger cette image.'
      );
    } finally {
      setIsCompressingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemovePhoto = (photoId: string) => {
    if (!selectedSite) return;
    onUpdateSite({
      ...selectedSite,
      photos: selectedSite.photos.filter((p) => p.id !== photoId),
    });
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E293B]">
            {t.sites.title}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5 tabular-nums">
            {state.sites.length}{' '}
            {state.language === 'ar'
              ? 'ورشة'
              : state.sites.length > 1
              ? 'chantiers suivis'
              : 'chantier suivi'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className="w-full sm:w-auto min-h-[48px] px-5 py-2.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-5 h-5" />
          <span>{t.sites.startFromQuote}</span>
        </button>
      </div>

      {/* Filter tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto no-scrollbar">
        {SITE_FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filter === f
                ? 'bg-white text-[#1E293B] shadow-sm'
                : 'text-slate-600 hover:text-[#1E293B]'
            }`}
          >
            {t.sites.statuses[f]}
          </button>
        ))}
      </div>

      {/* Split view: List + Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
          {filteredSites.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">{t.common.noData}</div>
          ) : (
            filteredSites.map((site) => {
              const client = state.clients.find((c) => c.id === site.clientId);
              const quote = state.quotes.find((q) => q.id === site.quoteId);
              const quoteTotal = quote ? calcQuoteTotals(quote).totalTTC : 0;
              const expensesTotal = site.expenses.reduce((s, e) => s + e.amount, 0);
              const margin = quoteTotal - expensesTotal;
              const active = selectedSite?.id === site.id;

              return (
                <button
                  key={site.id}
                  type="button"
                  onClick={() => setSelectedSiteId(site.id)}
                  className={`w-full text-start p-4 sm:p-5 transition-colors cursor-pointer ${
                    active ? 'bg-orange-50/50' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500">
                        <span className={`font-semibold ${statusColor(site.status)}`}>
                          {t.sites.statuses[site.status]}
                        </span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {formatDate(site.startDate, state.language)}
                        </span>
                      </p>
                      <p className="text-base font-bold text-[#1E293B] mt-1 truncate">
                        {site.title}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {client?.name || '—'}
                        {site.address ? ` · ${site.address}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs tabular-nums">
                    <span className="text-slate-500">
                      {t.sites.expensesTotal} :{' '}
                      <strong className="text-slate-700">
                        {formatDZD(expensesTotal, state.language)}
                      </strong>
                    </span>
                    <span className="font-bold text-emerald-700">
                      {formatDZD(margin, state.language)}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Selected Site Workspace */}
        {selectedSite ? (() => {
          const client = state.clients.find((c) => c.id === selectedSite.clientId);
          const quote = state.quotes.find((q) => q.id === selectedSite.quoteId);
          const quoteTotal = quote ? calcQuoteTotals(quote).totalTTC : 0;
          const expensesTotal = selectedSite.expenses.reduce((s, e) => s + e.amount, 0);
          const netMargin = quoteTotal - expensesTotal;

          return (
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-6">
              {/* Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <HardHat className="w-4 h-4 text-[#F97316]" />
                    <span className="tabular-nums">
                      {quote?.invoiceNumber || quote?.number || ''}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{client?.name || '—'}</span>
                  </div>
                  <h2 className="text-xl font-bold text-[#1E293B] mt-1">
                    {selectedSite.title}
                  </h2>
                  {selectedSite.address && (
                    <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span>{selectedSite.address}</span>
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(selectedSite.id)}
                  className="min-h-[44px] min-w-[44px] rounded-xl text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer shrink-0"
                  aria-label={t.common.delete}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {/* Status Segmented Selector */}
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl">
                {STATUS_OPTIONS.map((st) => {
                  const active = selectedSite.status === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => onUpdateSite({ ...selectedSite, status: st })}
                      className={`min-h-[42px] rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                        active
                          ? st === 'done'
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : st === 'in_progress'
                            ? 'bg-[#F97316] text-white shadow-sm'
                            : 'bg-[#1E293B] text-white shadow-sm'
                          : 'text-slate-600 hover:text-[#1E293B]'
                      }`}
                    >
                      {t.sites.statuses[st]}
                    </button>
                  );
                })}
              </div>

              {selectedSite.status === 'done' && (
                <button
                  type="button"
                  onClick={() => onAddSiteToPortfolio(selectedSite)}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-orange-50 hover:bg-orange-100 border border-orange-200 text-[#C2410C] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Images className="w-4 h-4 shrink-0" />
                  <span>{t.portfolio.addFromSite}</span>
                </button>
              )}

              {/* Financial Margin Strip (unboxed hairline separation) */}
              <div className="grid grid-cols-3 gap-3 py-4 border-y border-slate-100">
                <div>
                  <p className="text-xs text-slate-500">{t.sites.quoteAmount}</p>
                  <p className="text-sm sm:text-lg font-bold text-[#1E293B] mt-0.5 tabular-nums">
                    {formatDZD(quoteTotal, state.language)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">{t.sites.expensesTotal}</p>
                  <p className="text-sm sm:text-lg font-bold text-orange-600 mt-0.5 tabular-nums">
                    {formatDZD(expensesTotal, state.language)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">{t.sites.netMargin}</p>
                  <p
                    className={`text-sm sm:text-lg font-bold mt-0.5 tabular-nums ${
                      netMargin >= 0 ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {formatDZD(netMargin, state.language)}
                  </p>
                </div>
              </div>

              {/* Inner Tab Switcher: Dépenses vs Liste matériaux à acheter */}
              {(() => {
                const shoppingList = selectedSite.shoppingList || [];
                const pendingCount = shoppingList.filter((i) => !i.checked).length;

                return (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setInnerTab('expenses')}
                        className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                          innerTab === 'expenses'
                            ? 'bg-white text-[#1E293B] shadow-sm'
                            : 'text-slate-600 hover:text-[#1E293B]'
                        }`}
                      >
                        {t.sites.expensesTab} ({selectedSite.expenses.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setInnerTab('shopping')}
                        className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                          innerTab === 'shopping'
                            ? 'bg-white text-[#1E293B] shadow-sm'
                            : 'text-slate-600 hover:text-[#1E293B]'
                        }`}
                      >
                        <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {t.sites.shoppingTab} ({pendingCount})
                        </span>
                      </button>
                    </div>

                    {innerTab === 'expenses' ? (
                      <div className="space-y-3">
                        <h3 className="text-sm font-bold text-[#1E293B]">
                          {t.sites.expensesTitle}
                        </h3>

                        <form
                          onSubmit={handleAddExpense}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2"
                        >
                          <input
                            type="text"
                            required
                            value={expLabel}
                            onChange={(e) => setExpLabel(e.target.value)}
                            placeholder={t.sites.expensePlaceholder}
                            className="sm:col-span-6 min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#F97316]"
                          />
                          <input
                            type="number"
                            required
                            min={1}
                            step={50}
                            value={expAmount}
                            onChange={(e) => setExpAmount(e.target.value)}
                            placeholder={t.sites.expenseAmount}
                            className="sm:col-span-3 min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-[#F97316]"
                          />
                          <button
                            type="submit"
                            className="sm:col-span-3 min-h-[44px] px-4 rounded-xl bg-[#1E293B] hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <Plus className="w-4 h-4" />
                            <span>{t.common.add}</span>
                          </button>
                        </form>

                        {selectedSite.expenses.length === 0 ? (
                          <p className="text-sm text-slate-400 py-2">
                            {t.sites.noExpenses}
                          </p>
                        ) : (
                          <div className="divide-y divide-slate-100">
                            {selectedSite.expenses.map((exp) => (
                              <div
                                key={exp.id}
                                className="py-2.5 flex items-center justify-between gap-3 text-sm"
                              >
                                <div className="min-w-0">
                                  <p className="font-medium text-[#1E293B] truncate">
                                    {exp.label}
                                  </p>
                                  <p className="text-xs text-slate-400 tabular-nums">
                                    {formatDate(exp.date, state.language)}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className="font-semibold text-orange-700 tabular-nums">
                                    − {formatDZD(exp.amount, state.language)}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveExpense(exp.id)}
                                    className="min-h-[36px] min-w-[36px] rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                                    aria-label={t.common.delete}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <h3 className="text-sm font-bold text-[#1E293B]">
                          {t.sites.shoppingTitle}
                        </h3>

                        <form
                          onSubmit={handleAddShoppingItem}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2"
                        >
                          <div className="sm:col-span-6 flex items-center gap-1.5">
                            <input
                              type="text"
                              required
                              value={shopLabel}
                              onChange={(e) => setShopLabel(e.target.value)}
                              placeholder={t.sites.shoppingItemPlaceholder}
                              className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#F97316]"
                            />
                            <VoiceInputButton
                              lang={state.language}
                              onTranscript={(spoken) =>
                                setShopLabel((prev) =>
                                  prev ? `${prev} ${spoken}` : spoken
                                )
                              }
                              className="min-h-[44px] min-w-[40px] rounded-xl"
                            />
                          </div>
                          <input
                            type="text"
                            value={shopQty}
                            onChange={(e) => setShopQty(e.target.value)}
                            placeholder={t.sites.shoppingQtyPlaceholder}
                            className="sm:col-span-3 min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#F97316]"
                          />
                          <button
                            type="submit"
                            className="sm:col-span-3 min-h-[44px] px-4 rounded-xl bg-[#1E293B] hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <Plus className="w-4 h-4" />
                            <span>{t.common.add}</span>
                          </button>
                        </form>

                        {shoppingList.length === 0 ? (
                          <p className="text-sm text-slate-400 py-2">
                            {t.sites.shoppingEmpty}
                          </p>
                        ) : (
                          <>
                            <div className="divide-y divide-slate-100">
                              {shoppingList.map((item) => (
                                <div
                                  key={item.id}
                                  className="py-2.5 flex items-center justify-between gap-3 text-sm"
                                >
                                  <button
                                    type="button"
                                    onClick={() => handleToggleShoppingItem(item.id)}
                                    className="flex-1 text-start flex items-center gap-2.5 min-w-0 cursor-pointer"
                                  >
                                    {item.checked ? (
                                      <CheckSquare className="w-5 h-5 text-emerald-600 shrink-0" />
                                    ) : (
                                      <Square className="w-5 h-5 text-slate-300 shrink-0" />
                                    )}
                                    <span
                                      className={`truncate ${
                                        item.checked
                                          ? 'line-through text-slate-400'
                                          : 'font-medium text-[#1E293B]'
                                      }`}
                                    >
                                      {item.label}
                                    </span>
                                  </button>
                                  <div className="flex items-center gap-2 shrink-0">
                                    {item.quantity && (
                                      <span className="text-xs font-semibold text-slate-600 tabular-nums">
                                        {item.quantity}
                                      </span>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveShoppingItem(item.id)}
                                      className="min-h-[36px] min-w-[36px] rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                                      aria-label={t.common.delete}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>

                            <div className="flex flex-col sm:flex-row gap-2 pt-2">
                              <a
                                href={buildShoppingListWhatsAppUrl(
                                  selectedSite.title,
                                  shoppingList,
                                  state.profile,
                                  undefined,
                                  state.language
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex-1 min-h-[46px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
                              >
                                <MessageCircle className="w-4 h-4 shrink-0" />
                                <span>{t.sites.shareShoppingAny}</span>
                              </a>
                              {client?.phone && (
                                <a
                                  href={buildShoppingListWhatsAppUrl(
                                    selectedSite.title,
                                    shoppingList,
                                    state.profile,
                                    client.phone,
                                    state.language
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="min-h-[46px] px-4 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                                >
                                  <span>{t.sites.shareShoppingClient}</span>
                                </a>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Site Notes + Voice Dictation */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <label className="block text-sm font-bold text-[#1E293B]">
                    {t.sites.notesTitle}
                  </label>
                  <VoiceInputButton
                    lang={state.language}
                    onTranscript={(spoken) =>
                      onUpdateSite({
                        ...selectedSite,
                        notes: selectedSite.notes
                          ? `${selectedSite.notes} ${spoken}`
                          : spoken,
                      })
                    }
                    className="min-h-[36px] min-w-[36px]"
                  />
                </div>
                <textarea
                  rows={3}
                  value={selectedSite.notes}
                  onChange={(e) =>
                    onUpdateSite({ ...selectedSite, notes: e.target.value })
                  }
                  placeholder={t.sites.notesPlaceholder}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-700 leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#F97316]/30 focus:border-[#F97316]"
                />
              </div>

              {/* Photos Before / After */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#1E293B]">
                    {t.sites.photosTitle}
                  </h3>
                  <div className="flex items-center gap-2">
                    <select
                      value={photoStage}
                      onChange={(e) =>
                        setPhotoStage(e.target.value as SitePhoto['stage'])
                      }
                      className="min-h-[40px] px-2.5 rounded-xl border border-slate-200 text-xs font-medium bg-white"
                    >
                      <option value="before">{t.sites.stages.before}</option>
                      <option value="during">{t.sites.stages.during}</option>
                      <option value="after">{t.sites.stages.after}</option>
                    </select>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isCompressingPhoto}
                      className="min-h-[40px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-65 text-[#1E293B] text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      {isCompressingPhoto ? (
                        <Loader2 className="w-4 h-4 animate-spin text-[#F97316]" />
                      ) : (
                        <Camera className="w-4 h-4" />
                      )}
                      <span>
                        {isCompressingPhoto
                          ? t.common.optimizingPhoto
                          : t.sites.addPhoto}
                      </span>
                    </button>
                  </div>
                </div>

                {selectedSite.photos.length === 0 ? (
                  <p className="text-sm text-slate-400">{t.sites.noPhotos}</p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {selectedSite.photos.map((photo) => (
                      <div
                        key={photo.id}
                        className="group relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100 aspect-[4/3]"
                      >
                        <img
                          src={photo.dataUrl}
                          alt={photo.caption}
                          loading="lazy"
                          decoding="async"
                          onClick={() => setLightboxUrl(photo.dataUrl)}
                          className="w-full h-full object-cover cursor-pointer"
                        />
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-2.5 py-1.5 flex items-center justify-between gap-1 text-[11px] text-white font-medium">
                          <span>{t.sites.stages[photo.stage]}</span>
                          <div className="flex items-center gap-1">
                            {selectedSite.status === 'done' && (
                              <button
                                type="button"
                                onClick={() =>
                                  onAddSiteToPortfolio(selectedSite, photo.dataUrl)
                                }
                                className="px-1.5 py-1 rounded bg-[#F97316]/90 hover:bg-[#EA580C] text-[10px] font-semibold cursor-pointer whitespace-nowrap"
                                title={t.portfolio.addFromSite}
                              >
                                {t.portfolio.button}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemovePhoto(photo.id)}
                              className="p-1 rounded hover:bg-red-600/80 cursor-pointer"
                              aria-label={t.common.delete}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })() : (
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-400">
            {t.dashboard.noActiveSites}
          </div>
        )}
      </div>

      {/* Create site from accepted quote modal */}
      {pickerOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#1E293B]">
                {t.sites.startFromQuote}
              </h3>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label={t.common.close}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {untrackedAcceptedQuotes.length === 0 ? (
              <p className="text-sm text-slate-500 py-3">{t.sites.allTracked}</p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                {untrackedAcceptedQuotes.map((q) => {
                  const client = state.clients.find((c) => c.id === q.clientId);
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        onCreateSiteFromQuote(q.id);
                        setPickerOpen(false);
                      }}
                      className="w-full text-start py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 px-2 rounded-lg cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#1E293B] truncate">
                          {q.title}
                        </p>
                        <p className="text-xs text-slate-500">
                          {q.invoiceNumber || q.number} · {client?.name || '—'}
                        </p>
                      </div>
                      <span className="text-xs font-bold text-[#1E293B] tabular-nums shrink-0">
                        {formatDZD(calcQuoteTotals(q).totalTTC, state.language)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Lightbox */}
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4 cursor-pointer"
        >
          <img
            src={lightboxUrl}
            alt="Aperçu chantier"
            className="max-w-full max-h-[88vh] rounded-xl object-contain"
          />
        </div>
      )}

      {/* Delete confirm */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-xl">
            <p className="text-sm text-slate-700">{t.sites.deleteConfirm}</p>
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
                  onDeleteSite(confirmDeleteId);
                  setSelectedSiteId(
                    state.sites.find((s) => s.id !== confirmDeleteId)?.id || null
                  );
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
    </div>
  );
};
