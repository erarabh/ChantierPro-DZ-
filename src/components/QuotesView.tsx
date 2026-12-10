import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Printer,
  MessageCircle,
  FileCheck2,
  HardHat,
  Pencil,
  Trash2,
  X,
  Check,
  Send,
  Copy,
  BookOpen,
  Star,
} from 'lucide-react';
import type {
  AppState,
  CatalogItem,
  Client,
  Quote,
  QuoteLine,
  QuoteStatus,
  QuoteUnit,
  WhatsAppLang,
} from '../types';
import { getTranslations } from '../i18n';
import { FREE_QUOTE_LIMIT } from '../data/seed';
import { isStateProActive } from '../services/saas';
import {
  buildQuoteWhatsAppMessage,
  buildQuoteWhatsAppUrl,
  calcQuoteTotals,
  formatDate,
  formatDZD,
  formatTodayISO,
  generateId,
  nextDocumentNumber,
} from '../utils/format';
import { QuotePrintModal } from './QuotePrintModal';
import { CatalogPickerModal } from './CatalogPickerModal';
import { VoiceInputButton } from './VoiceInputButton';

interface QuotesViewProps {
  state: AppState;
  initialOpenNew?: boolean;
  initialClientId?: string | null;
  initialSelectedQuoteId?: string | null;
  onConsumeInitialIntent: () => void;
  onSaveQuote: (quote: Quote, isNew: boolean) => void;
  onDeleteQuote: (quoteId: string) => void;
  onDuplicateQuote: (quoteId: string) => Quote | null;
  onSaveClient: (client: Client, isNew: boolean) => void;
  onConvertToInvoice: (quoteId: string) => void;
  onUpdateQuoteStatus: (quoteId: string, status: QuoteStatus) => void;
  onOpenOrCreateSite: (quoteId: string) => void;
  onChangeWhatsappLang: (lang: WhatsAppLang) => void;
  onAddFavoriteLine: (line: QuoteLine) => void;
  onToggleCatalogFavorite: (itemId: string) => void;
  onDeleteCustomCatalogItem: (itemId: string) => void;
  onToggleAvatarOnPdf: (show: boolean) => void;
  onQuotaExceeded: () => void;
  onNotify: (msg: string) => void;
}

const UNITS: QuoteUnit[] = ['m²', 'ml', 'u', 'forfait'];
const FILTERS: Array<'all' | QuoteStatus> = ['all', 'draft', 'sent', 'accepted', 'invoiced'];

export const QuotesView: React.FC<QuotesViewProps> = ({
  state,
  initialOpenNew,
  initialClientId,
  initialSelectedQuoteId,
  onConsumeInitialIntent,
  onSaveQuote,
  onDeleteQuote,
  onDuplicateQuote,
  onSaveClient,
  onConvertToInvoice,
  onUpdateQuoteStatus,
  onOpenOrCreateSite,
  onChangeWhatsappLang,
  onAddFavoriteLine,
  onToggleCatalogFavorite,
  onDeleteCustomCatalogItem,
  onToggleAvatarOnPdf,
  onQuotaExceeded,
  onNotify,
}) => {
  const t = getTranslations(state.language);
  const [filter, setFilter] = useState<'all' | QuoteStatus>('all');
  const [selectedQuoteId, setSelectedQuoteId] = useState<string | null>(null);
  const [printQuoteId, setPrintQuoteId] = useState<string | null>(null);
  const [whatsappQuoteId, setWhatsappQuoteId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [catalogOpen, setCatalogOpen] = useState(false);

  // Builder state
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingQuote, setEditingQuote] = useState<Quote | null>(null);
  const [clientId, setClientId] = useState('');
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [depositPercent, setDepositPercent] = useState(state.profile.defaultDepositPercent);
  const [tvaEnabled, setTvaEnabled] = useState(false);
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<QuoteLine[]>([]);

  // Quick-add client inside builder
  const [quickClientOpen, setQuickClientOpen] = useState(false);
  const [qcName, setQcName] = useState('');
  const [qcPhone, setQcPhone] = useState('');
  const [qcCity, setQcCity] = useState('');

  const openNewBuilder = (presetClientId?: string | null) => {
    if (!isStateProActive(state) && state.userQuotesCreated >= FREE_QUOTE_LIMIT) {
      onQuotaExceeded();
      return;
    }
    setEditingQuote(null);
    setClientId(presetClientId || state.clients[0]?.id || '');
    setTitle('');
    setDueDate('');
    setDepositPercent(state.profile.defaultDepositPercent || 40);
    setTvaEnabled(false);
    setNotes('');
    setLines([
      { id: generateId('ln'), description: '', quantity: 1, unit: 'forfait', unitPrice: 0 },
    ]);
    setQuickClientOpen(false);
    setBuilderOpen(true);
  };

  const openEditBuilder = (quote: Quote) => {
    setEditingQuote(quote);
    setClientId(quote.clientId);
    setTitle(quote.title);
    setDueDate(quote.dueDate || '');
    setDepositPercent(quote.depositPercent);
    setTvaEnabled(quote.tvaEnabled);
    setNotes(quote.notes || '');
    setLines(quote.lines.map((l) => ({ ...l })));
    setQuickClientOpen(false);
    setBuilderOpen(true);
  };

  useEffect(() => {
    if (initialOpenNew) {
      openNewBuilder(initialClientId);
      onConsumeInitialIntent();
    } else if (initialSelectedQuoteId) {
      setSelectedQuoteId(initialSelectedQuoteId);
      onConsumeInitialIntent();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialOpenNew, initialClientId, initialSelectedQuoteId]);

  const clientMap = useMemo(() => {
    const map = new Map<string, Client>();
    for (const c of state.clients) map.set(c.id, c);
    return map;
  }, [state.clients]);

  const counts = useMemo(() => {
    const c: Record<'all' | QuoteStatus, number> = {
      all: state.quotes.length,
      draft: 0,
      sent: 0,
      accepted: 0,
      invoiced: 0,
    };
    for (const q of state.quotes) c[q.status] += 1;
    return c;
  }, [state.quotes]);

  const filteredQuotes = useMemo(() => {
    return [...state.quotes]
      .filter((q) => (filter === 'all' ? true : q.status === filter))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [state.quotes, filter]);

  const selectedQuote = useMemo(
    () => state.quotes.find((q) => q.id === selectedQuoteId) || null,
    [state.quotes, selectedQuoteId]
  );

  const printQuote = useMemo(
    () => state.quotes.find((q) => q.id === printQuoteId) || null,
    [state.quotes, printQuoteId]
  );

  const whatsappQuote = useMemo(
    () => state.quotes.find((q) => q.id === whatsappQuoteId) || null,
    [state.quotes, whatsappQuoteId]
  );

  const builderTotals = useMemo(
    () => calcQuoteTotals({ lines, tvaEnabled, tvaRate: 19 }),
    [lines, tvaEnabled]
  );

  const statusTextColor = (status: QuoteStatus) => {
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

  const addLine = () => {
    setLines((prev) => [
      ...prev,
      { id: generateId('ln'), description: '', quantity: 1, unit: 'm²', unitPrice: 0 },
    ]);
  };

  const updateLine = (id: string, patch: Partial<QuoteLine>) => {
    setLines((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  };

  const removeLine = (id: string) => {
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.id !== id) : prev));
  };

  const handleAddFromCatalog = (item: CatalogItem) => {
    setLines((prev) => {
      // Replace the single blank placeholder line if the user hasn't typed anything yet
      if (
        prev.length === 1 &&
        !prev[0].description.trim() &&
        (!prev[0].unitPrice || prev[0].unitPrice === 0)
      ) {
        return [
          {
            id: prev[0].id,
            description: item.description,
            quantity: 1,
            unit: item.unit,
            unitPrice: item.unitPrice,
          },
        ];
      }
      return [
        ...prev,
        {
          id: generateId('ln'),
          description: item.description,
          quantity: 1,
          unit: item.unit,
          unitPrice: item.unitPrice,
        },
      ];
    });
    onNotify(t.quotes.catalogAdded);
  };

  const handleDuplicate = (quoteId: string) => {
    const copy = onDuplicateQuote(quoteId);
    if (copy) {
      setSelectedQuoteId(copy.id);
      openEditBuilder(copy);
    }
  };

  const isLineInFavorites = (desc: string) => {
    const norm = desc.trim().toLowerCase();
    if (!norm) return false;
    return state.catalog.some(
      (c) => c.isFavorite && c.description.trim().toLowerCase() === norm
    );
  };

  const handleQuickCreateClient = () => {
    if (!qcName.trim() || !qcPhone.trim()) return;
    const newClient: Client = {
      id: generateId('cli'),
      name: qcName.trim(),
      phone: qcPhone.trim(),
      city: qcCity.trim(),
      note: '',
      createdAt: formatTodayISO(),
    };
    onSaveClient(newClient, true);
    setClientId(newClient.id);
    setQcName('');
    setQcPhone('');
    setQcCity('');
    setQuickClientOpen(false);
  };

  const handleSaveBuilder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId || !title.trim()) return;
    const validLines = lines
      .filter((l) => l.description.trim().length > 0)
      .map((l) => ({
        ...l,
        description: l.description.trim(),
        quantity: Math.max(0.01, Number(l.quantity) || 1),
        unitPrice: Math.max(0, Number(l.unitPrice) || 0),
      }));
    if (validLines.length === 0) return;

    const isNew = !editingQuote;
    const quote: Quote = {
      id: editingQuote ? editingQuote.id : generateId('quo'),
      number: editingQuote
        ? editingQuote.number
        : nextDocumentNumber(
            state.quotes.map((q) => q.number),
            'DEV'
          ),
      invoiceNumber: editingQuote?.invoiceNumber,
      clientId,
      title: title.trim(),
      status: editingQuote ? editingQuote.status : 'draft',
      lines: validLines,
      tvaEnabled,
      tvaRate: 19,
      depositPercent: Math.min(100, Math.max(0, Number(depositPercent) || 0)),
      createdAt: editingQuote ? editingQuote.createdAt : formatTodayISO(),
      dueDate: dueDate || undefined,
      notes: notes.trim() || undefined,
    };
    onSaveQuote(quote, isNew);
    setBuilderOpen(false);
    setSelectedQuoteId(quote.id);
  };

  return (
    <div className="space-y-5">
      {/* Header + New CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E293B]">
            {t.quotes.title}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5 tabular-nums">
            {t.dashboard.quotesCount(state.quotes.length)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => openNewBuilder()}
          className="w-full sm:w-auto min-h-[48px] px-5 py-2.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] active:scale-[0.98] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-5 h-5" />
          <span>{t.quotes.newQuote}</span>
        </button>
      </div>

      {/* Interactive Filter Segmented Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto no-scrollbar">
        {FILTERS.map((f) => {
          const active = filter === f;
          return (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                active
                  ? 'bg-white text-[#1E293B] shadow-sm'
                  : 'text-slate-600 hover:text-[#1E293B]'
              }`}
            >
              <span>{t.quotes.statuses[f]}</span>
              <span className="text-[11px] text-slate-400 tabular-nums">{counts[f]}</span>
            </button>
          );
        })}
      </div>

      {/* Quotes List + Detail split on desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-6 space-y-3">
          {filteredQuotes.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              {t.quotes.noQuotesFilter}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
              {filteredQuotes.map((quote) => {
                const client = clientMap.get(quote.clientId);
                const { totalTTC } = calcQuoteTotals(quote);
                const isSelected = selectedQuote?.id === quote.id;
                return (
                  <button
                    key={quote.id}
                    type="button"
                    onClick={() => setSelectedQuoteId(quote.id)}
                    className={`w-full text-start p-4 sm:p-5 transition-colors cursor-pointer ${
                      isSelected ? 'bg-orange-50/50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs text-slate-500 tabular-nums">
                          <span className="font-semibold text-[#1E293B]">
                            {quote.invoiceNumber || quote.number}
                          </span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span className={`font-semibold ${statusTextColor(quote.status)}`}>
                            {t.quotes.statuses[quote.status]}
                          </span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>{formatDate(quote.createdAt, state.language)}</span>
                        </p>
                        <p className="text-base font-bold text-[#1E293B] mt-1 truncate">
                          {quote.title}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">
                          {client?.name || '—'} · {quote.lines.length}{' '}
                          {state.language === 'ar' ? 'بنود' : 'lignes'}
                          {quote.tvaEnabled ? ' · TVA 19%' : ' · HT (0%)'}
                        </p>
                      </div>
                      <p className="text-base font-bold text-[#1E293B] tabular-nums whitespace-nowrap shrink-0">
                        {formatDZD(totalTTC, state.language)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Quote Detail */}
        {selectedQuote ? (
          <div className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm flex items-end lg:static lg:inset-auto lg:z-auto lg:bg-transparent lg:backdrop-blur-none lg:col-span-6">
            {(() => {
              const client = clientMap.get(selectedQuote.clientId);
              const { totalHT, tvaAmount, totalTTC } = calcQuoteTotals(selectedQuote);
              const hasSite = state.sites.some((s) => s.quoteId === selectedQuote.id);
              const depositAmount = Math.round(
                (totalTTC * selectedQuote.depositPercent) / 100
              );

              return (
                <div className="w-full max-h-[90vh] lg:max-h-none overflow-y-auto bg-white rounded-t-3xl lg:rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
                  <div className="w-10 h-1.5 bg-slate-200 rounded-full mx-auto lg:hidden" />

                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500 tabular-nums">
                        <span className="font-bold text-[#1E293B]">
                          {selectedQuote.invoiceNumber || selectedQuote.number}
                        </span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span
                          className={`font-semibold ${statusTextColor(
                            selectedQuote.status
                          )}`}
                        >
                          {t.quotes.statuses[selectedQuote.status]}
                        </span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{formatDate(selectedQuote.createdAt, state.language)}</span>
                      </p>
                      <h2 className="text-xl font-bold text-[#1E293B] mt-1">
                        {selectedQuote.title}
                      </h2>
                      <p className="text-sm text-slate-600 mt-0.5">
                        {client?.name || '—'}{' '}
                        {client?.phone && (
                          <span className="text-slate-400 tabular-nums" dir="ltr">
                            · {client.phone}
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDuplicate(selectedQuote.id)}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 cursor-pointer"
                        aria-label={t.quotes.duplicate}
                        title={t.quotes.duplicate}
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditBuilder(selectedQuote)}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 cursor-pointer"
                        aria-label={t.common.edit}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(selectedQuote.id)}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-red-600 hover:bg-red-50 cursor-pointer"
                        aria-label={t.common.delete}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedQuoteId(null)}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 lg:hidden cursor-pointer"
                        aria-label={t.common.close}
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                  </div>

                  {/* Lines summary */}
                  <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                    {selectedQuote.lines.map((line) => (
                      <div
                        key={line.id}
                        className="py-3 flex items-start justify-between gap-3 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-[#1E293B]">{line.description}</p>
                          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            {line.quantity} {t.quotes.units[line.unit]} ×{' '}
                            {formatDZD(line.unitPrice, state.language)}
                          </p>
                        </div>
                        <span className="font-semibold text-[#1E293B] tabular-nums whitespace-nowrap shrink-0">
                          {formatDZD(line.quantity * line.unitPrice, state.language)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Totals */}
                  <div className="space-y-1.5 text-sm">
                    <div className="flex justify-between text-slate-600">
                      <span>{t.quotes.totalHT}</span>
                      <span className="tabular-nums font-medium">
                        {formatDZD(totalHT, state.language)}
                      </span>
                    </div>
                    {selectedQuote.tvaEnabled && (
                      <div className="flex justify-between text-slate-600">
                        <span>{t.quotes.tva}</span>
                        <span className="tabular-nums font-medium">
                          {formatDZD(tvaAmount, state.language)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between text-lg font-extrabold text-[#1E293B] pt-1.5 border-t border-slate-100">
                      <span>
                        {selectedQuote.tvaEnabled
                          ? t.quotes.totalTTC
                          : t.quotes.totalNet}
                      </span>
                      <span className="tabular-nums">
                        {formatDZD(totalTTC, state.language)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {t.quotes.depositAmount} ({selectedQuote.depositPercent}%) :{' '}
                      <span className="font-semibold text-slate-700">
                        {formatDZD(depositAmount, state.language)}
                      </span>
                    </p>
                  </div>

                  {/* Action Buttons */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => setPrintQuoteId(selectedQuote.id)}
                      className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#1E293B] hover:bg-slate-800 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <Printer className="w-4 h-4 shrink-0" />
                      <span>{t.common.print}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setWhatsappQuoteId(selectedQuote.id)}
                      className="min-h-[48px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>{t.quotes.sendWhatsApp}</span>
                    </button>

                    {selectedQuote.status === 'draft' && (
                      <button
                        type="button"
                        onClick={() => onUpdateQuoteStatus(selectedQuote.id, 'sent')}
                        className="min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-[#1E293B] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                      >
                        <Send className="w-4 h-4 shrink-0" />
                        <span>{t.quotes.markSent}</span>
                      </button>
                    )}

                    {(selectedQuote.status === 'draft' ||
                      selectedQuote.status === 'sent') && (
                      <button
                        type="button"
                        onClick={() => onUpdateQuoteStatus(selectedQuote.id, 'accepted')}
                        className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                      >
                        <Check className="w-4 h-4 shrink-0" />
                        <span>{t.quotes.markAccepted}</span>
                      </button>
                    )}

                    {selectedQuote.status === 'accepted' && !selectedQuote.invoiceNumber && (
                      <button
                        type="button"
                        onClick={() => onConvertToInvoice(selectedQuote.id)}
                        className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                      >
                        <FileCheck2 className="w-4 h-4 shrink-0" />
                        <span>{t.quotes.convertInvoice}</span>
                      </button>
                    )}

                    {(selectedQuote.status === 'accepted' ||
                      selectedQuote.status === 'invoiced') && (
                      <button
                        type="button"
                        onClick={() => onOpenOrCreateSite(selectedQuote.id)}
                        className="min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-[#1E293B] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                      >
                        <HardHat className="w-4 h-4 shrink-0" />
                        <span>
                          {hasSite
                            ? t.quotes.trackSite
                            : t.quotes.trackSite}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleDuplicate(selectedQuote.id)}
                      className="min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-[#1E293B] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <Copy className="w-4 h-4 shrink-0" />
                      <span>{t.quotes.duplicate}</span>
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        ) : (
          <div className="hidden lg:flex lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-10 items-center justify-center text-sm text-slate-400">
            {state.language === 'ar'
              ? 'اختر كشفاً للمعاينة أو الطباعة أو الإرسال عبر واتساب.'
              : 'Sélectionnez un devis pour le consulter, imprimer en PDF ou envoyer sur WhatsApp.'}
          </div>
        )}
      </div>

      {/* Quote Builder Modal */}
      {builderOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSaveBuilder}
            className="w-full sm:max-w-2xl max-h-[94vh] flex flex-col bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <h2 className="text-lg font-bold text-[#1E293B]">
                {editingQuote ? t.quotes.editQuote : t.quotes.newQuote}
              </h2>
              <button
                type="button"
                onClick={() => setBuilderOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label={t.common.close}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="p-5 overflow-y-auto space-y-5 flex-1">
              {/* Client selector + inline quick create */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">
                    {t.common.client} *
                  </label>
                  <button
                    type="button"
                    onClick={() => setQuickClientOpen((v) => !v)}
                    className="text-xs font-semibold text-[#F97316] hover:text-[#EA580C] cursor-pointer"
                  >
                    {quickClientOpen ? t.common.cancel : t.quotes.quickAddClient}
                  </button>
                </div>

                {!quickClientOpen ? (
                  <select
                    required
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#F97316]/30 focus:border-[#F97316]"
                  >
                    <option value="">{t.quotes.selectClient}</option>
                    {state.clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} — {c.phone}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="bg-slate-50 rounded-xl p-3.5 space-y-2.5 border border-slate-200">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        value={qcName}
                        onChange={(e) => setQcName(e.target.value)}
                        placeholder={t.clients.fullName}
                        className="min-h-[42px] px-3 rounded-lg border border-slate-200 bg-white text-sm"
                      />
                      <input
                        type="tel"
                        dir="ltr"
                        value={qcPhone}
                        onChange={(e) => setQcPhone(e.target.value)}
                        placeholder="0550 12 34 56"
                        className="min-h-[42px] px-3 rounded-lg border border-slate-200 bg-white text-sm tabular-nums"
                      />
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={qcCity}
                        onChange={(e) => setQcCity(e.target.value)}
                        placeholder={t.clients.city}
                        className="flex-1 min-h-[42px] px-3 rounded-lg border border-slate-200 bg-white text-sm"
                      />
                      <button
                        type="button"
                        onClick={handleQuickCreateClient}
                        className="min-h-[42px] px-4 rounded-lg bg-[#1E293B] text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                      >
                        {t.common.add}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Title + meta */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-6">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.quotes.quoteTitle} *
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder={t.quotes.quoteTitlePlaceholder}
                      className="flex-1 min-w-0 min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#F97316]/30 focus:border-[#F97316]"
                    />
                    <VoiceInputButton
                      lang={state.language}
                      onTranscript={(spoken) =>
                        setTitle((prev) => (prev ? `${prev} ${spoken}` : spoken))
                      }
                      className="min-h-[46px] min-w-[46px] rounded-xl"
                    />
                  </div>
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.quotes.depositPercent}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={depositPercent}
                    onChange={(e) => setDepositPercent(Number(e.target.value))}
                    className="w-full min-h-[46px] px-3 py-2.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#F97316]/30 focus:border-[#F97316]"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.quotes.dueDate}
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full min-h-[46px] px-3 py-2.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#F97316]/30 focus:border-[#F97316]"
                  />
                </div>
              </div>

              {/* Dynamic Work Lines */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#1E293B]">
                    {t.quotes.linesTitle}
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCatalogOpen(true)}
                      className="min-h-[38px] px-3 rounded-lg bg-orange-50 hover:bg-orange-100 border border-orange-200 text-[#C2410C] text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <BookOpen className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.quotes.addFromCatalog}</span>
                    </button>
                    <button
                      type="button"
                      onClick={addLine}
                      className="min-h-[38px] px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#1E293B] text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.quotes.addLine}</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  {lines.map((line, index) => {
                    const savedFav = isLineInFavorites(line.description);
                    return (
                    <div
                      key={line.id}
                      className="bg-slate-50 rounded-xl p-3 space-y-2.5 border border-slate-200"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-400 w-5 tabular-nums shrink-0">
                          {index + 1}.
                        </span>
                        <input
                          type="text"
                          required
                          value={line.description}
                          onChange={(e) =>
                            updateLine(line.id, { description: e.target.value })
                          }
                          placeholder={t.quotes.descPlaceholder}
                          className="flex-1 min-w-0 min-h-[42px] px-3 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:border-[#F97316]"
                        />
                        <VoiceInputButton
                          lang={state.language}
                          onTranscript={(spoken) =>
                            updateLine(line.id, {
                              description: line.description
                                ? `${line.description} ${spoken}`
                                : spoken,
                            })
                          }
                          className="min-h-[42px] min-w-[40px]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!line.description.trim()) return;
                            onAddFavoriteLine(line);
                          }}
                          disabled={!line.description.trim()}
                          className="min-h-[42px] min-w-[40px] rounded-lg hover:bg-orange-50 disabled:opacity-35 flex items-center justify-center cursor-pointer shrink-0"
                          aria-label={t.quotes.saveFavorite}
                          title={t.quotes.saveFavorite}
                        >
                          <Star
                            className={`w-4 h-4 ${
                              savedFav
                                ? 'text-[#F97316] fill-[#F97316]'
                                : 'text-slate-400'
                            }`}
                          />
                        </button>
                        {lines.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeLine(line.id)}
                            className="min-h-[42px] min-w-[38px] rounded-lg text-red-500 hover:bg-red-50 flex items-center justify-center cursor-pointer shrink-0"
                            aria-label={t.common.delete}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-12 gap-2 items-end">
                        <div className="col-span-3">
                          <label className="block text-[11px] text-slate-500 mb-0.5">
                            {t.quotes.qty}
                          </label>
                          <input
                            type="number"
                            min={0.01}
                            step="any"
                            value={line.quantity}
                            onChange={(e) =>
                              updateLine(line.id, {
                                quantity: parseFloat(e.target.value) || 0,
                              })
                            }
                            className="w-full min-h-[40px] px-2.5 rounded-lg border border-slate-200 bg-white text-sm tabular-nums"
                          />
                        </div>
                        <div className="col-span-3">
                          <label className="block text-[11px] text-slate-500 mb-0.5">
                            {t.quotes.unit}
                          </label>
                          <select
                            value={line.unit}
                            onChange={(e) =>
                              updateLine(line.id, { unit: e.target.value as QuoteUnit })
                            }
                            className="w-full min-h-[40px] px-2 rounded-lg border border-slate-200 bg-white text-sm"
                          >
                            {UNITS.map((u) => (
                              <option key={u} value={u}>
                                {t.quotes.units[u]}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="col-span-4">
                          <label className="block text-[11px] text-slate-500 mb-0.5">
                            {t.quotes.unitPrice}
                          </label>
                          <input
                            type="number"
                            min={0}
                            step={100}
                            value={line.unitPrice}
                            onChange={(e) =>
                              updateLine(line.id, {
                                unitPrice: parseFloat(e.target.value) || 0,
                              })
                            }
                            className="w-full min-h-[40px] px-2.5 rounded-lg border border-slate-200 bg-white text-sm tabular-nums"
                          />
                        </div>
                        <div className="col-span-2 text-end pb-2">
                          <span className="text-xs font-bold text-[#1E293B] tabular-nums">
                            {Math.round(line.quantity * line.unitPrice).toLocaleString(
                              'fr-FR'
                            )}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                  })}
                </div>
              </div>

              {/* TVA Toggle (0% IFU vs 19%) */}
              <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                <div>
                  <p className="text-sm font-semibold text-[#1E293B]">
                    {t.quotes.tvaToggle}
                  </p>
                  <p className="text-xs text-slate-500">{t.quotes.tvaOffHint}</p>
                </div>
                <input
                  type="checkbox"
                  checked={tvaEnabled}
                  onChange={(e) => setTvaEnabled(e.target.checked)}
                  className="w-5 h-5 accent-[#F97316] rounded cursor-pointer"
                />
              </label>

              {/* Notes */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">
                    {t.common.notes} ({t.common.optional})
                  </label>
                  <VoiceInputButton
                    lang={state.language}
                    onTranscript={(spoken) =>
                      setNotes((prev) => (prev ? `${prev} ${spoken}` : spoken))
                    }
                    className="min-h-[34px] min-w-[34px]"
                  />
                </div>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Garantie, délai, fournitures à la charge du client..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#F97316]"
                />
              </div>
            </div>

            {/* Sticky Totals + Save Footer */}
            <div className="px-5 py-4 border-t border-slate-200 bg-slate-50 space-y-3 shrink-0">
              <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums">
                <span>
                  {t.quotes.totalHT} : <strong>{formatDZD(builderTotals.totalHT, state.language)}</strong>
                  {tvaEnabled && (
                    <>
                      {' · '}
                      {t.quotes.tva} :{' '}
                      <strong>{formatDZD(builderTotals.tvaAmount, state.language)}</strong>
                    </>
                  )}
                </span>
                <span className="text-base font-extrabold text-[#1E293B]">
                  {formatDZD(builderTotals.totalTTC, state.language)}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setBuilderOpen(false)}
                  className="flex-1 min-h-[48px] rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[48px] rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold cursor-pointer"
                >
                  {t.common.save}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* WhatsApp Quote Preview Modal (FR / Darija switch) */}
      {whatsappQuote && (() => {
        const client = clientMap.get(whatsappQuote.clientId);
        if (!client) return null;
        const previewText = buildQuoteWhatsAppMessage(
          whatsappQuote,
          client,
          state.profile,
          state.whatsappLang
        );
        const waUrl = buildQuoteWhatsAppUrl(
          whatsappQuote,
          client,
          state.profile,
          state.whatsappLang
        );
        return (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#1E293B]">
                  {t.quotes.whatsappModalTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => setWhatsappQuoteId(null)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
                  aria-label={t.common.close}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => onChangeWhatsappLang('fr')}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    state.whatsappLang === 'fr'
                      ? 'bg-white text-[#1E293B] shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  {t.common.french}
                </button>
                <button
                  type="button"
                  onClick={() => onChangeWhatsappLang('darija')}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    state.whatsappLang === 'darija'
                      ? 'bg-white text-[#1E293B] shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  {t.common.darija}
                </button>
              </div>

              <pre
                dir={state.whatsappLang === 'darija' ? 'rtl' : 'ltr'}
                className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-slate-800 bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 max-h-64 overflow-y-auto leading-relaxed"
              >
                {previewText}
              </pre>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setWhatsappQuoteId(null)}
                  className="flex-1 min-h-[48px] rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  {t.common.cancel}
                </button>
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    if (whatsappQuote.status === 'draft') {
                      onUpdateQuoteStatus(whatsappQuote.id, 'sent');
                    }
                    setWhatsappQuoteId(null);
                  }}
                  className="flex-1 min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>{t.quotes.openWhatsApp}</span>
                </a>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Catalog Picker Modal */}
      {catalogOpen && (
        <CatalogPickerModal
          items={state.catalog}
          lang={state.language}
          onSelect={handleAddFromCatalog}
          onToggleFavorite={onToggleCatalogFavorite}
          onDeleteCustom={onDeleteCustomCatalogItem}
          onClose={() => setCatalogOpen(false)}
        />
      )}

      {/* A4 Print / PDF Modal */}
      {printQuote && (
        <QuotePrintModal
          quote={printQuote}
          client={clientMap.get(printQuote.clientId)}
          profile={state.profile}
          lang={state.language}
          onToggleAvatarOnPdf={onToggleAvatarOnPdf}
          onClose={() => setPrintQuoteId(null)}
        />
      )}

      {/* Delete Confirm */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 p-6 space-y-4 shadow-xl">
            <p className="text-sm text-slate-700">{t.quotes.deleteConfirm}</p>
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
                  onDeleteQuote(confirmDeleteId);
                  if (selectedQuoteId === confirmDeleteId) setSelectedQuoteId(null);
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
