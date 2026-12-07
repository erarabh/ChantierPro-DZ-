import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  MessageCircle,
  X,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
} from 'lucide-react';
import type { AppState, Payment, PaymentMethod, WhatsAppLang } from '../types';
import { getTranslations } from '../i18n';
import {
  buildReminderWhatsAppMessage,
  buildReminderWhatsAppUrl,
  calcQuoteTotals,
  formatDate,
  formatDZD,
  formatPaymentDetails,
  formatTodayISO,
  generateId,
  isQuoteOverdue,
} from '../utils/format';

interface PaymentsViewProps {
  state: AppState;
  initialRemindQuoteId?: string | null;
  onConsumeInitialRemind: () => void;
  onAddPayment: (payment: Payment) => void;
  onDeletePayment: (paymentId: string) => void;
  onChangeWhatsappLang: (lang: WhatsAppLang) => void;
  onNotify: (msg: string) => void;
  onOpenSettings: () => void;
}

const METHODS: PaymentMethod[] = ['cash', 'baridimob', 'transfer'];

export const PaymentsView: React.FC<PaymentsViewProps> = ({
  state,
  initialRemindQuoteId,
  onConsumeInitialRemind,
  onAddPayment,
  onDeletePayment,
  onChangeWhatsappLang,
  onNotify,
  onOpenSettings,
}) => {
  const t = getTranslations(state.language);
  const [filter, setFilter] = useState<'all' | 'unpaid' | 'paid'>('all');
  const [payQuoteId, setPayQuoteId] = useState<string | null>(null);
  const [remindQuoteId, setRemindQuoteId] = useState<string | null>(null);
  const [copiedCcp, setCopiedCcp] = useState(false);

  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [date, setDate] = useState(formatTodayISO());
  const [note, setNote] = useState('');

  const paymentDetailsText = formatPaymentDetails(state.profile);

  const handleCopyCcpRip = async () => {
    if (!paymentDetailsText) {
      onOpenSettings();
      return;
    }
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(paymentDetailsText);
      } else {
        throw new Error('Clipboard API unavailable');
      }
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = paymentDetailsText;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedCcp(true);
    onNotify(t.payments.ccpCopiedToast);
    window.setTimeout(() => setCopiedCcp(false), 2000);
  };

  useEffect(() => {
    if (initialRemindQuoteId) {
      setRemindQuoteId(initialRemindQuoteId);
      onConsumeInitialRemind();
    }
  }, [initialRemindQuoteId, onConsumeInitialRemind]);

  const rows = useMemo(() => {
    return state.quotes
      .filter((q) => q.status === 'accepted' || q.status === 'invoiced')
      .map((quote) => {
        const client = state.clients.find((c) => c.id === quote.clientId);
        const { totalTTC } = calcQuoteTotals(quote);
        const quotePayments = state.payments
          .filter((p) => p.quoteId === quote.id)
          .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        const paid = quotePayments.reduce((s, p) => s + p.amount, 0);
        const remaining = Math.max(0, totalTTC - paid);
        const percent = totalTTC > 0 ? Math.min(100, Math.round((paid / totalTTC) * 100)) : 0;
        const overdue = isQuoteOverdue(quote, remaining);
        return {
          quote,
          client,
          totalTTC,
          paid,
          remaining,
          percent,
          overdue,
          payments: quotePayments,
        };
      })
      .sort((a, b) => {
        if (a.remaining > 0 && b.remaining === 0) return -1;
        if (a.remaining === 0 && b.remaining > 0) return 1;
        return Number(b.overdue) - Number(a.overdue) || b.remaining - a.remaining;
      });
  }, [state.quotes, state.clients, state.payments]);

  const filteredRows = useMemo(() => {
    if (filter === 'unpaid') return rows.filter((r) => r.remaining > 0);
    if (filter === 'paid') return rows.filter((r) => r.remaining === 0);
    return rows;
  }, [rows, filter]);

  const totals = useMemo(() => {
    const due = rows.reduce((s, r) => s + r.totalTTC, 0);
    const paid = rows.reduce((s, r) => s + r.paid, 0);
    const remaining = Math.max(0, due - paid);
    return { due, paid, remaining };
  }, [rows]);

  const openPayModal = (quoteId: string, defaultAmount: number) => {
    setPayQuoteId(quoteId);
    setAmount(defaultAmount > 0 ? String(defaultAmount) : '');
    setMethod('cash');
    setDate(formatTodayISO());
    setNote('');
  };

  const handleSavePayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payQuoteId) return;
    const quote = state.quotes.find((q) => q.id === payQuoteId);
    if (!quote) return;
    const numeric = Math.round(parseFloat(amount) || 0);
    if (numeric <= 0) return;

    onAddPayment({
      id: generateId('pay'),
      quoteId: quote.id,
      clientId: quote.clientId,
      amount: numeric,
      method,
      date: date || formatTodayISO(),
      note: note.trim() || undefined,
    });
    setPayQuoteId(null);
  };

  const activePayRow = rows.find((r) => r.quote.id === payQuoteId) || null;
  const activeRemindRow = rows.find((r) => r.quote.id === remindQuoteId) || null;

  return (
    <div className="space-y-5">
      {/* Title + Copy CCP/RIP Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E293B]">
            {t.payments.title}
          </h1>
          {paymentDetailsText && (
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums truncate max-w-xl" dir="ltr">
              {paymentDetailsText}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={handleCopyCcpRip}
          className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-[#1E293B] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {copiedCcp ? (
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <Copy className="w-4 h-4 text-[#F97316] shrink-0" />
          )}
          <span>
            {!paymentDetailsText
              ? t.payments.noCcpRipHint
              : copiedCcp
              ? t.payments.copiedCcpRip
              : t.payments.copyCcpRip}
          </span>
        </button>
      </div>

      {/* 3-Column Financial Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
          <p className="text-xs text-slate-500">{t.payments.totalDue}</p>
          <p className="text-xl sm:text-2xl font-bold text-[#1E293B] mt-1 tabular-nums">
            {formatDZD(totals.due, state.language)}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
          <p className="text-xs text-slate-500">{t.payments.totalPaid}</p>
          <p className="text-xl sm:text-2xl font-bold text-emerald-700 mt-1 tabular-nums">
            {formatDZD(totals.paid, state.language)}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5">
          <p className="text-xs text-slate-500">{t.payments.totalRemaining}</p>
          <p className="text-xl sm:text-2xl font-bold text-orange-600 mt-1 tabular-nums">
            {formatDZD(totals.remaining, state.language)}
          </p>
        </div>
      </div>

      {/* Interactive Filter Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
        {(['all', 'unpaid', 'paid'] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              filter === f
                ? 'bg-white text-[#1E293B] shadow-sm'
                : 'text-slate-600 hover:text-[#1E293B]'
            }`}
          >
            {f === 'all'
              ? t.common.all
              : f === 'unpaid'
              ? t.payments.filterUnpaid
              : t.payments.filterPaid}
          </button>
        ))}
      </div>

      {/* Cards Grid */}
      {filteredRows.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          {t.payments.noRecords}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredRows.map(
            ({ quote, client, totalTTC, paid, remaining, percent, overdue, payments }) => (
              <article
                key={quote.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 flex flex-col justify-between"
              >
                <div className="space-y-4">
                  {/* Top info */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500 tabular-nums flex flex-wrap items-center gap-x-1.5">
                        <span className="font-semibold text-[#1E293B]">
                          {quote.invoiceNumber || quote.number}
                        </span>
                        <span aria-hidden="true">·</span>
                        {remaining === 0 ? (
                          <span className="text-emerald-700 font-semibold inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {t.payments.paidBadge}
                          </span>
                        ) : overdue ? (
                          <span className="text-red-600 font-semibold inline-flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5" />
                            {t.dashboard.overdueLabel}
                          </span>
                        ) : (
                          <span className="text-orange-700 font-semibold">
                            {t.dashboard.dueLabel}
                          </span>
                        )}
                        {quote.dueDate && remaining > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{formatDate(quote.dueDate, state.language)}</span>
                          </>
                        )}
                      </p>
                      <h2 className="text-base font-bold text-[#1E293B] mt-1 truncate">
                        {client?.name || '—'}
                      </h2>
                      <p className="text-xs text-slate-500 truncate">{quote.title}</p>
                    </div>
                    <div className="text-end shrink-0">
                      <p className="text-xs text-slate-500">{t.payments.remainingLabel}</p>
                      <p
                        className={`text-lg font-extrabold tabular-nums ${
                          remaining === 0
                            ? 'text-emerald-700'
                            : overdue
                            ? 'text-red-600'
                            : 'text-orange-600'
                        }`}
                      >
                        {formatDZD(remaining, state.language)}
                      </p>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="space-y-1.5">
                    <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          remaining === 0 ? 'bg-emerald-600' : 'bg-[#F97316]'
                        }`}
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                      <span>
                        {t.payments.paidLabel} :{' '}
                        <strong className="text-emerald-700">
                          {formatDZD(paid, state.language)}
                        </strong>{' '}
                        ({percent}%)
                      </span>
                      <span>
                        Total :{' '}
                        <strong className="text-[#1E293B]">
                          {formatDZD(totalTTC, state.language)}
                        </strong>
                      </span>
                    </div>
                  </div>

                  {/* Payment history list */}
                  {payments.length > 0 && (
                    <div className="pt-3 border-t border-slate-100 space-y-1.5">
                      <p className="text-xs font-semibold text-slate-500">
                        {t.payments.historyTitle}
                      </p>
                      <div className="divide-y divide-slate-100">
                        {payments.map((p) => (
                          <div
                            key={p.id}
                            className="py-1.5 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0 text-slate-600">
                              <span className="tabular-nums font-medium">
                                {formatDate(p.date, state.language)}
                              </span>
                              <span className="mx-1.5" aria-hidden="true">·</span>
                              <span>{t.payments.methods[p.method]}</span>
                              {p.note && (
                                <span className="text-slate-400"> — {p.note}</span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="font-bold text-emerald-700 tabular-nums">
                                + {formatDZD(p.amount, state.language)}
                              </span>
                              <button
                                type="button"
                                onClick={() => onDeletePayment(p.id)}
                                className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                                aria-label={t.common.delete}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Action buttons */}
                {remaining > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => openPayModal(quote.id, remaining)}
                      className="min-h-[46px] px-3.5 py-2.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4 shrink-0" />
                      <span>{t.payments.recordPayment}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRemindQuoteId(quote.id)}
                      className="min-h-[46px] px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>{t.payments.remindWhatsApp}</span>
                    </button>
                  </div>
                )}
              </article>
            )
          )}
        </div>
      )}

      {/* Record Payment Modal */}
      {activePayRow && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSavePayment}
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-[#1E293B]">
                  {t.payments.recordPayment}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {activePayRow.client?.name} ·{' '}
                  {activePayRow.quote.invoiceNumber || activePayRow.quote.number}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayQuoteId(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label={t.common.close}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">
                    {t.payments.amount} *
                  </label>
                  <button
                    type="button"
                    onClick={() => setAmount(String(activePayRow.remaining))}
                    className="text-xs font-semibold text-[#F97316] hover:underline cursor-pointer tabular-nums"
                  >
                    {t.payments.payFull} ({formatDZD(activePayRow.remaining, state.language)})
                  </button>
                </div>
                <input
                  type="number"
                  required
                  min={1}
                  step={100}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-200 text-base font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#F97316]/30 focus:border-[#F97316]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.payments.method}
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {METHODS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMethod(m)}
                      className={`min-h-[44px] px-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                        method === m
                          ? 'bg-[#1E293B] text-white border-[#1E293B]'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {t.payments.methods[m]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.common.date}
                </label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:border-[#F97316]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.common.notes} ({t.common.optional})
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t.payments.notePlaceholder}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#F97316]"
                />
              </div>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPayQuoteId(null)}
                className="flex-1 min-h-[48px] rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer"
              >
                {t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* WhatsApp Reminder Modal (FR / Darija) */}
      {activeRemindRow && activeRemindRow.client && (() => {
        const message = buildReminderWhatsAppMessage(
          activeRemindRow.quote,
          activeRemindRow.client,
          state.profile,
          activeRemindRow.paid,
          activeRemindRow.remaining,
          state.whatsappLang
        );
        const waUrl = buildReminderWhatsAppUrl(
          activeRemindRow.quote,
          activeRemindRow.client,
          state.profile,
          activeRemindRow.paid,
          activeRemindRow.remaining,
          state.whatsappLang
        );

        return (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 p-6 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#1E293B]">
                  {t.payments.reminderModalTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => setRemindQuoteId(null)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
                  aria-label={t.common.close}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div>
                <p className="text-xs text-slate-500 mb-1.5">{t.payments.chooseLang}</p>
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
              </div>

              <pre
                dir="ltr"
                className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-slate-800 bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 max-h-64 overflow-y-auto leading-relaxed"
              >
                {message}
              </pre>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setRemindQuoteId(null)}
                  className="flex-1 min-h-[48px] rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  {t.common.cancel}
                </button>
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setRemindQuoteId(null)}
                  className="flex-1 min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>{t.payments.sendOnWhatsApp}</span>
                </a>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
